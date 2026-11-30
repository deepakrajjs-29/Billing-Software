from datetime import date, timedelta
import json

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.activity_log import ActivityLog
from app.models.stock_movement import StockMovement
from app.services.activity_service import record_activity


def test_activity_empty_and_read_only_guards(client: TestClient) -> None:
    res = client.get("/api/activity")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 0
    assert body["items"] == []

    assert client.get("/api/activity/999999").status_code == 404
    assert client.post("/api/activity", json={}).status_code == 405
    assert client.put("/api/activity/1", json={}).status_code == 405
    assert client.patch("/api/activity/1", json={}).status_code == 405
    assert client.delete("/api/activity/1").status_code == 405

    today = date.today()
    bad_dates = client.get(
        "/api/activity",
        params={"date_from": today.isoformat(), "date_to": (today - timedelta(days=1)).isoformat()},
    )
    assert bad_dates.status_code == 400


def test_activity_coverage_allowlist_privacy_and_idempotency(
    client: TestClient, db_session: Session
) -> None:
    headers = {"X-Operator-Name": "Alex Admin"}

    # 1. Product create / update / archive / restore
    p_res = client.post(
        "/api/products",
        headers=headers,
        json={
            "name": "Priv Product",
            "sku": "ACT-P1",
            "unit": "pcs",
            "purchase_price": "10.00",
            "selling_price": "20.00",
            "min_stock_threshold": "2",
            "description": "SECRET_DESC_DO_NOT_LOG",
        },
    )
    assert p_res.status_code == 201
    pid = p_res.json()["id"]
    assert client.patch(f"/api/products/{pid}", headers=headers, json={"selling_price": "25.00"}).status_code == 200
    assert client.post(f"/api/products/{pid}/archive", headers=headers).status_code == 200
    assert client.post(f"/api/products/{pid}/restore", headers=headers).status_code == 200

    # 2. Supplier create / update / archive / restore (with PII that MUST be excluded)
    s_res = client.post(
        "/api/suppliers",
        headers=headers,
        json={
            "name": "Sup One",
            "contact_person": "SECRET_CONTACT",
            "phone": "9998887776",
            "email": "secret_sup@example.com",
            "address": "123 Secret Lane",
            "notes": "SECRET_SUP_NOTE",
        },
    )
    assert s_res.status_code == 201
    sid = s_res.json()["id"]
    assert client.patch(f"/api/suppliers/{sid}", headers=headers, json={"name": "Sup One Updated"}).status_code == 200
    assert client.post(f"/api/suppliers/{sid}/archive", headers=headers).status_code == 200
    assert client.post(f"/api/suppliers/{sid}/restore", headers=headers).status_code == 200

    # 3. Customer create / update / archive / restore (with PII that MUST be excluded)
    c_res = client.post(
        "/api/customers",
        headers=headers,
        json={
            "name": "Cust One",
            "phone": "8887776665",
            "email": "secret_cust@example.com",
            "address": "456 Private Rd",
            "notes": "SECRET_CUST_NOTE",
        },
    )
    assert c_res.status_code == 201
    cid = c_res.json()["id"]
    assert client.patch(f"/api/customers/{cid}", headers=headers, json={"name": "Cust One Updated"}).status_code == 200
    assert client.post(f"/api/customers/{cid}/archive", headers=headers).status_code == 200
    assert client.post(f"/api/customers/{cid}/restore", headers=headers).status_code == 200

    # 4. Stock adjustment + idempotency
    adj_payload = {
        "product_id": pid,
        "adjustment_type": "increase",
        "quantity": "10",
        "reason": "Opening stock",
        "notes": "SECRET_ADJ_NOTE",
        "performed_by": "Sam Stock",
        "idempotency_key": "act-adj-1",
    }
    assert client.post("/api/stock-adjustments", json=adj_payload).status_code == 201
    assert client.post("/api/stock-adjustments", json=adj_payload).status_code == 409

    # 5. Purchase create / update / receive (with idempotency) & cancel
    po_res = client.post(
        "/api/purchases",
        json={
            "supplier_id": sid,
            "purchase_date": date.today().isoformat(),
            "supplier_reference": "SECRET_SUP_REF",
            "notes": "SECRET_PO_NOTE",
            "created_by": "Pat Buyer",
            "items": [{"product_id": pid, "ordered_quantity": "5", "unit_cost": "10.00"}],
        },
    )
    assert po_res.status_code == 201
    po = po_res.json()
    assert client.patch(f"/api/purchases/{po['id']}", json={"notes": "Updated note"}).status_code == 200
    rec_payload = {
        "items": [{"purchase_item_id": po["items"][0]["id"], "quantity": "5"}],
        "received_by": "Pat Receiver",
        "idempotency_key": "act-rec-1",
    }
    assert client.post(f"/api/purchases/{po['id']}/receive", json=rec_payload).status_code == 200
    assert client.post(f"/api/purchases/{po['id']}/receive", json=rec_payload).status_code == 409

    po2_res = client.post(
        "/api/purchases",
        json={
            "supplier_id": sid,
            "purchase_date": date.today().isoformat(),
            "items": [{"product_id": pid, "ordered_quantity": "2", "unit_cost": "10.00"}],
        },
    )
    assert client.post(f"/api/purchases/{po2_res.json()['id']}/cancel").status_code == 200

    # 6. Checkout + idempotency
    chk_payload = {
        "customer_id": cid,
        "items": [{"product_id": pid, "quantity": "2"}],
        "payment_method": "upi",
        "paid_amount": "50.00",
        "payment_reference": "SECRET_UPI_TXN_123",
        "notes": "SECRET_INV_NOTE",
        "created_by": "Casey Cashier",
        "idempotency_key": "act-chk-1",
    }
    inv_res = client.post("/api/billing/checkout", json=chk_payload)
    assert inv_res.status_code == 201
    assert client.post("/api/billing/checkout", json=chk_payload).status_code == 409
    inv = inv_res.json()

    # 7. Sales return + idempotency
    ret_payload = {
        "invoice_id": inv["id"],
        "reason": "Defective",
        "refund_method": "upi",
        "refund_reference": "SECRET_REFUND_999",
        "notes": "SECRET_RET_NOTE",
        "created_by": "Casey Cashier",
        "idempotency_key": "act-ret-1",
        "items": [{"invoice_item_id": inv["items"][0]["id"], "quantity": "1", "restockable": True}],
    }
    assert client.post("/api/sales-returns", json=ret_payload).status_code == 201
    assert client.post("/api/sales-returns", json=ret_payload).status_code == 409

    # Verify all action types were recorded once (no duplicates from 409 retries)
    all_res = client.get("/api/activity", params={"page_size": 100})
    assert all_res.status_code == 200
    items = all_res.json()["items"]
    action_types = [it["action_type"] for it in items]

    expected_actions = {
        "product.created",
        "product.updated",
        "product.archived",
        "product.restored",
        "supplier.created",
        "supplier.updated",
        "supplier.archived",
        "supplier.restored",
        "customer.created",
        "customer.updated",
        "customer.archived",
        "customer.restored",
        "stock.adjusted",
        "purchase.created",
        "purchase.updated",
        "purchase.received",
        "purchase.cancelled",
        "invoice.completed",
        "sales_return.created",
    }
    assert expected_actions.issubset(set(action_types))
    assert action_types.count("stock.adjusted") == 1
    assert action_types.count("purchase.received") == 1
    assert action_types.count("invoice.completed") == 1
    assert action_types.count("sales_return.created") == 1

    # Verify whitelist privacy: no PII or secret strings in ANY activity detail
    forbidden = [
        "SECRET_DESC_DO_NOT_LOG",
        "SECRET_CONTACT",
        "9998887776",
        "secret_sup@example.com",
        "123 Secret Lane",
        "SECRET_SUP_NOTE",
        "8887776665",
        "secret_cust@example.com",
        "456 Private Rd",
        "SECRET_CUST_NOTE",
        "SECRET_ADJ_NOTE",
        "SECRET_SUP_REF",
        "SECRET_PO_NOTE",
        "SECRET_UPI_TXN_123",
        "SECRET_INV_NOTE",
        "SECRET_REFUND_999",
        "SECRET_RET_NOTE",
    ]
    for it in items:
        detail = client.get(f"/api/activity/{it['id']}").json()
        blob = json.dumps(
            {
                "before": detail["before_data"],
                "after": detail["after_data"],
                "meta": detail["metadata_json"],
            }
        )
        for secret in forbidden:
            assert secret not in blob

    # Verify duplicate key passed directly to record_activity does not crash transaction
    first = record_activity(
        db_session,
        action_type="test.op",
        category="inventory",
        entity_type="test",
        entity_id=1,
        summary="First",
        idempotency_key="dup-key-safe",
    )
    db_session.commit()
    second = record_activity(
        db_session,
        action_type="test.op",
        category="inventory",
        entity_type="test",
        entity_id=1,
        summary="Duplicate",
        idempotency_key="dup-key-safe",
    )
    db_session.commit()
    assert first is not None and second is not None
    assert first.id == second.id

    # Verify search, category, operator, pagination filters
    filt_res = client.get(
        "/api/activity",
        params={"category": "billing", "operator_name": "Casey", "search": inv["invoice_number"]},
    )
    assert filt_res.status_code == 200
    assert filt_res.json()["total"] == 1


def test_activity_transaction_rollback_leaves_no_orphans(
    client: TestClient, db_session: Session, monkeypatch
) -> None:
    p_res = client.post(
        "/api/products",
        json={
            "name": "Rollback Item",
            "sku": "RB-1",
            "unit": "pcs",
            "purchase_price": "5.00",
            "selling_price": "10.00",
            "min_stock_threshold": "1",
        },
    )
    pid = p_res.json()["id"]
    assert (
        client.post(
            "/api/stock-adjustments",
            json={"product_id": pid, "adjustment_type": "increase", "quantity": "5", "reason": "Init"},
        ).status_code
        == 201
    )

    before_act_count = db_session.scalar(select(func.count(ActivityLog.id)))
    before_mov_count = db_session.scalar(select(func.count(StockMovement.id)))

    def fail_commit():
        raise SQLAlchemyError("Simulated DB commit failure")

    monkeypatch.setattr(db_session, "commit", fail_commit)

    # Checkout commit failure must leave 0 new ActivityLog and 0 new StockMovement rows
    res = client.post(
        "/api/billing/checkout",
        json={
            "items": [{"product_id": pid, "quantity": "1"}],
            "payment_method": "cash",
            "paid_amount": "10.00",
        },
    )
    assert res.status_code == 500
    monkeypatch.undo()

    assert db_session.scalar(select(func.count(ActivityLog.id))) == before_act_count
    assert db_session.scalar(select(func.count(StockMovement.id))) == before_mov_count
