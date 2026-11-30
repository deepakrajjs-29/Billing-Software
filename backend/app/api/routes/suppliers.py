from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.supplier import (
    SortOrder,
    SupplierCreate,
    SupplierDuplicateMatch,
    SupplierListResponse,
    SupplierRead,
    SupplierSortBy,
    SupplierStatusFilter,
    SupplierUpdate,
)
from app.services import supplier_service

router = APIRouter(prefix="/suppliers", tags=["suppliers"])


@router.get("/check-duplicate", response_model=list[SupplierDuplicateMatch])
def check_duplicate_supplier(
    name: str | None = Query(default=None, max_length=150),
    phone: str | None = Query(default=None, max_length=40),
    email: str | None = Query(default=None, max_length=150),
    exclude_id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
) -> list[SupplierDuplicateMatch]:
    """Check for potential duplicate suppliers (returns non-blocking warnings)."""
    return supplier_service.find_duplicate_matches(
        db,
        name=name,
        phone=phone,
        email=email,
        exclude_supplier_id=exclude_id,
    )


@router.get("", response_model=SupplierListResponse)
def list_suppliers(
    search: str | None = Query(default=None, max_length=100),
    status_filter: SupplierStatusFilter = Query(default="active", alias="status"),
    sort_by: SupplierSortBy = Query(default="name"),
    sort_order: SortOrder = Query(default="asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> SupplierListResponse:
    """List suppliers with search, status filtering, sorting, and pagination."""
    return supplier_service.list_suppliers(
        db,
        search=search,
        status_filter=status_filter,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=SupplierRead, status_code=status.HTTP_201_CREATED)
def create_supplier(
    payload: SupplierCreate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> SupplierRead:
    """Create a new supplier profile."""
    return supplier_service.create_supplier(db, payload, operator_name=x_operator_name)


@router.get("/{supplier_id}", response_model=SupplierRead)
def get_supplier(
    supplier_id: int,
    db: Session = Depends(get_db),
) -> SupplierRead:
    """Fetch a single supplier's details."""
    return supplier_service.get_supplier_detail(db, supplier_id)


@router.patch("/{supplier_id}", response_model=SupplierRead)
def update_supplier(
    supplier_id: int,
    payload: SupplierUpdate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> SupplierRead:
    """Update supplier contact details."""
    return supplier_service.update_supplier(
        db, supplier_id, payload, operator_name=x_operator_name
    )


@router.post("/{supplier_id}/archive", response_model=SupplierRead)
def archive_supplier(
    supplier_id: int,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> SupplierRead:
    """Archive a supplier without deleting historical references."""
    return supplier_service.archive_supplier(db, supplier_id, operator_name=x_operator_name)


@router.post("/{supplier_id}/restore", response_model=SupplierRead)
def restore_supplier(
    supplier_id: int,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> SupplierRead:
    """Restore an archived supplier to active status."""
    return supplier_service.restore_supplier(db, supplier_id, operator_name=x_operator_name)
