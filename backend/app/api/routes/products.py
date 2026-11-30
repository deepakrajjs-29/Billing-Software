from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.product import (
    CategoryCreate,
    CategoryRead,
    ProductCreate,
    ProductListResponse,
    ProductRead,
    ProductSortBy,
    ProductStatusFilter,
    ProductStockFilter,
    ProductTransactionsResponse,
    ProductUpdate,
    SortOrder,
)
from app.services import product_service

products_router = APIRouter(prefix="/products", tags=["products"])
categories_router = APIRouter(prefix="/categories", tags=["categories"])


@categories_router.get("", response_model=list[CategoryRead])
def list_categories(db: Session = Depends(get_db)) -> list[CategoryRead]:
    """List all user-defined categories."""
    return [CategoryRead.model_validate(c) for c in product_service.list_categories(db)]


@categories_router.post("", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
) -> CategoryRead:
    """Create a user-defined category."""
    return CategoryRead.model_validate(product_service.create_category(db, payload))


@products_router.get("", response_model=ProductListResponse)
def list_products(
    search: str | None = Query(default=None, max_length=100),
    stock_status: ProductStockFilter = Query(default="all"),
    category_id: int | None = Query(default=None, ge=1),
    status_filter: ProductStatusFilter = Query(default="active", alias="status"),
    sort_by: ProductSortBy = Query(default="created_at"),
    sort_order: SortOrder = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> ProductListResponse:
    """List products with search, filtering, sorting, pagination, and summary counts."""
    return product_service.list_products(
        db,
        search=search,
        stock_status=stock_status,
        category_id=category_id,
        status_filter=status_filter,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@products_router.post("", response_model=ProductRead, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> ProductRead:
    """Create a new product with stock initialized to 0."""
    return product_service.create_product(db, payload, operator_name=x_operator_name)


@products_router.get("/{product_id}", response_model=ProductRead)
def get_product(
    product_id: int,
    db: Session = Depends(get_db),
) -> ProductRead:
    """Fetch a single product's details."""
    return product_service.get_product_detail(db, product_id)


@products_router.get("/{product_id}/transactions", response_model=ProductTransactionsResponse)
def get_product_transactions(
    product_id: int,
    limit: int = Query(default=15, ge=1, le=50),
    db: Session = Depends(get_db),
) -> ProductTransactionsResponse:
    """Fetch recent purchase orders and sales invoices linked to a product."""
    return product_service.get_product_transactions(db, product_id, limit=limit)


@products_router.patch("/{product_id}", response_model=ProductRead)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> ProductRead:
    """Update editable product catalogue details without modifying stock directly."""
    return product_service.update_product(
        db, product_id, payload, operator_name=x_operator_name
    )


@products_router.post("/{product_id}/archive", response_model=ProductRead)
def archive_product(
    product_id: int,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> ProductRead:
    """Archive a product without deleting historical references."""
    return product_service.archive_product(db, product_id, operator_name=x_operator_name)


@products_router.post("/{product_id}/restore", response_model=ProductRead)
def restore_product(
    product_id: int,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> ProductRead:
    """Restore an archived product to active status."""
    return product_service.restore_product(db, product_id, operator_name=x_operator_name)
