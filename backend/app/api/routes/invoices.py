from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.billing import InvoiceCheckoutRead
from app.schemas.invoice import (
    InvoiceListResponse,
    InvoiceSortBy,
    PaymentMethodFilter,
    PaymentStatusFilter,
    SortOrder,
)
from app.services import invoice_service

router = APIRouter(prefix="/invoices", tags=["invoices"])


@router.get("", response_model=InvoiceListResponse)
def list_invoices(
    search: str | None = Query(default=None, max_length=100),
    payment_status: PaymentStatusFilter = Query(default="all"),
    payment_method: PaymentMethodFilter = Query(default="all"),
    customer_id: int | None = Query(default=None, ge=1),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    sort_by: InvoiceSortBy = Query(default="created_at"),
    sort_order: SortOrder = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> InvoiceListResponse:
    """List completed invoices with search, filters, sorting, pagination, and summary."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="date_from cannot be after date_to.",
        )

    return invoice_service.list_invoices(
        db,
        search=search,
        payment_status=payment_status,
        payment_method=payment_method,
        customer_id=customer_id,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.get("/{invoice_id}", response_model=InvoiceCheckoutRead)
def get_invoice(
    invoice_id: int,
    db: Session = Depends(get_db),
) -> InvoiceCheckoutRead:
    """Fetch immutable historical invoice details, line items, and payments."""
    return invoice_service.get_invoice_detail(db, invoice_id)
