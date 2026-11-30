from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

AdjustmentType = Literal["increase", "decrease"]


def _clean_required(value: str, label: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{label} cannot be blank.")
    return cleaned


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class StockAdjustmentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: int = Field(ge=1)
    adjustment_type: AdjustmentType
    quantity: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    reason: str = Field(min_length=2, max_length=255)
    notes: str | None = Field(default=None, max_length=2000)
    performed_by: str | None = Field(default=None, max_length=100)
    idempotency_key: str | None = Field(default=None, max_length=64)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        cleaned = _clean_required(v, "Adjustment reason")
        if len(cleaned) < 2:
            raise ValueError("Adjustment reason must be at least 2 characters.")
        return cleaned

    @field_validator("notes", "performed_by", "idempotency_key")
    @classmethod
    def clean_optional_fields(cls, v: str | None) -> str | None:
        return _clean_optional(v)


class StockAdjustmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    movement_type: str
    adjustment_type: AdjustmentType
    quantity_delta: Decimal
    previous_quantity: Decimal
    resulting_quantity: Decimal
    reason: str
    notes: str | None
    performed_by: str | None
    created_at: datetime
