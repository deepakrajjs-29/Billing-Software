from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

RefundMethod = Literal["cash", "upi", "card", "other"]
RefundStatus = Literal["recorded", "partial", "pending"]
RefundStatusFilter = Literal["all", "recorded", "partial", "pending"]
RefundMethodFilter = Literal["all", "cash", "upi", "card", "other"]
SalesReturnSortBy = Literal["created_at", "return_number", "total_return_amount"]
SortOrder = Literal["asc", "desc"]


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


class SalesReturnItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    invoice_item_id: int = Field(ge=1)
    quantity: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    restockable: bool = True


class SalesReturnCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    invoice_id: int = Field(ge=1)
    items: list[SalesReturnItemInput] = Field(min_length=1)
    reason: str = Field(min_length=2, max_length=255)
    notes: str | None = Field(default=None, max_length=2000)
    refund_method: RefundMethod = "cash"
    refund_amount: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    refund_reference: str | None = Field(default=None, max_length=100)
    created_by: str | None = Field(default=None, max_length=100)
    idempotency_key: str | None = Field(default=None, max_length=64)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        cleaned = _clean_required(v, "Return reason")
        if len(cleaned) < 2:
            raise ValueError("Return reason must be at least 2 characters.")
        return cleaned

    @field_validator("notes", "refund_reference", "created_by", "idempotency_key")
    @classmethod
    def clean_optional_fields(cls, v: str | None) -> str | None:
        return _clean_optional(v)


class SalesReturnItemRead(BaseModel):
    id: int
    invoice_item_id: int
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    quantity_returned: Decimal
    unit_price: Decimal
    line_discount_adjustment: Decimal
    line_refund_subtotal: Decimal
    restockable: bool


class RefundRecordRead(BaseModel):
    id: int
    refund_method: str
    amount: Decimal
    reference: str | None
    notes: str | None
    is_verified: bool
    created_at: datetime


class SalesReturnRead(BaseModel):
    id: int
    return_number: str
    invoice_id: int
    invoice_number: str
    customer_id: int | None
    customer_name: str
    status: str
    reason: str
    notes: str | None
    return_subtotal: Decimal
    order_discount_adjustment: Decimal
    tax_adjustment: Decimal
    total_return_amount: Decimal
    refunded_amount: Decimal
    refund_status: RefundStatus
    refund_methods: list[str]
    created_by: str | None
    created_at: datetime
    items: list[SalesReturnItemRead]
    refunds: list[RefundRecordRead]


class SalesReturnSummary(BaseModel):
    total_returns: int
    total_return_amount: Decimal
    total_refunded_amount: Decimal


class SalesReturnListResponse(BaseModel):
    items: list[SalesReturnRead]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: SalesReturnSummary


class EligibleReturnItemRead(BaseModel):
    invoice_item_id: int
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    sold_quantity: Decimal
    already_returned_quantity: Decimal
    remaining_returnable_quantity: Decimal
    unit_price: Decimal
    line_discount_amount: Decimal
    line_total: Decimal


class EligibleInvoiceForReturnRead(BaseModel):
    invoice_id: int
    invoice_number: str
    customer_id: int | None
    customer_name: str
    subtotal_amount: Decimal
    discount_amount: Decimal
    tax_rate: Decimal
    tax_amount: Decimal
    total_amount: Decimal
    paid_amount: Decimal
    prior_returned_total: Decimal
    remaining_refundable_amount: Decimal
    created_at: datetime
    items: list[EligibleReturnItemRead]
