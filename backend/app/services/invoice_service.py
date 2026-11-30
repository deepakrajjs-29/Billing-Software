from datetime import date, datetime, time, timezone
from decimal import Decimal
import math

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, exists, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.invoice import Invoice, Payment
from app.schemas.billing import InvoiceCheckoutRead
from app.schemas.invoice import (
    InvoiceListItemRead,
    InvoiceListResponse,
    InvoiceSortBy,
    InvoiceSummary,
    PaymentMethodFilter,
    PaymentStatusFilter,
    SortOrder,
)
from app.services.billing_service import _to_checkout_read


def get_invoice_detail(db: Session, invoice_id: int) -> InvoiceCheckoutRead:
    stmt = (
        select(Invoice)
        .options(joinedload(Invoice.items), joinedload(Invoice.payments))
        .where(Invoice.id == invoice_id)
    )
    invoice = db.scalars(stmt).unique().first()
    if invoice is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invoice not found.",
        )
    return _to_checkout_read(invoice)


def list_invoices(
    db: Session,
    *,
    search: str | None = None,
    payment_status: PaymentStatusFilter = "all",
    payment_method: PaymentMethodFilter = "all",
    customer_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    sort_by: InvoiceSortBy = "created_at",
    sort_order: SortOrder = "desc",
    page: int = 1,
    page_size: int = 20,
) -> InvoiceListResponse:
    stmt = select(Invoice).options(joinedload(Invoice.payments))

    if payment_status != "all":
        stmt = stmt.where(Invoice.payment_status == payment_status)

    if payment_method != "all":
        stmt = stmt.where(
            exists(
                select(Payment.id).where(
                    Payment.invoice_id == Invoice.id,
                    Payment.payment_method == payment_method,
                )
            )
        )

    if customer_id is not None:
        stmt = stmt.where(Invoice.customer_id == customer_id)

    if date_from is not None:
        start_dt = datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        stmt = stmt.where(Invoice.created_at >= start_dt)

    if date_to is not None:
        end_dt = datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        stmt = stmt.where(Invoice.created_at <= end_dt)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Invoice.invoice_number.ilike(pattern),
                Invoice.customer_name_snapshot.ilike(pattern),
                Invoice.customer_phone_snapshot.ilike(pattern),
            )
        )

    filtered_sub = stmt.options().with_only_columns(
        Invoice.id,
        Invoice.total_amount,
        Invoice.paid_amount,
        Invoice.balance_due,
    ).subquery()

    total, raw_sales, raw_paid, raw_balance = db.execute(
        select(
            func.count(filtered_sub.c.id),
            func.coalesce(func.sum(filtered_sub.c.total_amount), 0),
            func.coalesce(func.sum(filtered_sub.c.paid_amount), 0),
            func.coalesce(func.sum(filtered_sub.c.balance_due), 0),
        )
    ).one()

    total_count = int(total or 0)
    summary = InvoiceSummary(
        total_invoices=total_count,
        total_sales=Decimal(str(raw_sales)).quantize(Decimal("0.01")),
        total_paid=Decimal(str(raw_paid)).quantize(Decimal("0.01")),
        total_balance_due=Decimal(str(raw_balance)).quantize(Decimal("0.01")),
    )

    sort_map = {
        "created_at": Invoice.created_at,
        "invoice_number": Invoice.invoice_number,
        "total_amount": Invoice.total_amount,
    }
    sort_col = sort_map[sort_by]
    order_fn = asc if sort_order == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col), desc(Invoice.id))

    offset = (page - 1) * page_size
    rows = list(db.scalars(stmt.offset(offset).limit(page_size)).unique().all())
    total_pages = max(1, math.ceil(total_count / page_size)) if total_count > 0 else 1

    items = [
        InvoiceListItemRead(
            id=inv.id,
            invoice_number=inv.invoice_number,
            customer_id=inv.customer_id,
            customer_name=inv.customer_name_snapshot,
            customer_phone=inv.customer_phone_snapshot,
            status=inv.status,
            payment_status=inv.payment_status,  # type: ignore[arg-type]
            payment_methods=list(dict.fromkeys(p.payment_method for p in inv.payments)),
            subtotal_amount=inv.subtotal_amount,
            discount_amount=inv.discount_amount,
            tax_amount=inv.tax_amount,
            total_amount=inv.total_amount,
            paid_amount=inv.paid_amount,
            balance_due=inv.balance_due,
            created_by=inv.created_by,
            created_at=inv.created_at,
        )
        for inv in rows
    ]

    return InvoiceListResponse(
        items=items,
        total=total_count,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=summary,
    )
