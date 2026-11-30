from datetime import date, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient


def test_insights_empty_and_validation(client: TestClient) -> None:
    res = client.get("/api/insights")
    assert res.status_code == 200
    body = res.json()
    assert body["period"] == "30d"
    assert body["has_sufficient_data"] is False
    assert body["alerts"] == []
    assert body["stagnant_products"] == []
    assert body["top_profitable_products"] == []
    for comp in body["comparisons"]:
        assert comp["change_pct"] is None
        assert comp["baseline_note"] == "No prior-period baseline"

    assert client.get("/api/insights", params={"period": "invalid"}).status_code == 422


def test_insights_alerts_comparisons_and_cogs_consistency(client: TestClient) -> None:
    yesterday = (date.today() - timedelta(days=1)).isoformat()

    sup_id = client.post("/api/suppliers", json={"name": "Insight Supplier"}).json()["id"]
    # P1: active, stocked via PO receipt @ 10.00, sold -> fast & profitable
    p1 = client.post(
        "/api/products",
        json={
            "name": "Fast Item",
            "sku": "INS-1",
            "unit": "pcs",
            "purchase_price": "8.00",
            "selling_price": "25.00",
            "min_stock_threshold": "5",
        },
    ).json()["id"]
    # P2: stocked via adjustment (no receipt -> fallback cost), zero outflow -> stagnant & low stock
    p2 = client.post(
        "/api/products",
        json={
            "name": "Stagnant Item",
            "sku": "INS-2",
            "unit": "pcs",
            "purchase_price": "6.00",
            "selling_price": "15.00",
            "min_stock_threshold": "5",
        },
    ).json()["id"]
    # P3: zero stock -> out-of-stock alert
    client.post(
        "/api/products",
        json={
            "name": "Zero Item",
            "sku": "INS-3",
            "unit": "pcs",
            "purchase_price": "4.00",
            "selling_price": "9.00",
            "min_stock_threshold": "2",
        },
    )

    assert (
        client.post(
            "/api/stock-adjustments",
            json={"product_id": p2, "adjustment_type": "increase", "quantity": "3", "reason": "Init"},
        ).status_code
        == 201
    )

    # PO 1: received 10 @ 10.00
    po1 = client.post(
        "/api/purchases",
        json={
            "supplier_id": sup_id,
            "purchase_date": date.today().isoformat(),
            "items": [{"product_id": p1, "ordered_quantity": "10", "unit_cost": "10.00"}],
        },
    ).json()
    assert (
        client.post(
            f"/api/purchases/{po1['id']}/receive",
            json={"items": [{"purchase_item_id": po1["items"][0]["id"], "quantity": "10"}]},
        ).status_code
        == 200
    )

    # PO 2: overdue expected_date < today
    assert (
        client.post(
            "/api/purchases",
            json={
                "supplier_id": sup_id,
                "purchase_date": yesterday,
                "expected_date": yesterday,
                "items": [{"product_id": p1, "ordered_quantity": "5", "unit_cost": "10.00"}],
            },
        ).status_code
        == 201
    )

    # Sale with unverified UPI payment on P1 (qty 4 @ 25.00 = 100.00, COGS = 4 * 10.00 = 40.00)
    assert (
        client.post(
            "/api/billing/checkout",
            json={
                "items": [{"product_id": p1, "quantity": "4"}],
                "payment_method": "upi",
                "paid_amount": "100.00",
            },
        ).status_code
        == 201
    )

    res = client.get("/api/insights", params={"period": "7d"})
    assert res.status_code == 200
    body = res.json()
    assert body["has_sufficient_data"] is True

    alert_keys = {a["key"] for a in body["alerts"]}
    assert {"out_of_stock", "low_stock", "overdue_purchases", "unverified_payments", "stagnant_stock"}.issubset(
        alert_keys
    )

    assert [s["product_id"] for s in body["stagnant_products"]] == [p2]
    assert Decimal(body["stagnant_products"][0]["tied_up_cost_value"]) == Decimal("18.00")

    # Verify COGS consistency with Phase 16 (P1 uses receipt cost 10.00, not product.purchase_price 8.00)
    assert body["top_profitable_products"][0]["product_id"] == p1
    assert Decimal(body["top_profitable_products"][0]["cogs"]) == Decimal("40.00")
    assert Decimal(body["top_profitable_products"][0]["gross_profit"]) == Decimal("60.00")
    assert body["fallback_cost_items_count"] == 0
