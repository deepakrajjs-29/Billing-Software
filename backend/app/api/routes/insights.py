from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.insights import BusinessInsightsResponse, InsightsPeriod
from app.services import insights_service

router = APIRouter(prefix="/insights", tags=["insights"])


@router.get("", response_model=BusinessInsightsResponse)
def get_business_insights(
    period: InsightsPeriod = Query(default="30d"),
    db: Session = Depends(get_db),
) -> BusinessInsightsResponse:
    """Return read-only business insights, period comparisons, and actionable alerts."""
    return insights_service.get_business_insights(db, period=period)
