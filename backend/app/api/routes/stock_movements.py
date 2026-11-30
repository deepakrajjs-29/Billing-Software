from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.product import SortOrder
from app.schemas.stock_movement import (
    MovementDirection,
    StockMovementListResponse,
    StockMovementSortBy,
)
from app.services import stock_movement_service

router = APIRouter(prefix="/stock-movements", tags=["stock-movements"])


@router.get("", response_model=StockMovementListResponse)
def list_stock_movements(
    search: str | None = Query(default=None, max_length=100),
    product_id: int | None = Query(default=None, ge=1),
    movement_type: str | None = Query(default=None, max_length=40),
    direction: MovementDirection = Query(default="all"),
    performed_by: str | None = Query(default=None, max_length=100),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    sort_by: StockMovementSortBy = Query(default="created_at"),
    sort_order: SortOrder = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> StockMovementListResponse:
    """Read-only endpoint for traceable stock movement history."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="date_from cannot be after date_to.",
        )

    return stock_movement_service.list_stock_movements(
        db,
        search=search,
        product_id=product_id,
        movement_type=movement_type,
        direction=direction,
        performed_by=performed_by,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )
