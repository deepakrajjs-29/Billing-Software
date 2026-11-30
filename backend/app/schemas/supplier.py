from datetime import datetime
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

SupplierStatusFilter = Literal["active", "archived", "all"]
SupplierSortBy = Literal["name", "created_at", "updated_at"]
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


class SupplierCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=150)
    contact_person: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=150)
    address: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _clean_required(v, "Supplier name")

    @field_validator("contact_person", "address", "notes")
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


class SupplierUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=150)
    contact_person: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=150)
    address: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        return _clean_required(v, "Supplier name") if v is not None else None

    @field_validator("contact_person", "address", "notes")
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


class SupplierDuplicateMatch(BaseModel):
    id: int
    name: str
    phone: str | None
    email: str | None
    is_archived: bool
    matched_fields: list[str]


class SupplierRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    contact_person: str | None
    phone: str | None
    email: str | None
    address: str | None
    notes: str | None
    is_archived: bool
    archived_at: datetime | None
    total_purchases: int | None = None
    last_purchase_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    duplicate_warnings: list[SupplierDuplicateMatch] = []


class SupplierSummary(BaseModel):
    total_all: int
    active_count: int
    archived_count: int


class SupplierListResponse(BaseModel):
    items: list[SupplierRead]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: SupplierSummary
