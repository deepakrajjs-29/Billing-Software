from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

SalesReportGroupBy = Literal["day", "week", "month"]
SalesReportSortBy = Literal["net_sales", "quantity_sold", "gross_sales"]
SortOrder = Literal["asc", "desc"]


class SalesReportSummary(BaseModel):
    gross_sales: Decimal
    total_discounts: Decimal
    total_tax: Decimal
    total_returns: Decimal
    net_sales: Decimal
    total_invoices: int
    average_invoice_value: Decimal
    total_quantity_sold: Decimal
    total_quantity_returned: Decimal


class SalesTrendPoint(BaseModel):
    period_label: str
    gross_sales: Decimal
    returns_amount: Decimal
    net_sales: Decimal
    invoice_count: int


class ProductSalesRow(BaseModel):
    product_id: int
    product_name: str
    product_sku: str
    unit: str
    quantity_sold: Decimal
    gross_sales: Decimal
    quantity_returned: Decimal
    return_amount: Decimal
    net_sales: Decimal


class CustomerSalesRow(BaseModel):
    customer_id: int | None
    customer_name: str
    invoice_count: int
    gross_sales: Decimal
    return_amount: Decimal
    net_sales: Decimal
    average_invoice_value: Decimal


class PaymentMethodBreakdownRow(BaseModel):
    payment_method: str
    payment_count: int
    total_amount: Decimal
    verified_count: int
    unverified_count: int


class SalesReportResponse(BaseModel):
    summary: SalesReportSummary
    trend: list[SalesTrendPoint]
    by_product: list[ProductSalesRow]
    by_customer: list[CustomerSalesRow]
    by_payment_method: list[PaymentMethodBreakdownRow]
