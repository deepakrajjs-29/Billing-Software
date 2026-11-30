from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.billing import CheckoutRequest, InvoiceCheckoutRead
from app.services import billing_service

router = APIRouter(prefix="/billing", tags=["billing"])


@router.post("/checkout", response_model=InvoiceCheckoutRead, status_code=status.HTTP_201_CREATED)
def checkout_sale(
    payload: CheckoutRequest,
    x_operator_name: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> InvoiceCheckoutRead:
    """Complete a POS sale, persist invoice snapshots, deduct stock, and record ledger entries."""
    if not payload.created_by and x_operator_name and x_operator_name.strip():
        payload.created_by = x_operator_name.strip()[:100]
    return billing_service.complete_checkout(db, payload)
