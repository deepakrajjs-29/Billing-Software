from datetime import datetime
from decimal import Decimal
import re

from pydantic import BaseModel, Field, field_validator


class AppSettingsRead(BaseModel):
    business_name: str
    business_tagline: str | None
    business_address: str | None
    business_phone: str | None
    tax_identifier: str | None
    currency_code: str
    currency_symbol: str
    locale: str
    default_tax_rate: Decimal
    max_line_discount_pct: Decimal
    max_order_discount_pct: Decimal
    invoice_prefix: str
    invoice_footer_note: str | None
    default_operator_name: str | None
    updated_at: datetime
    operator_identity_note: str = (
        "Workspace operator is an unverified display label (no authentication system)."
    )
    currency_note: str = (
        "Currency is fixed to INR (₹, en-IN) in Billingg v1 to guarantee uniform formatting across all modules."
    )


class AppSettingsUpdate(BaseModel):
    business_name: str | None = Field(default=None, min_length=1, max_length=150)
    business_tagline: str | None = Field(default=None, max_length=200)
    business_address: str | None = Field(default=None, max_length=500)
    business_phone: str | None = Field(default=None, max_length=40)
    tax_identifier: str | None = Field(default=None, max_length=64)
    default_tax_rate: Decimal | None = Field(default=None, ge=0, le=100)
    max_line_discount_pct: Decimal | None = Field(default=None, ge=0, le=100)
    max_order_discount_pct: Decimal | None = Field(default=None, ge=0, le=100)
    invoice_prefix: str | None = Field(default=None, min_length=2, max_length=10)
    invoice_footer_note: str | None = Field(default=None, max_length=255)
    default_operator_name: str | None = Field(default=None, max_length=100)

    @field_validator(
        "business_name",
        "business_tagline",
        "business_address",
        "business_phone",
        "tax_identifier",
        "invoice_footer_note",
        "default_operator_name",
        mode="before",
    )
    @classmethod
    def _strip_optional_text(cls, v: object) -> object:
        if isinstance(v, str):
            s = v.strip()
            return s if s else None
        return v

    @field_validator("business_name")
    @classmethod
    def _non_empty_business_name(cls, v: str | None) -> str | None:
        if v is not None and not v.strip():
            raise ValueError("Business name cannot be blank.")
        return v

    @field_validator("invoice_prefix")
    @classmethod
    def _validate_invoice_prefix(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip().upper()
        if not re.fullmatch(r"[A-Z0-9]{2,10}", cleaned):
            raise ValueError(
                "Invoice prefix must be 2–10 uppercase alphanumeric characters (A-Z, 0-9)."
            )
        return cleaned
