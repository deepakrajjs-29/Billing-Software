from datetime import date, datetime, timezone
from decimal import Decimal
import math

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.models.product import Product
from app.models.purchase import (
    Purchase,
    PurchaseItem,
    PurchaseReceipt,
    PurchaseReceiptItem,
)
from app.models.stock_movement import StockMovement
from app.models.supplier import Supplier
from app.services.activity_service import record_activity, snapshot_purchase
from app.schemas.purchase import (
    PurchaseCreate,
    PurchaseDetailRead,
    PurchaseItemInput,
    PurchaseItemRead,
    PurchaseListItemRead,
    PurchaseListResponse,
    PurchaseReceiptItemRead,
    PurchaseReceiptRead,
    PurchaseReceiveRequest,
    PurchaseSortBy,
    PurchaseStatusFilter,
    PurchaseSummary,
    PurchaseUpdate,
    SortOrder,
)


def _generate_purchase_number(db: Session) -> str:
    next_id = (db.scalar(select(func.coalesce(func.max(Purchase.id), 0))) or 0) + 1
    return f"PO-{next_id:06d}"


def _validate_and_prepare_items(
    db: Session, item_inputs: list[PurchaseItemInput]
) -> tuple[list[PurchaseItem], Decimal]:
    seen_product_ids: set[int] = set()
    product_ids: list[int] = []
    for item in item_inputs:
        if item.product_id in seen_product_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Duplicate product lines are not allowed in the same purchase order.",
            )
        seen_product_ids.add(item.product_id)
        product_ids.append(item.product_id)

    products = list(db.scalars(select(Product).where(Product.id.in_(product_ids))).all())
    product_map = {p.id: p for p in products}

    prepared_items: list[PurchaseItem] = []
    subtotal = Decimal("0.00")

    for line in item_inputs:
        product = product_map.get(line.product_id)
        if product is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Product ID {line.product_id} not found.",
            )
        if product.is_archived:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Archived product '{product.name}' ({product.sku}) cannot be purchased.",
            )

        line_total = (line.ordered_quantity * line.unit_cost).quantize(Decimal("0.01"))
        subtotal += line_total
        prepared_items.append(
            PurchaseItem(
                product_id=product.id,
                product_name_snapshot=product.name,
                product_sku_snapshot=product.sku,
                unit_snapshot=product.unit,
                ordered_quantity=line.ordered_quantity.quantize(Decimal("0.001")),
                received_quantity=Decimal("0.000"),
                unit_cost=line.unit_cost.quantize(Decimal("0.01")),
                line_total=line_total,
            )
        )

    return prepared_items, subtotal.quantize(Decimal("0.01"))


def _validate_active_supplier(db: Session, supplier_id: int) -> Supplier:
    supplier = db.get(Supplier, supplier_id)
    if supplier is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Supplier not found.",
        )
    if supplier.is_archived:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Archived suppliers cannot be used for new purchases.",
        )
    return supplier


def _to_list_item(purchase: Purchase) -> PurchaseListItemRead:
    total_qty = sum((item.ordered_quantity for item in purchase.items), Decimal("0.000"))
    return PurchaseListItemRead(
        id=purchase.id,
        purchase_number=purchase.purchase_number,
        supplier_id=purchase.supplier_id,
        supplier_name=purchase.supplier_name_snapshot,
        supplier_reference=purchase.supplier_reference,
        purchase_date=purchase.purchase_date,
        expected_date=purchase.expected_date,
        status=purchase.status,  # type: ignore[arg-type]
        distinct_items=len(purchase.items),
        total_quantity=total_qty,
        total_amount=purchase.total_amount,
        created_by=purchase.created_by,
        received_at=purchase.received_at,
        created_at=purchase.created_at,
    )


def _to_detail_read(purchase: Purchase) -> PurchaseDetailRead:
    base = _to_list_item(purchase)
    item_map = {item.id: item for item in purchase.items}

    items_read = [
        PurchaseItemRead(
            id=item.id,
            product_id=item.product_id,
            product_name=item.product_name_snapshot,
            product_sku=item.product_sku_snapshot,
            unit=item.unit_snapshot,
            ordered_quantity=item.ordered_quantity,
            received_quantity=item.received_quantity,
            remaining_quantity=(item.ordered_quantity - item.received_quantity).quantize(
                Decimal("0.001")
            ),
            unit_cost=item.unit_cost,
            line_total=item.line_total,
        )
        for item in purchase.items
    ]

    receipts_read: list[PurchaseReceiptRead] = []
    for rec in purchase.receipts:
        rec_items: list[PurchaseReceiptItemRead] = []
        for ri in rec.items:
            po_item = item_map.get(ri.purchase_item_id)
            rec_items.append(
                PurchaseReceiptItemRead(
                    id=ri.id,
                    purchase_item_id=ri.purchase_item_id,
                    product_id=ri.product_id,
                    product_name=po_item.product_name_snapshot if po_item else f"Product #{ri.product_id}",
                    product_sku=po_item.product_sku_snapshot if po_item else "",
                    unit=po_item.unit_snapshot if po_item else "",
                    quantity_received=ri.quantity_received,
                    unit_cost=ri.unit_cost,
                )
            )
        receipts_read.append(
            PurchaseReceiptRead(
                id=rec.id,
                received_by=rec.received_by,
                notes=rec.notes,
                created_at=rec.created_at,
                items=rec_items,
            )
        )

    return PurchaseDetailRead(
        **base.model_dump(),
        notes=purchase.notes,
        cancelled_at=purchase.cancelled_at,
        updated_at=purchase.updated_at,
        items=items_read,
        receipts=receipts_read,
    )


def get_purchase_or_404(db: Session, purchase_id: int) -> Purchase:
    stmt = (
        select(Purchase)
        .options(
            joinedload(Purchase.items),
            joinedload(Purchase.receipts).joinedload(PurchaseReceipt.items),
        )
        .where(Purchase.id == purchase_id)
    )
    purchase = db.scalars(stmt).unique().first()
    if purchase is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Purchase not found.",
        )
    return purchase


def get_purchase_detail(db: Session, purchase_id: int) -> PurchaseDetailRead:
    return _to_detail_read(get_purchase_or_404(db, purchase_id))


def create_purchase(db: Session, payload: PurchaseCreate) -> PurchaseDetailRead:
    """Create a pending purchase order. Does NOT modify product stock or create movements."""
    supplier = _validate_active_supplier(db, payload.supplier_id)
    prepared_items, subtotal = _validate_and_prepare_items(db, payload.items)

    purchase = Purchase(
        purchase_number=_generate_purchase_number(db),
        supplier_id=supplier.id,
        supplier_name_snapshot=supplier.name,
        supplier_reference=payload.supplier_reference,
        purchase_date=payload.purchase_date,
        expected_date=payload.expected_date,
        status="pending",
        subtotal_amount=subtotal,
        total_amount=subtotal,
        notes=payload.notes,
        created_by=payload.created_by,
        items=prepared_items,
    )
    db.add(purchase)
    try:
        db.flush()
        record_activity(
            db,
            action_type="purchase.created",
            category="purchase",
            entity_type="purchase",
            entity_id=purchase.id,
            entity_reference=purchase.purchase_number,
            summary=f"Created purchase order {purchase.purchase_number} ({purchase.total_amount})",
            operator_name=payload.created_by,
            after_data=snapshot_purchase(purchase),
            metadata_json={"item_count": len(prepared_items)},
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Purchase number conflict. Please retry.",
        ) from None

    return get_purchase_detail(db, purchase.id)


def update_purchase(
    db: Session,
    purchase_id: int,
    payload: PurchaseUpdate,
    *,
    operator_name: str | None = None,
) -> PurchaseDetailRead:
    """Update an unreceived (pending) purchase order. Does NOT modify stock."""
    purchase = get_purchase_or_404(db, purchase_id)
    if purchase.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only pending purchases can be edited (current status: {purchase.status}).",
        )

    before_snap = snapshot_purchase(purchase)
    updates = payload.model_dump(exclude_unset=True)
    if "supplier_id" in updates and updates["supplier_id"] is not None:
        supplier = _validate_active_supplier(db, updates["supplier_id"])
        purchase.supplier_id = supplier.id
        purchase.supplier_name_snapshot = supplier.name

    if "purchase_date" in updates and updates["purchase_date"] is not None:
        purchase.purchase_date = updates["purchase_date"]
    if "expected_date" in updates:
        purchase.expected_date = updates["expected_date"]
    if "supplier_reference" in updates:
        purchase.supplier_reference = updates["supplier_reference"]
    if "notes" in updates:
        purchase.notes = updates["notes"]

    if payload.items is not None:
        prepared_items, subtotal = _validate_and_prepare_items(db, payload.items)
        purchase.items.clear()
        db.flush()
        purchase.items.extend(prepared_items)
        purchase.subtotal_amount = subtotal
        purchase.total_amount = subtotal

    record_activity(
        db,
        action_type="purchase.updated",
        category="purchase",
        entity_type="purchase",
        entity_id=purchase.id,
        entity_reference=purchase.purchase_number,
        summary=f"Updated purchase order {purchase.purchase_number}",
        operator_name=operator_name or purchase.created_by,
        before_data=before_snap,
        after_data=snapshot_purchase(purchase),
    )
    db.commit()
    return get_purchase_detail(db, purchase.id)


def cancel_purchase(
    db: Session, purchase_id: int, *, operator_name: str | None = None
) -> PurchaseDetailRead:
    purchase = get_purchase_or_404(db, purchase_id)
    if purchase.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only pending purchases can be cancelled (current status: {purchase.status}).",
        )
    before_snap = snapshot_purchase(purchase)
    purchase.status = "cancelled"
    purchase.cancelled_at = datetime.now(timezone.utc)
    record_activity(
        db,
        action_type="purchase.cancelled",
        category="purchase",
        entity_type="purchase",
        entity_id=purchase.id,
        entity_reference=purchase.purchase_number,
        summary=f"Cancelled purchase order {purchase.purchase_number}",
        operator_name=operator_name or purchase.created_by,
        before_data=before_snap,
        after_data=snapshot_purchase(purchase),
    )
    db.commit()
    return get_purchase_detail(db, purchase.id)


def receive_purchase(
    db: Session, purchase_id: int, payload: PurchaseReceiveRequest
) -> PurchaseDetailRead:
    """
    Atomically receive full or partial quantities for a purchase order.

    Locks the purchase row and product rows, updates product stock quantities,
    creates StockMovement(movement_type='purchase_receipt') ledger entries,
    records PurchaseReceipt/PurchaseReceiptItem, and updates purchase status.
    """
    if payload.idempotency_key:
        existing_receipt = db.scalar(
            select(PurchaseReceipt).where(
                PurchaseReceipt.idempotency_key == payload.idempotency_key
            )
        )
        if existing_receipt is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This receiving request has already been processed.",
            )

    try:
        purchase = db.scalar(
            select(Purchase)
            .where(Purchase.id == purchase_id)
            .with_for_update()
        )
        if purchase is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Purchase not found.",
            )
        if purchase.status not in ("pending", "partially_received"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Purchase cannot be received in '{purchase.status}' status.",
            )

        po_items = list(
            db.scalars(
                select(PurchaseItem)
                .where(PurchaseItem.purchase_id == purchase.id)
                .order_by(PurchaseItem.id)
                .with_for_update()
            ).all()
        )
        po_item_map = {item.id: item for item in po_items}

        # Determine quantities to receive (full remaining if payload.items is omitted)
        receive_plan: list[tuple[PurchaseItem, Decimal]] = []
        if payload.items is None:
            for item in po_items:
                remaining = (item.ordered_quantity - item.received_quantity).quantize(
                    Decimal("0.001")
                )
                if remaining > 0:
                    receive_plan.append((item, remaining))
        else:
            if len(payload.items) == 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="At least one item quantity must be provided to receive.",
                )
            seen_ids: set[int] = set()
            for line in payload.items:
                if line.purchase_item_id in seen_ids:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Duplicate purchase_item_id in receiving request.",
                    )
                seen_ids.add(line.purchase_item_id)
                item = po_item_map.get(line.purchase_item_id)
                if item is None:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=f"Purchase item {line.purchase_item_id} not found on this purchase.",
                    )
                remaining = (item.ordered_quantity - item.received_quantity).quantize(
                    Decimal("0.001")
                )
                qty = line.quantity.quantize(Decimal("0.001"))
                if qty > remaining:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            f"Cannot receive {qty} {item.unit_snapshot} for {item.product_name_snapshot}; "
                            f"only {remaining} {item.unit_snapshot} remaining."
                        ),
                    )
                receive_plan.append((item, qty))

        if not receive_plan:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No remaining quantities left to receive.",
            )

        # Lock all affected product rows in deterministic ID order
        product_ids = sorted({item.product_id for item, _ in receive_plan})
        locked_products = list(
            db.scalars(
                select(Product)
                .where(Product.id.in_(product_ids))
                .order_by(Product.id)
                .with_for_update()
            ).all()
        )
        product_map = {p.id: p for p in locked_products}

        receipt = PurchaseReceipt(
            purchase_id=purchase.id,
            idempotency_key=payload.idempotency_key,
            received_by=payload.received_by,
            notes=payload.notes,
        )
        db.add(receipt)
        db.flush()

        for po_item, qty in receive_plan:
            product = product_map.get(po_item.product_id)
            if product is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Product ID {po_item.product_id} not found.",
                )

            previous_qty = Decimal(product.stock_quantity)
            resulting_qty = (previous_qty + qty).quantize(Decimal("0.001"))

            product.stock_quantity = resulting_qty
            po_item.received_quantity = (po_item.received_quantity + qty).quantize(
                Decimal("0.001")
            )

            db.add(
                PurchaseReceiptItem(
                    receipt_id=receipt.id,
                    purchase_item_id=po_item.id,
                    product_id=product.id,
                    quantity_received=qty,
                    unit_cost=po_item.unit_cost,
                )
            )

            db.add(
                StockMovement(
                    product_id=product.id,
                    movement_type="purchase_receipt",
                    quantity_delta=qty,
                    previous_quantity=previous_qty,
                    resulting_quantity=resulting_qty,
                    reason=f"Purchase receipt for {purchase.purchase_number}",
                    notes=payload.notes,
                    reference_type="purchase",
                    reference_id=purchase.purchase_number,
                    performed_by=payload.received_by,
                )
            )

        all_received = all(
            item.received_quantity >= item.ordered_quantity for item in po_items
        )
        before_status = purchase.status
        purchase.status = "received" if all_received else "partially_received"
        if all_received:
            purchase.received_at = datetime.now(timezone.utc)

        record_activity(
            db,
            action_type="purchase.received",
            category="purchase",
            entity_type="purchase",
            entity_id=purchase.id,
            entity_reference=purchase.purchase_number,
            summary=f"Received stock for {purchase.purchase_number} ({purchase.status})",
            operator_name=payload.received_by,
            idempotency_key=payload.idempotency_key,
            before_data={"status": before_status},
            after_data=snapshot_purchase(purchase),
            metadata_json={"lines_received": len(receive_plan)},
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate or conflicting receiving request.",
        ) from None
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to receive purchase due to a database error.",
        ) from None

    return get_purchase_detail(db, purchase.id)


def _get_purchase_summary(db: Session) -> PurchaseSummary:
    total_purchases = db.scalar(select(func.count(Purchase.id))) or 0
    raw_total_amount = db.scalar(
        select(func.coalesce(func.sum(Purchase.total_amount), 0)).where(
            Purchase.status != "cancelled"
        )
    )
    total_amount = Decimal(str(raw_total_amount)).quantize(Decimal("0.01"))
    pending_count = (
        db.scalar(select(func.count(Purchase.id)).where(Purchase.status == "pending")) or 0
    )
    partially_received_count = (
        db.scalar(
            select(func.count(Purchase.id)).where(
                Purchase.status == "partially_received"
            )
        )
        or 0
    )
    received_count = (
        db.scalar(select(func.count(Purchase.id)).where(Purchase.status == "received")) or 0
    )
    return PurchaseSummary(
        total_purchases=total_purchases,
        total_amount=total_amount,
        pending_count=pending_count,
        partially_received_count=partially_received_count,
        received_count=received_count,
    )


SORT_COLUMNS = {
    "purchase_date": Purchase.purchase_date,
    "created_at": Purchase.created_at,
    "total_amount": Purchase.total_amount,
    "purchase_number": Purchase.purchase_number,
}


def list_purchases(
    db: Session,
    *,
    search: str | None = None,
    status_filter: PurchaseStatusFilter = "all",
    supplier_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    sort_by: PurchaseSortBy = "created_at",
    sort_order: SortOrder = "desc",
    page: int = 1,
    page_size: int = 20,
) -> PurchaseListResponse:
    stmt = select(Purchase).options(joinedload(Purchase.items))

    if status_filter != "all":
        stmt = stmt.where(Purchase.status == status_filter)

    if supplier_id is not None:
        stmt = stmt.where(Purchase.supplier_id == supplier_id)

    if date_from is not None:
        stmt = stmt.where(Purchase.purchase_date >= date_from)
    if date_to is not None:
        stmt = stmt.where(Purchase.purchase_date <= date_to)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Purchase.purchase_number.ilike(pattern),
                Purchase.supplier_name_snapshot.ilike(pattern),
                Purchase.supplier_reference.ilike(pattern),
            )
        )

    count_stmt = select(func.count()).select_from(
        stmt.options().with_only_columns(Purchase.id).subquery()
    )
    total = db.scalar(count_stmt) or 0

    sort_col = SORT_COLUMNS[sort_by]
    order_fn = asc if sort_order == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col), desc(Purchase.id))

    offset = (page - 1) * page_size
    rows = list(db.scalars(stmt.offset(offset).limit(page_size)).unique().all())
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return PurchaseListResponse(
        items=[_to_list_item(p) for p in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=_get_purchase_summary(db),
    )
