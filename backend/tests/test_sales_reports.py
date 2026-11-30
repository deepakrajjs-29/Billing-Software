from datetime import date, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient


def _setup_product(client: TestClient, name: str, sku: str, price: str, stock: str) -> int:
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
            "reason": "Setup",
        },
    )
    return pid


def test_sales_report_empty(client: TestClient) -> None:
    res = client.get("/api/reports/sales")
    assert res.status_code == 200
    body = res.json()
    assert body["summary"]["total_invoices"] == 0
    assert Decimal(body["summary"]["gross_sales"]) == Decimal("0.00")
    assert Decimal(body["summary"]["net_sales"]) == Decimal("0.00")
    assert body["trend"] == []
    assert body["by_product"] == []
    assert body["by_customer"] == []
    assert body["by_payment_method"] == []


def test_sales_report_calculations_returns_filters_and_invalid_dates(
    client: TestClient,
) -> None:
    p1 = _setup_product(client, "Product 1", "REP-P1", "50.00", "20")
    p2 = _setup_product(client, "Product 2", "REP-P2", "20.00", "20")
    c1 = int(client.post("/api/customers", json={"name": "Report Buyer"}).json()["id"])

    # Invoice 1: 2*50 + 1*20 = 120.00, order discount 10.00, tax 10% -> 11.00, total 121.00 (cash)
    inv1 = client.post(
        "/api/billing/checkout",
        json={
            "customer_id": c1,
            "items": [
                {"product_id": p1, "quantity": "2"},
                {"product_id": p2, "quantity": "1"},
            ],
            "discount_amount": "10.00",
            "tax_rate": "10.00",
            "payment_method": "cash",
            "paid_amount": "121.00",
        },
    ).json()

    # Invoice 2: walk-in 1*20 = 20.00 (upi)
    client.post(
        "/api/billing/checkout",
        json={
            "items": [{"product_id": p2, "quantity": "1"}],
            "payment_method": "upi",
            "paid_amount": "20.00",
        },
    )

    # Return 1 of p2 on inv1 (no restock needed for report check)
    client.post(
        "/api/sales-returns",
        json={
            "invoice_id": inv1["id"],
            "items": [
                {
                    "invoice_item_id": inv1["items"][1]["id"],
                    "quantity": "1",
                    "restockable": False,
                }
            ],
            "reason": "Damaged item",
            "refund_method": "cash",
        },
    )

    # Archive product & customer -> historical reports must still include them
    client.post(f"/api/products/{p1}/archive")
    client.post(f"/api/customers/{c1}/archive")

    res = client.get("/api/reports/sales?group_by=day&sort_by=net_sales&sort_order=desc")
    assert res.status_code == 200
    body = res.json()
    s = body["summary"]
    assert s["total_invoices"] == 2
    assert Decimal(s["gross_sales"]) == Decimal("141.00")
    assert Decimal(s["total_discounts"]) == Decimal("10.00")
    assert Decimal(s["total_tax"]) == Decimal("11.00")
    assert Decimal(s["total_quantity_sold"]) == Decimal("4.000")
    assert Decimal(s["total_quantity_returned"]) == Decimal("1.000")
    assert Decimal(s["net_sales"]) == Decimal(s["gross_sales"]) - Decimal(s["total_returns"])

    assert len(body["trend"]) == 1
    assert body["trend"][0]["invoice_count"] == 2
    assert len(body["by_product"]) == 2
    assert len(body["by_customer"]) == 2
    assert len(body["by_payment_method"]) == 2

    upi_row = next(r for r in body["by_payment_method"] if r["payment_method"] == "upi")
    assert upi_row["unverified_count"] == 1
    assert upi_row["verified_count"] == 0

    # Filter by payment_method=upi
    upi_only = client.get("/api/reports/sales?payment_method=upi").json()
    assert upi_only["summary"]["total_invoices"] == 1
    assert Decimal(upi_only["summary"]["gross_sales"]) == Decimal("20.00")

    # Date validation
    today = date.today().isoformat()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    assert client.get(f"/api/reports/sales?date_from={tomorrow}&date_to={today}").status_code == 400
    assert client.get(f"/api/reports/sales?date_from={tomorrow}").json()["summary"]["total_invoices"] == 0
