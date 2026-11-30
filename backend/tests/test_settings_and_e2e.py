from datetime import date
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.app_settings import AppSettings
from app.models.invoice import Invoice
from app.models.stock_movement import StockMovement
from app.services.settings_service import get_or_create_settings_model


def test_settings_singleton_init_persistence_and_validation(
    client: TestClient, db_session: Session
) -> None:
    # First read initializes defaults safely
    r1 = client.get("/api/settings")
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["business_name"] == "Billingg Workspace"
    assert b1["currency_code"] == "INR"
    assert b1["invoice_prefix"] == "INV"
    assert Decimal(b1["max_line_discount_pct"]) == Decimal("100.00")

    # Concurrent/repeated initialization does not create duplicate rows
    get_or_create_settings_model(db_session)
    get_or_create_settings_model(db_session)
    assert db_session.scalar(select(func.count(AppSettings.id))) == 1

    # Update settings and verify persistence + activity log
    upd = client.patch(
        "/api/settings",
        json={
            "business_name": "Acme Traders",
            "default_tax_rate": "18.00",
            "max_line_discount_pct": "10.00",
            "max_order_discount_pct": "15.00",
            "invoice_prefix": "acm",
            "default_operator_name": "Priya",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["invoice_prefix"] == "ACM"
    assert upd.json()["business_name"] == "Acme Traders"

    # Subsequent GET never overwrites saved settings with defaults
    r2 = client.get("/api/settings")
    assert r2.status_code == 200
    assert r2.json()["business_name"] == "Acme Traders"
    assert Decimal(r2.json()["default_tax_rate"]) == Decimal("18.00")

    # Dashboard reflects workspace settings
    dash = client.get("/api/dashboard/summary").json()
    assert dash["workspace"]["business_name"] == "Acme Traders"
    assert dash["workspace"]["employee_name"] == "Priya"
    assert dash["workspace"]["currency_code"] == "INR"

    # Activity History recorded settings.updated
    act = client.get("/api/activity", params={"category": "settings"}).json()
    assert act["total"] == 1
    assert act["items"][0]["action_type"] == "settings.updated"

    # Validation checks
    assert client.patch("/api/settings", json={"default_tax_rate": "120"}).status_code == 422
    assert client.patch("/api/settings", json={"max_line_discount_pct": "-1"}).status_code == 422
    assert client.patch("/api/settings", json={"invoice_prefix": "a!"}).status_code == 422


def test_discount_enforcement_invoice_prefix_safety_and_e2e_reconciliation(
    client: TestClient, db_session: Session
) -> None:
    # Setup product & stock
    sup_id = client.post("/api/suppliers", json={"name": "E2E Supplier"}).json()["id"]
    cust_id = client.post("/api/customers", json={"name": "E2E Customer"}).json()["id"]
    p1 = client.post(
        "/api/products",
        json={
            "name": "E2E Item",
            "sku": "E2E-1",
            "unit": "pcs",
            "purchase_price": "40.00",
            "selling_price": "100.00",
            "min_stock_threshold": "2",
        },
    ).json()["id"]

    po = client.post(
        "/api/purchases",
        json={
            "supplier_id": sup_id,
            "purchase_date": date.today().isoformat(),
            "items": [{"product_id": p1, "ordered_quantity": "10", "unit_cost": "50.00"}],
        },
    ).json()
    assert (
        client.post(
            f"/api/purchases/{po['id']}/receive",
            json={"items": [{"purchase_item_id": po["items"][0]["id"], "quantity": "10"}]},
        ).status_code
        == 200
    )

    # 1. Invoice 1 generated with default INV prefix
    inv1 = client.post(
        "/api/billing/checkout",
        json={
            "customer_id": cust_id,
            "items": [{"product_id": p1, "quantity": "1"}],
            "payment_method": "cash",
            "paid_amount": "100.00",
        },
    )
    assert inv1.status_code == 201
    inv1_num = inv1.json()["invoice_number"]
    assert inv1_num.startswith("INV-")

    # 2. Update settings: prefix -> POS, max_line_discount_pct -> 10%, max_order_discount_pct -> 20%
    assert (
        client.patch(
            "/api/settings",
            json={
                "invoice_prefix": "POS",
                "max_line_discount_pct": "10.00",
                "max_order_discount_pct": "20.00",
            },
        ).status_code
        == 200
    )

    # Existing invoice 1 MUST remain INV-...
    assert client.get(f"/api/invoices/{inv1.json()['id']}").json()["invoice_number"] == inv1_num

    # 3. Discount enforcement negative tests (must NOT create invoice or stock movement)
    inv_cnt_before = db_session.scalar(select(func.count(Invoice.id)))
    mov_cnt_before = db_session.scalar(select(func.count(StockMovement.id)))

    # Line discount 15.00 on 100.00 (15% > 10%) -> rejected 400
    bad_line = client.post(
        "/api/billing/checkout",
        json={
            "customer_id": cust_id,
            "items": [{"product_id": p1, "quantity": "1", "discount_amount": "15.00"}],
            "payment_method": "cash",
            "paid_amount": "85.00",
        },
    )
    assert bad_line.status_code == 400

    # Order discount 25.00 on 100.00 (25% > 20%) -> rejected 400
    bad_order = client.post(
        "/api/billing/checkout",
        json={
            "customer_id": cust_id,
            "items": [{"product_id": p1, "quantity": "1"}],
            "discount_amount": "25.00",
            "payment_method": "cash",
            "paid_amount": "75.00",
        },
    )
    assert bad_order.status_code == 400

    assert db_session.scalar(select(func.count(Invoice.id))) == inv_cnt_before
    assert db_session.scalar(select(func.count(StockMovement.id))) == mov_cnt_before

    # 4. Valid checkout within limits uses POS- prefix
    inv2 = client.post(
        "/api/billing/checkout",
        json={
            "customer_id": cust_id,
            "items": [{"product_id": p1, "quantity": "2", "discount_amount": "20.00"}],
            "discount_amount": "10.00",
            "tax_rate": "10.00",
            "payment_method": "cash",
            "paid_amount": "187.00",
        },
    )
    assert inv2.status_code == 201
    assert inv2.json()["invoice_number"].startswith("POS-")

    # 5. Restockable return of 1 unit from inv2
    ret = client.post(
        "/api/sales-returns",
        json={
            "invoice_id": inv2.json()["id"],
            "reason": "Changed mind",
            "refund_method": "cash",
            "items": [
                {"invoice_item_id": inv2.json()["items"][0]["id"], "quantity": "1", "restockable": True}
            ],
        },
    )
    assert ret.status_code == 201

    # 6. Cross-module reconciliation:
    # Stock: +10 (rec) - 1 (inv1) - 2 (inv2) + 1 (ret) = 8.000
    prod_after = client.get(f"/api/products/{p1}").json()
    assert Decimal(prod_after["stock_quantity"]) == Decimal("8.000")

    inv_rep = client.get("/api/reports/inventory").json()
    assert Decimal(inv_rep["summary"]["total_stock_quantity"]) == Decimal("8.000")
    assert Decimal(inv_rep["summary"]["total_inventory_cost_value"]) == Decimal("320.00")  # 8 * 40.00

    pp_rep = client.get("/api/reports/purchases-profit").json()
    assert Decimal(pp_rep["purchase_summary"]["total_received_value"]) == Decimal("500.00")
    # Net sold qty: 1 + 2 - 1 = 2 units @ historical receipt cost 50.00 => net_cogs = 100.00
    assert Decimal(pp_rep["profit_summary"]["net_cogs"]) == Decimal("100.00")
