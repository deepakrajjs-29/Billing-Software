from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.models.product import Product
from app.models.stock_movement import StockMovement
from app.schemas.stock_adjustment import StockAdjustmentCreate, StockAdjustmentRead
from app.services.activity_service import record_activity, snapshot_stock_adjustment


def _to_adjustment_read(movement: StockMovement, product: Product) -> StockAdjustmentRead:
    adjustment_type = "increase" if movement.quantity_delta > 0 else "decrease"
    return StockAdjustmentRead(
        id=movement.id,
        product_id=movement.product_id,
        product_name=product.name,
        product_sku=product.sku,
        unit=product.unit,
        movement_type=movement.movement_type,
        adjustment_type=adjustment_type,
        quantity_delta=movement.quantity_delta,
        previous_quantity=movement.previous_quantity,
        resulting_quantity=movement.resulting_quantity,
        reason=movement.reason,
        notes=movement.notes,
        performed_by=movement.performed_by,
        created_at=movement.created_at,
    )


def create_stock_adjustment(
    db: Session,
    payload: StockAdjustmentCreate,
) -> StockAdjustmentRead:
    """
    Atomically adjust a product's stock quantity and record a StockMovement ledger entry.

    Uses row-level locking (SELECT ... FOR UPDATE) and idempotency_key protection
    to prevent race conditions, duplicate submissions, and negative stock balances.
    """
    if payload.idempotency_key:
        existing = db.scalar(
            select(StockMovement).where(
                StockMovement.idempotency_key == payload.idempotency_key
            )
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This stock adjustment request has already been processed.",
            )

    try:
        product = db.scalar(
            select(Product)
            .where(Product.id == payload.product_id)
            .with_for_update()
        )
        if product is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Product not found.",
            )
        if product.is_archived:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Archived products cannot be adjusted. Restore the product first.",
            )

        delta = (
            payload.quantity
            if payload.adjustment_type == "increase"
            else -payload.quantity
        )
        previous_qty = Decimal(product.stock_quantity)
        resulting_qty = (previous_qty + delta).quantize(Decimal("0.001"))

        if resulting_qty < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Insufficient stock. Current stock is {previous_qty} {product.unit}; "
                    f"cannot decrease by {payload.quantity}."
                ),
            )

        movement = StockMovement(
            product_id=product.id,
            movement_type=(
                "adjustment_increase"
                if payload.adjustment_type == "increase"
                else "adjustment_decrease"
            ),
            quantity_delta=delta.quantize(Decimal("0.001")),
            previous_quantity=previous_qty,
            resulting_quantity=resulting_qty,
            reason=payload.reason,
            notes=payload.notes,
            reference_type="stock_adjustment",
            idempotency_key=payload.idempotency_key,
            performed_by=payload.performed_by,
        )

        product.stock_quantity = resulting_qty
        db.add(movement)
        db.flush()
        record_activity(
            db,
            action_type="stock.adjusted",
            category="inventory",
            entity_type="stock_adjustment",
            entity_id=movement.id,
            entity_reference=product.sku,
            summary=f"Adjusted {product.name} ({product.sku}) by {movement.quantity_delta} ({payload.reason})",
            operator_name=payload.performed_by,
            idempotency_key=payload.idempotency_key,
            before_data={"stock_quantity": str(previous_qty)},
            after_data=snapshot_stock_adjustment(movement),
        )
        db.commit()
        db.refresh(movement)
        db.refresh(product)
        return _to_adjustment_read(movement, product)

    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate or conflicting stock adjustment request.",
        ) from None
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to record stock adjustment due to a database error.",
        ) from None


def list_recent_adjustments(
    db: Session,
    *,
    product_id: int | None = None,
    limit: int = 15,
) -> list[StockAdjustmentRead]:
    """Return recent stock adjustment records for the Stock Adjustment workflow."""
    stmt = (
        select(StockMovement)
        .options(joinedload(StockMovement.product))
        .where(
            StockMovement.movement_type.in_(
                ["adjustment_increase", "adjustment_decrease"]
            )
        )
    )
    if product_id is not None:
        stmt = stmt.where(StockMovement.product_id == product_id)

    stmt = stmt.order_by(desc(StockMovement.created_at), desc(StockMovement.id)).limit(limit)
    rows = list(db.scalars(stmt).unique().all())
    return [_to_adjustment_read(row, row.product) for row in rows]
