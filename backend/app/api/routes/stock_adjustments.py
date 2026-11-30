from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.stock_adjustment import StockAdjustmentCreate, StockAdjustmentRead
from app.services import stock_adjustment_service

router = APIRouter(prefix="/stock-adjustments", tags=["stock-adjustments"])


@router.get("", response_model=list[StockAdjustmentRead])
def list_recent_stock_adjustments(
    product_id: int | None = Query(default=None, ge=1),
    limit: int = Query(default=15, ge=1, le=50),
    db: Session = Depends(get_db),
) -> list[StockAdjustmentRead]:
    """List recent stock adjustment transactions."""
    return stock_adjustment_service.list_recent_adjustments(
        db,
        product_id=product_id,
        limit=limit,
    )


@router.post("", response_model=StockAdjustmentRead, status_code=status.HTTP_201_CREATED)
def create_stock_adjustment(
    payload: StockAdjustmentCreate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> StockAdjustmentRead:
    """Create a controlled stock adjustment and update product stock atomically."""
    if not payload.performed_by and x_operator_name and x_operator_name.strip():
        payload.performed_by = x_operator_name.strip()[:100]
    return stock_adjustment_service.create_stock_adjustment(db, payload)
