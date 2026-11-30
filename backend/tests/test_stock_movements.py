from datetime import date, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient


def _create_product(client: TestClient, name: str, sku: str, unit: str = "pcs") -> int:
    res = client.post(
        "/api/products",
        json={
            "name": name,
            "sku": sku,
            "unit": unit,
            "purchase_price": "10.00",
            "selling_price": "15.00",
            "min_stock_threshold": "5",
        },
    )
    assert res.status_code == 201
    return int(res.json()["id"])


def test_stock_movements_empty(client: TestClient) -> None:
    res = client.get("/api/stock-movements")
    assert res.status_code == 200
    body = res.json()
    assert body["items"] == []
    assert body["total"] == 0
    assert body["summary"] == {
        "total_movements": 0,
        "increase_count": 0,
        "decrease_count": 0,
    }


def test_stock_movements_search_filters_sorting_and_pagination(client: TestClient) -> None:
    p1 = _create_product(client, "Product 1", "MOV-001", "pcs")
    p2 = _create_product(client, "Product 2", "MOV-002", "kg")

    client.post(
        "/api/stock-adjustments",
        json={
            "product_id": p1,
            "adjustment_type": "increase",
            "quantity": "10",
            "reason": "Opening count",
            "performed_by": "Alice",
        },
    )
    client.post(
        "/api/stock-adjustments",
        json={
            "product_id": p1,
            "adjustment_type": "decrease",
            "quantity": "3",
            "reason": "Damaged unit",
            "performed_by": "Bob",
        },
    )
    client.post(
        "/api/stock-adjustments",
        json={
            "product_id": p2,
            "adjustment_type": "increase",
            "quantity": "5.5",
            "reason": "Found stock",
            "performed_by": "Alice",
        },
    )

    # All movements
    all_res = client.get("/api/stock-movements")
    assert all_res.status_code == 200
    all_body = all_res.json()
    assert all_body["total"] == 3
    assert all_body["summary"]["increase_count"] == 2
    assert all_body["summary"]["decrease_count"] == 1

    # Search by SKU
    sku_res = client.get("/api/stock-movements?search=MOV-002")
    assert sku_res.status_code == 200
    assert sku_res.json()["total"] == 1
    assert sku_res.json()["items"][0]["unit"] == "kg"

    # Filter by product_id + direction
    prod_dec = client.get(f"/api/stock-movements?product_id={p1}&direction=decrease")
    assert prod_dec.status_code == 200
    assert prod_dec.json()["total"] == 1
    assert Decimal(prod_dec.json()["items"][0]["quantity_delta"]) == Decimal("-3.000")

    # Filter by movement_type + operator
    op_res = client.get(
        "/api/stock-movements?movement_type=adjustment_increase&performed_by=Alice"
    )
    assert op_res.status_code == 200
    assert op_res.json()["total"] == 2

    # Date range filter (today includes all, future excludes all)
    today = date.today().isoformat()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    today_res = client.get(f"/api/stock-movements?date_from={today}&date_to={today}")
    assert today_res.status_code == 200
    assert today_res.json()["total"] == 3

    future_res = client.get(f"/api/stock-movements?date_from={tomorrow}")
    assert future_res.status_code == 200
    assert future_res.json()["total"] == 0

    # Invalid date range
    bad_dates = client.get(f"/api/stock-movements?date_from={tomorrow}&date_to={today}")
    assert bad_dates.status_code == 400

    # Sort & Pagination
    paged = client.get(
        "/api/stock-movements?sort_by=product_name&sort_order=asc&page=1&page_size=2"
    )
    assert paged.status_code == 200
    paged_body = paged.json()
    assert len(paged_body["items"]) == 2
    assert paged_body["total_pages"] == 2
    assert paged_body["items"][0]["product_name"] == "Product 1"


def test_stock_movements_preserve_archived_product_history(client: TestClient) -> None:
    pid = _create_product(client, "Product Archived", "MOV-ARC")
    client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "increase",
            "quantity": "4",
            "reason": "Pre-archive count",
        },
    )
    client.post(f"/api/products/{pid}/archive")

    res = client.get(f"/api/stock-movements?product_id={pid}")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 1
    assert body["items"][0]["product_is_archived"] is True
