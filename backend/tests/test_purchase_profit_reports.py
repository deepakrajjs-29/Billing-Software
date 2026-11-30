from datetime import date, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient


def _create_supplier(client: TestClient, name: str) -> int:
    res = client.post("/api/suppliers", json={"name": name})
    assert res.status_code == 201
    return int(res.json()["id"])


def _create_product(
    client: TestClient,
    *,
    name: str,
    sku: str,
    purchase_price: str,
    selling_price: str,
) -> int:
    res = client.post(
        "/api/products",
        json={
            "name": name,
            "sku": sku,
            "unit": "pcs",
            "purchase_price": purchase_price,
            "selling_price": selling_price,
            "min_stock_threshold": "1",
        },
    )
    assert res.status_code == 201
    return int(res.json()["id"])


def test_purchase_profit_report_empty(client: TestClient) -> None:
    res = client.get("/api/reports/purchases-profit")
    assert res.status_code == 200
    body = res.json()
    assert body["purchase_summary"]["total_purchases"] == 0
    assert Decimal(body["purchase_summary"]["total_ordered_amount"]) == Decimal("0.00")
    assert Decimal(body["purchase_summary"]["total_received_value"]) == Decimal("0.00")
    assert body["purchase_trend"] == []
    assert body["supplier_breakdown"] == []
    assert body["status_breakdown"] == []

    assert Decimal(body["profit_summary"]["net_revenue_ex_tax"]) == Decimal("0.00")
    assert Decimal(body["profit_summary"]["net_cogs"]) == Decimal("0.00")
    assert Decimal(body["profit_summary"]["gross_profit"]) == Decimal("0.00")
    assert Decimal(body["profit_summary"]["gross_profit_margin_pct"]) == Decimal("0.00")
    assert body["profit_trend"] == []
    assert body["product_profitability"] == []


def test_purchase_profit_calculations_returns_historical_cogs_and_filters(
    client: TestClient,
) -> None:
    today = date.today()
    five_days_ago = today - timedelta(days=5)

    sup_a = _create_supplier(client, "Alpha Wholesale")
    sup_b = _create_supplier(client, "Beta Legacy")

    # P1 will have historical purchase receipts (10 @ 10.00 and 10 @ 14.00 => avg 12.00)
    p1 = _create_product(
        client, name="Widget One", sku="PP-P1", purchase_price="8.00", selling_price="30.00"
    )
    # P2 will use StockAdjustment (no purchase receipt => fallback to purchase_price 5.00)
    p2 = _create_product(
        client, name="Widget Two", sku="PP-P2", purchase_price="5.00", selling_price="20.00"
    )

    # Stock adjustment for P2 (+10)
    assert (
        client.post(
            "/api/stock-adjustments",
            json={
                "product_id": p2,
                "adjustment_type": "increase",
                "quantity": "10",
                "reason": "Opening balance",
            },
        ).status_code
        == 201
    )

    # PO 1 (dated 5 days ago, received today): 10 * 10.00 = 100.00 (completed)
    po1 = client.post(
        "/api/purchases",
        json={
            "supplier_id": sup_a,
            "purchase_date": five_days_ago.isoformat(),
            "items": [{"product_id": p1, "ordered_quantity": "10", "unit_cost": "10.00"}],
        },
    ).json()
    po1_item_id = po1["items"][0]["id"]
    assert (
        client.post(
            f"/api/purchases/{po1['id']}/receive",
            json={"items": [{"purchase_item_id": po1_item_id, "quantity": "10"}]},
        ).status_code
        == 200
    )

    # PO 2 (dated today, partially received): ordered 20 * 14.00 = 280.00, received 10 * 14.00 = 140.00
    po2 = client.post(
        "/api/purchases",
        json={
            "supplier_id": sup_a,
            "purchase_date": today.isoformat(),
            "items": [
                {"product_id": p1, "ordered_quantity": "20", "unit_cost": "14.00"},
            ],
        },
    ).json()
    po2_item_id = po2["items"][0]["id"]
    assert (
        client.post(
            f"/api/purchases/{po2['id']}/receive",
            json={"items": [{"purchase_item_id": po2_item_id, "quantity": "10"}]},
        ).status_code
        == 200
    )

    # PO 3 (pending): ordered 5 * 5.00 = 25.00 from sup_b
    assert (
        client.post(
            "/api/purchases",
            json={
                "supplier_id": sup_b,
                "purchase_date": today.isoformat(),
                "items": [{"product_id": p2, "ordered_quantity": "5", "unit_cost": "5.00"}],
            },
        ).status_code
        == 201
    )

    # PO 4 (cancelled): ordered 4 * 5.00 = 20.00 from sup_b
    po4 = client.post(
        "/api/purchases",
        json={
            "supplier_id": sup_b,
            "purchase_date": today.isoformat(),
            "items": [{"product_id": p2, "ordered_quantity": "4", "unit_cost": "5.00"}],
        },
    ).json()
    assert client.post(f"/api/purchases/{po4['id']}/cancel").status_code == 200

    # Archive sup_b to verify historical preservation
    assert client.post(f"/api/suppliers/{sup_b}/archive").status_code == 200

    # Sale: P1 qty 5 @ 30.00 (150.00) + P2 qty 4 @ 20.00 (80.00) = subtotal 230.00
    # Order discount 23.00 (10% of subtotal), tax 10% => taxable 207.00, tax 20.70, total 227.70
    # Historical COGS: P1 = 5 * 12.00 = 60.00 (from receipts 10@10 + 10@14); P2 = 4 * 5.00 = 20.00 (fallback)
    sale = client.post(
        "/api/billing/checkout",
        json={
            "items": [
                {"product_id": p1, "quantity": "5", "discount_amount": "0"},
                {"product_id": p2, "quantity": "4", "discount_amount": "0"},
            ],
            "discount_amount": "23.00",
            "tax_rate": "10.00",
            "payment_method": "cash",
            "paid_amount": "227.70",
        },
    )
    assert sale.status_code == 201
    inv = sale.json()
    p1_inv_item_id = next(it["id"] for it in inv["items"] if it["product_id"] == p1)
    p2_inv_item_id = next(it["id"] for it in inv["items"] if it["product_id"] == p2)

    # Return:
    # - P1 qty 1, restockable=True => line_refund_subtotal 30.00, order_disc_adj 3.00 => net rev -27.00, COGS -12.00
    # - P2 qty 1, restockable=False => line_refund_subtotal 20.00, order_disc_adj 2.00 => net rev -18.00, COGS 0.00 (damaged!)
    ret = client.post(
        "/api/sales-returns",
        json={
            "invoice_id": inv["id"],
            "reason": "Mixed return",
            "refund_method": "cash",
            "items": [
                {"invoice_item_id": p1_inv_item_id, "quantity": "1", "restockable": True},
                {"invoice_item_id": p2_inv_item_id, "quantity": "1", "restockable": False},
            ],
        },
    )
    assert ret.status_code == 201

    # Archive P2 to verify historical preservation in product profitability
    assert client.post(f"/api/products/{p2}/archive").status_code == 200

    # 1. Full report check
    res = client.get("/api/reports/purchases-profit")
    assert res.status_code == 200
    body = res.json()

    ps = body["purchase_summary"]
    assert ps["total_purchases"] == 4
    assert ps["pending_count"] == 1
    assert ps["partially_received_count"] == 1
    assert ps["received_count"] == 1
    assert ps["cancelled_count"] == 1
    assert Decimal(ps["total_ordered_amount"]) == Decimal("405.00")  # 100 + 280 + 25
    assert Decimal(ps["total_received_value"]) == Decimal("240.00")  # 100 + 140
    assert Decimal(ps["pending_unreceived_value"]) == Decimal("165.00")  # 10*14 + 5*5
    assert Decimal(ps["cancelled_amount"]) == Decimal("20.00")
    assert any(s["is_archived"] is True and s["supplier_id"] == sup_b for s in body["supplier_breakdown"])

    prof = body["profit_summary"]
    # Ex-tax net revenue: (230 - 23) - (50 - 5) = 207.00 - 45.00 = 162.00
    assert Decimal(prof["net_revenue_ex_tax"]) == Decimal("162.00")
    assert Decimal(prof["gross_cogs"]) == Decimal("80.00")  # 60 + 20
    assert Decimal(prof["returned_restockable_cogs"]) == Decimal("12.00")  # only P1 reversed
    assert Decimal(prof["net_cogs"]) == Decimal("68.00")  # 80 - 12
    assert Decimal(prof["gross_profit"]) == Decimal("94.00")  # 162 - 68
    assert prof["fallback_cost_items_count"] == 1  # P2 used product.purchase_price fallback

    # 2. Purchase date vs Receipt date independence:
    # Filter date_from=today, date_to=today:
    # PO 1 was dated 5 days ago (excluded from ordered_amount), BUT its receipt was created today (included in received_value)!
    today_res = client.get(
        "/api/reports/purchases-profit",
        params={"date_from": today.isoformat(), "date_to": today.isoformat()},
    )
    assert today_res.status_code == 200
    today_ps = today_res.json()["purchase_summary"]
    assert Decimal(today_ps["total_ordered_amount"]) == Decimal("305.00")  # PO2 (280) + PO3 (25)
    assert Decimal(today_ps["total_received_value"]) == Decimal("240.00")  # PO1 receipt (100) + PO2 receipt (140)

    # 3. Supplier filter affects Purchase sections ONLY, NOT Profit sections
    sup_res = client.get("/api/reports/purchases-profit", params={"supplier_id": sup_b})
    assert sup_res.status_code == 200
    assert sup_res.json()["purchase_summary"]["total_purchases"] == 2
    assert Decimal(sup_res.json()["profit_summary"]["gross_profit"]) == Decimal("94.00")

    # 4. Product filter affects both Purchase items and Profit
    p1_res = client.get("/api/reports/purchases-profit", params={"product_id": p1})
    assert p1_res.status_code == 200
    p1_body = p1_res.json()
    assert Decimal(p1_body["purchase_summary"]["total_ordered_amount"]) == Decimal("380.00")
    # P1 net rev: (150 - 15) - (30 - 3) = 135 - 27 = 108.00; net COGS: 60 - 12 = 48.00; profit = 60.00
    assert Decimal(p1_body["profit_summary"]["net_revenue_ex_tax"]) == Decimal("108.00")
    assert Decimal(p1_body["profit_summary"]["net_cogs"]) == Decimal("48.00")
    assert Decimal(p1_body["profit_summary"]["gross_profit"]) == Decimal("60.00")

    # 5. Pagination, sorting & archived product flag
    page_res = client.get(
        "/api/reports/purchases-profit",
        params={"sort_by": "product_name", "sort_order": "asc", "page": 1, "page_size": 1},
    )
    assert page_res.status_code == 200
    assert page_res.json()["product_profit_total"] == 2
    assert page_res.json()["product_profit_total_pages"] == 2
    assert len(page_res.json()["product_profitability"]) == 1

    # 6. Invalid date range
    bad_res = client.get(
        "/api/reports/purchases-profit",
        params={"date_from": today.isoformat(), "date_to": five_days_ago.isoformat()},
    )
    assert bad_res.status_code == 400
