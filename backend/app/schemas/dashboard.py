from typing import Literal

from pydantic import BaseModel

DashboardPeriod = Literal["7d", "30d", "90d"]


class WorkspaceSummary(BaseModel):
    business_name: str | None = None
    employee_name: str | None = None
    currency_code: str = "INR"


class DashboardMetric(BaseModel):
    key: str
    label: str
    value: int | float | None = None
    format: Literal["number", "currency"] = "number"
    available: bool = False
    status_note: str | None = None
    source_module: str


class DashboardMetricsGrid(BaseModel):
    total_products: DashboardMetric
    total_stock_value: DashboardMetric
    todays_sales: DashboardMetric
    todays_invoices: DashboardMetric
    low_stock_products: DashboardMetric
    out_of_stock_products: DashboardMetric


class SalesTrendPoint(BaseModel):
    date: str
    total_sales: float
    invoice_count: int


class SalesOverview(BaseModel):
    available: bool = False
    period: DashboardPeriod
    currency_code: str = "INR"
    points: list[SalesTrendPoint] = []
    status_note: str | None = None


class RecentSaleItem(BaseModel):
    invoice_number: str
    customer_name: str | None = None
    total_amount: float
    status: str
    created_at: str


class RecentSalesSection(BaseModel):
    available: bool = False
    items: list[RecentSaleItem] = []
    status_note: str | None = None


class LowStockAlertItem(BaseModel):
    product_id: int
    name: str
    sku: str
    current_stock: float
    min_stock: float


class LowStockAlertsSection(BaseModel):
    available: bool = False
    items: list[LowStockAlertItem] = []
    status_note: str | None = None


class StockOverview(BaseModel):
    available: bool = False
    total_products: int | None = None
    healthy_count: int | None = None
    low_stock_count: int | None = None
    out_of_stock_count: int | None = None
    status_note: str | None = None


class QuickActionItem(BaseModel):
    id: str
    label: str
    description: str
    route: str
    available: bool = False
    planned_phase: str


class DashboardSummaryResponse(BaseModel):
    workspace: WorkspaceSummary
    period: DashboardPeriod
    database_connected: bool
    metrics: DashboardMetricsGrid
    sales_overview: SalesOverview
    recent_sales: RecentSalesSection
    low_stock_alerts: LowStockAlertsSection
    stock_overview: StockOverview
    quick_actions: list[QuickActionItem]
