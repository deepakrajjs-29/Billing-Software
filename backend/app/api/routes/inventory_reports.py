from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.inventory_report import (
    InventoryReportResponse,
    InventoryReportSortBy,
    InventoryStockStatusFilter,
    MovementGroupBy,
    SortOrder,
)
from app.services import inventory_report_service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/inventory", response_model=InventoryReportResponse)
def get_inventory_report(
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    product_id: int | None = Query(default=None, ge=1),
    category_id: int | None = Query(default=None, ge=1),
    stock_status: InventoryStockStatusFilter = Query(default="all"),
    movement_type: str | None = Query(default=None, max_length=40),
    include_archived: bool = Query(default=False),
    group_by: MovementGroupBy = Query(default="day"),
    sort_by: InventoryReportSortBy = Query(default="stock_value"),
    sort_order: SortOrder = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> InventoryReportResponse:
    """Return inventory summary, stock valuation, stock movement, and performance reports."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="date_from cannot be after date_to.",
        )

    return inventory_report_service.get_inventory_report(
        db,
        date_from=date_from,
        date_to=date_to,
        product_id=product_id,
        category_id=category_id,
        stock_status=stock_status,
        movement_type=movement_type,
        include_archived=include_archived,
        group_by=group_by,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )
