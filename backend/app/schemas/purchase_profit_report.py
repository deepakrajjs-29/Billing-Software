from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

PurchaseStatusFilter = Literal[
    "all", "pending", "partially_received", "received", "cancelled"
]
ReportGroupBy = Literal["day", "week", "month"]
ProfitSortBy = Literal[
    "gross_profit",
    "net_revenue",
    "margin_pct",
    "cogs",
    "quantity_sold",
    "product_name",
]
SortOrder = Literal["asc", "desc"]


class PurchaseSummary(BaseModel):
    total_purchases: int
    pending_count: int
    partially_received_count: int
    received_count: int
    cancelled_count: int
    total_ordered_amount: Decimal
    total_received_value: Decimal
    pending_unreceived_value: Decimal
    cancelled_amount: Decimal


class PurchaseTrendPoint(BaseModel):
    period_label: str
    ordered_amount: Decimal
    received_value: Decimal
    purchase_count: int


class SupplierSpendRow(BaseModel):
    supplier_id: int
    supplier_name: str
    is_archived: bool
    purchase_count: int
    ordered_amount: Decimal
    received_value: Decimal
    pending_count: int
    partially_received_count: int
    received_count: int
    cancelled_count: int


class PurchaseStatusBreakdownRow(BaseModel):
    status: str
    purchase_count: int
    ordered_amount: Decimal
    received_value: Decimal


class ProfitSummary(BaseModel):
    gross_sales_incl_tax: Decimal
    total_discounts: Decimal
    total_tax: Decimal
    sales_returns_amount: Decimal
    net_sales_incl_tax: Decimal
    net_revenue_ex_tax: Decimal
    gross_cogs: Decimal
    returned_restockable_cogs: Decimal
    net_cogs: Decimal
    gross_profit: Decimal
    gross_profit_margin_pct: Decimal
    fallback_cost_items_count: int
    cost_methodology: str
    methodology_note: str


class ProfitTrendPoint(BaseModel):
    period_label: str
    net_revenue_ex_tax: Decimal
    cogs: Decimal
    gross_profit: Decimal
    margin_pct: Decimal


class ProductProfitabilityRow(BaseModel):
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    is_archived: bool
    quantity_sold: Decimal
    quantity_returned: Decimal
    net_quantity: Decimal
    net_revenue_ex_tax: Decimal
    cogs: Decimal
    gross_profit: Decimal
    margin_pct: Decimal


class PurchaseProfitReportResponse(BaseModel):
    purchase_summary: PurchaseSummary
    purchase_trend: list[PurchaseTrendPoint]
    supplier_breakdown: list[SupplierSpendRow]
    status_breakdown: list[PurchaseStatusBreakdownRow]
    profit_summary: ProfitSummary
    profit_trend: list[ProfitTrendPoint]
    product_profitability: list[ProductProfitabilityRow]
    product_profit_total: int
    product_profit_page: int
    product_profit_page_size: int
    product_profit_total_pages: int
