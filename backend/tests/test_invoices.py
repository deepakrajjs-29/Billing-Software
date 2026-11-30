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
            "reason": "Setup stock",
        },
    )
    return pid


def _setup_customer(client: TestClient, name: str, phone: str) -> int:
    return int(
        client.post("/api/customers", json={"name": name, "phone": phone}).json()["id"]
    )


def test_invoices_list_empty(client: TestClient) -> None:
    res = client.get("/api/invoices")
    assert res.status_code == 200
    body = res.json()
    assert body["items"] == []
    assert body["total"] == 0
    assert body["summary"]["total_invoices"] == 0
    assert Decimal(body["summary"]["total_sales"]) == Decimal("0.00")


def test_invoices_search_filters_sorting_pagination_and_details(
    client: TestClient,
) -> None:
    p1 = _setup_product(client, "Product 1", "INV-P1", "50.00", "20")
    c1 = _setup_customer(client, "Alpha Buyer", "+1-555-7777")

    inv1 = client.post(
        "/api/billing/checkout",
        json={
            "customer_id": c1,
            "items": [{"product_id": p1, "quantity": "2"}],
            "payment_method": "cash",
            "paid_amount": "100.00",
        },
    ).json()
    inv2 = client.post(
        "/api/billing/checkout",
        json={
            "items": [{"product_id": p1, "quantity": "1"}],
            "payment_method": "upi",
            "paid_amount": "20.00",
        },
    ).json()

    # Summary & list
    all_res = client.get("/api/invoices")
    assert all_res.status_code == 200
    body = all_res.json()
    assert body["total"] == 2
    assert Decimal(body["summary"]["total_sales"]) == Decimal("150.00")
    assert Decimal(body["summary"]["total_paid"]) == Decimal("120.00")
    assert Decimal(body["summary"]["total_balance_due"]) == Decimal("30.00")

    # Search by customer phone
    phone_res = client.get("/api/invoices?search=7777")
    assert phone_res.status_code == 200
    assert phone_res.json()["total"] == 1
    assert phone_res.json()["items"][0]["invoice_number"] == inv1["invoice_number"]

    # Filter by payment_status & payment_method
    partial_upi = client.get("/api/invoices?payment_status=partial&payment_method=upi")
    assert partial_upi.status_code == 200
    assert partial_upi.json()["total"] == 1
    assert partial_upi.json()["items"][0]["id"] == inv2["id"]

    # Filter by customer_id
    cust_res = client.get(f"/api/invoices?customer_id={c1}")
    assert cust_res.status_code == 200
    assert cust_res.json()["total"] == 1

    # Date range filter
    today = date.today().isoformat()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    assert client.get(f"/api/invoices?date_from={today}&date_to={today}").json()["total"] == 2
    assert client.get(f"/api/invoices?date_from={tomorrow}").json()["total"] == 0
    assert (
        client.get(f"/api/invoices?date_from={tomorrow}&date_to={today}").status_code
        == 400
    )

    # Sorting & pagination
    paged = client.get("/api/invoices?sort_by=total_amount&sort_order=asc&page=1&page_size=1")
    assert paged.status_code == 200
    assert paged.json()["total_pages"] == 2
    assert paged.json()["items"][0]["id"] == inv2["id"]

    # Details & archived customer/product snapshot preservation
    client.post(f"/api/customers/{c1}/archive")
    client.post(f"/api/products/{p1}/archive")
    detail = client.get(f"/api/invoices/{inv1['id']}")
    assert detail.status_code == 200
    assert detail.json()["customer_name"] == "Alpha Buyer"
    assert detail.json()["items"][0]["product_name"] == "Product 1"
    assert client.get("/api/invoices/999999").status_code == 404
