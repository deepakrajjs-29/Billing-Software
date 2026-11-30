from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.invoice import PaymentMethodFilter
from app.schemas.sales_report import (
    SalesReportGroupBy,
    SalesReportResponse,
    SalesReportSortBy,
    SortOrder,
)
from app.services import sales_report_service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/sales", response_model=SalesReportResponse)
def get_sales_report(
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    customer_id: int | None = Query(default=None, ge=1),
    product_id: int | None = Query(default=None, ge=1),
    payment_method: PaymentMethodFilter = Query(default="all"),
    group_by: SalesReportGroupBy = Query(default="day"),
    sort_by: SalesReportSortBy = Query(default="net_sales"),
    sort_order: SortOrder = Query(default="desc"),
    db: Session = Depends(get_db),
) -> SalesReportResponse:
    """Return aggregated sales, trend, product, customer, and payment reports."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="date_from cannot be after date_to.",
        )

    return sales_report_service.get_sales_report(
        db,
        date_from=date_from,
        date_to=date_to,
        customer_id=customer_id,
        product_id=product_id,
        payment_method=payment_method,
        group_by=group_by,
        sort_by=sort_by,
        sort_order=sort_order,
    )
