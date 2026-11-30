from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.purchase_profit_report import (
    ProfitSortBy,
    PurchaseProfitReportResponse,
    PurchaseStatusFilter,
    ReportGroupBy,
    SortOrder,
)
from app.services import purchase_profit_report_service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/purchases-profit", response_model=PurchaseProfitReportResponse)
def get_purchase_profit_report(
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    supplier_id: int | None = Query(default=None, ge=1),
    product_id: int | None = Query(default=None, ge=1),
    purchase_status: PurchaseStatusFilter = Query(default="all"),
    group_by: ReportGroupBy = Query(default="day"),
    sort_by: ProfitSortBy = Query(default="gross_profit"),
    sort_order: SortOrder = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PurchaseProfitReportResponse:
    """Return read-only Purchase & Profit analytical reports."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="date_from cannot be after date_to.",
        )

    return purchase_profit_report_service.get_purchase_profit_report(
        db,
        date_from=date_from,
        date_to=date_to,
        supplier_id=supplier_id,
        product_id=product_id,
        purchase_status=purchase_status,
        group_by=group_by,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )
