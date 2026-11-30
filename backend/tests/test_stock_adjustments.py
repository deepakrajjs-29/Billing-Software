from decimal import Decimal
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.product import Product
from app.models.stock_movement import StockMovement


def _create_product(client: TestClient, sku: str = "ADJ-001") -> dict[str, object]:
    res = client.post(
        "/api/products",
        json={
            "name": "Product 1",
            "sku": sku,
            "unit": "pcs",
            "purchase_price": "10.00",
            "selling_price": "15.00",
            "min_stock_threshold": "5",
        },
    )
    assert res.status_code == 201
    return res.json()


def test_stock_increase_updates_stock_and_records_movement(
    client: TestClient, db_session: Session
) -> None:
    product = _create_product(client)
    pid = product["id"]

    res = client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "increase",
            "quantity": "12.500",
            "reason": "Opening stock count",
            "notes": "Initial shelf count",
            "performed_by": "Alex",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert Decimal(body["previous_quantity"]) == Decimal("0.000")
    assert Decimal(body["quantity_delta"]) == Decimal("12.500")
    assert Decimal(body["resulting_quantity"]) == Decimal("12.500")
    assert body["movement_type"] == "adjustment_increase"
    assert body["performed_by"] == "Alex"

    # Inventory Overview and Dashboard reflect updated stock immediately
    inv = client.get("/api/inventory/overview").json()
    assert Decimal(inv["summary"]["total_stock_quantity"]) == Decimal("12.500")
    assert Decimal(inv["summary"]["total_inventory_value"]) == Decimal("125.00")
    assert inv["items"][0]["last_movement_at"] is not None

    dash = client.get("/api/dashboard/summary").json()
    assert Decimal(str(dash["metrics"]["total_stock_value"]["value"])) == Decimal("125.00")
    assert dash["stock_overview"]["healthy_count"] == 1

    count = db_session.scalar(
        select(func.count(StockMovement.id)).where(StockMovement.product_id == pid)
    )
    assert count == 1


def test_stock_decrease_succeeds_and_prevents_negative_stock(
    client: TestClient, db_session: Session
) -> None:
    product = _create_product(client, sku="ADJ-002")
    pid = product["id"]

    inc = client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "increase",
            "quantity": "10",
            "reason": "Initial stock",
        },
    )
    assert inc.status_code == 201

    dec = client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "decrease",
            "quantity": "4",
            "reason": "Damaged units",
        },
    )
    assert dec.status_code == 201
    assert Decimal(dec.json()["resulting_quantity"]) == Decimal("6.000")
    assert Decimal(dec.json()["quantity_delta"]) == Decimal("-4.000")

    # Attempt to decrease below 0
    over_dec = client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "decrease",
            "quantity": "7",
            "reason": "Over-deduction test",
        },
    )
    assert over_dec.status_code == 400

    db_product = db_session.get(Product, pid)
    assert db_product is not None
    assert db_product.stock_quantity == Decimal("6.000")


def test_stock_adjustment_validation_errors(client: TestClient) -> None:
    product = _create_product(client, sku="ADJ-003")
    pid = product["id"]

    # Blank reason
    res_reason = client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "increase",
            "quantity": "5",
            "reason": "   ",
        },
    )
    assert res_reason.status_code == 422

    # Non-positive quantity
    res_qty = client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "increase",
            "quantity": "0",
            "reason": "Zero test",
        },
    )
    assert res_qty.status_code == 422

    # Missing product
    res_missing = client.post(
        "/api/stock-adjustments",
        json={
            "product_id": 999999,
            "adjustment_type": "increase",
            "quantity": "5",
            "reason": "Missing product",
        },
    )
    assert res_missing.status_code == 404


def test_archived_product_cannot_be_adjusted(client: TestClient) -> None:
    product = _create_product(client, sku="ADJ-004")
    pid = product["id"]
    client.post(f"/api/products/{pid}/archive")

    res = client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "increase",
            "quantity": "5",
            "reason": "Archived adjustment attempt",
        },
    )
    assert res.status_code == 400


def test_duplicate_idempotency_key_rejected(client: TestClient, db_session: Session) -> None:
    product = _create_product(client, sku="ADJ-005")
    pid = product["id"]

    payload = {
        "product_id": pid,
        "adjustment_type": "increase",
        "quantity": "5",
        "reason": "Idempotent count",
        "idempotency_key": "idem-key-12345",
    }
    first = client.post("/api/stock-adjustments", json=payload)
    assert first.status_code == 201

    second = client.post("/api/stock-adjustments", json=payload)
    assert second.status_code == 409

    db_product = db_session.get(Product, pid)
    assert db_product is not None
    assert db_product.stock_quantity == Decimal("5.000")


def test_atomic_rollback_on_database_commit_failure(
    client: TestClient, db_session: Session
) -> None:
    product = _create_product(client, sku="ADJ-006")
    pid = product["id"]

    with patch.object(db_session, "commit", side_effect=SQLAlchemyError("Simulated DB error")):
        res = client.post(
            "/api/stock-adjustments",
            json={
                "product_id": pid,
                "adjustment_type": "increase",
                "quantity": "10",
                "reason": "Rollback test",
            },
        )
    assert res.status_code == 500

    db_product = db_session.get(Product, pid)
    assert db_product is not None
    assert db_product.stock_quantity == Decimal("0.000")
    movement_count = db_session.scalar(
        select(func.count(StockMovement.id)).where(StockMovement.product_id == pid)
    )
    assert movement_count == 0
