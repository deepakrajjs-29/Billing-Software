from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PurchaseStatus = Literal["pending", "partially_received", "received", "cancelled"]
PurchaseStatusFilter = Literal["all", "pending", "partially_received", "received", "cancelled"]
PurchaseSortBy = Literal["purchase_date", "created_at", "total_amount", "purchase_number"]
SortOrder = Literal["asc", "desc"]


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class PurchaseItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: int = Field(ge=1)
    ordered_quantity: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    unit_cost: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class PurchaseCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    supplier_id: int = Field(ge=1)
    purchase_date: date
    expected_date: date | None = None
    supplier_reference: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=2000)
    created_by: str | None = Field(default=None, max_length=100)
    items: list[PurchaseItemInput] = Field(min_length=1)

    @field_validator("supplier_reference", "notes", "created_by")
    @classmethod
    def clean_optional_fields(cls, v: str | None) -> str | None:
        return _clean_optional(v)


class PurchaseUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    supplier_id: int | None = Field(default=None, ge=1)
    purchase_date: date | None = None
    expected_date: date | None = None
    supplier_reference: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=2000)
    items: list[PurchaseItemInput] | None = Field(default=None, min_length=1)

    @field_validator("supplier_reference", "notes")
    @classmethod
    def clean_optional_fields(cls, v: str | None) -> str | None:
        return _clean_optional(v)


class ReceiveLineInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    purchase_item_id: int = Field(ge=1)
    quantity: Decimal = Field(gt=0, max_digits=12, decimal_places=3)


class PurchaseReceiveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[ReceiveLineInput] | None = None
    received_by: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=2000)
    idempotency_key: str | None = Field(default=None, max_length=64)

    @field_validator("received_by", "notes", "idempotency_key")
    @classmethod
    def clean_optional_fields(cls, v: str | None) -> str | None:
        return _clean_optional(v)


class PurchaseItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    ordered_quantity: Decimal
    received_quantity: Decimal
    remaining_quantity: Decimal
    unit_cost: Decimal
    line_total: Decimal


class PurchaseReceiptItemRead(BaseModel):
    id: int
    purchase_item_id: int
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    quantity_received: Decimal
    unit_cost: Decimal


class PurchaseReceiptRead(BaseModel):
    id: int
    received_by: str | None
    notes: str | None
    created_at: datetime
    items: list[PurchaseReceiptItemRead]


class PurchaseListItemRead(BaseModel):
    id: int
    purchase_number: str
    supplier_id: int
    supplier_name: str
    supplier_reference: str | None
    purchase_date: date
    expected_date: date | None
    status: PurchaseStatus
    distinct_items: int
    total_quantity: Decimal
    total_amount: Decimal
    created_by: str | None
    received_at: datetime | None
    created_at: datetime


class PurchaseDetailRead(PurchaseListItemRead):
    notes: str | None
    cancelled_at: datetime | None
    updated_at: datetime
    items: list[PurchaseItemRead]
    receipts: list[PurchaseReceiptRead]


class PurchaseSummary(BaseModel):
    total_purchases: int
    total_amount: Decimal
    pending_count: int
    partially_received_count: int
    received_count: int


class PurchaseListResponse(BaseModel):
    items: list[PurchaseListItemRead]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: PurchaseSummary
