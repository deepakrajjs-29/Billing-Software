from datetime import datetime, timedelta, timezone
from decimal import Decimal
import logging
from sqlalchemy import asc, desc, func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.invoice import Invoice
from app.models.product import Product
from app.models.app_settings import AppSettings
from app.schemas.dashboard import (
    DashboardMetric,
    DashboardMetricsGrid,
    DashboardPeriod,
    DashboardSummaryResponse,
    LowStockAlertItem,
    LowStockAlertsSection,
    QuickActionItem,
    RecentSaleItem,
    RecentSalesSection,
    SalesOverview,
    SalesTrendPoint,
    StockOverview,
    WorkspaceSummary,
)

logger = logging.getLogger(__name__)


def _table_exists(db: Session, table_name: str) -> bool:
    """Check whether a table exists in the current PostgreSQL public schema."""
    result = db.execute(
        text("SELECT to_regclass(:qualified_name)"),
        {"qualified_name": f"public.{table_name}"},
    ).scalar()
    return result is not None


def _unavailable_metric(
    *,
    key: str,
    label: str,
    fmt: str,
    source_module: str,
    status_note: str,
) -> DashboardMetric:
    return DashboardMetric(
        key=key,
        label=label,
        value=None,
        format="currency" if fmt == "currency" else "number",
        available=False,
        status_note=status_note,
        source_module=source_module,
    )


def _live_metric(
    *,
    key: str,
    label: str,
    value: int | float,
    fmt: str,
    source_module: str,
) -> DashboardMetric:
    return DashboardMetric(
        key=key,
        label=label,
        value=value,
        format="currency" if fmt == "currency" else "number",
        available=True,
        status_note=None,
        source_module=source_module,
    )


def get_dashboard_summary(
    db: Session | None,
    period: DashboardPeriod = "7d",
) -> DashboardSummaryResponse:
    """
    Build the dashboard summary from persisted database records.

    Product/Inventory metrics are queried from PostgreSQL once the products
    table exists. Sales/Invoice metrics remain honestly marked unavailable
    until Phases 11-12 are implemented.
    """
    db_connected = False
    has_products_table = False
    has_stock_movements_table = False
    has_purchases_table = False
    has_invoices_table = False

    if db is not None:
        try:
            db.execute(text("SELECT 1"))
            db_connected = True
            has_products_table = _table_exists(db, "products")
            has_stock_movements_table = _table_exists(db, "stock_movements")
            has_purchases_table = _table_exists(db, "purchases")
            has_invoices_table = _table_exists(db, "invoices")
        except SQLAlchemyError as exc:
            logger.warning("Dashboard DB inspection failed: %s", exc)
            db_connected = False

    products_note = (
        "Product & Inventory modules are not yet implemented (Phase 4–5)."
        if not has_products_table
        else None
    )
    sales_note = (
        "Billing / POS & Invoice modules are not yet implemented (Phase 11–12)."
        if not has_invoices_table
        else None
    )

    if db is not None and db_connected and has_products_table:
        active_filter = Product.is_archived.is_(False)

        total_products = db.scalar(select(func.count(Product.id)).where(active_filter)) or 0
        raw_stock_value = db.scalar(
            select(func.coalesce(func.sum(Product.stock_quantity * Product.purchase_price), 0))
            .where(active_filter)
        )
        total_stock_value = float(Decimal(str(raw_stock_value)).quantize(Decimal("0.01")))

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

        low_stock_rows = list(
            db.scalars(
                select(Product)
                .where(
                    active_filter,
                    Product.stock_quantity > 0,
                    Product.stock_quantity <= Product.min_stock_threshold,
                )
                .order_by(asc(Product.stock_quantity), asc(Product.name))
                .limit(5)
            ).all()
        )

        total_products_metric = _live_metric(
            key="total_products",
            label="Total Products",
            value=total_products,
            fmt="number",
            source_module="Products",
        )
        total_stock_value_metric = _live_metric(
            key="total_stock_value",
            label="Total Stock Value",
            value=total_stock_value,
            fmt="currency",
            source_module="Products",
        )
        low_stock_metric = _live_metric(
            key="low_stock_products",
            label="Low Stock Products",
            value=low_stock_count,
            fmt="number",
            source_module="Products",
        )
        out_of_stock_metric = _live_metric(
            key="out_of_stock_products",
            label="Out of Stock Products",
            value=out_of_stock_count,
            fmt="number",
            source_module="Products",
        )
        stock_overview = StockOverview(
            available=True,
            total_products=total_products,
            healthy_count=healthy_count,
            low_stock_count=low_stock_count,
            out_of_stock_count=out_of_stock_count,
            status_note=None,
        )
        low_stock_alerts = LowStockAlertsSection(
            available=True,
            items=[
                LowStockAlertItem(
                    product_id=item.id,
                    name=item.name,
                    sku=item.sku,
                    current_stock=float(item.stock_quantity),
                    min_stock=float(item.min_stock_threshold),
                )
                for item in low_stock_rows
            ],
            status_note=None,
        )
    else:
        total_products_metric = _unavailable_metric(
            key="total_products",
            label="Total Products",
            fmt="number",
            source_module="Products",
            status_note=products_note or "Unavailable",
        )
        total_stock_value_metric = _unavailable_metric(
            key="total_stock_value",
            label="Total Stock Value",
            fmt="currency",
            source_module="Inventory",
            status_note=products_note or "Unavailable",
        )
        low_stock_metric = _unavailable_metric(
            key="low_stock_products",
            label="Low Stock Products",
            fmt="number",
            source_module="Inventory",
            status_note=products_note or "Unavailable",
        )
        out_of_stock_metric = _unavailable_metric(
            key="out_of_stock_products",
            label="Out of Stock Products",
            fmt="number",
            source_module="Inventory",
            status_note=products_note or "Unavailable",
        )
        stock_overview = StockOverview(
            available=False,
            status_note=products_note,
        )
        low_stock_alerts = LowStockAlertsSection(
            available=False,
            items=[],
            status_note=products_note,
        )

    if db is not None and db_connected and has_invoices_table:
        completed_filter = Invoice.status == "completed"
        today_start = datetime.now(timezone.utc).replace(
            hour=0, minute=0, second=0, microsecond=0
        )

        raw_today_sales, today_invoices_count = db.execute(
            select(
                func.coalesce(func.sum(Invoice.total_amount), 0),
                func.count(Invoice.id),
            ).where(completed_filter, Invoice.created_at >= today_start)
        ).one()

        todays_sales_metric = _live_metric(
            key="todays_sales",
            label="Today's Sales",
            value=float(Decimal(str(raw_today_sales)).quantize(Decimal("0.01"))),
            fmt="currency",
            source_module="Billing / POS",
        )
        todays_invoices_metric = _live_metric(
            key="todays_invoices",
            label="Today's Invoices",
            value=int(today_invoices_count or 0),
            fmt="number",
            source_module="Billing / POS",
        )

        days = 7 if period == "7d" else 30 if period == "30d" else 90
        period_start = today_start - timedelta(days=days - 1)
        day_col = func.date(Invoice.created_at)
        trend_rows = db.execute(
            select(
                day_col.label("day"),
                func.coalesce(func.sum(Invoice.total_amount), 0).label("total_sales"),
                func.count(Invoice.id).label("invoice_count"),
            )
            .where(completed_filter, Invoice.created_at >= period_start)
            .group_by(day_col)
            .order_by(asc(day_col))
        ).all()

        sales_overview = SalesOverview(
            available=True,
            period=period,
            currency_code="INR",
            points=[
                SalesTrendPoint(
                    date=str(row.day),
                    total_sales=float(Decimal(str(row.total_sales)).quantize(Decimal("0.01"))),
                    invoice_count=int(row.invoice_count),
                )
                for row in trend_rows
            ],
            status_note=None,
        )

        recent_rows = list(
            db.scalars(
                select(Invoice)
                .where(completed_filter)
                .order_by(desc(Invoice.created_at), desc(Invoice.id))
                .limit(5)
            ).all()
        )
        recent_sales = RecentSalesSection(
            available=True,
            items=[
                RecentSaleItem(
                    invoice_number=inv.invoice_number,
                    customer_name=inv.customer_name_snapshot,
                    total_amount=float(inv.total_amount),
                    status=inv.payment_status,
                    created_at=inv.created_at.isoformat(),
                )
                for inv in recent_rows
            ],
            status_note=None,
        )
    else:
        todays_sales_metric = _unavailable_metric(
            key="todays_sales",
            label="Today's Sales",
            fmt="currency",
            source_module="Billing / POS",
            status_note=sales_note or "Unavailable",
        )
        todays_invoices_metric = _unavailable_metric(
            key="todays_invoices",
            label="Today's Invoices",
            fmt="number",
            source_module="Invoices",
            status_note=sales_note or "Unavailable",
        )
        sales_overview = SalesOverview(
            available=False,
            period=period,
            currency_code="INR",
            points=[],
            status_note=sales_note,
        )
        recent_sales = RecentSalesSection(
            available=False,
            items=[],
            status_note=sales_note,
        )

    metrics = DashboardMetricsGrid(
        total_products=total_products_metric,
        total_stock_value=total_stock_value_metric,
        todays_sales=todays_sales_metric,
        todays_invoices=todays_invoices_metric,
        low_stock_products=low_stock_metric,
        out_of_stock_products=out_of_stock_metric,
    )

    quick_actions = [
        QuickActionItem(
            id="new-sale",
            label="New Sale",
            description="Open Billing / POS to create a customer invoice.",
            route="/billing",
            available=has_products_table and has_invoices_table,
            planned_phase="Phase 11",
        ),
        QuickActionItem(
            id="add-product",
            label="Add Product",
            description="Add a new item to your product catalogue.",
            route="/products/new",
            available=has_products_table,
            planned_phase="Phase 4",
        ),
        QuickActionItem(
            id="create-purchase",
            label="Create Purchase",
            description="Record a purchase order from a supplier.",
            route="/purchases/new",
            available=has_products_table and has_purchases_table,
            planned_phase="Phase 9",
        ),
        QuickActionItem(
            id="stock-adjustment",
            label="Stock Adjustment",
            description="Adjust stock quantities with a documented reason.",
            route="/stock-adjustments",
            available=has_products_table and has_stock_movements_table,
            planned_phase="Phase 6",
        ),
    ]

    ws_business_name: str | None = None
    ws_operator_name: str | None = None
    ws_currency_code = "INR"
    if db_connected:
        ws_row = db.scalar(select(AppSettings).where(AppSettings.id == 1))
        if ws_row is not None:
            ws_business_name = ws_row.business_name
            ws_operator_name = ws_row.default_operator_name
            ws_currency_code = ws_row.currency_code

    return DashboardSummaryResponse(
        workspace=WorkspaceSummary(
            business_name=ws_business_name,
            employee_name=ws_operator_name,
            currency_code=ws_currency_code,
        ),
        period=period,
        database_connected=db_connected,
        metrics=metrics,
        sales_overview=sales_overview,
        recent_sales=recent_sales,
        low_stock_alerts=low_stock_alerts,
        stock_overview=stock_overview,
        quick_actions=quick_actions,
    )
