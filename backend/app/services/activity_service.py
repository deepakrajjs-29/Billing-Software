from datetime import date, datetime, time, timezone
from decimal import Decimal
import math
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import desc, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.activity_log import ActivityLog
from app.models.customer import Customer
from app.models.invoice import Invoice
from app.models.product import Product
from app.models.purchase import Purchase
from app.models.sales_return import SalesReturn
from app.models.stock_movement import StockMovement
from app.models.supplier import Supplier
from app.schemas.activity_log import (
    ActivityLogDetail,
    ActivityLogListResponse,
    ActivityLogRead,
)


def _json_safe(value: Any) -> Any:
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return value


def _clean_operator(operator_name: str | None) -> str | None:
    if not operator_name:
        return None
    cleaned = operator_name.strip()
    return cleaned[:100] if cleaned else None


# ---------------------------------------------------------------------------
# Explicit per-entity allowlists (privacy safeguard: never serialize full ORM
# records or request payloads).
# ---------------------------------------------------------------------------
def snapshot_product(product: Product) -> dict[str, Any]:
    return {
        "name": product.name,
        "sku": product.sku,
        "category_id": product.category_id,
        "unit": product.unit,
        "purchase_price": _json_safe(product.purchase_price),
        "selling_price": _json_safe(product.selling_price),
        "min_stock_threshold": _json_safe(product.min_stock_threshold),
        "is_archived": bool(product.is_archived),
    }


def snapshot_supplier(supplier: Supplier) -> dict[str, Any]:
    return {
        "name": supplier.name,
        "is_archived": bool(supplier.is_archived),
    }


def snapshot_customer(customer: Customer) -> dict[str, Any]:
    return {
        "name": customer.name,
        "is_archived": bool(customer.is_archived),
    }


def snapshot_purchase(purchase: Purchase) -> dict[str, Any]:
    return {
        "purchase_number": purchase.purchase_number,
        "supplier_id": purchase.supplier_id,
        "supplier_name_snapshot": purchase.supplier_name_snapshot,
        "purchase_date": _json_safe(purchase.purchase_date),
        "expected_date": _json_safe(purchase.expected_date),
        "status": purchase.status,
        "subtotal_amount": _json_safe(purchase.subtotal_amount),
        "total_amount": _json_safe(purchase.total_amount),
    }


def snapshot_stock_adjustment(movement: StockMovement) -> dict[str, Any]:
    return {
        "product_id": movement.product_id,
        "movement_type": movement.movement_type,
        "quantity_delta": _json_safe(movement.quantity_delta),
        "previous_quantity": _json_safe(movement.previous_quantity),
        "resulting_quantity": _json_safe(movement.resulting_quantity),
        "reason": movement.reason,
    }


def snapshot_invoice(invoice: Invoice) -> dict[str, Any]:
    return {
        "invoice_number": invoice.invoice_number,
        "status": invoice.status,
        "payment_status": invoice.payment_status,
        "subtotal_amount": _json_safe(invoice.subtotal_amount),
        "discount_amount": _json_safe(invoice.discount_amount),
        "tax_amount": _json_safe(invoice.tax_amount),
        "total_amount": _json_safe(invoice.total_amount),
        "paid_amount": _json_safe(invoice.paid_amount),
        "balance_due": _json_safe(invoice.balance_due),
    }


def snapshot_sales_return(sr: SalesReturn) -> dict[str, Any]:
    return {
        "return_number": sr.return_number,
        "invoice_number_snapshot": sr.invoice_number_snapshot,
        "reason": sr.reason,
        "return_subtotal": _json_safe(sr.return_subtotal),
        "order_discount_adjustment": _json_safe(sr.order_discount_adjustment),
        "tax_adjustment": _json_safe(sr.tax_adjustment),
        "total_return_amount": _json_safe(sr.total_return_amount),
        "refunded_amount": _json_safe(sr.refunded_amount),
        "refund_status": sr.refund_status,
    }


def record_activity(
    db: Session,
    *,
    action_type: str,
    category: str,
    entity_type: str,
    entity_id: int | str | None = None,
    entity_reference: str | None = None,
    summary: str,
    operator_name: str | None = None,
    idempotency_key: str | None = None,
    before_data: dict[str, Any] | None = None,
    after_data: dict[str, Any] | None = None,
    metadata_json: dict[str, Any] | None = None,
) -> ActivityLog | None:
    """Append an activity log within the caller's active transaction.

    NEVER calls db.commit() or db.rollback(). Safely ignores duplicate
    (action_type, idempotency_key) entries without aborting the outer transaction.
    """
    cleaned_key = idempotency_key.strip()[:64] if idempotency_key and idempotency_key.strip() else None

    if cleaned_key is not None:
        existing = db.scalar(
            select(ActivityLog).where(
                ActivityLog.action_type == action_type,
                ActivityLog.idempotency_key == cleaned_key,
            )
        )
        if existing is not None:
            return existing

    entry = ActivityLog(
        action_type=action_type,
        category=category,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        entity_reference=entity_reference[:150] if entity_reference else None,
        summary=summary[:255],
        operator_name=_clean_operator(operator_name),
        idempotency_key=cleaned_key,
        before_data=before_data,
        after_data=after_data,
        metadata_json=metadata_json,
    )

    if cleaned_key is not None:
        try:
            with db.begin_nested():
                db.add(entry)
                db.flush()
            return entry
        except IntegrityError:
            return db.scalar(
                select(ActivityLog).where(
                    ActivityLog.action_type == action_type,
                    ActivityLog.idempotency_key == cleaned_key,
                )
            )

    db.add(entry)
    return entry


def list_activities(
    db: Session,
    *,
    search: str | None = None,
    category: str | None = None,
    action_type: str | None = None,
    entity_type: str | None = None,
    operator_name: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    page: int = 1,
    page_size: int = 20,
) -> ActivityLogListResponse:
    """Return paginated read-only activity log entries."""
    stmt = select(ActivityLog)

    if category and category.strip() and category.strip() != "all":
        stmt = stmt.where(ActivityLog.category == category.strip())
    if action_type and action_type.strip() and action_type.strip() != "all":
        stmt = stmt.where(ActivityLog.action_type == action_type.strip())
    if entity_type and entity_type.strip() and entity_type.strip() != "all":
        stmt = stmt.where(ActivityLog.entity_type == entity_type.strip())
    if operator_name and operator_name.strip():
        stmt = stmt.where(ActivityLog.operator_name.ilike(f"%{operator_name.strip()}%"))
    if date_from is not None:
        stmt = stmt.where(
            ActivityLog.created_at
            >= datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        )
    if date_to is not None:
        stmt = stmt.where(
            ActivityLog.created_at
            <= datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        )
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                ActivityLog.summary.ilike(pattern),
                ActivityLog.entity_reference.ilike(pattern),
                ActivityLog.action_type.ilike(pattern),
                ActivityLog.operator_name.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    total_pages = max(1, math.ceil(total / page_size)) if total else 1
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * page_size

    rows = list(
        db.scalars(
            stmt.order_by(desc(ActivityLog.created_at), desc(ActivityLog.id))
            .offset(offset)
            .limit(page_size)
        ).all()
    )

    return ActivityLogListResponse(
        items=[
            ActivityLogRead(
                id=r.id,
                created_at=r.created_at,
                action_type=r.action_type,
                category=r.category,
                entity_type=r.entity_type,
                entity_id=r.entity_id,
                entity_reference=r.entity_reference,
                summary=r.summary,
                operator_name=r.operator_name,
            )
            for r in rows
        ],
        total=total,
        page=safe_page,
        page_size=page_size,
        total_pages=total_pages,
    )


def get_activity_detail(db: Session, activity_id: int) -> ActivityLogDetail:
    """Return a single activity log entry with allowlisted before/after snapshots."""
    row = db.get(ActivityLog, activity_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Activity log entry not found.",
        )
    return ActivityLogDetail(
        id=row.id,
        created_at=row.created_at,
        action_type=row.action_type,
        category=row.category,
        entity_type=row.entity_type,
        entity_id=row.entity_id,
        entity_reference=row.entity_reference,
        summary=row.summary,
        operator_name=row.operator_name,
        before_data=row.before_data,
        after_data=row.after_data,
        metadata_json=row.metadata_json,
    )
