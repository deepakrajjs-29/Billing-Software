from datetime import date, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient


def _create_category(client: TestClient, name: str) -> int:
    res = client.post("/api/categories", json={"name": name})
    assert res.status_code == 201
    return int(res.json()["id"])


def _create_product(
    client: TestClient,
    *,
    name: str,
    sku: str,
    category_id: int | None = None,
    purchase_price: str = "10.00",
    selling_price: str = "15.00",
    min_stock_threshold: str = "5",
) -> int:
    res = client.post(
        "/api/products",
        json={
            "name": name,
            "sku": sku,
            "category_id": category_id,
            "unit": "pcs",
            "purchase_price": purchase_price,
            "selling_price": selling_price,
            "min_stock_threshold": min_stock_threshold,
        },
    )
    assert res.status_code == 201
    return int(res.json()["id"])


def test_inventory_report_empty(client: TestClient) -> None:
    res = client.get("/api/reports/inventory")
    assert res.status_code == 200
    body = res.json()
    assert body["summary"]["total_active_products"] == 0
    assert Decimal(body["summary"]["total_stock_quantity"]) == Decimal("0.000")
    assert Decimal(body["summary"]["total_inventory_cost_value"]) == Decimal("0.00")
    assert Decimal(body["summary"]["total_inventory_selling_value"]) == Decimal("0.00")
    assert body["valuation_items"] == []
    assert body["category_valuation"] == []
    assert body["movement_summary"]["total_movements"] == 0
    assert body["movement_trend"] == []
    assert body["low_stock_products"] == []
    assert body["out_of_stock_products"] == []
    assert body["fast_moving_products"] == []
    assert body["slow_moving_products"] == []
    assert body["no_movement_products"] == []


def test_inventory_report_valuation_movements_performance_and_filters(
    client: TestClient,
) -> None:
    cat_a = _create_category(client, "Hardware")
    cat_b = _create_category(client, "Supplies")

    # P1: healthy, fast-moving (lots of outflow via sales)
    p1 = _create_product(
        client,
        name="Alpha Bolt",
        sku="INV-P1",
        category_id=cat_a,
        purchase_price="10.00",
        selling_price="20.00",
        min_stock_threshold="5",
    )
    # P2: low stock, slow-moving (small outflow)
    p2 = _create_product(
        client,
        name="Beta Tape",
        sku="INV-P2",
        category_id=cat_b,
        purchase_price="5.00",
        selling_price="12.00",
        min_stock_threshold="5",
    )
    # P3: out of stock, no movement
    p3 = _create_product(
        client,
        name="Gamma Washer",
        sku="INV-P3",
        category_id=cat_a,
        purchase_price="2.00",
        selling_price="4.00",
        min_stock_threshold="2",
    )
    # P4: archived product with historical movement
    p4 = _create_product(
        client,
        name="Legacy Part",
        sku="INV-P4",
        category_id=cat_b,
        purchase_price="8.00",
        selling_price="16.00",
        min_stock_threshold="1",
    )

    # Stock adjustments: P1 +20, P2 +4, P4 +5
    for pid, qty in [(p1, "20"), (p2, "4"), (p4, "5")]:
        adj_res = client.post(
            "/api/stock-adjustments",
            json={
                "product_id": pid,
                "adjustment_type": "increase",
                "quantity": qty,
                "reason": "Opening stock",
            },
        )
        assert adj_res.status_code == 201

    # Sale on P1 (qty 8) and P2 (qty 1) -> P1=12 (healthy), P2=3 (low_stock)
    sale_res = client.post(
        "/api/billing/checkout",
        json={
            "items": [
                {"product_id": p1, "quantity": "8", "discount_amount": "0"},
                {"product_id": p2, "quantity": "1", "discount_amount": "0"},
            ],
            "discount_amount": "0",
            "tax_rate": "0",
            "payment_method": "cash",
            "paid_amount": "172.00",
        },
    )
    assert sale_res.status_code == 201
    inv = sale_res.json()
    inv_id = inv["id"]
    inv_items = inv["items"]
    p1_item_id = next(item["id"] for item in inv_items if item["product_id"] == p1)

    # Sales return on P1 (qty 2, restockable) -> P1=14
    ret_res = client.post(
        "/api/sales-returns",
        json={
            "invoice_id": inv_id,
            "reason": "Damaged box",
            "refund_method": "cash",
            "refund_amount": "40.00",
            "items": [
                {"invoice_item_id": p1_item_id, "quantity": "2", "restockable": True}
            ],
        },
    )
    assert ret_res.status_code == 201

    # Archive P4
    arch_res = client.post(f"/api/products/{p4}/archive")
    assert arch_res.status_code == 200

    # Full report
    res = client.get("/api/reports/inventory")
    assert res.status_code == 200
    body = res.json()

    # Summary excludes archived P4:
    # Active: P1(14 * 10 = 140 cost, 280 sell), P2(3 * 5 = 15 cost, 36 sell), P3(0)
    summary = body["summary"]
    assert summary["total_active_products"] == 3
    assert summary["archived_products_count"] == 1
    assert Decimal(summary["total_stock_quantity"]) == Decimal("17.000")
    assert Decimal(summary["total_inventory_cost_value"]) == Decimal("155.00")
    assert Decimal(summary["total_inventory_selling_value"]) == Decimal("316.00")
    assert Decimal(summary["potential_gross_margin"]) == Decimal("161.00")
    assert summary["healthy_count"] == 1
    assert summary["low_stock_count"] == 1
    assert summary["out_of_stock_count"] == 1

    # Valuation & category valuation
    assert body["valuation_total"] == 3
    assert len(body["category_valuation"]) == 2
    assert body["category_valuation"][0]["category_name"] == "Hardware"
    assert Decimal(body["category_valuation"][0]["cost_value"]) == Decimal("140.00")

    # Performance sections
    assert [r["product_id"] for r in body["low_stock_products"]] == [p2]
    assert [r["product_id"] for r in body["out_of_stock_products"]] == [p3]
    assert [r["product_id"] for r in body["no_movement_products"]] == [p3]
    assert body["fast_moving_products"][0]["product_id"] == p1
    assert body["slow_moving_products"][0]["product_id"] == p2

    # Movement summary includes archived P4's opening stock (+20 +4 +5 = 29 in; -8 -1 = 9 out; +2 return => 31 in, 9 out, net 22)
    mov = body["movement_summary"]
    assert mov["total_movements"] == 6
    assert Decimal(mov["total_increase_quantity"]) == Decimal("31.000")
    assert Decimal(mov["total_decrease_quantity"]) == Decimal("9.000")
    assert Decimal(mov["net_quantity_change"]) == Decimal("22.000")
    assert Decimal(mov["sale_quantity"]) == Decimal("9.000")
    assert Decimal(mov["sales_return_quantity"]) == Decimal("2.000")
    assert Decimal(mov["adjustment_increase_quantity"]) == Decimal("29.000")
    assert any(r["is_archived"] is True and r["product_id"] == p4 for r in body["movement_by_product"])

    # Include archived + pagination + sorting
    arch_val_res = client.get(
        "/api/reports/inventory",
        params={"include_archived": True, "sort_by": "name", "sort_order": "asc", "page": 1, "page_size": 2},
    )
    assert arch_val_res.status_code == 200
    arch_val = arch_val_res.json()
    assert arch_val["valuation_total"] == 4
    assert arch_val["valuation_total_pages"] == 2
    assert len(arch_val["valuation_items"]) == 2

    # Category & stock_status & movement_type filters
    cat_res = client.get(
        "/api/reports/inventory",
        params={"category_id": cat_b, "stock_status": "low_stock", "movement_type": "sale"},
    )
    assert cat_res.status_code == 200
    cat_body = cat_res.json()
    assert cat_body["valuation_total"] == 1
    assert cat_body["valuation_items"][0]["product_id"] == p2
    assert cat_body["movement_summary"]["total_movements"] == 1
    assert Decimal(cat_body["movement_summary"]["sale_quantity"]) == Decimal("1.000")

    # Date filter & invalid date range
    today = date.today()
    future_res = client.get(
        "/api/reports/inventory",
        params={
            "date_from": (today + timedelta(days=5)).isoformat(),
            "date_to": (today + timedelta(days=10)).isoformat(),
        },
    )
    assert future_res.status_code == 200
    assert future_res.json()["movement_summary"]["total_movements"] == 0

    bad_res = client.get(
        "/api/reports/inventory",
        params={
            "date_from": today.isoformat(),
            "date_to": (today - timedelta(days=1)).isoformat(),
        },
    )
    assert bad_res.status_code == 400
