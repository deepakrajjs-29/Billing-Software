from decimal import Decimal, ROUND_HALF_UP

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.customer import Customer
from app.models.invoice import Invoice, InvoiceItem, Payment
from app.models.product import Product
from app.models.stock_movement import StockMovement
from app.schemas.billing import (
    CheckoutRequest,
    InvoiceCheckoutRead,
    InvoiceItemRead,
    PaymentRead,
)
from app.services.activity_service import record_activity, snapshot_invoice
from app.services.settings_service import get_or_create_settings_model


def _money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _qty(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


def _generate_invoice_number(db: Session, prefix: str = "INV") -> str:
    next_id = (db.scalar(select(func.coalesce(func.max(Invoice.id), 0))) or 0) + 1
    return f"{prefix}-{next_id:06d}"


def _to_checkout_read(invoice: Invoice) -> InvoiceCheckoutRead:
    return InvoiceCheckoutRead(
        id=invoice.id,
        invoice_number=invoice.invoice_number,
        customer_id=invoice.customer_id,
        customer_name=invoice.customer_name_snapshot,
        customer_phone=invoice.customer_phone_snapshot,
        status=invoice.status,
        payment_status=invoice.payment_status,  # type: ignore[arg-type]
        subtotal_amount=invoice.subtotal_amount,
        discount_amount=invoice.discount_amount,
        tax_rate=invoice.tax_rate,
        tax_amount=invoice.tax_amount,
        total_amount=invoice.total_amount,
        paid_amount=invoice.paid_amount,
        balance_due=invoice.balance_due,
        change_amount=invoice.change_amount,
        notes=invoice.notes,
        created_by=invoice.created_by,
        created_at=invoice.created_at,
        items=[
            InvoiceItemRead(
                id=item.id,
                product_id=item.product_id,
                product_name=item.product_name_snapshot,
                product_sku=item.product_sku_snapshot,
                unit=item.unit_snapshot,
                unit_price=item.unit_price,
                quantity=item.quantity,
                discount_amount=item.discount_amount,
                line_total=item.line_total,
            )
            for item in invoice.items
        ],
        payments=[
            PaymentRead(
                id=p.id,
                payment_method=p.payment_method,
                amount=p.amount,
                tendered_amount=p.tendered_amount,
                reference=p.reference,
                is_verified=p.is_verified,
                created_at=p.created_at,
            )
            for p in invoice.payments
        ],
    )


def complete_checkout(db: Session, payload: CheckoutRequest) -> InvoiceCheckoutRead:
    """
    Atomically complete a POS sale:
    1. Check idempotency key to prevent duplicate checkout submissions.
    2. Validate optional customer (active) or walk-in customer.
    3. Lock product rows (SELECT ... FOR UPDATE) in deterministic ID order.
    4. Validate active status, stock availability, and calculate totals with Decimal.
    5. Persist Invoice, InvoiceItem snapshots, Payment, StockMovement(sale), and deduct stock.
    6. Commit atomically or roll back on any failure.
    """
    if payload.idempotency_key:
        existing = db.scalar(
            select(Invoice).where(Invoice.idempotency_key == payload.idempotency_key)
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This checkout request has already been processed.",
            )

    # Validate duplicate product lines before locking
    seen_pids: set[int] = set()
    for line in payload.items:
        if line.product_id in seen_pids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Duplicate product lines are not allowed in the cart.",
            )
        seen_pids.add(line.product_id)

    try:
        # Customer validation (optional walk-in when customer_id is None)
        customer_name_snapshot = "Walk-in Customer"
        customer_phone_snapshot: str | None = None
        if payload.customer_id is not None:
            customer = db.get(Customer, payload.customer_id)
            if customer is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Selected customer not found.",
                )
            if customer.is_archived:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Archived customers cannot be selected for new sales.",
                )
            customer_name_snapshot = customer.name
            customer_phone_snapshot = customer.phone

        # Lock products in deterministic ID order to prevent concurrent overselling/deadlocks
        sorted_pids = sorted(seen_pids)
        locked_products = list(
            db.scalars(
                select(Product)
                .where(Product.id.in_(sorted_pids))
                .order_by(Product.id)
                .with_for_update()
            ).all()
        )
        product_map = {p.id: p for p in locked_products}

        workspace_settings = get_or_create_settings_model(db)
        max_line_disc_pct = Decimal(workspace_settings.max_line_discount_pct)
        max_order_disc_pct = Decimal(workspace_settings.max_order_discount_pct)

        invoice_items: list[InvoiceItem] = []
        stock_updates: list[tuple[Product, Decimal, Decimal, Decimal]] = []
        subtotal = Decimal("0.00")

        for line in payload.items:
            product = product_map.get(line.product_id)
            if product is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Product ID {line.product_id} not found.",
                )
            if product.is_archived:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Archived product '{product.name}' ({product.sku}) cannot be sold.",
                )

            qty = _qty(line.quantity)
            prev_stock = _qty(Decimal(product.stock_quantity))
            if prev_stock <= 0 or qty > prev_stock:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Insufficient stock for '{product.name}' ({product.sku}). "
                        f"Available: {prev_stock} {product.unit}, requested: {qty}."
                    ),
                )

            unit_price = _money(Decimal(product.selling_price))
            gross_line = _money(unit_price * qty)
            line_discount = _money(line.discount_amount)
            if line_discount > gross_line:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Line discount for '{product.name}' exceeds line amount ({gross_line}).",
                )
            if gross_line > 0 and max_line_disc_pct < Decimal("100.00"):
                max_allowed_line_disc = _money(gross_line * max_line_disc_pct / Decimal("100"))
                if line_discount > max_allowed_line_disc:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            f"Line discount for '{product.name}' ({line_discount}) exceeds "
                            f"configured maximum ({max_line_disc_pct}% = {max_allowed_line_disc})."
                        ),
                    )

            line_total = _money(gross_line - line_discount)
            subtotal = _money(subtotal + line_total)

            invoice_items.append(
                InvoiceItem(
                    product_id=product.id,
                    product_name_snapshot=product.name,
                    product_sku_snapshot=product.sku,
                    unit_snapshot=product.unit,
                    unit_price=unit_price,
                    quantity=qty,
                    discount_amount=line_discount,
                    line_total=line_total,
                )
            )
            resulting_stock = _qty(prev_stock - qty)
            stock_updates.append((product, prev_stock, qty, resulting_stock))

        order_discount = _money(payload.discount_amount)
        if order_discount > subtotal:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Order discount ({order_discount}) cannot exceed subtotal ({subtotal}).",
            )
        if subtotal > 0 and max_order_disc_pct < Decimal("100.00"):
            max_allowed_order_disc = _money(subtotal * max_order_disc_pct / Decimal("100"))
            if order_discount > max_allowed_order_disc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Order discount ({order_discount}) exceeds configured maximum "
                        f"({max_order_disc_pct}% = {max_allowed_order_disc})."
                    ),
                )

        taxable_amount = _money(subtotal - order_discount)
        tax_rate = _money(payload.tax_rate)
        tax_amount = _money(taxable_amount * tax_rate / Decimal("100"))
        total_amount = _money(taxable_amount + tax_amount)

        # Payment calculation
        raw_paid = (
            total_amount
            if payload.paid_amount is None
            else _money(payload.paid_amount)
        )
        if raw_paid > total_amount and payload.payment_method != "cash":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Paid amount cannot exceed invoice total for non-cash payments.",
            )

        applied_paid = min(raw_paid, total_amount)
        change_amount = _money(raw_paid - total_amount) if raw_paid > total_amount else Decimal("0.00")
        balance_due = _money(total_amount - applied_paid)

        if balance_due == Decimal("0.00"):
            payment_status = "paid"
        elif applied_paid > Decimal("0.00"):
            payment_status = "partial"
        else:
            payment_status = "unpaid"

        invoice_number = _generate_invoice_number(
            db, prefix=workspace_settings.invoice_prefix
        )

        invoice = Invoice(
            invoice_number=invoice_number,
            customer_id=payload.customer_id,
            customer_name_snapshot=customer_name_snapshot,
            customer_phone_snapshot=customer_phone_snapshot,
            status="completed",
            payment_status=payment_status,
            subtotal_amount=subtotal,
            discount_amount=order_discount,
            tax_rate=tax_rate,
            tax_amount=tax_amount,
            total_amount=total_amount,
            paid_amount=applied_paid,
            balance_due=balance_due,
            change_amount=change_amount,
            notes=payload.notes,
            created_by=payload.created_by,
            idempotency_key=payload.idempotency_key,
            items=invoice_items,
        )

        # Record payment row if any amount was tendered/paid
        if raw_paid > Decimal("0.00") or applied_paid > Decimal("0.00"):
            invoice.payments.append(
                Payment(
                    payment_method=payload.payment_method,
                    amount=applied_paid,
                    tendered_amount=raw_paid if payload.payment_method == "cash" else None,
                    reference=payload.payment_reference,
                    # Do not falsely mark UPI/card as gateway-verified
                    is_verified=(payload.payment_method == "cash"),
                )
            )

        db.add(invoice)

        # Deduct stock and create StockMovement ledger records atomically
        for product, prev_stock, qty, resulting_stock in stock_updates:
            product.stock_quantity = resulting_stock
            db.add(
                StockMovement(
                    product_id=product.id,
                    movement_type="sale",
                    quantity_delta=-qty,
                    previous_quantity=prev_stock,
                    resulting_quantity=resulting_stock,
                    reason=f"Sale invoice {invoice_number}",
                    notes=payload.notes,
                    reference_type="invoice",
                    reference_id=invoice_number,
                    performed_by=payload.created_by,
                )
            )

        db.flush()
        record_activity(
            db,
            action_type="invoice.completed",
            category="billing",
            entity_type="invoice",
            entity_id=invoice.id,
            entity_reference=invoice_number,
            summary=f"Completed invoice {invoice_number} for {total_amount} ({payment_status})",
            operator_name=payload.created_by,
            idempotency_key=payload.idempotency_key,
            after_data=snapshot_invoice(invoice),
            metadata_json={"item_count": len(invoice_items), "payment_method": payload.payment_method},
        )
        db.commit()
        db.refresh(invoice)
        return _to_checkout_read(invoice)

    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate or conflicting checkout request.",
        ) from None
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to complete checkout due to a database error.",
        ) from None
