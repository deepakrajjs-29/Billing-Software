from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.activity_log import ActivityLogDetail, ActivityLogListResponse
from app.services import activity_service

router = APIRouter(prefix="/activity", tags=["activity"])


@router.get("", response_model=ActivityLogListResponse)
def list_activity_logs(
    search: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=40),
    action_type: str | None = Query(default=None, max_length=64),
    entity_type: str | None = Query(default=None, max_length=40),
    operator_name: str | None = Query(default=None, max_length=100),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> ActivityLogListResponse:
    """List read-only activity log entries with search, filters, and pagination."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="date_from cannot be after date_to.",
        )

    return activity_service.list_activities(
        db,
        search=search,
        category=category,
        action_type=action_type,
        entity_type=entity_type,
        operator_name=operator_name,
        date_from=date_from,
        date_to=date_to,
        page=page,
        page_size=page_size,
    )


@router.get("/{activity_id}", response_model=ActivityLogDetail)
def get_activity_detail(
    activity_id: int,
    db: Session = Depends(get_db),
) -> ActivityLogDetail:
    """Return a single read-only activity log entry with allowlisted snapshots."""
    return activity_service.get_activity_detail(db, activity_id)
