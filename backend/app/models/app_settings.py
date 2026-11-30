from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AppSettings(Base):
    """Singleton workspace configuration row (id=1)."""

    __tablename__ = "app_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="ck_app_settings_singleton"),
        CheckConstraint(
            "default_tax_rate >= 0 AND default_tax_rate <= 100",
            name="ck_app_settings_tax_rate_range",
        ),
        CheckConstraint(
            "max_line_discount_pct >= 0 AND max_line_discount_pct <= 100",
            name="ck_app_settings_max_line_disc_range",
        ),
        CheckConstraint(
            "max_order_discount_pct >= 0 AND max_order_discount_pct <= 100",
            name="ck_app_settings_max_order_disc_range",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    business_name: Mapped[str] = mapped_column(
        String(150), nullable=False, server_default="Billingg Workspace"
    )
    business_tagline: Mapped[str | None] = mapped_column(String(200), nullable=True)
    business_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    business_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    tax_identifier: Mapped[str | None] = mapped_column(String(64), nullable=True)

    # Fixed INR for v1 (documented limitation; no partial currency configurability)
    currency_code: Mapped[str] = mapped_column(
        String(10), nullable=False, server_default="INR"
    )
    currency_symbol: Mapped[str] = mapped_column(
        String(10), nullable=False, server_default="₹"
    )
    locale: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default="en-IN"
    )

    default_tax_rate: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, server_default="0.00"
    )
    max_line_discount_pct: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, server_default="100.00"
    )
    max_order_discount_pct: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, server_default="100.00"
    )

    invoice_prefix: Mapped[str] = mapped_column(
        String(10), nullable=False, server_default="INV"
    )
    invoice_footer_note: Mapped[str | None] = mapped_column(String(255), nullable=True)

    # Unauthenticated workspace display identity
    default_operator_name: Mapped[str | None] = mapped_column(
        String(100), nullable=True
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
