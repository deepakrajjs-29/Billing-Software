from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.customer import (
    CustomerCreate,
    CustomerDuplicateMatch,
    CustomerListResponse,
    CustomerRead,
    CustomerSortBy,
    CustomerStatusFilter,
    CustomerUpdate,
    SortOrder,
)
from app.services import customer_service

router = APIRouter(prefix="/customers", tags=["customers"])


@router.get("/check-duplicate", response_model=list[CustomerDuplicateMatch])
def check_duplicate_customer(
    name: str | None = Query(default=None, max_length=150),
    phone: str | None = Query(default=None, max_length=40),
    email: str | None = Query(default=None, max_length=150),
    exclude_id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
) -> list[CustomerDuplicateMatch]:
    """Check for potential duplicate customers (returns non-blocking warnings)."""
    return customer_service.find_duplicate_matches(
        db,
        name=name,
        phone=phone,
        email=email,
        exclude_customer_id=exclude_id,
    )


@router.get("", response_model=CustomerListResponse)
def list_customers(
    search: str | None = Query(default=None, max_length=100),
    status_filter: CustomerStatusFilter = Query(default="active", alias="status"),
    sort_by: CustomerSortBy = Query(default="name"),
    sort_order: SortOrder = Query(default="asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> CustomerListResponse:
    """List customers with search, status filtering, sorting, and pagination."""
    return customer_service.list_customers(
        db,
        search=search,
        status_filter=status_filter,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=CustomerRead, status_code=status.HTTP_201_CREATED)
def create_customer(
    payload: CustomerCreate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> CustomerRead:
    """Create a new customer profile."""
    return customer_service.create_customer(db, payload, operator_name=x_operator_name)


@router.get("/{customer_id}", response_model=CustomerRead)
def get_customer(
    customer_id: int,
    db: Session = Depends(get_db),
) -> CustomerRead:
    """Fetch a single customer's details."""
    return customer_service.get_customer_detail(db, customer_id)


@router.patch("/{customer_id}", response_model=CustomerRead)
def update_customer(
    customer_id: int,
    payload: CustomerUpdate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> CustomerRead:
    """Update customer contact details."""
    return customer_service.update_customer(
        db, customer_id, payload, operator_name=x_operator_name
    )


@router.post("/{customer_id}/archive", response_model=CustomerRead)
def archive_customer(
    customer_id: int,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> CustomerRead:
    """Archive a customer without deleting historical invoice references."""
    return customer_service.archive_customer(db, customer_id, operator_name=x_operator_name)


@router.post("/{customer_id}/restore", response_model=CustomerRead)
def restore_customer(
    customer_id: int,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> CustomerRead:
    """Restore an archived customer to active status."""
    return customer_service.restore_customer(db, customer_id, operator_name=x_operator_name)
