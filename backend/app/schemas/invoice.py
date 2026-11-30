from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

from app.schemas.billing import PaymentMethod, PaymentStatus

InvoiceSortBy = Literal["created_at", "invoice_number", "total_amount"]
SortOrder = Literal["asc", "desc"]
PaymentStatusFilter = Literal["all", "paid", "partial", "unpaid"]
PaymentMethodFilter = Literal["all", "cash", "upi", "card", "other"]


class InvoiceListItemRead(BaseModel):
    id: int
    invoice_number: str
    customer_id: int | None
    customer_name: str
    customer_phone: str | None
    status: str
    payment_status: PaymentStatus
    payment_methods: list[PaymentMethod | str]
    subtotal_amount: Decimal
    discount_amount: Decimal
    tax_amount: Decimal
    total_amount: Decimal
    paid_amount: Decimal
    balance_due: Decimal
    created_by: str | None
    created_at: datetime


class InvoiceSummary(BaseModel):
    total_invoices: int
    total_sales: Decimal
    total_paid: Decimal
    total_balance_due: Decimal


class InvoiceListResponse(BaseModel):
    items: list[InvoiceListItemRead]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: InvoiceSummary
