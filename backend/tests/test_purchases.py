from datetime import date
from decimal import Decimal
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.product import Product
from app.models.purchase import Purchase, PurchaseReceipt
from app.models.stock_movement import StockMovement


def _create_supplier(client: TestClient, name: str = "Supplier 1") -> int:
    res = client.post("/api/suppliers", json={"name": name, "phone": "+1-555-0101"})
    assert res.status_code == 201
    return int(res.json()["id"])


def _create_product(
    client: TestClient,
    name: str = "Product 1",
    sku: str = "PO-PRD-1",
    purchase_price: str = "10.00",
) -> int:
    res = client.post(
        "/api/products",
        json={
            "name": name,
            "sku": sku,
            "unit": "pcs",
            "purchase_price": purchase_price,
            "selling_price": "20.00",
            "min_stock_threshold": "5",
        },
    )
    assert res.status_code == 201
    return int(res.json()["id"])


def test_create_and_edit_pending_purchase_does_not_change_stock(
    client: TestClient, db_session: Session
) -> None:
    sid = _create_supplier(client)
    p1 = _create_product(client, "Product 1", "PO-01")
    p2 = _create_product(client, "Product 2", "PO-02")

    res = client.post(
        "/api/purchases",
        json={
            "supplier_id": sid,
            "purchase_date": date.today().isoformat(),
            "supplier_reference": "REF-100",
            "created_by": "Alex",
            "items": [
                {"product_id": p1, "ordered_quantity": "10", "unit_cost": "12.50"},
                {"product_id": p2, "ordered_quantity": "4", "unit_cost": "5.00"},
            ],
        },
    )
    assert res.status_code == 201
    po = res.json()
    assert po["status"] == "pending"
    assert Decimal(po["total_amount"]) == Decimal("145.00")
    assert po["distinct_items"] == 2
    assert po["received_at"] is None

    # Stock remains 0 and no stock movements created
    assert db_session.get(Product, p1).stock_quantity == Decimal("0.000")  # type: ignore[union-attr]
    assert db_session.scalar(select(func.count(StockMovement.id))) == 0

    # Edit pending purchase -> still no stock change
    edit_res = client.patch(
        f"/api/purchases/{po['id']}",
        json={
            "items": [{"product_id": p1, "ordered_quantity": "8", "unit_cost": "10.00"}],
        },
    )
    assert edit_res.status_code == 200
    assert Decimal(edit_res.json()["total_amount"]) == Decimal("80.00")
    assert db_session.get(Product, p1).stock_quantity == Decimal("0.000")  # type: ignore[union-attr]
    assert db_session.scalar(select(func.count(StockMovement.id))) == 0


def test_purchase_validation_errors(client: TestClient) -> None:
    sid = _create_supplier(client)
    pid = _create_product(client)

    # Invalid supplier
    assert (
        client.post(
            "/api/purchases",
            json={
                "supplier_id": 999999,
                "purchase_date": date.today().isoformat(),
                "items": [{"product_id": pid, "ordered_quantity": "5", "unit_cost": "10.00"}],
            },
        ).status_code
        == 404
    )

    # Duplicate product lines
    assert (
        client.post(
            "/api/purchases",
            json={
                "supplier_id": sid,
                "purchase_date": date.today().isoformat(),
                "items": [
                    {"product_id": pid, "ordered_quantity": "5", "unit_cost": "10.00"},
                    {"product_id": pid, "ordered_quantity": "2", "unit_cost": "10.00"},
                ],
            },
        ).status_code
        == 400
    )

    # Archived product rejected
    client.post(f"/api/products/{pid}/archive")
    assert (
        client.post(
            "/api/purchases",
            json={
                "supplier_id": sid,
                "purchase_date": date.today().isoformat(),
                "items": [{"product_id": pid, "ordered_quantity": "5", "unit_cost": "10.00"}],
            },
        ).status_code
        == 400
    )

    # Archived supplier rejected
    p2 = _create_product(client, "Product 2", "PO-02")
    client.post(f"/api/suppliers/{sid}/archive")
    assert (
        client.post(
            "/api/purchases",
            json={
                "supplier_id": sid,
                "purchase_date": date.today().isoformat(),
                "items": [{"product_id": p2, "ordered_quantity": "5", "unit_cost": "10.00"}],
            },
        ).status_code
        == 400
    )


def test_full_and_partial_receiving_updates_stock_and_ledger(
    client: TestClient, db_session: Session
) -> None:
    sid = _create_supplier(client, "Supplier Alpha")
    pid = _create_product(client, "Product 1", "REC-01", "10.00")

    po = client.post(
        "/api/purchases",
        json={
            "supplier_id": sid,
            "purchase_date": date.today().isoformat(),
            "items": [{"product_id": pid, "ordered_quantity": "15", "unit_cost": "10.00"}],
        },
    ).json()
    po_id = po["id"]
    item_id = po["items"][0]["id"]

    # Partial receipt of 10
    part1 = client.post(
        f"/api/purchases/{po_id}/receive",
        json={
            "items": [{"purchase_item_id": item_id, "quantity": "10"}],
            "received_by": "Alex",
            "idempotency_key": "rec-key-1",
        },
    )
    assert part1.status_code == 200
    assert part1.json()["status"] == "partially_received"
    assert Decimal(part1.json()["items"][0]["received_quantity"]) == Decimal("10.000")
    assert db_session.get(Product, pid).stock_quantity == Decimal("10.000")  # type: ignore[union-attr]

    # Duplicate idempotency key rejected
    dup = client.post(
        f"/api/purchases/{po_id}/receive",
        json={
            "items": [{"purchase_item_id": item_id, "quantity": "5"}],
            "idempotency_key": "rec-key-1",
        },
    )
    assert dup.status_code == 409

    # Over-receiving rejected
    over = client.post(
        f"/api/purchases/{po_id}/receive",
        json={"items": [{"purchase_item_id": item_id, "quantity": "6"}]},
    )
    assert over.status_code == 400

    # Receive remaining 5 (full remaining)
    part2 = client.post(
        f"/api/purchases/{po_id}/receive",
        json={"received_by": "Alex", "idempotency_key": "rec-key-2"},
    )
    assert part2.status_code == 200
    assert part2.json()["status"] == "received"
    assert part2.json()["received_at"] is not None
    assert len(part2.json()["receipts"]) == 2
    assert db_session.get(Product, pid).stock_quantity == Decimal("15.000")  # type: ignore[union-attr]

    # Receiving again after already received is rejected
    again = client.post(f"/api/purchases/{po_id}/receive", json={})
    assert again.status_code == 400

    # Inventory Overview & Stock Movement History reflect received stock
    inv = client.get("/api/inventory/overview").json()
    assert Decimal(inv["summary"]["total_stock_quantity"]) == Decimal("15.000")

    mov = client.get("/api/stock-movements?movement_type=purchase_receipt").json()
    assert mov["total"] == 2
    assert mov["items"][0]["reference_id"] == po["purchase_number"]

    # Historical snapshot preserved even if supplier/product is renamed
    client.patch(f"/api/suppliers/{sid}", json={"name": "Supplier Renamed"})
    client.patch(f"/api/products/{pid}", json={"name": "Product Renamed"})
    po_after = client.get(f"/api/purchases/{po_id}").json()
    assert po_after["supplier_name"] == "Supplier Alpha"
    assert po_after["items"][0]["product_name"] == "Product 1"


def test_receive_purchase_atomic_rollback_on_commit_failure(
    client: TestClient, db_session: Session
) -> None:
    sid = _create_supplier(client)
    pid = _create_product(client, "Product Rollback", "RB-01")
    po = client.post(
        "/api/purchases",
        json={
            "supplier_id": sid,
            "purchase_date": date.today().isoformat(),
            "items": [{"product_id": pid, "ordered_quantity": "5", "unit_cost": "10.00"}],
        },
    ).json()

    with patch.object(db_session, "commit", side_effect=SQLAlchemyError("Simulated failure")):
        res = client.post(f"/api/purchases/{po['id']}/receive", json={})
    assert res.status_code == 500

    assert db_session.get(Product, pid).stock_quantity == Decimal("0.000")  # type: ignore[union-attr]
    assert db_session.get(Purchase, po["id"]).status == "pending"  # type: ignore[union-attr]
    assert db_session.scalar(select(func.count(StockMovement.id))) == 0
    assert db_session.scalar(select(func.count(PurchaseReceipt.id))) == 0


def test_purchase_list_search_filters_and_cancel(client: TestClient) -> None:
    s1 = _create_supplier(client, "Alpha Co")
    s2 = _create_supplier(client, "Beta Co")
    pid = _create_product(client)

    po1 = client.post(
        "/api/purchases",
        json={
            "supplier_id": s1,
            "purchase_date": date.today().isoformat(),
            "supplier_reference": "ALPHA-99",
            "items": [{"product_id": pid, "ordered_quantity": "2", "unit_cost": "10.00"}],
        },
    ).json()
    po2 = client.post(
        "/api/purchases",
        json={
            "supplier_id": s2,
            "purchase_date": date.today().isoformat(),
            "items": [{"product_id": pid, "ordered_quantity": "3", "unit_cost": "10.00"}],
        },
    ).json()

    client.post(f"/api/purchases/{po2['id']}/cancel")

    res = client.get(f"/api/purchases?search=ALPHA-99&supplier_id={s1}")
    assert res.status_code == 200
    assert res.json()["total"] == 1
    assert res.json()["items"][0]["id"] == po1["id"]

    cancelled_res = client.get("/api/purchases?status=cancelled")
    assert cancelled_res.status_code == 200
    assert cancelled_res.json()["total"] == 1
