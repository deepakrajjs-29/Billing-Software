from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.schemas.product import SortOrder

MovementDirection = Literal["all", "increase", "decrease"]
StockMovementSortBy = Literal[
    "created_at",
    "product_name",
    "quantity_delta",
    "resulting_quantity",
]


class StockMovementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    product_name: str
    product_sku: str
    product_is_archived: bool
    unit: str
    movement_type: str
    direction: Literal["increase", "decrease"]
    quantity_delta: Decimal
    previous_quantity: Decimal
    resulting_quantity: Decimal
    reason: str
    notes: str | None
    reference_type: str | None
    reference_id: str | None
    performed_by: str | None
    created_at: datetime


class StockMovementSummary(BaseModel):
    total_movements: int
    increase_count: int
    decrease_count: int


class StockMovementListResponse(BaseModel):
    items: list[StockMovementRead]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: StockMovementSummary
