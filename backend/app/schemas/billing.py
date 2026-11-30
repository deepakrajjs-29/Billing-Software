from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PaymentMethod = Literal["cash", "upi", "card", "other"]
PaymentStatus = Literal["paid", "partial", "unpaid"]


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class CheckoutItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: int = Field(ge=1)
    quantity: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    discount_amount: Decimal = Field(
        default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2
    )


class CheckoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    customer_id: int | None = Field(default=None, ge=1)
    items: list[CheckoutItemInput] = Field(min_length=1)
    discount_amount: Decimal = Field(
        default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2
    )
    tax_rate: Decimal = Field(
        default=Decimal("0.00"), ge=0, le=100, max_digits=5, decimal_places=2
    )
    payment_method: PaymentMethod = "cash"
    paid_amount: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    payment_reference: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=2000)
    created_by: str | None = Field(default=None, max_length=100)
    idempotency_key: str | None = Field(default=None, max_length=64)

    @field_validator("payment_reference", "notes", "created_by", "idempotency_key")
    @classmethod
    def clean_optional_fields(cls, v: str | None) -> str | None:
        return _clean_optional(v)


class InvoiceItemRead(BaseModel):
    id: int
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    unit_price: Decimal
    quantity: Decimal
    discount_amount: Decimal
    line_total: Decimal


class PaymentRead(BaseModel):
    id: int
    payment_method: str
    amount: Decimal
    tendered_amount: Decimal | None
    reference: str | None
    is_verified: bool
    created_at: datetime


class InvoiceCheckoutRead(BaseModel):
    id: int
    invoice_number: str
    customer_id: int | None
    customer_name: str
    customer_phone: str | None
    status: str
    payment_status: PaymentStatus
    subtotal_amount: Decimal
    discount_amount: Decimal
    tax_rate: Decimal
    tax_amount: Decimal
    total_amount: Decimal
    paid_amount: Decimal
    balance_due: Decimal
    change_amount: Decimal
    notes: str | None
    created_by: str | None
    created_at: datetime
    items: list[InvoiceItemRead]
    payments: list[PaymentRead]
