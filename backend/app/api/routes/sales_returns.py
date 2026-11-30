from datetime import date

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.sales_return import (
    EligibleInvoiceForReturnRead,
    RefundMethodFilter,
    RefundStatusFilter,
    SalesReturnCreate,
    SalesReturnListResponse,
    SalesReturnRead,
    SalesReturnSortBy,
    SortOrder,
)
from app.services import sales_return_service

router = APIRouter(prefix="/sales-returns", tags=["sales-returns"])


@router.get("/eligible-invoice/{invoice_id}", response_model=EligibleInvoiceForReturnRead)
def get_eligible_invoice(
    invoice_id: int,
    db: Session = Depends(get_db),
) -> EligibleInvoiceForReturnRead:
    """Fetch an invoice with per-item remaining returnable quantities."""
    return sales_return_service.get_eligible_invoice_for_return(db, invoice_id)


@router.get("", response_model=SalesReturnListResponse)
def list_sales_returns(
    search: str | None = Query(default=None, max_length=100),
    invoice_id: int | None = Query(default=None, ge=1),
    customer_id: int | None = Query(default=None, ge=1),
    refund_status: RefundStatusFilter = Query(default="all"),
    refund_method: RefundMethodFilter = Query(default="all"),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    sort_by: SalesReturnSortBy = Query(default="created_at"),
    sort_order: SortOrder = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> SalesReturnListResponse:
    """List sales returns with search, filters, sorting, pagination, and summary."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="date_from cannot be after date_to.",
        )

    return sales_return_service.list_sales_returns(
        db,
        search=search,
        invoice_id=invoice_id,
        customer_id=customer_id,
        refund_status=refund_status,
        refund_method=refund_method,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=SalesReturnRead, status_code=status.HTTP_201_CREATED)
def create_sales_return(
    payload: SalesReturnCreate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> SalesReturnRead:
    """Process a sales return, record refund, and restock confirmed items atomically."""
    if not payload.created_by and x_operator_name and x_operator_name.strip():
        payload.created_by = x_operator_name.strip()[:100]
    return sales_return_service.create_sales_return(db, payload)


@router.get("/{return_id}", response_model=SalesReturnRead)
def get_sales_return(
    return_id: int,
    db: Session = Depends(get_db),
) -> SalesReturnRead:
    """Fetch full details and refund records for a sales return."""
    return sales_return_service.get_sales_return_detail(db, return_id)
