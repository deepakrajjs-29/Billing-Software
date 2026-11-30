from datetime import date

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.purchase import (
    PurchaseCreate,
    PurchaseDetailRead,
    PurchaseListResponse,
    PurchaseReceiveRequest,
    PurchaseSortBy,
    PurchaseStatusFilter,
    PurchaseUpdate,
    SortOrder,
)
from app.services import purchase_service

router = APIRouter(prefix="/purchases", tags=["purchases"])


@router.get("", response_model=PurchaseListResponse)
def list_purchases(
    search: str | None = Query(default=None, max_length=100),
    status_filter: PurchaseStatusFilter = Query(default="all", alias="status"),
    supplier_id: int | None = Query(default=None, ge=1),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    sort_by: PurchaseSortBy = Query(default="created_at"),
    sort_order: SortOrder = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PurchaseListResponse:
    """List purchase orders with search, filtering, sorting, and pagination."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="date_from cannot be after date_to.",
        )

    return purchase_service.list_purchases(
        db,
        search=search,
        status_filter=status_filter,
        supplier_id=supplier_id,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=PurchaseDetailRead, status_code=status.HTTP_201_CREATED)
def create_purchase(
    payload: PurchaseCreate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> PurchaseDetailRead:
    """Create a pending purchase order without modifying stock."""
    if not payload.created_by and x_operator_name and x_operator_name.strip():
        payload.created_by = x_operator_name.strip()[:100]
    return purchase_service.create_purchase(db, payload)


@router.get("/{purchase_id}", response_model=PurchaseDetailRead)
def get_purchase(
    purchase_id: int,
    db: Session = Depends(get_db),
) -> PurchaseDetailRead:
    """Fetch full details and receiving history for a purchase order."""
    return purchase_service.get_purchase_detail(db, purchase_id)


@router.patch("/{purchase_id}", response_model=PurchaseDetailRead)
def update_purchase(
    purchase_id: int,
    payload: PurchaseUpdate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> PurchaseDetailRead:
    """Edit an unreceived (pending) purchase order without modifying stock."""
    return purchase_service.update_purchase(
        db, purchase_id, payload, operator_name=x_operator_name
    )


@router.post("/{purchase_id}/receive", response_model=PurchaseDetailRead)
def receive_purchase(
    purchase_id: int,
    payload: PurchaseReceiveRequest,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> PurchaseDetailRead:
    """Confirm full or partial stock receipt for a purchase order atomically."""
    if not payload.received_by and x_operator_name and x_operator_name.strip():
        payload.received_by = x_operator_name.strip()[:100]
    return purchase_service.receive_purchase(db, purchase_id, payload)


@router.post("/{purchase_id}/cancel", response_model=PurchaseDetailRead)
def cancel_purchase(
    purchase_id: int,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> PurchaseDetailRead:
    """Cancel a pending purchase order."""
    return purchase_service.cancel_purchase(db, purchase_id, operator_name=x_operator_name)
