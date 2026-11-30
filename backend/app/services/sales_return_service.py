from datetime import date, datetime, time, timezone
from decimal import Decimal, ROUND_HALF_UP
import math

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, exists, func, or_, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.models.invoice import Invoice, InvoiceItem
from app.models.product import Product
from app.models.sales_return import RefundRecord, SalesReturn, SalesReturnItem
from app.models.stock_movement import StockMovement
from app.services.activity_service import record_activity, snapshot_sales_return
from app.schemas.sales_return import (
    EligibleInvoiceForReturnRead,
    EligibleReturnItemRead,
    RefundMethodFilter,
    RefundRecordRead,
    RefundStatusFilter,
    SalesReturnCreate,
    SalesReturnItemRead,
    SalesReturnListResponse,
    SalesReturnRead,
    SalesReturnSortBy,
    SalesReturnSummary,
    SortOrder,
)


def _money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _qty(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


def _generate_return_number(db: Session) -> str:
    next_id = (db.scalar(select(func.coalesce(func.max(SalesReturn.id), 0))) or 0) + 1
    return f"RET-{next_id:06d}"


def _to_sales_return_read(sr: SalesReturn) -> SalesReturnRead:
    return SalesReturnRead(
        id=sr.id,
        return_number=sr.return_number,
        invoice_id=sr.invoice_id,
        invoice_number=sr.invoice_number_snapshot,
        customer_id=sr.customer_id,
        customer_name=sr.customer_name_snapshot,
        status=sr.status,
        reason=sr.reason,
        notes=sr.notes,
        return_subtotal=sr.return_subtotal,
        order_discount_adjustment=sr.order_discount_adjustment,
        tax_adjustment=sr.tax_adjustment,
        total_return_amount=sr.total_return_amount,
        refunded_amount=sr.refunded_amount,
        refund_status=sr.refund_status,  # type: ignore[arg-type]
        refund_methods=list(dict.fromkeys(r.refund_method for r in sr.refunds)),
        created_by=sr.created_by,
        created_at=sr.created_at,
        items=[
            SalesReturnItemRead(
                id=item.id,
                invoice_item_id=item.invoice_item_id,
                product_id=item.product_id,
                product_name=item.product_name_snapshot,
                product_sku=item.product_sku_snapshot,
                unit=item.unit_snapshot,
                quantity_returned=item.quantity_returned,
                unit_price=item.unit_price,
                line_discount_adjustment=item.line_discount_adjustment,
                line_refund_subtotal=item.line_refund_subtotal,
                restockable=item.restockable,
            )
            for item in sr.items
        ],
        refunds=[
            RefundRecordRead(
                id=r.id,
                refund_method=r.refund_method,
                amount=r.amount,
                reference=r.reference,
                notes=r.notes,
                is_verified=r.is_verified,
                created_at=r.created_at,
            )
            for r in sr.refunds
        ],
    )


def get_eligible_invoice_for_return(
    db: Session, invoice_id: int
) -> EligibleInvoiceForReturnRead:
    invoice = (
        db.scalars(
            select(Invoice)
            .options(joinedload(Invoice.items))
            .where(Invoice.id == invoice_id)
        )
        .unique()
        .first()
    )
    if invoice is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invoice not found.",
        )

    prior_by_item_rows = db.execute(
        select(
            SalesReturnItem.invoice_item_id,
            func.coalesce(func.sum(SalesReturnItem.quantity_returned), 0),
        )
        .join(SalesReturn, SalesReturnItem.sales_return_id == SalesReturn.id)
        .where(SalesReturn.invoice_id == invoice.id)
        .group_by(SalesReturnItem.invoice_item_id)
    ).all()
    prior_qty_map = {iid: _qty(Decimal(str(qty))) for iid, qty in prior_by_item_rows}

    prior_returned_total = _money(
        Decimal(
            str(
                db.scalar(
                    select(func.coalesce(func.sum(SalesReturn.total_return_amount), 0)).where(
                        SalesReturn.invoice_id == invoice.id
                    )
                )
                or 0
            )
        )
    )
    remaining_refundable = max(
        Decimal("0.00"), _money(Decimal(invoice.total_amount) - prior_returned_total)
    )

    items = []
    for item in invoice.items:
        already = prior_qty_map.get(item.id, Decimal("0.000"))
        remaining = max(Decimal("0.000"), _qty(Decimal(item.quantity) - already))
        items.append(
            EligibleReturnItemRead(
                invoice_item_id=item.id,
                product_id=item.product_id,
                product_name=item.product_name_snapshot,
                product_sku=item.product_sku_snapshot,
                unit=item.unit_snapshot,
                sold_quantity=item.quantity,
                already_returned_quantity=already,
                remaining_returnable_quantity=remaining,
                unit_price=item.unit_price,
                line_discount_amount=item.discount_amount,
                line_total=item.line_total,
            )
        )

    return EligibleInvoiceForReturnRead(
        invoice_id=invoice.id,
        invoice_number=invoice.invoice_number,
        customer_id=invoice.customer_id,
        customer_name=invoice.customer_name_snapshot,
        subtotal_amount=invoice.subtotal_amount,
        discount_amount=invoice.discount_amount,
        tax_rate=invoice.tax_rate,
        tax_amount=invoice.tax_amount,
        total_amount=invoice.total_amount,
        paid_amount=invoice.paid_amount,
        prior_returned_total=prior_returned_total,
        remaining_refundable_amount=remaining_refundable,
        created_at=invoice.created_at,
        items=items,
    )


def create_sales_return(db: Session, payload: SalesReturnCreate) -> SalesReturnRead:
    """
    Atomically record a sales return and refund against a completed invoice:
    1. Enforce idempotency key.
    2. Lock the original Invoice row and validate eligible remaining quantities.
    3. Compute exact Decimal refund breakdown (line discount, proportional order discount, tax).
    4. Restock products marked restockable=True via StockMovement(movement_type='sales_return').
    5. Persist SalesReturn, SalesReturnItems, and RefundRecord atomically.
    """
    if payload.idempotency_key:
        existing = db.scalar(
            select(SalesReturn).where(
                SalesReturn.idempotency_key == payload.idempotency_key
            )
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This sales return request has already been processed.",
            )

    seen_item_ids: set[int] = set()
    for line in payload.items:
        if line.invoice_item_id in seen_item_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Duplicate invoice item lines are not allowed in the same return.",
            )
        seen_item_ids.add(line.invoice_item_id)

    try:
        invoice = db.scalar(
            select(Invoice).where(Invoice.id == payload.invoice_id).with_for_update()
        )
        if invoice is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Original invoice not found.",
            )
        if invoice.status != "completed":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot process return for invoice in '{invoice.status}' status.",
            )

        invoice_items = list(
            db.scalars(
                select(InvoiceItem)
                .where(InvoiceItem.invoice_id == invoice.id)
                .order_by(InvoiceItem.id)
            ).all()
        )
        inv_item_map = {item.id: item for item in invoice_items}

        # Aggregate prior returns per invoice item and overall
        prior_item_rows = db.execute(
            select(
                SalesReturnItem.invoice_item_id,
                func.coalesce(func.sum(SalesReturnItem.quantity_returned), 0),
                func.coalesce(func.sum(SalesReturnItem.line_refund_subtotal), 0),
            )
            .join(SalesReturn, SalesReturnItem.sales_return_id == SalesReturn.id)
            .where(SalesReturn.invoice_id == invoice.id)
            .group_by(SalesReturnItem.invoice_item_id)
        ).all()
        prior_qty_map = {iid: _qty(Decimal(str(q))) for iid, q, _ in prior_item_rows}
        prior_amt_map = {iid: _money(Decimal(str(a))) for iid, _, a in prior_item_rows}

        prior_totals_row = db.execute(
            select(
                func.coalesce(func.sum(SalesReturn.total_return_amount), 0),
                func.coalesce(func.sum(SalesReturn.order_discount_adjustment), 0),
            ).where(SalesReturn.invoice_id == invoice.id)
        ).one()
        prior_total_return_amount = _money(Decimal(str(prior_totals_row[0])))
        prior_order_disc_adj = _money(Decimal(str(prior_totals_row[1])))

        return_items: list[SalesReturnItem] = []
        restock_plan: list[tuple[int, Decimal]] = []
        return_subtotal = Decimal("0.00")

        for req_line in payload.items:
            inv_item = inv_item_map.get(req_line.invoice_item_id)
            if inv_item is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Invoice item {req_line.invoice_item_id} does not belong to this invoice.",
                )

            qty_ret = _qty(req_line.quantity)
            prior_qty = prior_qty_map.get(inv_item.id, Decimal("0.000"))
            remaining_qty = _qty(Decimal(inv_item.quantity) - prior_qty)
            if qty_ret > remaining_qty:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Cannot return {qty_ret} {inv_item.unit_snapshot} of "
                        f"'{inv_item.product_name_snapshot}'; only {remaining_qty} remaining."
                    ),
                )

            prior_line_amt = prior_amt_map.get(inv_item.id, Decimal("0.00"))
            if qty_ret == remaining_qty:
                line_refund_subtotal = max(
                    Decimal("0.00"), _money(Decimal(inv_item.line_total) - prior_line_amt)
                )
                line_disc_adj = _money(
                    Decimal(inv_item.discount_amount) * qty_ret / Decimal(inv_item.quantity)
                )
            else:
                line_refund_subtotal = _money(
                    Decimal(inv_item.line_total) * qty_ret / Decimal(inv_item.quantity)
                )
                line_disc_adj = _money(
                    Decimal(inv_item.discount_amount) * qty_ret / Decimal(inv_item.quantity)
                )

            return_subtotal = _money(return_subtotal + line_refund_subtotal)
            return_items.append(
                SalesReturnItem(
                    invoice_item_id=inv_item.id,
                    product_id=inv_item.product_id,
                    product_name_snapshot=inv_item.product_name_snapshot,
                    product_sku_snapshot=inv_item.product_sku_snapshot,
                    unit_snapshot=inv_item.unit_snapshot,
                    quantity_returned=qty_ret,
                    unit_price=inv_item.unit_price,
                    line_discount_adjustment=line_disc_adj,
                    line_refund_subtotal=line_refund_subtotal,
                    restockable=req_line.restockable,
                )
            )
            if req_line.restockable:
                restock_plan.append((inv_item.product_id, qty_ret))

        # Proportional order-level discount adjustment & tax adjustment
        if Decimal(invoice.subtotal_amount) > 0 and Decimal(invoice.discount_amount) > 0:
            raw_order_disc_adj = _money(
                return_subtotal
                * Decimal(invoice.discount_amount)
                / Decimal(invoice.subtotal_amount)
            )
            remaining_order_disc = max(
                Decimal("0.00"), _money(Decimal(invoice.discount_amount) - prior_order_disc_adj)
            )
            order_discount_adj = min(raw_order_disc_adj, remaining_order_disc)
        else:
            order_discount_adj = Decimal("0.00")

        taxable_return = max(Decimal("0.00"), _money(return_subtotal - order_discount_adj))
        tax_adjustment = _money(taxable_return * Decimal(invoice.tax_rate) / Decimal("100"))
        raw_total_return = _money(taxable_return + tax_adjustment)

        remaining_invoice_cap = max(
            Decimal("0.00"), _money(Decimal(invoice.total_amount) - prior_total_return_amount)
        )
        total_return_amount = min(raw_total_return, remaining_invoice_cap)

        refunded_amount = (
            total_return_amount
            if payload.refund_amount is None
            else _money(payload.refund_amount)
        )
        if refunded_amount > total_return_amount:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Refund amount ({refunded_amount}) cannot exceed eligible return total "
                    f"({total_return_amount})."
                ),
            )

        if refunded_amount == total_return_amount:
            refund_status = "recorded"
        elif refunded_amount > Decimal("0.00"):
            refund_status = "partial"
        else:
            refund_status = "pending"

        return_number = _generate_return_number(db)

        sales_return = SalesReturn(
            return_number=return_number,
            invoice_id=invoice.id,
            invoice_number_snapshot=invoice.invoice_number,
            customer_id=invoice.customer_id,
            customer_name_snapshot=invoice.customer_name_snapshot,
            status="completed",
            reason=payload.reason,
            notes=payload.notes,
            return_subtotal=return_subtotal,
            order_discount_adjustment=order_discount_adj,
            tax_adjustment=tax_adjustment,
            total_return_amount=total_return_amount,
            refunded_amount=refunded_amount,
            refund_status=refund_status,
            created_by=payload.created_by,
            idempotency_key=payload.idempotency_key,
            items=return_items,
        )

        if refunded_amount > Decimal("0.00"):
            sales_return.refunds.append(
                RefundRecord(
                    refund_method=payload.refund_method,
                    amount=refunded_amount,
                    reference=payload.refund_reference,
                    notes=payload.notes,
                    # Only cash is locally confirmed; digital methods remain unverified without gateway
                    is_verified=(payload.refund_method == "cash"),
                )
            )

        db.add(sales_return)

        # Restock confirmed restockable items atomically via StockMovement
        if restock_plan:
            product_ids = sorted({pid for pid, _ in restock_plan})
            locked_products = list(
                db.scalars(
                    select(Product)
                    .where(Product.id.in_(product_ids))
                    .order_by(Product.id)
                    .with_for_update()
                ).all()
            )
            product_map = {p.id: p for p in locked_products}

            for pid, qty_ret in restock_plan:
                product = product_map.get(pid)
                if product is None:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=f"Product ID {pid} not found.",
                    )
                prev_stock = _qty(Decimal(product.stock_quantity))
                resulting_stock = _qty(prev_stock + qty_ret)
                product.stock_quantity = resulting_stock

                db.add(
                    StockMovement(
                        product_id=product.id,
                        movement_type="sales_return",
                        quantity_delta=qty_ret,
                        previous_quantity=prev_stock,
                        resulting_quantity=resulting_stock,
                        reason=f"Sales return {return_number}: {payload.reason}",
                        notes=payload.notes,
                        reference_type="sales_return",
                        reference_id=return_number,
                        performed_by=payload.created_by,
                    )
                )

        db.flush()
        record_activity(
            db,
            action_type="sales_return.created",
            category="sales_return",
            entity_type="sales_return",
            entity_id=sales_return.id,
            entity_reference=return_number,
            summary=f"Processed return {return_number} against {invoice.invoice_number} ({total_return_amount})",
            operator_name=payload.created_by,
            idempotency_key=payload.idempotency_key,
            after_data=snapshot_sales_return(sales_return),
            metadata_json={"item_count": len(return_items), "refund_method": payload.refund_method},
        )
        db.commit()
        db.refresh(sales_return)
        return _to_sales_return_read(sales_return)

    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate or conflicting sales return request.",
        ) from None
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process sales return due to a database error.",
        ) from None


def get_sales_return_detail(db: Session, return_id: int) -> SalesReturnRead:
    sr = (
        db.scalars(
            select(SalesReturn)
            .options(joinedload(SalesReturn.items), joinedload(SalesReturn.refunds))
            .where(SalesReturn.id == return_id)
        )
        .unique()
        .first()
    )
    if sr is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sales return not found.",
        )
    return _to_sales_return_read(sr)


def list_sales_returns(
    db: Session,
    *,
    search: str | None = None,
    invoice_id: int | None = None,
    customer_id: int | None = None,
    refund_status: RefundStatusFilter = "all",
    refund_method: RefundMethodFilter = "all",
    date_from: date | None = None,
    date_to: date | None = None,
    sort_by: SalesReturnSortBy = "created_at",
    sort_order: SortOrder = "desc",
    page: int = 1,
    page_size: int = 20,
) -> SalesReturnListResponse:
    stmt = select(SalesReturn).options(
        joinedload(SalesReturn.items), joinedload(SalesReturn.refunds)
    )

    if invoice_id is not None:
        stmt = stmt.where(SalesReturn.invoice_id == invoice_id)
    if customer_id is not None:
        stmt = stmt.where(SalesReturn.customer_id == customer_id)
    if refund_status != "all":
        stmt = stmt.where(SalesReturn.refund_status == refund_status)
    if refund_method != "all":
        stmt = stmt.where(
            exists(
                select(RefundRecord.id).where(
                    RefundRecord.sales_return_id == SalesReturn.id,
                    RefundRecord.refund_method == refund_method,
                )
            )
        )
    if date_from is not None:
        stmt = stmt.where(
            SalesReturn.created_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        )
    if date_to is not None:
        stmt = stmt.where(
            SalesReturn.created_at <= datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        )
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                SalesReturn.return_number.ilike(pattern),
                SalesReturn.invoice_number_snapshot.ilike(pattern),
                SalesReturn.customer_name_snapshot.ilike(pattern),
                SalesReturn.reason.ilike(pattern),
            )
        )

    sub = stmt.options().with_only_columns(
        SalesReturn.id,
        SalesReturn.total_return_amount,
        SalesReturn.refunded_amount,
    ).subquery()

    total, raw_ret, raw_ref = db.execute(
        select(
            func.count(sub.c.id),
            func.coalesce(func.sum(sub.c.total_return_amount), 0),
            func.coalesce(func.sum(sub.c.refunded_amount), 0),
        )
    ).one()

    total_count = int(total or 0)
    summary = SalesReturnSummary(
        total_returns=total_count,
        total_return_amount=_money(Decimal(str(raw_ret))),
        total_refunded_amount=_money(Decimal(str(raw_ref))),
    )

    sort_map = {
        "created_at": SalesReturn.created_at,
        "return_number": SalesReturn.return_number,
        "total_return_amount": SalesReturn.total_return_amount,
    }
    sort_col = sort_map[sort_by]
    order_fn = asc if sort_order == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col), desc(SalesReturn.id))

    offset = (page - 1) * page_size
    rows = list(db.scalars(stmt.offset(offset).limit(page_size)).unique().all())
    total_pages = max(1, math.ceil(total_count / page_size)) if total_count > 0 else 1

    return SalesReturnListResponse(
        items=[_to_sales_return_read(r) for r in rows],
        total=total_count,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=summary,
    )
