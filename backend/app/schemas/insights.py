from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

InsightsPeriod = Literal["7d", "30d", "90d"]
AlertSeverity = Literal["critical", "warning", "info"]


class PeriodComparisonMetric(BaseModel):
    key: str
    label: str
    format: Literal["currency", "number"]
    current_value: Decimal
    previous_value: Decimal
    delta: Decimal
    change_pct: Decimal | None
    baseline_note: str | None = None


class BusinessAlert(BaseModel):
    key: str
    severity: AlertSeverity
    title: str
    detail: str
    count: int
    action_label: str
    action_path: str


class StagnantStockItem(BaseModel):
    product_id: int
    product_name: str
    sku: str
    unit: str
    stock_quantity: Decimal
    tied_up_cost_value: Decimal
    last_outflow_at: datetime | None


class ProductProfitInsightRow(BaseModel):
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    is_archived: bool
    net_revenue_ex_tax: Decimal
    cogs: Decimal
    gross_profit: Decimal
    margin_pct: Decimal


class ProductReturnInsightRow(BaseModel):
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    quantity_sold: Decimal
    quantity_returned: Decimal
    return_rate_pct: Decimal


class SupplierConcentrationRow(BaseModel):
    supplier_id: int
    supplier_name: str
    is_archived: bool
    received_value: Decimal
    share_pct: Decimal


class CustomerActivityInsight(BaseModel):
    named_customer_revenue: Decimal
    walk_in_revenue: Decimal
    active_named_customers: int
    repeat_customers_count: int


class BusinessInsightsResponse(BaseModel):
    period: InsightsPeriod
    current_from: date
    current_to: date
    previous_from: date
    previous_to: date
    has_sufficient_data: bool
    comparisons: list[PeriodComparisonMetric]
    alerts: list[BusinessAlert]
    stagnant_products: list[StagnantStockItem]
    top_profitable_products: list[ProductProfitInsightRow]
    low_margin_products: list[ProductProfitInsightRow]
    high_return_products: list[ProductReturnInsightRow]
    supplier_concentration: list[SupplierConcentrationRow]
    customer_activity: CustomerActivityInsight
    fallback_cost_items_count: int
    cost_methodology: str
    methodology_note: str
