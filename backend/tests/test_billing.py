from decimal import Decimal
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.invoice import Invoice, Payment
from app.models.product import Product
from app.models.stock_movement import StockMovement


def _create_stocked_product(
    client: TestClient,
    *,
    name: str = "Product 1",
    sku: str = "POS-001",
    selling_price: str = "25.00",
    initial_stock: str = "20",
) -> int:
    res = client.post(
        "/api/products",
        json={
            "name": name,
            "sku": sku,
            "unit": "pcs",
            "purchase_price": "10.00",
            "selling_price": selling_price,
            "min_stock_threshold": "5",
        },
    )
    assert res.status_code == 201
    pid = int(res.json()["id"])

    if Decimal(initial_stock) > 0:
        adj = client.post(
            "/api/stock-adjustments",
            json={
                "product_id": pid,
                "adjustment_type": "increase",
                "quantity": initial_stock,
                "reason": "Opening stock for POS test",
            },
        )
        assert adj.status_code == 201
    return pid


def _create_customer(client: TestClient, name: str = "Customer 1") -> int:
    res = client.post("/api/customers", json={"name": name, "phone": "+1-555-0301"})
    assert res.status_code == 201
    return int(res.json()["id"])


def test_successful_checkout_with_discounts_tax_cash_change_and_ledger(
    client: TestClient, db_session: Session
) -> None:
    p1 = _create_stocked_product(client, name="Product 1", sku="POS-1", selling_price="25.00", initial_stock="10")
    p2 = _create_stocked_product(client, name="Product 2", sku="POS-2", selling_price="10.00", initial_stock="5")
    cid = _create_customer(client, "Customer Alpha")

    # Line 1: 2 * 25.00 - 5.00 = 45.00
    # Line 2: 3 * 10.00 = 30.00
    # Subtotal = 75.00, Order Discount = 5.00 -> Taxable = 70.00
    # Tax 10% = 7.00 -> Total = 77.00
    # Cash paid 100.00 -> Change = 23.00
    res = client.post(
        "/api/billing/checkout",
        json={
            "customer_id": cid,
            "items": [
                {"product_id": p1, "quantity": "2", "discount_amount": "5.00"},
                {"product_id": p2, "quantity": "3"},
            ],
            "discount_amount": "5.00",
            "tax_rate": "10.00",
            "payment_method": "cash",
            "paid_amount": "100.00",
            "created_by": "Cashier 1",
            "idempotency_key": "pos-idem-1",
        },
    )
    assert res.status_code == 201
    inv = res.json()
    assert inv["invoice_number"].startswith("INV-")
    assert inv["customer_name"] == "Customer Alpha"
    assert inv["payment_status"] == "paid"
    assert Decimal(inv["subtotal_amount"]) == Decimal("75.00")
    assert Decimal(inv["tax_amount"]) == Decimal("7.00")
    assert Decimal(inv["total_amount"]) == Decimal("77.00")
    assert Decimal(inv["paid_amount"]) == Decimal("77.00")
    assert Decimal(inv["change_amount"]) == Decimal("23.00")
    assert Decimal(inv["balance_due"]) == Decimal("0.00")
    assert inv["payments"][0]["is_verified"] is True

    # Stock deducted and StockMovement(sale) created
    assert db_session.get(Product, p1).stock_quantity == Decimal("8.000")  # type: ignore[union-attr]
    assert db_session.get(Product, p2).stock_quantity == Decimal("2.000")  # type: ignore[union-attr]

    mov_res = client.get("/api/stock-movements?movement_type=sale")
    assert mov_res.status_code == 200
    assert mov_res.json()["total"] == 2
    assert mov_res.json()["items"][0]["reference_id"] == inv["invoice_number"]

    # Historical snapshots preserved even if customer or product is edited later
    client.patch(f"/api/customers/{cid}", json={"name": "Customer Renamed"})
    client.patch(f"/api/products/{p1}", json={"name": "Product Renamed", "selling_price": "99.00"})
    db_inv = db_session.get(Invoice, inv["id"])
    assert db_inv is not None
    assert db_inv.customer_name_snapshot == "Customer Alpha"
    assert db_inv.items[0].product_name_snapshot == "Product 1"
    assert db_inv.items[0].unit_price == Decimal("25.00")

    # Dashboard reflects today's sales
    dash = client.get("/api/dashboard/summary").json()
    assert Decimal(str(dash["metrics"]["todays_sales"]["value"])) == Decimal("77.00")
    assert dash["metrics"]["todays_invoices"]["value"] == 1
    assert len(dash["recent_sales"]["items"]) == 1


def test_walk_in_upi_partial_payment_and_unverified_flag(client: TestClient) -> None:
    p1 = _create_stocked_product(client, sku="POS-UPI", selling_price="50.00", initial_stock="5")
    res = client.post(
        "/api/billing/checkout",
        json={
            "items": [{"product_id": p1, "quantity": "2"}],
            "payment_method": "upi",
            "paid_amount": "60.00",
            "payment_reference": "UPI-REF-99",
        },
    )
    assert res.status_code == 201
    inv = res.json()
    assert inv["customer_name"] == "Walk-in Customer"
    assert inv["payment_status"] == "partial"
    assert Decimal(inv["total_amount"]) == Decimal("100.00")
    assert Decimal(inv["paid_amount"]) == Decimal("60.00")
    assert Decimal(inv["balance_due"]) == Decimal("40.00")
    # UPI must NOT be falsely marked verified without a payment gateway
    assert inv["payments"][0]["is_verified"] is False


def test_checkout_validation_and_stock_guards(client: TestClient) -> None:
    p1 = _create_stocked_product(client, sku="POS-GUARD", selling_price="10.00", initial_stock="3")
    p_zero = _create_stocked_product(client, sku="POS-ZERO", selling_price="10.00", initial_stock="0")
    cid = _create_customer(client)

    # Insufficient stock
    assert (
        client.post(
            "/api/billing/checkout",
            json={"items": [{"product_id": p1, "quantity": "4"}]},
        ).status_code
        == 400
    )

    # Zero stock product
    assert (
        client.post(
            "/api/billing/checkout",
            json={"items": [{"product_id": p_zero, "quantity": "1"}]},
        ).status_code
        == 400
    )

    # Duplicate product lines
    assert (
        client.post(
            "/api/billing/checkout",
            json={
                "items": [
                    {"product_id": p1, "quantity": "1"},
                    {"product_id": p1, "quantity": "1"},
                ]
            },
        ).status_code
        == 400
    )

    # Archived product rejected
    client.post(f"/api/products/{p1}/archive")
    assert (
        client.post(
            "/api/billing/checkout",
            json={"items": [{"product_id": p1, "quantity": "1"}]},
        ).status_code
        == 400
    )
    client.post(f"/api/products/{p1}/restore")

    # Archived customer rejected
    client.post(f"/api/customers/{cid}/archive")
    assert (
        client.post(
            "/api/billing/checkout",
            json={"customer_id": cid, "items": [{"product_id": p1, "quantity": "1"}]},
        ).status_code
        == 400
    )


def test_duplicate_checkout_idempotency_rejected(
    client: TestClient, db_session: Session
) -> None:
    p1 = _create_stocked_product(client, sku="POS-IDEM", initial_stock="5")
    payload = {
        "items": [{"product_id": p1, "quantity": "2"}],
        "idempotency_key": "checkout-idem-1",
    }
    first = client.post("/api/billing/checkout", json=payload)
    assert first.status_code == 201

    second = client.post("/api/billing/checkout", json=payload)
    assert second.status_code == 409
    assert db_session.get(Product, p1).stock_quantity == Decimal("3.000")  # type: ignore[union-attr]


def test_checkout_atomic_rollback_on_commit_failure(
    client: TestClient, db_session: Session
) -> None:
    p1 = _create_stocked_product(client, sku="POS-RB", initial_stock="5")

    with patch.object(db_session, "commit", side_effect=SQLAlchemyError("Simulated DB error")):
        res = client.post(
            "/api/billing/checkout",
            json={"items": [{"product_id": p1, "quantity": "2"}]},
        )
    assert res.status_code == 500

    assert db_session.get(Product, p1).stock_quantity == Decimal("5.000")  # type: ignore[union-attr]
    assert db_session.scalar(select(func.count(Invoice.id))) == 0
    assert db_session.scalar(select(func.count(Payment.id))) == 0
    assert (
        db_session.scalar(
            select(func.count(StockMovement.id)).where(StockMovement.movement_type == "sale")
        )
        == 0
    )
