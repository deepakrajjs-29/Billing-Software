from datetime import datetime
from decimal import Decimal
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

CustomerStatusFilter = Literal["active", "archived", "all"]
CustomerSortBy = Literal["name", "created_at", "updated_at"]
SortOrder = Literal["asc", "desc"]

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_PHONE_RE = re.compile(r"^[0-9+\-\s().]{5,40}$")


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


def _validate_email(value: str | None) -> str | None:
    cleaned = _clean_optional(value)
    if cleaned is not None and not _EMAIL_RE.match(cleaned):
        raise ValueError("Please enter a valid email address.")
    return cleaned


def _validate_phone(value: str | None) -> str | None:
    cleaned = _clean_optional(value)
    if cleaned is not None:
        if not _PHONE_RE.match(cleaned) or sum(ch.isdigit() for ch in cleaned) < 5:
            raise ValueError("Please enter a valid phone number (at least 5 digits).")
    return cleaned


class CustomerCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=150)
    address: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _clean_required(v, "Customer name")

    @field_validator("address", "notes")
    @classmethod
    def clean_optional_text(cls, v: str | None) -> str | None:
        return _clean_optional(v)

    @field_validator("email")
    @classmethod
    def validate_email_field(cls, v: str | None) -> str | None:
        return _validate_email(v)

    @field_validator("phone")
    @classmethod
    def validate_phone_field(cls, v: str | None) -> str | None:
        return _validate_phone(v)


class CustomerUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=150)
    address: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        return _clean_required(v, "Customer name") if v is not None else None

    @field_validator("address", "notes")
    @classmethod
    def clean_optional_text(cls, v: str | None) -> str | None:
        return _clean_optional(v)

    @field_validator("email")
    @classmethod
    def validate_email_field(cls, v: str | None) -> str | None:
        return _validate_email(v)

    @field_validator("phone")
    @classmethod
    def validate_phone_field(cls, v: str | None) -> str | None:
        return _validate_phone(v)


class CustomerDuplicateMatch(BaseModel):
    id: int
    name: str
    phone: str | None
    email: str | None
    is_archived: bool
    matched_fields: list[str]


class CustomerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: str | None
    email: str | None
    address: str | None
    notes: str | None
    is_archived: bool
    archived_at: datetime | None
    total_invoices: int | None = None
    total_spent: Decimal | None = None
    last_invoice_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    duplicate_warnings: list[CustomerDuplicateMatch] = []


class CustomerSummary(BaseModel):
    total_all: int
    active_count: int
    archived_count: int


class CustomerListResponse(BaseModel):
    items: list[CustomerRead]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: CustomerSummary
