from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.schemas.product import ProductStockFilter, ProductStockStatus, SortOrder

InventorySortBy = Literal[
    "name",
    "sku",
    "stock_quantity",
    "min_stock_threshold",
    "stock_value",
    "updated_at",
]


class InventorySummary(BaseModel):
    total_products: int
    total_stock_quantity: Decimal
    total_inventory_value: Decimal
    healthy_count: int
    low_stock_count: int
    out_of_stock_count: int
    archived_count: int
    valuation_method: str = "cost_basis"


class InventoryItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    sku: str
    category_id: int | None
    category_name: str | None = None
    unit: str
    purchase_price: Decimal
    stock_quantity: Decimal
    min_stock_threshold: Decimal
    stock_value: Decimal
    stock_status: ProductStockStatus
    is_archived: bool
    last_movement_at: datetime | None = None
    updated_at: datetime


class InventoryOverviewResponse(BaseModel):
    summary: InventorySummary
    items: list[InventoryItemRead]
    total: int
    page: int
    page_size: int
    total_pages: int
    stock_filters_applied: ProductStockFilter
