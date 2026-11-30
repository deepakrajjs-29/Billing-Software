from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.customer import Customer
from app.models.invoice import Invoice, InvoiceItem
from app.models.product import Product


class SalesReturn(Base):
    """Completed sales return header referencing an original invoice."""

    __tablename__ = "sales_returns"
    __table_args__ = (
        CheckConstraint("return_subtotal >= 0", name="ck_sales_returns_subtotal_non_negative"),
        CheckConstraint(
            "order_discount_adjustment >= 0",
            name="ck_sales_returns_discount_adj_non_negative",
        ),
        CheckConstraint("tax_adjustment >= 0", name="ck_sales_returns_tax_adj_non_negative"),
        CheckConstraint(
            "total_return_amount >= 0", name="ck_sales_returns_total_non_negative"
        ),
        CheckConstraint("refunded_amount >= 0", name="ck_sales_returns_refunded_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    return_number: Mapped[str] = mapped_column(
        String(40), nullable=False, unique=True, index=True
    )
    invoice_id: Mapped[int] = mapped_column(
        ForeignKey("invoices.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    invoice_number_snapshot: Mapped[str] = mapped_column(String(40), nullable=False)
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    customer_name_snapshot: Mapped[str] = mapped_column(String(150), nullable=False)

    status: Mapped[str] = mapped_column(
        String(30), nullable=False, server_default="completed", index=True
    )
    reason: Mapped[str] = mapped_column(String(255), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    return_subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    order_discount_adjustment: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, server_default="0.00"
    )
    tax_adjustment: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, server_default="0.00"
    )
    total_return_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    refunded_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, server_default="0.00"
    )
    refund_status: Mapped[str] = mapped_column(
        String(30), nullable=False, server_default="recorded", index=True
    )

    created_by: Mapped[str | None] = mapped_column(String(100), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(
        String(64), nullable=True, unique=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )

    invoice: Mapped[Invoice] = relationship()
    customer: Mapped[Customer | None] = relationship()
    items: Mapped[list["SalesReturnItem"]] = relationship(
        back_populates="sales_return", cascade="all, delete-orphan", order_by="SalesReturnItem.id"
    )
    refunds: Mapped[list["RefundRecord"]] = relationship(
        back_populates="sales_return", cascade="all, delete-orphan", order_by="RefundRecord.id"
    )


class SalesReturnItem(Base):
    """Returned line item referencing an original invoice item."""

    __tablename__ = "sales_return_items"
    __table_args__ = (
        CheckConstraint("quantity_returned > 0", name="ck_sales_return_items_qty_positive"),
        CheckConstraint("unit_price >= 0", name="ck_sales_return_items_unit_price_non_negative"),
        CheckConstraint(
            "line_discount_adjustment >= 0",
            name="ck_sales_return_items_discount_non_negative",
        ),
        CheckConstraint(
            "line_refund_subtotal >= 0",
            name="ck_sales_return_items_subtotal_non_negative",
        ),
        UniqueConstraint(
            "sales_return_id",
            "invoice_item_id",
            name="uq_sales_return_items_return_inv_item",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    sales_return_id: Mapped[int] = mapped_column(
        ForeignKey("sales_returns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    invoice_item_id: Mapped[int] = mapped_column(
        ForeignKey("invoice_items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_name_snapshot: Mapped[str] = mapped_column(String(150), nullable=False)
    product_sku_snapshot: Mapped[str] = mapped_column(String(64), nullable=False)
    unit_snapshot: Mapped[str] = mapped_column(String(32), nullable=False)

    quantity_returned: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    line_discount_adjustment: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, server_default="0.00"
    )
    line_refund_subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    restockable: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")

    sales_return: Mapped[SalesReturn] = relationship(back_populates="items")
    invoice_item: Mapped[InvoiceItem] = relationship()
    product: Mapped[Product] = relationship()


class RefundRecord(Base):
    """Refund disbursement record attached to a sales return."""

    __tablename__ = "refund_records"
    __table_args__ = (
        CheckConstraint("amount >= 0", name="ck_refund_records_amount_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    sales_return_id: Mapped[int] = mapped_column(
        ForeignKey("sales_returns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    refund_method: Mapped[str] = mapped_column(String(30), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    sales_return: Mapped[SalesReturn] = relationship(back_populates="refunds")
