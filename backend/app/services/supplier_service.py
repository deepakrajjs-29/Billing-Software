from datetime import datetime, timezone
import math

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session

from app.models.supplier import Supplier
from app.services.activity_service import record_activity, snapshot_supplier
from app.schemas.supplier import (
    SortOrder,
    SupplierCreate,
    SupplierDuplicateMatch,
    SupplierListResponse,
    SupplierRead,
    SupplierSortBy,
    SupplierStatusFilter,
    SupplierSummary,
    SupplierUpdate,
)


def _to_supplier_read(
    supplier: Supplier,
    duplicate_warnings: list[SupplierDuplicateMatch] | None = None,
) -> SupplierRead:
    return SupplierRead(
        id=supplier.id,
        name=supplier.name,
        contact_person=supplier.contact_person,
        phone=supplier.phone,
        email=supplier.email,
        address=supplier.address,
        notes=supplier.notes,
        is_archived=supplier.is_archived,
        archived_at=supplier.archived_at,
        total_purchases=None,
        last_purchase_at=None,
        created_at=supplier.created_at,
        updated_at=supplier.updated_at,
        duplicate_warnings=duplicate_warnings or [],
    )


def find_duplicate_matches(
    db: Session,
    *,
    name: str | None = None,
    phone: str | None = None,
    email: str | None = None,
    exclude_supplier_id: int | None = None,
) -> list[SupplierDuplicateMatch]:
    """Detect potential duplicate suppliers by name, phone, or email (non-blocking warning)."""
    conditions = []
    clean_name = name.strip() if name else None
    clean_phone = phone.strip() if phone else None
    clean_email = email.strip() if email else None

    if clean_name:
        conditions.append(func.lower(Supplier.name) == clean_name.lower())
    if clean_phone:
        conditions.append(Supplier.phone == clean_phone)
    if clean_email:
        conditions.append(func.lower(Supplier.email) == clean_email.lower())

    if not conditions:
        return []

    stmt = select(Supplier).where(or_(*conditions))
    if exclude_supplier_id is not None:
        stmt = stmt.where(Supplier.id != exclude_supplier_id)

    matches = list(db.scalars(stmt.limit(5)).all())
    results: list[SupplierDuplicateMatch] = []
    for item in matches:
        matched_fields: list[str] = []
        if clean_name and item.name.lower() == clean_name.lower():
            matched_fields.append("name")
        if clean_phone and item.phone == clean_phone:
            matched_fields.append("phone")
        if clean_email and item.email and item.email.lower() == clean_email.lower():
            matched_fields.append("email")
        results.append(
            SupplierDuplicateMatch(
                id=item.id,
                name=item.name,
                phone=item.phone,
                email=item.email,
                is_archived=item.is_archived,
                matched_fields=matched_fields,
            )
        )
    return results


def get_supplier_or_404(db: Session, supplier_id: int) -> Supplier:
    supplier = db.get(Supplier, supplier_id)
    if supplier is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Supplier not found.",
        )
    return supplier


def get_supplier_detail(db: Session, supplier_id: int) -> SupplierRead:
    return _to_supplier_read(get_supplier_or_404(db, supplier_id))


def create_supplier(
    db: Session, payload: SupplierCreate, *, operator_name: str | None = None
) -> SupplierRead:
    warnings = find_duplicate_matches(
        db,
        name=payload.name,
        phone=payload.phone,
        email=payload.email,
    )
    supplier = Supplier(
        name=payload.name,
        contact_person=payload.contact_person,
        phone=payload.phone,
        email=payload.email,
        address=payload.address,
        notes=payload.notes,
        is_archived=False,
    )
    db.add(supplier)
    db.flush()
    record_activity(
        db,
        action_type="supplier.created",
        category="supplier",
        entity_type="supplier",
        entity_id=supplier.id,
        entity_reference=supplier.name,
        summary=f"Created supplier {supplier.name}",
        operator_name=operator_name,
        after_data=snapshot_supplier(supplier),
    )
    db.commit()
    db.refresh(supplier)
    return _to_supplier_read(supplier, duplicate_warnings=warnings)


def update_supplier(
    db: Session,
    supplier_id: int,
    payload: SupplierUpdate,
    *,
    operator_name: str | None = None,
) -> SupplierRead:
    supplier = get_supplier_or_404(db, supplier_id)
    before_snap = snapshot_supplier(supplier)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(supplier, field, value)

    warnings = find_duplicate_matches(
        db,
        name=supplier.name,
        phone=supplier.phone,
        email=supplier.email,
        exclude_supplier_id=supplier.id,
    )
    record_activity(
        db,
        action_type="supplier.updated",
        category="supplier",
        entity_type="supplier",
        entity_id=supplier.id,
        entity_reference=supplier.name,
        summary=f"Updated supplier {supplier.name}",
        operator_name=operator_name,
        before_data=before_snap,
        after_data=snapshot_supplier(supplier),
    )
    db.commit()
    db.refresh(supplier)
    return _to_supplier_read(supplier, duplicate_warnings=warnings)


def archive_supplier(
    db: Session, supplier_id: int, *, operator_name: str | None = None
) -> SupplierRead:
    supplier = get_supplier_or_404(db, supplier_id)
    if not supplier.is_archived:
        before_snap = snapshot_supplier(supplier)
        supplier.is_archived = True
        supplier.archived_at = datetime.now(timezone.utc)
        record_activity(
            db,
            action_type="supplier.archived",
            category="supplier",
            entity_type="supplier",
            entity_id=supplier.id,
            entity_reference=supplier.name,
            summary=f"Archived supplier {supplier.name}",
            operator_name=operator_name,
            before_data=before_snap,
            after_data=snapshot_supplier(supplier),
        )
        db.commit()
        db.refresh(supplier)
    return _to_supplier_read(supplier)


def restore_supplier(
    db: Session, supplier_id: int, *, operator_name: str | None = None
) -> SupplierRead:
    supplier = get_supplier_or_404(db, supplier_id)
    if supplier.is_archived:
        before_snap = snapshot_supplier(supplier)
        supplier.is_archived = False
        supplier.archived_at = None
        record_activity(
            db,
            action_type="supplier.restored",
            category="supplier",
            entity_type="supplier",
            entity_id=supplier.id,
            entity_reference=supplier.name,
            summary=f"Restored supplier {supplier.name}",
            operator_name=operator_name,
            before_data=before_snap,
            after_data=snapshot_supplier(supplier),
        )
        db.commit()
        db.refresh(supplier)
    return _to_supplier_read(supplier)


def _get_supplier_summary(db: Session) -> SupplierSummary:
    total_all = db.scalar(select(func.count(Supplier.id))) or 0
    active_count = (
        db.scalar(select(func.count(Supplier.id)).where(Supplier.is_archived.is_(False)))
        or 0
    )
    return SupplierSummary(
        total_all=total_all,
        active_count=active_count,
        archived_count=total_all - active_count,
    )


SORT_COLUMNS = {
    "name": Supplier.name,
    "created_at": Supplier.created_at,
    "updated_at": Supplier.updated_at,
}


def list_suppliers(
    db: Session,
    *,
    search: str | None = None,
    status_filter: SupplierStatusFilter = "active",
    sort_by: SupplierSortBy = "name",
    sort_order: SortOrder = "asc",
    page: int = 1,
    page_size: int = 20,
) -> SupplierListResponse:
    stmt = select(Supplier)

    if status_filter == "active":
        stmt = stmt.where(Supplier.is_archived.is_(False))
    elif status_filter == "archived":
        stmt = stmt.where(Supplier.is_archived.is_(True))

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Supplier.name.ilike(pattern),
                Supplier.contact_person.ilike(pattern),
                Supplier.phone.ilike(pattern),
                Supplier.email.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    sort_col = SORT_COLUMNS[sort_by]
    order_fn = asc if sort_order == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col), desc(Supplier.id))

    offset = (page - 1) * page_size
    rows = list(db.scalars(stmt.offset(offset).limit(page_size)).all())
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return SupplierListResponse(
        items=[_to_supplier_read(item) for item in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=_get_supplier_summary(db),
    )
