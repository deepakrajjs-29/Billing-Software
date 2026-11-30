from datetime import datetime, timezone
from decimal import Decimal
import math

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models.invoice import Invoice, InvoiceItem
from app.models.product import Category, Product
from app.models.purchase import Purchase, PurchaseItem
from app.services.activity_service import record_activity, snapshot_product
from app.schemas.product import (
    CategoryCreate,
    ProductCreate,
    ProductInvoiceLinkRead,
    ProductListResponse,
    ProductPurchaseLinkRead,
    ProductRead,
    ProductSortBy,
    ProductStatusFilter,
    ProductStockFilter,
    ProductStockStatus,
    ProductSummary,
    ProductTransactionsResponse,
    ProductUpdate,
    SortOrder,
)


def compute_stock_status(stock_quantity: Decimal, min_stock_threshold: Decimal) -> ProductStockStatus:
    """Compute stock status from persisted quantity and minimum threshold."""
    if stock_quantity <= 0:
        return "out_of_stock"
    if stock_quantity <= min_stock_threshold:
        return "low_stock"
    return "healthy"


def _to_product_read(product: Product) -> ProductRead:
    return ProductRead(
        id=product.id,
        name=product.name,
        sku=product.sku,
        category_id=product.category_id,
        category_name=product.category.name if product.category else None,
        unit=product.unit,
        description=product.description,
        image_url=product.image_url,
        purchase_price=product.purchase_price,
        selling_price=product.selling_price,
        stock_quantity=product.stock_quantity,
        min_stock_threshold=product.min_stock_threshold,
        stock_status=compute_stock_status(product.stock_quantity, product.min_stock_threshold),
        is_archived=product.is_archived,
        archived_at=product.archived_at,
        created_at=product.created_at,
        updated_at=product.updated_at,
    )


def list_categories(db: Session) -> list[Category]:
    stmt = select(Category).order_by(asc(Category.name))
    return list(db.scalars(stmt).all())


def create_category(db: Session, payload: CategoryCreate) -> Category:
    normalized = payload.name.strip().lower()
    existing = db.scalar(select(Category).where(Category.normalized_name == normalized))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A category with this name already exists.",
        )

    category = Category(name=payload.name.strip(), normalized_name=normalized)
    db.add(category)
    try:
        db.commit()
        db.refresh(category)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A category with this name already exists.",
        ) from None
    return category


def _ensure_category_exists(db: Session, category_id: int | None) -> None:
    if category_id is None:
        return
    exists = db.scalar(select(Category.id).where(Category.id == category_id))
    if exists is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected category does not exist.",
        )


def _ensure_unique_sku(db: Session, sku: str, exclude_product_id: int | None = None) -> str:
    normalized = sku.strip().upper()
    stmt = select(Product.id).where(Product.normalized_sku == normalized)
    if exclude_product_id is not None:
        stmt = stmt.where(Product.id != exclude_product_id)
    existing_id = db.scalar(stmt)
    if existing_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A product with this SKU already exists.",
        )
    return normalized


def get_product_or_404(db: Session, product_id: int) -> Product:
    product = db.scalar(
        select(Product)
        .options(joinedload(Product.category))
        .where(Product.id == product_id)
    )
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found.",
        )
    return product


def get_product_detail(db: Session, product_id: int) -> ProductRead:
    return _to_product_read(get_product_or_404(db, product_id))


def create_product(
    db: Session, payload: ProductCreate, *, operator_name: str | None = None
) -> ProductRead:
    _ensure_category_exists(db, payload.category_id)
    normalized_sku = _ensure_unique_sku(db, payload.sku)

    product = Product(
        name=payload.name,
        sku=payload.sku,
        normalized_sku=normalized_sku,
        category_id=payload.category_id,
        unit=payload.unit,
        description=payload.description,
        image_url=payload.image_url,
        purchase_price=payload.purchase_price,
        selling_price=payload.selling_price,
        stock_quantity=Decimal("0.000"),
        min_stock_threshold=payload.min_stock_threshold,
        is_archived=False,
    )
    db.add(product)
    try:
        db.flush()
        record_activity(
            db,
            action_type="product.created",
            category="product",
            entity_type="product",
            entity_id=product.id,
            entity_reference=product.sku,
            summary=f"Created product {product.name} ({product.sku})",
            operator_name=operator_name,
            after_data=snapshot_product(product),
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A product with this SKU already exists.",
        ) from None

    return _to_product_read(get_product_or_404(db, product.id))


def update_product(
    db: Session,
    product_id: int,
    payload: ProductUpdate,
    *,
    operator_name: str | None = None,
) -> ProductRead:
    product = get_product_or_404(db, product_id)
    before_snap = snapshot_product(product)
    updates = payload.model_dump(exclude_unset=True)

    if "category_id" in updates:
        _ensure_category_exists(db, updates["category_id"])

    if "sku" in updates and updates["sku"] is not None:
        updates["normalized_sku"] = _ensure_unique_sku(
            db, updates["sku"], exclude_product_id=product.id
        )

    for field, value in updates.items():
        setattr(product, field, value)

    try:
        record_activity(
            db,
            action_type="product.updated",
            category="product",
            entity_type="product",
            entity_id=product.id,
            entity_reference=product.sku,
            summary=f"Updated product {product.name} ({product.sku})",
            operator_name=operator_name,
            before_data=before_snap,
            after_data=snapshot_product(product),
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A product with this SKU already exists.",
        ) from None

    return _to_product_read(get_product_or_404(db, product.id))


def archive_product(
    db: Session, product_id: int, *, operator_name: str | None = None
) -> ProductRead:
    product = get_product_or_404(db, product_id)
    if not product.is_archived:
        before_snap = snapshot_product(product)
        product.is_archived = True
        product.archived_at = datetime.now(timezone.utc)
        record_activity(
            db,
            action_type="product.archived",
            category="product",
            entity_type="product",
            entity_id=product.id,
            entity_reference=product.sku,
            summary=f"Archived product {product.name} ({product.sku})",
            operator_name=operator_name,
            before_data=before_snap,
            after_data=snapshot_product(product),
        )
        db.commit()
    return _to_product_read(get_product_or_404(db, product.id))


def restore_product(
    db: Session, product_id: int, *, operator_name: str | None = None
) -> ProductRead:
    product = get_product_or_404(db, product_id)
    if product.is_archived:
        _ensure_unique_sku(db, product.sku, exclude_product_id=product.id)
        before_snap = snapshot_product(product)
        product.is_archived = False
        product.archived_at = None
        try:
            record_activity(
                db,
                action_type="product.restored",
                category="product",
                entity_type="product",
                entity_id=product.id,
                entity_reference=product.sku,
                summary=f"Restored product {product.name} ({product.sku})",
                operator_name=operator_name,
                before_data=before_snap,
                after_data=snapshot_product(product),
            )
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot restore product due to a SKU conflict.",
            ) from None
    return _to_product_read(get_product_or_404(db, product.id))


def _get_product_summary(db: Session) -> ProductSummary:
    total_all = db.scalar(select(func.count(Product.id))) or 0
    active_count = (
        db.scalar(select(func.count(Product.id)).where(Product.is_archived.is_(False))) or 0
    )
    archived_count = total_all - active_count
    low_stock_count = (
        db.scalar(
            select(func.count(Product.id)).where(
                Product.is_archived.is_(False),
                Product.stock_quantity > 0,
                Product.stock_quantity <= Product.min_stock_threshold,
            )
        )
        or 0
    )
    out_of_stock_count = (
        db.scalar(
            select(func.count(Product.id)).where(
                Product.is_archived.is_(False),
                Product.stock_quantity <= 0,
            )
        )
        or 0
    )
    return ProductSummary(
        total_all=total_all,
        active_count=active_count,
        low_stock_count=low_stock_count,
        out_of_stock_count=out_of_stock_count,
        archived_count=archived_count,
    )


SORT_COLUMNS = {
    "name": Product.name,
    "sku": Product.sku,
    "purchase_price": Product.purchase_price,
    "selling_price": Product.selling_price,
    "stock_quantity": Product.stock_quantity,
    "created_at": Product.created_at,
    "updated_at": Product.updated_at,
}


def list_products(
    db: Session,
    *,
    search: str | None = None,
    stock_status: ProductStockFilter = "all",
    category_id: int | None = None,
    status_filter: ProductStatusFilter = "active",
    sort_by: ProductSortBy = "created_at",
    sort_order: SortOrder = "desc",
    page: int = 1,
    page_size: int = 20,
) -> ProductListResponse:
    stmt = select(Product).options(joinedload(Product.category)).outerjoin(Category)

    if status_filter == "active":
        stmt = stmt.where(Product.is_archived.is_(False))
    elif status_filter == "archived":
        stmt = stmt.where(Product.is_archived.is_(True))

    if category_id is not None:
        stmt = stmt.where(Product.category_id == category_id)

    if stock_status == "out_of_stock":
        stmt = stmt.where(Product.stock_quantity <= 0)
    elif stock_status == "low_stock":
        stmt = stmt.where(
            Product.stock_quantity > 0,
            Product.stock_quantity <= Product.min_stock_threshold,
        )
    elif stock_status == "healthy":
        stmt = stmt.where(
            Product.stock_quantity > 0,
            Product.stock_quantity > Product.min_stock_threshold,
        )

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Product.name.ilike(pattern),
                Product.sku.ilike(pattern),
                Category.name.ilike(pattern),
            )
        )

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    sort_col = SORT_COLUMNS[sort_by]
    order_fn = asc if sort_order == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col), desc(Product.id))

    offset = (page - 1) * page_size
    rows = list(db.scalars(stmt.offset(offset).limit(page_size)).unique().all())

    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return ProductListResponse(
        items=[_to_product_read(item) for item in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=_get_product_summary(db),
    )


def get_product_transactions(
    db: Session, product_id: int, *, limit: int = 15
) -> ProductTransactionsResponse:
    """Return recent purchase orders and sales invoices linked to this product."""
    get_product_or_404(db, product_id)

    po_rows = db.execute(
        select(PurchaseItem, Purchase)
        .join(Purchase, PurchaseItem.purchase_id == Purchase.id)
        .where(PurchaseItem.product_id == product_id)
        .order_by(desc(Purchase.purchase_date), desc(Purchase.id))
        .limit(limit)
    ).all()

    inv_rows = db.execute(
        select(InvoiceItem, Invoice)
        .join(Invoice, InvoiceItem.invoice_id == Invoice.id)
        .where(InvoiceItem.product_id == product_id)
        .order_by(desc(Invoice.created_at), desc(Invoice.id))
        .limit(limit)
    ).all()

    return ProductTransactionsResponse(
        product_id=product_id,
        purchases=[
            ProductPurchaseLinkRead(
                purchase_id=po.id,
                purchase_number=po.purchase_number,
                supplier_name=po.supplier_name_snapshot,
                purchase_date=po.purchase_date.isoformat(),
                status=po.status,
                ordered_quantity=pi.ordered_quantity,
                received_quantity=pi.received_quantity,
                unit_cost=pi.unit_cost,
                line_total=pi.line_total,
            )
            for pi, po in po_rows
        ],
        invoices=[
            ProductInvoiceLinkRead(
                invoice_id=inv.id,
                invoice_number=inv.invoice_number,
                customer_name=inv.customer_name_snapshot,
                created_at=inv.created_at,
                payment_status=inv.payment_status,
                quantity=ii.quantity,
                unit_price=ii.unit_price,
                line_total=ii.line_total,
            )
            for ii, inv in inv_rows
        ],
    )
