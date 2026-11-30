from decimal import Decimal
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.product import Product
from app.models.sales_return import RefundRecord, SalesReturn
from app.models.stock_movement import StockMovement


def _create_stocked_product(
    client: TestClient, name: str, sku: str, price: str, stock: str
) -> int:
    pid = int(
        client.post(
            "/api/products",
            json={
                "name": name,
                "sku": sku,
                "unit": "pcs",
                "purchase_price": "5.00",
                "selling_price": price,
                "min_stock_threshold": "1",
            },
        ).json()["id"]
    )
    client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "increase",
            "quantity": stock,
            "reason": "Setup stock",
        },
    )
    return pid


def test_partial_and_multiple_returns_with_restockable_and_non_restockable(
    client: TestClient, db_session: Session
) -> None:
    p1 = _create_stocked_product(client, "Product 1", "RET-P1", "50.00", "10")
    p2 = _create_stocked_product(client, "Product 2", "RET-P2", "20.00", "10")
    cid = int(client.post("/api/customers", json={"name": "Return Buyer"}).json()["id"])

    # Subtotal: 2*50 + 1*20 = 120.00; Order Discount = 12.00 (10%); Taxable = 108.00; Tax 10% = 10.80; Total = 118.80
    inv = client.post(
        "/api/billing/checkout",
        json={
            "customer_id": cid,
            "items": [
                {"product_id": p1, "quantity": "2"},
                {"product_id": p2, "quantity": "1"},
            ],
            "discount_amount": "12.00",
            "tax_rate": "10.00",
            "payment_method": "cash",
            "paid_amount": "118.80",
        },
    ).json()
    inv_id = inv["id"]
    item1_id = inv["items"][0]["id"]
    item2_id = inv["items"][1]["id"]

    # Stock after sale: p1=8, p2=9
    assert db_session.get(Product, p1).stock_quantity == Decimal("8.000")  # type: ignore[union-attr]
    assert db_session.get(Product, p2).stock_quantity == Decimal("9.000")  # type: ignore[union-attr]

    # Return 1 of p1 (restockable=True) -> return_subtotal=50.00, order_disc=5.00, taxable=45.00, tax=4.50, total=49.50
    ret1 = client.post(
        "/api/sales-returns",
        json={
            "invoice_id": inv_id,
            "items": [{"invoice_item_id": item1_id, "quantity": "1", "restockable": True}],
            "reason": "Customer changed mind",
            "refund_method": "cash",
            "created_by": "Clerk 1",
            "idempotency_key": "ret-idem-1",
        },
    )
    assert ret1.status_code == 201
    r1 = ret1.json()
    assert Decimal(r1["return_subtotal"]) == Decimal("50.00")
    assert Decimal(r1["order_discount_adjustment"]) == Decimal("5.00")
    assert Decimal(r1["tax_adjustment"]) == Decimal("4.50")
    assert Decimal(r1["total_return_amount"]) == Decimal("49.50")
    assert r1["refund_status"] == "recorded"
    assert r1["refunds"][0]["is_verified"] is True

    # p1 restocked to 9, StockMovement(sales_return) created
    assert db_session.get(Product, p1).stock_quantity == Decimal("9.000")  # type: ignore[union-attr]
    movs = client.get("/api/stock-movements?movement_type=sales_return").json()
    assert movs["total"] == 1
    assert movs["items"][0]["reference_id"] == r1["return_number"]

    # Duplicate idempotency key rejected
    assert (
        client.post(
            "/api/sales-returns",
            json={
                "invoice_id": inv_id,
                "items": [{"invoice_item_id": item1_id, "quantity": "1", "restockable": True}],
                "reason": "Duplicate",
                "idempotency_key": "ret-idem-1",
            },
        ).status_code
        == 409
    )

    # Excess return rejected (only 1 of p1 remaining)
    assert (
        client.post(
            "/api/sales-returns",
            json={
                "invoice_id": inv_id,
                "items": [{"invoice_item_id": item1_id, "quantity": "2", "restockable": True}],
                "reason": "Too many",
            },
        ).status_code
        == 400
    )

    # Return remaining 1 of p1 (non-restockable) + 1 of p2 (non-restockable) via UPI partial refund
    ret2 = client.post(
        "/api/sales-returns",
        json={
            "invoice_id": inv_id,
            "items": [
                {"invoice_item_id": item1_id, "quantity": "1", "restockable": False},
                {"invoice_item_id": item2_id, "quantity": "1", "restockable": False},
            ],
            "reason": "Damaged item",
            "refund_method": "upi",
            "refund_amount": "50.00",
        },
    )
    assert ret2.status_code == 201
    r2 = ret2.json()
    assert r2["refund_status"] == "partial"
    assert r2["refunds"][0]["is_verified"] is False
    # Non-restockable items must NOT increase stock
    assert db_session.get(Product, p1).stock_quantity == Decimal("9.000")  # type: ignore[union-attr]
    assert db_session.get(Product, p2).stock_quantity == Decimal("9.000")  # type: ignore[union-attr]

    # Eligible invoice now has 0 remaining
    elig = client.get(f"/api/sales-returns/eligible-invoice/{inv_id}").json()
    assert Decimal(elig["remaining_refundable_amount"]) == Decimal("0.00")
    assert Decimal(elig["items"][0]["remaining_returnable_quantity"]) == Decimal("0.000")

    # Archived customer/product snapshot preserved on return detail
    client.post(f"/api/customers/{cid}/archive")
    client.post(f"/api/products/{p1}/archive")
    detail = client.get(f"/api/sales-returns/{r1['id']}").json()
    assert detail["customer_name"] == "Return Buyer"
    assert detail["items"][0]["product_name"] == "Product 1"


def test_refund_limit_validation_and_list_filters(client: TestClient) -> None:
    p1 = _create_stocked_product(client, "Product 1", "RET-LIM", "30.00", "5")
    inv = client.post(
        "/api/billing/checkout",
        json={"items": [{"product_id": p1, "quantity": "2"}], "paid_amount": "60.00"},
    ).json()
    item_id = inv["items"][0]["id"]

    # Refund exceeding return total rejected
    bad_ref = client.post(
        "/api/sales-returns",
        json={
            "invoice_id": inv["id"],
            "items": [{"invoice_item_id": item_id, "quantity": "1", "restockable": True}],
            "reason": "Defective item",
            "refund_amount": "35.00",
        },
    )
    assert bad_ref.status_code == 400

    ok = client.post(
        "/api/sales-returns",
        json={
            "invoice_id": inv["id"],
            "items": [{"invoice_item_id": item_id, "quantity": "1", "restockable": True}],
            "reason": "Defective item",
            "refund_method": "card",
        },
    )
    assert ok.status_code == 201

    list_res = client.get("/api/sales-returns?refund_method=card&search=Defective")
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 1
    assert Decimal(list_res.json()["summary"]["total_return_amount"]) == Decimal("30.00")


def test_sales_return_atomic_rollback_on_commit_failure(
    client: TestClient, db_session: Session
) -> None:
    p1 = _create_stocked_product(client, "Product RB", "RET-RB", "20.00", "5")
    inv = client.post(
        "/api/billing/checkout",
        json={"items": [{"product_id": p1, "quantity": "2"}], "paid_amount": "40.00"},
    ).json()
    item_id = inv["items"][0]["id"]

    with patch.object(db_session, "commit", side_effect=SQLAlchemyError("Simulated DB error")):
        res = client.post(
            "/api/sales-returns",
            json={
                "invoice_id": inv["id"],
                "items": [{"invoice_item_id": item_id, "quantity": "1", "restockable": True}],
                "reason": "Rollback test",
            },
        )
    assert res.status_code == 500
    assert db_session.get(Product, p1).stock_quantity == Decimal("3.000")  # type: ignore[union-attr]
    assert db_session.scalar(select(func.count(SalesReturn.id))) == 0
    assert db_session.scalar(select(func.count(RefundRecord.id))) == 0
    assert (
        db_session.scalar(
            select(func.count(StockMovement.id)).where(
                StockMovement.movement_type == "sales_return"
            )
        )
        == 0
    )
