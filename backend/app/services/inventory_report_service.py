from datetime import date, datetime, time, timezone
from decimal import Decimal, ROUND_HALF_UP
import math

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, joinedload

from app.models.product import Category, Product
from app.models.stock_movement import StockMovement
from app.schemas.inventory_report import (
    CategoryValuationRow,
    InventoryPerformanceProductRow,
    InventoryReportResponse,
    InventoryReportSortBy,
    InventoryReportSummary,
    InventoryStockStatusFilter,
    MovementGroupBy,
    MovementTrendPoint,
    MovementTypeBreakdownRow,
    ProductMovementRow,
    SortOrder,
    StockMovementSummary,
    StockValuationRow,
)
from app.services.product_service import compute_stock_status


def _money(value: object) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _qty(value: object) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


def _build_movement_filters(
    *,
    date_from: date | None,
    date_to: date | None,
    product_id: int | None,
    category_id: int | None,
    movement_type: str | None,
) -> list:
    filters: list = []
    if date_from is not None:
        filters.append(
            StockMovement.created_at
            >= datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        )
    if date_to is not None:
        filters.append(
            StockMovement.created_at
            <= datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        )
    if product_id is not None:
        filters.append(StockMovement.product_id == product_id)
    if category_id is not None:
        filters.append(
            StockMovement.product_id.in_(
                select(Product.id).where(Product.category_id == category_id)
            )
        )
    if movement_type and movement_type.strip() and movement_type.strip() != "all":
        filters.append(StockMovement.movement_type == movement_type.strip())
    return filters


def get_inventory_report(
    db: Session,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    product_id: int | None = None,
    category_id: int | None = None,
    stock_status: InventoryStockStatusFilter = "all",
    movement_type: str | None = None,
    include_archived: bool = False,
    group_by: MovementGroupBy = "day",
    sort_by: InventoryReportSortBy = "stock_value",
    sort_order: SortOrder = "desc",
    page: int = 1,
    page_size: int = 20,
) -> InventoryReportResponse:
    """Compute inventory summary, valuation, stock movement, and performance reports."""
    # 1. Global active-product summary (unaffected by pagination; reflects real current stock)
    active_filter = Product.is_archived.is_(False)
    total_active_products = (
        db.scalar(select(func.count(Product.id)).where(active_filter)) or 0
    )
    archived_products_count = (
        db.scalar(select(func.count(Product.id)).where(Product.is_archived.is_(True)))
        or 0
    )

    raw_qty, raw_cost_val, raw_sell_val = db.execute(
        select(
            func.coalesce(func.sum(Product.stock_quantity), 0),
            func.coalesce(func.sum(Product.stock_quantity * Product.purchase_price), 0),
            func.coalesce(func.sum(Product.stock_quantity * Product.selling_price), 0),
        ).where(active_filter)
    ).one()

    total_stock_quantity = _qty(raw_qty)
    total_inventory_cost_value = _money(raw_cost_val)
    total_inventory_selling_value = _money(raw_sell_val)
    potential_gross_margin = _money(
        total_inventory_selling_value - total_inventory_cost_value
    )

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
    healthy_count = max(0, total_active_products - low_stock_count - out_of_stock_count)

    summary = InventoryReportSummary(
        total_active_products=total_active_products,
        archived_products_count=archived_products_count,
        total_stock_quantity=total_stock_quantity,
        total_inventory_cost_value=total_inventory_cost_value,
        total_inventory_selling_value=total_inventory_selling_value,
        potential_gross_margin=potential_gross_margin,
        healthy_count=healthy_count,
        low_stock_count=low_stock_count,
        out_of_stock_count=out_of_stock_count,
        valuation_methodology="current_cost_basis",
    )

    # 2. Valuation rows + Category valuation (filtered by category, product, stock_status, include_archived)
    prod_stmt = select(Product).options(joinedload(Product.category)).outerjoin(Category)
    if not include_archived:
        prod_stmt = prod_stmt.where(Product.is_archived.is_(False))
    if product_id is not None:
        prod_stmt = prod_stmt.where(Product.id == product_id)
    if category_id is not None:
        prod_stmt = prod_stmt.where(Product.category_id == category_id)
    if stock_status == "out_of_stock":
        prod_stmt = prod_stmt.where(Product.stock_quantity <= 0)
    elif stock_status == "low_stock":
        prod_stmt = prod_stmt.where(
            Product.stock_quantity > 0,
            Product.stock_quantity <= Product.min_stock_threshold,
        )
    elif stock_status == "healthy":
        prod_stmt = prod_stmt.where(
            Product.stock_quantity > Product.min_stock_threshold
        )

    matched_products = list(db.scalars(prod_stmt).unique().all())

    valuation_rows: list[StockValuationRow] = []
    cat_map: dict[tuple[int | None, str], dict] = {}
    for prod in matched_products:
        cat_name = prod.category.name if prod.category else "Uncategorized"
        qty = _qty(prod.stock_quantity)
        cost_price = _money(prod.purchase_price)
        sell_price = _money(prod.selling_price)
        cost_val = _money(qty * cost_price)
        sell_val = _money(qty * sell_price)
        margin_val = _money(sell_val - cost_val)
        status_str = compute_stock_status(prod.stock_quantity, prod.min_stock_threshold)

        valuation_rows.append(
            StockValuationRow(
                product_id=prod.id,
                product_name=prod.name,
                sku=prod.sku,
                category_id=prod.category_id,
                category_name=cat_name,
                unit=prod.unit,
                is_archived=prod.is_archived,
                stock_quantity=qty,
                min_stock_threshold=_qty(prod.min_stock_threshold),
                stock_status=status_str,
                purchase_price=cost_price,
                selling_price=sell_price,
                cost_value=cost_val,
                potential_selling_value=sell_val,
                potential_margin_value=margin_val,
            )
        )

        cat_key = (prod.category_id, cat_name)
        if cat_key not in cat_map:
            cat_map[cat_key] = {
                "category_id": prod.category_id,
                "category_name": cat_name,
                "product_count": 0,
                "total_quantity": Decimal("0"),
                "cost_value": Decimal("0"),
                "potential_selling_value": Decimal("0"),
            }
        cat_map[cat_key]["product_count"] += 1
        cat_map[cat_key]["total_quantity"] += qty
        cat_map[cat_key]["cost_value"] += cost_val
        cat_map[cat_key]["potential_selling_value"] += sell_val

    reverse = sort_order == "desc"
    if sort_by == "stock_value":
        valuation_rows.sort(
            key=lambda r: (r.cost_value, r.product_name.lower()), reverse=reverse
        )
    elif sort_by == "quantity":
        valuation_rows.sort(
            key=lambda r: (r.stock_quantity, r.product_name.lower()), reverse=reverse
        )
    elif sort_by == "category":
        valuation_rows.sort(
            key=lambda r: (r.category_name.lower(), r.product_name.lower()),
            reverse=reverse,
        )
    else:
        valuation_rows.sort(key=lambda r: r.product_name.lower(), reverse=reverse)

    valuation_total = len(valuation_rows)
    valuation_total_pages = max(1, math.ceil(valuation_total / page_size)) if valuation_total else 1
    safe_page = min(page, valuation_total_pages)
    start_idx = (safe_page - 1) * page_size
    paginated_valuation = valuation_rows[start_idx : start_idx + page_size]

    category_valuation = sorted(
        [
            CategoryValuationRow(
                category_id=entry["category_id"],
                category_name=entry["category_name"],
                product_count=entry["product_count"],
                total_quantity=_qty(entry["total_quantity"]),
                cost_value=_money(entry["cost_value"]),
                potential_selling_value=_money(entry["potential_selling_value"]),
            )
            for entry in cat_map.values()
        ],
        key=lambda c: c.cost_value,
        reverse=True,
    )

    # 3. Stock Movement Report (always uses full StockMovement ledger)
    mov_filters = _build_movement_filters(
        date_from=date_from,
        date_to=date_to,
        product_id=product_id,
        category_id=category_id,
        movement_type=movement_type,
    )

    in_expr = case(
        (StockMovement.quantity_delta > 0, StockMovement.quantity_delta), else_=0
    )
    out_expr = case(
        (StockMovement.quantity_delta < 0, -StockMovement.quantity_delta), else_=0
    )

    type_rows_raw = db.execute(
        select(
            StockMovement.movement_type,
            func.count(StockMovement.id),
            func.coalesce(func.sum(in_expr), 0),
            func.coalesce(func.sum(out_expr), 0),
            func.coalesce(func.sum(StockMovement.quantity_delta), 0),
        )
        .where(*mov_filters)
        .group_by(StockMovement.movement_type)
        .order_by(func.count(StockMovement.id).desc())
    ).all()

    movement_by_type: list[MovementTypeBreakdownRow] = []
    total_movements = 0
    total_in_qty = Decimal("0")
    total_out_qty = Decimal("0")
    net_qty = Decimal("0")
    type_totals: dict[str, Decimal] = {}

    for m_type, m_count, m_in, m_out, m_net in type_rows_raw:
        q_in = _qty(m_in)
        q_out = _qty(m_out)
        q_net = _qty(m_net)
        movement_by_type.append(
            MovementTypeBreakdownRow(
                movement_type=m_type,
                movement_count=int(m_count),
                total_quantity_in=q_in,
                total_quantity_out=q_out,
                net_quantity=q_net,
            )
        )
        total_movements += int(m_count)
        total_in_qty += q_in
        total_out_qty += q_out
        net_qty += q_net
        type_totals[m_type] = q_in + q_out

    movement_summary = StockMovementSummary(
        total_movements=total_movements,
        total_increase_quantity=_qty(total_in_qty),
        total_decrease_quantity=_qty(total_out_qty),
        net_quantity_change=_qty(net_qty),
        purchase_receipt_quantity=_qty(type_totals.get("purchase_receipt", 0)),
        sale_quantity=_qty(type_totals.get("sale", 0)),
        sales_return_quantity=_qty(type_totals.get("sales_return", 0)),
        adjustment_increase_quantity=_qty(type_totals.get("adjustment_increase", 0)),
        adjustment_decrease_quantity=_qty(type_totals.get("adjustment_decrease", 0)),
    )

    # Trend grouped by day / week / month
    trunc_unit = {"day": "day", "week": "week", "month": "month"}[group_by]
    period_col = func.date_trunc(trunc_unit, StockMovement.created_at).label("period")
    trend_rows_raw = db.execute(
        select(
            period_col,
            func.coalesce(func.sum(in_expr), 0),
            func.coalesce(func.sum(out_expr), 0),
            func.coalesce(func.sum(StockMovement.quantity_delta), 0),
            func.count(StockMovement.id),
        )
        .where(*mov_filters)
        .group_by(period_col)
        .order_by(period_col.asc())
    ).all()

    movement_trend = [
        MovementTrendPoint(
            period_label=p.date().isoformat() if hasattr(p, "date") else str(p),
            quantity_in=_qty(q_in),
            quantity_out=_qty(q_out),
            net_change=_qty(q_net),
            movement_count=int(cnt),
        )
        for p, q_in, q_out, q_net, cnt in trend_rows_raw
    ]

    # Product-wise movement breakdown (preserves archived products with movements)
    prod_mov_rows_raw = db.execute(
        select(
            Product.id,
            Product.name,
            Product.sku,
            Product.unit,
            Product.is_archived,
            Product.stock_quantity,
            Category.name,
            func.coalesce(func.sum(in_expr), 0),
            func.coalesce(func.sum(out_expr), 0),
            func.coalesce(func.sum(StockMovement.quantity_delta), 0),
            func.count(StockMovement.id),
            func.max(StockMovement.created_at),
        )
        .join(Product, StockMovement.product_id == Product.id)
        .outerjoin(Category, Product.category_id == Category.id)
        .where(*mov_filters)
        .group_by(
            Product.id,
            Product.name,
            Product.sku,
            Product.unit,
            Product.is_archived,
            Product.stock_quantity,
            Category.name,
        )
        .order_by((func.coalesce(func.sum(in_expr), 0) + func.coalesce(func.sum(out_expr), 0)).desc())
    ).all()

    movement_by_product = [
        ProductMovementRow(
            product_id=pid,
            product_name=pname,
            sku=psku,
            unit=punit,
            is_archived=pis_archived,
            category_name=cname or "Uncategorized",
            current_stock=_qty(pstock),
            total_in=_qty(q_in),
            total_out=_qty(q_out),
            net_change=_qty(q_net),
            movement_count=int(cnt),
            last_movement_at=last_at,
        )
        for (
            pid,
            pname,
            psku,
            punit,
            pis_archived,
            pstock,
            cname,
            q_in,
            q_out,
            q_net,
            cnt,
            last_at,
        ) in prod_mov_rows_raw
    ]

    # 4. Inventory Performance (active products matching product/category filters)
    perf_prod_stmt = (
        select(Product)
        .options(joinedload(Product.category))
        .where(Product.is_archived.is_(False))
    )
    if product_id is not None:
        perf_prod_stmt = perf_prod_stmt.where(Product.id == product_id)
    if category_id is not None:
        perf_prod_stmt = perf_prod_stmt.where(Product.category_id == category_id)
    active_products = list(db.scalars(perf_prod_stmt).unique().all())

    mov_stats_by_pid = {
        row.product_id: row for row in movement_by_product
    }

    perf_rows: list[InventoryPerformanceProductRow] = []
    for prod in active_products:
        m_row = mov_stats_by_pid.get(prod.id)
        t_in = m_row.total_in if m_row else Decimal("0.000")
        t_out = m_row.total_out if m_row else Decimal("0.000")
        m_cnt = m_row.movement_count if m_row else 0
        last_at = m_row.last_movement_at if m_row else None
        status_str = compute_stock_status(prod.stock_quantity, prod.min_stock_threshold)

        perf_rows.append(
            InventoryPerformanceProductRow(
                product_id=prod.id,
                product_name=prod.name,
                sku=prod.sku,
                unit=prod.unit,
                category_name=prod.category.name if prod.category else "Uncategorized",
                stock_quantity=_qty(prod.stock_quantity),
                min_stock_threshold=_qty(prod.min_stock_threshold),
                stock_status=status_str,
                movement_count=m_cnt,
                total_moved_quantity=_qty(t_in + t_out),
                outflow_quantity=_qty(t_out),
                last_movement_at=last_at,
            )
        )

    low_stock_products = sorted(
        [r for r in perf_rows if r.stock_status == "low_stock"],
        key=lambda r: (r.stock_quantity, r.product_name.lower()),
    )
    out_of_stock_products = sorted(
        [r for r in perf_rows if r.stock_status == "out_of_stock"],
        key=lambda r: r.product_name.lower(),
    )
    no_movement_products = sorted(
        [r for r in perf_rows if r.movement_count == 0],
        key=lambda r: r.product_name.lower(),
    )
    moved_products = [r for r in perf_rows if r.movement_count > 0]
    fast_moving_products = sorted(
        moved_products,
        key=lambda r: (r.outflow_quantity, r.total_moved_quantity, r.movement_count),
        reverse=True,
    )[:10]
    slow_moving_products = sorted(
        moved_products,
        key=lambda r: (
            r.outflow_quantity,
            r.total_moved_quantity,
            r.movement_count,
            r.product_name.lower(),
        ),
    )[:10]

    return InventoryReportResponse(
        summary=summary,
        valuation_items=paginated_valuation,
        valuation_total=valuation_total,
        valuation_page=safe_page,
        valuation_page_size=page_size,
        valuation_total_pages=valuation_total_pages,
        category_valuation=category_valuation,
        movement_summary=movement_summary,
        movement_by_type=movement_by_type,
        movement_trend=movement_trend,
        movement_by_product=movement_by_product,
        low_stock_products=low_stock_products,
        out_of_stock_products=out_of_stock_products,
        fast_moving_products=fast_moving_products,
        slow_moving_products=slow_moving_products,
        no_movement_products=no_movement_products,
    )
