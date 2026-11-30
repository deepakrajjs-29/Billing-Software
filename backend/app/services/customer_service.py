from datetime import datetime, timezone
import math

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session

from app.models.customer import Customer
from app.services.activity_service import record_activity, snapshot_customer
from app.schemas.customer import (
    CustomerCreate,
    CustomerDuplicateMatch,
    CustomerListResponse,
    CustomerRead,
    CustomerSortBy,
    CustomerStatusFilter,
    CustomerSummary,
    CustomerUpdate,
    SortOrder,
)


def _to_customer_read(
    customer: Customer,
    duplicate_warnings: list[CustomerDuplicateMatch] | None = None,
) -> CustomerRead:
    return CustomerRead(
        id=customer.id,
        name=customer.name,
        phone=customer.phone,
        email=customer.email,
        address=customer.address,
        notes=customer.notes,
        is_archived=customer.is_archived,
        archived_at=customer.archived_at,
        total_invoices=None,
        total_spent=None,
        last_invoice_at=None,
        created_at=customer.created_at,
        updated_at=customer.updated_at,
        duplicate_warnings=duplicate_warnings or [],
    )


def find_duplicate_matches(
    db: Session,
    *,
    name: str | None = None,
    phone: str | None = None,
    email: str | None = None,
    exclude_customer_id: int | None = None,
) -> list[CustomerDuplicateMatch]:
    """Detect potential duplicate customers by name, phone, or email (non-blocking warning)."""
    conditions = []
    clean_name = name.strip() if name else None
    clean_phone = phone.strip() if phone else None
    clean_email = email.strip() if email else None

    if clean_name:
        conditions.append(func.lower(Customer.name) == clean_name.lower())
    if clean_phone:
        conditions.append(Customer.phone == clean_phone)
    if clean_email:
        conditions.append(func.lower(Customer.email) == clean_email.lower())

    if not conditions:
        return []

    stmt = select(Customer).where(or_(*conditions))
    if exclude_customer_id is not None:
        stmt = stmt.where(Customer.id != exclude_customer_id)

    matches = list(db.scalars(stmt.limit(5)).all())
    results: list[CustomerDuplicateMatch] = []
    for item in matches:
        matched_fields: list[str] = []
        if clean_name and item.name.lower() == clean_name.lower():
            matched_fields.append("name")
        if clean_phone and item.phone == clean_phone:
            matched_fields.append("phone")
        if clean_email and item.email and item.email.lower() == clean_email.lower():
            matched_fields.append("email")
        results.append(
            CustomerDuplicateMatch(
                id=item.id,
                name=item.name,
                phone=item.phone,
                email=item.email,
                is_archived=item.is_archived,
                matched_fields=matched_fields,
            )
        )
    return results


def get_customer_or_404(db: Session, customer_id: int) -> Customer:
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found.",
        )
    return customer


def get_customer_detail(db: Session, customer_id: int) -> CustomerRead:
    return _to_customer_read(get_customer_or_404(db, customer_id))


def create_customer(
    db: Session, payload: CustomerCreate, *, operator_name: str | None = None
) -> CustomerRead:
    warnings = find_duplicate_matches(
        db,
        name=payload.name,
        phone=payload.phone,
        email=payload.email,
    )
    customer = Customer(
        name=payload.name,
        phone=payload.phone,
        email=payload.email,
        address=payload.address,
        notes=payload.notes,
        is_archived=False,
    )
    db.add(customer)
    db.flush()
    record_activity(
        db,
        action_type="customer.created",
        category="customer",
        entity_type="customer",
        entity_id=customer.id,
        entity_reference=customer.name,
        summary=f"Created customer {customer.name}",
        operator_name=operator_name,
        after_data=snapshot_customer(customer),
    )
    db.commit()
    db.refresh(customer)
    return _to_customer_read(customer, duplicate_warnings=warnings)


def update_customer(
    db: Session,
    customer_id: int,
    payload: CustomerUpdate,
    *,
    operator_name: str | None = None,
) -> CustomerRead:
    customer = get_customer_or_404(db, customer_id)
    before_snap = snapshot_customer(customer)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(customer, field, value)

    warnings = find_duplicate_matches(
        db,
        name=customer.name,
        phone=customer.phone,
        email=customer.email,
        exclude_customer_id=customer.id,
    )
    record_activity(
        db,
        action_type="customer.updated",
        category="customer",
        entity_type="customer",
        entity_id=customer.id,
        entity_reference=customer.name,
        summary=f"Updated customer {customer.name}",
        operator_name=operator_name,
        before_data=before_snap,
        after_data=snapshot_customer(customer),
    )
    db.commit()
    db.refresh(customer)
    return _to_customer_read(customer, duplicate_warnings=warnings)


def archive_customer(
    db: Session, customer_id: int, *, operator_name: str | None = None
) -> CustomerRead:
    customer = get_customer_or_404(db, customer_id)
    if not customer.is_archived:
        before_snap = snapshot_customer(customer)
        customer.is_archived = True
        customer.archived_at = datetime.now(timezone.utc)
        record_activity(
            db,
            action_type="customer.archived",
            category="customer",
            entity_type="customer",
            entity_id=customer.id,
            entity_reference=customer.name,
            summary=f"Archived customer {customer.name}",
            operator_name=operator_name,
            before_data=before_snap,
            after_data=snapshot_customer(customer),
        )
        db.commit()
        db.refresh(customer)
    return _to_customer_read(customer)


def restore_customer(
    db: Session, customer_id: int, *, operator_name: str | None = None
) -> CustomerRead:
    customer = get_customer_or_404(db, customer_id)
    if customer.is_archived:
        before_snap = snapshot_customer(customer)
        customer.is_archived = False
        customer.archived_at = None
        record_activity(
            db,
            action_type="customer.restored",
            category="customer",
            entity_type="customer",
            entity_id=customer.id,
            entity_reference=customer.name,
            summary=f"Restored customer {customer.name}",
            operator_name=operator_name,
            before_data=before_snap,
            after_data=snapshot_customer(customer),
        )
        db.commit()
        db.refresh(customer)
    return _to_customer_read(customer)


def _get_customer_summary(db: Session) -> CustomerSummary:
    total_all = db.scalar(select(func.count(Customer.id))) or 0
    active_count = (
        db.scalar(select(func.count(Customer.id)).where(Customer.is_archived.is_(False)))
        or 0
    )
    return CustomerSummary(
        total_all=total_all,
        active_count=active_count,
        archived_count=total_all - active_count,
    )


SORT_COLUMNS = {
    "name": Customer.name,
    "created_at": Customer.created_at,
    "updated_at": Customer.updated_at,
}


def list_customers(
    db: Session,
    *,
    search: str | None = None,
    status_filter: CustomerStatusFilter = "active",
    sort_by: CustomerSortBy = "name",
    sort_order: SortOrder = "asc",
    page: int = 1,
    page_size: int = 20,
) -> CustomerListResponse:
    stmt = select(Customer)

    if status_filter == "active":
        stmt = stmt.where(Customer.is_archived.is_(False))
    elif status_filter == "archived":
        stmt = stmt.where(Customer.is_archived.is_(True))

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Customer.name.ilike(pattern),
                Customer.phone.ilike(pattern),
                Customer.email.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    sort_col = SORT_COLUMNS[sort_by]
    order_fn = asc if sort_order == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col), desc(Customer.id))

    offset = (page - 1) * page_size
    rows = list(db.scalars(stmt.offset(offset).limit(page_size)).all())
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return CustomerListResponse(
        items=[_to_customer_read(item) for item in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=_get_customer_summary(db),
    )
