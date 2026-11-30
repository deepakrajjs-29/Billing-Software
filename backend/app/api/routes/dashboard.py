from collections.abc import Generator
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, sessionmaker

from app.core.database import get_engine
from app.schemas.dashboard import DashboardPeriod, DashboardSummaryResponse
from app.services.dashboard_service import get_dashboard_summary

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def get_optional_db() -> Generator[Session | None, None, None]:
    """Yield a DB session if configured, or None so dashboard degrades gracefully."""
    engine = get_engine()
    if engine is None:
        yield None
        return

    session_local = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    db = session_local()
    try:
        yield db
    finally:
        db.close()


@router.get("/summary", response_model=DashboardSummaryResponse)
def read_dashboard_summary(
    period: DashboardPeriod = Query(default="7d", description="Time window for sales overview"),
    db: Session | None = Depends(get_optional_db),
) -> DashboardSummaryResponse:
    """Return operational dashboard summary metrics derived from persisted data."""
    return get_dashboard_summary(db=db, period=period)
