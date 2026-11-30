from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

ProductStockStatus = Literal["healthy", "low_stock", "out_of_stock"]
ProductStatusFilter = Literal["active", "archived", "all"]
ProductStockFilter = Literal["all", "healthy", "low_stock", "out_of_stock"]
ProductSortBy = Literal[
    "name",
    "sku",
    "purchase_price",
    "selling_price",
    "stock_quantity",
    "created_at",
    "updated_at",
]
SortOrder = Literal["asc", "desc"]


def _strip_required(value: str, field_label: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_label} cannot be blank.")
    return cleaned


def _strip_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class CategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=80)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_required(v, "Category name")


class CategoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    created_at: datetime


class ProductCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=150)
    sku: str = Field(min_length=1, max_length=64)
    category_id: int | None = Field(default=None, ge=1)
    unit: str = Field(min_length=1, max_length=32)
    description: str | None = Field(default=None, max_length=2000)
    image_url: str | None = Field(default=None, max_length=500)
    purchase_price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    selling_price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    min_stock_threshold: Decimal = Field(
        default=Decimal("0"), ge=0, max_digits=12, decimal_places=3
    )

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_required(v, "Product name")

    @field_validator("sku")
    @classmethod
    def validate_sku(cls, v: str) -> str:
        return _strip_required(v, "SKU")

    @field_validator("unit")
    @classmethod
    def validate_unit(cls, v: str) -> str:
        return _strip_required(v, "Unit")

    @field_validator("description", "image_url")
    @classmethod
    def clean_optional_text(cls, v: str | None) -> str | None:
        return _strip_optional(v)


class ProductUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=150)
    sku: str | None = Field(default=None, min_length=1, max_length=64)
    category_id: int | None = Field(default=None, ge=1)
    unit: str | None = Field(default=None, min_length=1, max_length=32)
    description: str | None = Field(default=None, max_length=2000)
    image_url: str | None = Field(default=None, max_length=500)
    purchase_price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    selling_price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    min_stock_threshold: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=3
    )

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        return _strip_required(v, "Product name") if v is not None else None

    @field_validator("sku")
    @classmethod
    def validate_sku(cls, v: str | None) -> str | None:
        return _strip_required(v, "SKU") if v is not None else None

    @field_validator("unit")
    @classmethod
    def validate_unit(cls, v: str | None) -> str | None:
        return _strip_required(v, "Unit") if v is not None else None

    @field_validator("description", "image_url")
    @classmethod
    def clean_optional_text(cls, v: str | None) -> str | None:
        return _strip_optional(v)


class ProductRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    sku: str
    category_id: int | None
    category_name: str | None = None
    unit: str
    description: str | None
    image_url: str | None
    purchase_price: Decimal
    selling_price: Decimal
    stock_quantity: Decimal
    min_stock_threshold: Decimal
    stock_status: ProductStockStatus
    is_archived: bool
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ProductSummary(BaseModel):
    total_all: int
    active_count: int
    low_stock_count: int
    out_of_stock_count: int
    archived_count: int


class ProductListResponse(BaseModel):
    items: list[ProductRead]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: ProductSummary


class ProductPurchaseLinkRead(BaseModel):
    purchase_id: int
    purchase_number: str
    supplier_name: str
    purchase_date: str
    status: str
    ordered_quantity: Decimal
    received_quantity: Decimal
    unit_cost: Decimal
    line_total: Decimal


class ProductInvoiceLinkRead(BaseModel):
    invoice_id: int
    invoice_number: str
    customer_name: str
    created_at: datetime
    payment_status: str
    quantity: Decimal
    unit_price: Decimal
    line_total: Decimal


class ProductTransactionsResponse(BaseModel):
    product_id: int
    purchases: list[ProductPurchaseLinkRead]
    invoices: list[ProductInvoiceLinkRead]
