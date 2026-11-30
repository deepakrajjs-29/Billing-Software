from fastapi import APIRouter, Depends, Header
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.settings import AppSettingsRead, AppSettingsUpdate
from app.services import settings_service

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=AppSettingsRead)
def get_app_settings(db: Session = Depends(get_db)) -> AppSettingsRead:
    """Return workspace settings, initializing safe defaults if not yet created."""
    return settings_service.get_settings_read(db)


@router.patch("", response_model=AppSettingsRead)
def update_app_settings(
    payload: AppSettingsUpdate,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AppSettingsRead:
    """Update validated workspace settings and record an activity log entry."""
    return settings_service.update_settings(
        db, payload, operator_name=x_operator_name
    )
