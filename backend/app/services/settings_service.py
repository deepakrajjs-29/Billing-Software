from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.app_settings import AppSettings
from app.schemas.settings import AppSettingsRead, AppSettingsUpdate
from app.services.activity_service import record_activity


def _snapshot_settings(s: AppSettings) -> dict[str, object]:
    """Explicit allowlist for settings activity snapshots."""
    return {
        "business_name": s.business_name,
        "business_tagline": s.business_tagline,
        "tax_identifier": s.tax_identifier,
        "currency_code": s.currency_code,
        "default_tax_rate": str(s.default_tax_rate),
        "max_line_discount_pct": str(s.max_line_discount_pct),
        "max_order_discount_pct": str(s.max_order_discount_pct),
        "invoice_prefix": s.invoice_prefix,
        "invoice_footer_note": s.invoice_footer_note,
        "default_operator_name": s.default_operator_name,
    }


def _to_read(s: AppSettings) -> AppSettingsRead:
    return AppSettingsRead(
        business_name=s.business_name,
        business_tagline=s.business_tagline,
        business_address=s.business_address,
        business_phone=s.business_phone,
        tax_identifier=s.tax_identifier,
        currency_code=s.currency_code,
        currency_symbol=s.currency_symbol,
        locale=s.locale,
        default_tax_rate=s.default_tax_rate,
        max_line_discount_pct=s.max_line_discount_pct,
        max_order_discount_pct=s.max_order_discount_pct,
        invoice_prefix=s.invoice_prefix,
        invoice_footer_note=s.invoice_footer_note,
        default_operator_name=s.default_operator_name,
        updated_at=s.updated_at,
    )


def get_or_create_settings_model(db: Session) -> AppSettings:
    """Concurrency-safe singleton settings lookup using ON CONFLICT DO NOTHING."""
    row = db.scalar(select(AppSettings).where(AppSettings.id == 1))
    if row is not None:
        return row

    stmt = (
        pg_insert(AppSettings)
        .values(
            id=1,
            business_name="Billingg Workspace",
            currency_code="INR",
            currency_symbol="₹",
            locale="en-IN",
            default_tax_rate=Decimal("0.00"),
            max_line_discount_pct=Decimal("100.00"),
            max_order_discount_pct=Decimal("100.00"),
            invoice_prefix="INV",
        )
        .on_conflict_do_nothing(index_elements=["id"])
    )
    db.execute(stmt)
    db.flush()

    row = db.scalar(select(AppSettings).where(AppSettings.id == 1))
    assert row is not None
    return row


def get_settings_read(db: Session) -> AppSettingsRead:
    """Read singleton settings, initializing defaults safely if missing."""
    existing = db.scalar(select(AppSettings).where(AppSettings.id == 1))
    if existing is None:
        existing = get_or_create_settings_model(db)
        db.commit()
        db.refresh(existing)
    return _to_read(existing)


def update_settings(
    db: Session,
    payload: AppSettingsUpdate,
    *,
    operator_name: str | None = None,
) -> AppSettingsRead:
    """Validate and update singleton workspace settings, logging allowlisted diffs."""
    settings_row = get_or_create_settings_model(db)
    before_snap = _snapshot_settings(settings_row)

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(settings_row, field, value)

    effective_operator = operator_name or settings_row.default_operator_name
    record_activity(
        db,
        action_type="settings.updated",
        category="settings",
        entity_type="settings",
        entity_id=1,
        entity_reference=settings_row.business_name,
        summary=f"Updated workspace settings ({', '.join(updates.keys()) or 'no changes'})",
        operator_name=effective_operator,
        before_data=before_snap,
        after_data=_snapshot_settings(settings_row),
    )
    db.commit()
    db.refresh(settings_row)
    return _to_read(settings_row)
