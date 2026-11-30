from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

InventoryReportSortBy = Literal["stock_value", "quantity", "name", "category"]
InventoryStockStatusFilter = Literal["all", "healthy", "low_stock", "out_of_stock"]
MovementGroupBy = Literal["day", "week", "month"]
SortOrder = Literal["asc", "desc"]


class InventoryReportSummary(BaseModel):
    total_active_products: int
    archived_products_count: int
    total_stock_quantity: Decimal
    total_inventory_cost_value: Decimal
    total_inventory_selling_value: Decimal
    potential_gross_margin: Decimal
    healthy_count: int
    low_stock_count: int
    out_of_stock_count: int
    valuation_methodology: str


class StockValuationRow(BaseModel):
    product_id: int
    product_name: str
    sku: str
    category_id: int | None
    category_name: str
    unit: str
    is_archived: bool
    stock_quantity: Decimal
    min_stock_threshold: Decimal
    stock_status: Literal["healthy", "low_stock", "out_of_stock"]
    purchase_price: Decimal
    selling_price: Decimal
    cost_value: Decimal
    potential_selling_value: Decimal
    potential_margin_value: Decimal


class CategoryValuationRow(BaseModel):
    category_id: int | None
    category_name: str
    product_count: int
    total_quantity: Decimal
    cost_value: Decimal
    potential_selling_value: Decimal


class StockMovementSummary(BaseModel):
    total_movements: int
    total_increase_quantity: Decimal
    total_decrease_quantity: Decimal
    net_quantity_change: Decimal
    purchase_receipt_quantity: Decimal
    sale_quantity: Decimal
    sales_return_quantity: Decimal
    adjustment_increase_quantity: Decimal
    adjustment_decrease_quantity: Decimal


class MovementTypeBreakdownRow(BaseModel):
    movement_type: str
    movement_count: int
    total_quantity_in: Decimal
    total_quantity_out: Decimal
    net_quantity: Decimal


class MovementTrendPoint(BaseModel):
    period_label: str
    quantity_in: Decimal
    quantity_out: Decimal
    net_change: Decimal
    movement_count: int


class ProductMovementRow(BaseModel):
    product_id: int
    product_name: str
    sku: str
    unit: str
    is_archived: bool
    category_name: str
    current_stock: Decimal
    total_in: Decimal
    total_out: Decimal
    net_change: Decimal
    movement_count: int
    last_movement_at: datetime | None


class InventoryPerformanceProductRow(BaseModel):
    product_id: int
    product_name: str
    sku: str
    unit: str
    category_name: str
    stock_quantity: Decimal
    min_stock_threshold: Decimal
    stock_status: Literal["healthy", "low_stock", "out_of_stock"]
    movement_count: int
    total_moved_quantity: Decimal
    outflow_quantity: Decimal
    last_movement_at: datetime | None


class InventoryReportResponse(BaseModel):
    summary: InventoryReportSummary
    valuation_items: list[StockValuationRow]
    valuation_total: int
    valuation_page: int
    valuation_page_size: int
    valuation_total_pages: int
    category_valuation: list[CategoryValuationRow]
    movement_summary: StockMovementSummary
    movement_by_type: list[MovementTypeBreakdownRow]
    movement_trend: list[MovementTrendPoint]
    movement_by_product: list[ProductMovementRow]
    low_stock_products: list[InventoryPerformanceProductRow]
    out_of_stock_products: list[InventoryPerformanceProductRow]
    fast_moving_products: list[InventoryPerformanceProductRow]
    slow_moving_products: list[InventoryPerformanceProductRow]
    no_movement_products: list[InventoryPerformanceProductRow]
