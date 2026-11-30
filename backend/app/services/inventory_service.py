from decimal import Decimal
import math

from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.product import Category, Product
from app.models.stock_movement import StockMovement
from app.schemas.inventory import (
    InventoryItemRead,
    InventoryOverviewResponse,
    InventorySortBy,
    InventorySummary,
)
from app.schemas.product import ProductStockFilter, SortOrder
from app.services.product_service import compute_stock_status


def _get_inventory_summary(db: Session) -> InventorySummary:
    """Compute centralized inventory summary metrics from active products at cost basis."""
    active_filter = Product.is_archived.is_(False)

    total_products = db.scalar(select(func.count(Product.id)).where(active_filter)) or 0
    archived_count = (
        db.scalar(select(func.count(Product.id)).where(Product.is_archived.is_(True))) or 0
    )

    raw_total_qty, raw_total_value = db.execute(
        select(
            func.coalesce(func.sum(Product.stock_quantity), 0),
            func.coalesce(func.sum(Product.stock_quantity * Product.purchase_price), 0),
        ).where(active_filter)
    ).one()

    total_stock_quantity = Decimal(str(raw_total_qty)).quantize(Decimal("0.001"))
    total_inventory_value = Decimal(str(raw_total_value)).quantize(Decimal("0.01"))

    low_stock_count = (
        db.scalar(
            select(func.count(Product.id)).where(
                active_filter,
                Product.stock_quantity > 0,
                Product.stock_quantity <= Product.min_stock_threshold,
            )
        )
        or 0
    )
    out_of_stock_count = (
        db.scalar(
            select(func.count(Product.id)).where(
                active_filter,
                Product.stock_quantity <= 0,
            )
        )
        or 0
    )
    healthy_count = max(0, total_products - low_stock_count - out_of_stock_count)

    return InventorySummary(
        total_products=total_products,
        total_stock_quantity=total_stock_quantity,
        total_inventory_value=total_inventory_value,
        healthy_count=healthy_count,
        low_stock_count=low_stock_count,
        out_of_stock_count=out_of_stock_count,
        archived_count=archived_count,
        valuation_method="cost_basis",
    )


def get_inventory_overview(
    db: Session,
    *,
    search: str | None = None,
    category_id: int | None = None,
    stock_status: ProductStockFilter = "all",
    include_archived: bool = False,
    sort_by: InventorySortBy = "name",
    sort_order: SortOrder = "asc",
    page: int = 1,
    page_size: int = 20,
) -> InventoryOverviewResponse:
    """Return centralized inventory summary and paginated product stock rows."""
    stock_value_expr = (Product.stock_quantity * Product.purchase_price).label("stock_value")

    stmt = (
        select(Product)
        .options(joinedload(Product.category))
        .outerjoin(Category)
    )

    if not include_archived:
        stmt = stmt.where(Product.is_archived.is_(False))

    if category_id is not None:
        stmt = stmt.where(Product.category_id == category_id)

    if stock_status == "out_of_stock":
        stmt = stmt.where(Product.stock_quantity <= 0)
    elif stock_status == "low_stock":
        stmt = stmt.where(
            Product.stock_quantity > 0,
            Product.stock_quantity <= Product.min_stock_threshold,
        )
    elif stock_status == "healthy":
        stmt = stmt.where(
            Product.stock_quantity > 0,
            Product.stock_quantity > Product.min_stock_threshold,
        )

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Product.name.ilike(pattern),
                Product.sku.ilike(pattern),
                Category.name.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    sort_map = {
        "name": Product.name,
        "sku": Product.sku,
        "stock_quantity": Product.stock_quantity,
        "min_stock_threshold": Product.min_stock_threshold,
        "stock_value": stock_value_expr,
        "updated_at": Product.updated_at,
    }
    sort_col = sort_map[sort_by]
    order_fn = asc if sort_order == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col), asc(Product.id))

    offset = (page - 1) * page_size
    rows = list(db.scalars(stmt.offset(offset).limit(page_size)).unique().all())
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    product_ids = [p.id for p in rows]
    last_movements: dict[int, object] = {}
    if product_ids:
        movement_rows = db.execute(
            select(StockMovement.product_id, func.max(StockMovement.created_at))
            .where(StockMovement.product_id.in_(product_ids))
            .group_by(StockMovement.product_id)
        ).all()
        last_movements = {pid: ts for pid, ts in movement_rows}

    items = [
        InventoryItemRead(
            id=p.id,
            name=p.name,
            sku=p.sku,
            category_id=p.category_id,
            category_name=p.category.name if p.category else None,
            unit=p.unit,
            purchase_price=p.purchase_price,
            stock_quantity=p.stock_quantity,
            min_stock_threshold=p.min_stock_threshold,
            stock_value=(p.stock_quantity * p.purchase_price).quantize(Decimal("0.01")),
            stock_status=compute_stock_status(p.stock_quantity, p.min_stock_threshold),
            is_archived=p.is_archived,
            last_movement_at=last_movements.get(p.id),
            updated_at=p.updated_at,
        )
        for p in rows
    ]

    return InventoryOverviewResponse(
        summary=_get_inventory_summary(db),
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        stock_filters_applied=stock_status,
    )
