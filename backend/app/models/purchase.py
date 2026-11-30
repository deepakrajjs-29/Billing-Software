from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Date,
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
from app.models.product import Product
from app.models.supplier import Supplier


class Purchase(Base):
    """Purchase order header with historical supplier snapshot."""

    __tablename__ = "purchases"
    __table_args__ = (
        CheckConstraint("subtotal_amount >= 0", name="ck_purchases_subtotal_non_negative"),
        CheckConstraint("total_amount >= 0", name="ck_purchases_total_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    purchase_number: Mapped[str] = mapped_column(
        String(40), nullable=False, unique=True, index=True
    )
    supplier_id: Mapped[int] = mapped_column(
        ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    supplier_name_snapshot: Mapped[str] = mapped_column(String(150), nullable=False)
    supplier_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)

    purchase_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    expected_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, server_default="pending", index=True
    )

    subtotal_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, server_default="0.00"
    )
    total_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, server_default="0.00"
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[str | None] = mapped_column(String(100), nullable=True)

    received_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    supplier: Mapped[Supplier] = relationship()
    items: Mapped[list["PurchaseItem"]] = relationship(
        back_populates="purchase", cascade="all, delete-orphan", order_by="PurchaseItem.id"
    )
    receipts: Mapped[list["PurchaseReceipt"]] = relationship(
        back_populates="purchase", order_by="PurchaseReceipt.created_at.desc()"
    )


class PurchaseItem(Base):
    """Line item on a purchase order with historical product snapshots."""

    __tablename__ = "purchase_items"
    __table_args__ = (
        CheckConstraint("ordered_quantity > 0", name="ck_purchase_items_ordered_positive"),
        CheckConstraint("received_quantity >= 0", name="ck_purchase_items_received_non_negative"),
        CheckConstraint("unit_cost >= 0", name="ck_purchase_items_unit_cost_non_negative"),
        CheckConstraint("line_total >= 0", name="ck_purchase_items_line_total_non_negative"),
        UniqueConstraint("purchase_id", "product_id", name="uq_purchase_items_purchase_product"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    purchase_id: Mapped[int] = mapped_column(
        ForeignKey("purchases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_name_snapshot: Mapped[str] = mapped_column(String(150), nullable=False)
    product_sku_snapshot: Mapped[str] = mapped_column(String(64), nullable=False)
    unit_snapshot: Mapped[str] = mapped_column(String(32), nullable=False)

    ordered_quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    received_quantity: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), nullable=False, server_default="0.000"
    )
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    purchase: Mapped[Purchase] = relationship(back_populates="items")
    product: Mapped[Product] = relationship()


class PurchaseReceipt(Base):
    """Confirmed stock receiving event for a purchase order."""

    __tablename__ = "purchase_receipts"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    purchase_id: Mapped[int] = mapped_column(
        ForeignKey("purchases.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    idempotency_key: Mapped[str | None] = mapped_column(
        String(64), nullable=True, unique=True, index=True
    )
    received_by: Mapped[str | None] = mapped_column(String(100), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )

    purchase: Mapped[Purchase] = relationship(back_populates="receipts")
    items: Mapped[list["PurchaseReceiptItem"]] = relationship(
        back_populates="receipt", cascade="all, delete-orphan", order_by="PurchaseReceiptItem.id"
    )


class PurchaseReceiptItem(Base):
    """Individual line quantity received in a confirmed purchase receipt."""

    __tablename__ = "purchase_receipt_items"
    __table_args__ = (
        CheckConstraint("quantity_received > 0", name="ck_purchase_receipt_items_qty_positive"),
        CheckConstraint("unit_cost >= 0", name="ck_purchase_receipt_items_cost_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    receipt_id: Mapped[int] = mapped_column(
        ForeignKey("purchase_receipts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    purchase_item_id: Mapped[int] = mapped_column(
        ForeignKey("purchase_items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    quantity_received: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    receipt: Mapped[PurchaseReceipt] = relationship(back_populates="items")
    purchase_item: Mapped[PurchaseItem] = relationship()
    product: Mapped[Product] = relationship()
