from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.inventory import InventoryOverviewResponse, InventorySortBy
from app.schemas.product import ProductStockFilter, SortOrder
from app.services import inventory_service

router = APIRouter(prefix="/inventory", tags=["inventory"])


@router.get("/overview", response_model=InventoryOverviewResponse)
def read_inventory_overview(
    search: str | None = Query(default=None, max_length=100),
    category_id: int | None = Query(default=None, ge=1),
    stock_status: ProductStockFilter = Query(default="all"),
    include_archived: bool = Query(default=False),
    sort_by: InventorySortBy = Query(default="name"),
    sort_order: SortOrder = Query(default="asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> InventoryOverviewResponse:
    """Return centralized inventory overview metrics and product-level stock levels."""
    return inventory_service.get_inventory_overview(
        db,
        search=search,
        category_id=category_id,
        stock_status=stock_status,
        include_archived=include_archived,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )
