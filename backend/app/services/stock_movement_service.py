from datetime import date, datetime, time, timezone
import math

from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.product import Product
from app.models.stock_movement import StockMovement
from app.schemas.product import SortOrder
from app.schemas.stock_movement import (
    MovementDirection,
    StockMovementListResponse,
    StockMovementRead,
    StockMovementSortBy,
    StockMovementSummary,
)


def _to_movement_read(movement: StockMovement) -> StockMovementRead:
    product = movement.product
    return StockMovementRead(
        id=movement.id,
        product_id=movement.product_id,
        product_name=product.name,
        product_sku=product.sku,
        product_is_archived=product.is_archived,
        unit=product.unit,
        movement_type=movement.movement_type,
        direction="increase" if movement.quantity_delta > 0 else "decrease",
        quantity_delta=movement.quantity_delta,
        previous_quantity=movement.previous_quantity,
        resulting_quantity=movement.resulting_quantity,
        reason=movement.reason,
        notes=movement.notes,
        reference_type=movement.reference_type,
        reference_id=movement.reference_id,
        performed_by=movement.performed_by,
        created_at=movement.created_at,
    )


def list_stock_movements(
    db: Session,
    *,
    search: str | None = None,
    product_id: int | None = None,
    movement_type: str | None = None,
    direction: MovementDirection = "all",
    performed_by: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    sort_by: StockMovementSortBy = "created_at",
    sort_order: SortOrder = "desc",
    page: int = 1,
    page_size: int = 20,
) -> StockMovementListResponse:
    """Return read-only, server-filtered, sorted, and paginated stock movement history."""
    stmt = (
        select(StockMovement)
        .options(joinedload(StockMovement.product))
        .join(Product, StockMovement.product_id == Product.id)
    )

    if product_id is not None:
        stmt = stmt.where(StockMovement.product_id == product_id)

    if movement_type and movement_type.strip():
        stmt = stmt.where(StockMovement.movement_type == movement_type.strip())

    if direction == "increase":
        stmt = stmt.where(StockMovement.quantity_delta > 0)
    elif direction == "decrease":
        stmt = stmt.where(StockMovement.quantity_delta < 0)

    if performed_by and performed_by.strip():
        stmt = stmt.where(StockMovement.performed_by.ilike(f"%{performed_by.strip()}%"))

    if date_from is not None:
        start_dt = datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        stmt = stmt.where(StockMovement.created_at >= start_dt)

    if date_to is not None:
        end_dt = datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        stmt = stmt.where(StockMovement.created_at <= end_dt)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Product.name.ilike(pattern),
                Product.sku.ilike(pattern),
                StockMovement.reason.ilike(pattern),
                StockMovement.notes.ilike(pattern),
                StockMovement.performed_by.ilike(pattern),
            )
        )

    filtered_subquery = stmt.subquery()
    total = db.scalar(select(func.count()).select_from(filtered_subquery)) or 0
    increase_count = (
        db.scalar(
            select(func.count())
            .select_from(filtered_subquery)
            .where(filtered_subquery.c.quantity_delta > 0)
        )
        or 0
    )
    decrease_count = (
        db.scalar(
            select(func.count())
            .select_from(filtered_subquery)
            .where(filtered_subquery.c.quantity_delta < 0)
        )
        or 0
    )

    sort_map = {
        "created_at": StockMovement.created_at,
        "product_name": Product.name,
        "quantity_delta": StockMovement.quantity_delta,
        "resulting_quantity": StockMovement.resulting_quantity,
    }
    sort_col = sort_map[sort_by]
    order_fn = asc if sort_order == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col), desc(StockMovement.id))

    offset = (page - 1) * page_size
    rows = list(db.scalars(stmt.offset(offset).limit(page_size)).unique().all())
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return StockMovementListResponse(
        items=[_to_movement_read(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=StockMovementSummary(
            total_movements=total,
            increase_count=increase_count,
            decrease_count=decrease_count,
        ),
    )
