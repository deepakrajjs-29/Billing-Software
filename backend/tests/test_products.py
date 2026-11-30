from fastapi.testclient import TestClient


def _sample_product_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "name": "Product 1",
        "sku": "PRD-001",
        "unit": "pcs",
        "purchase_price": "10.50",
        "selling_price": "15.00",
        "min_stock_threshold": "5",
    }
    payload.update(overrides)
    return payload


def test_create_product_starts_with_zero_stock(client: TestClient) -> None:
    response = client.post("/api/products", json=_sample_product_payload())
    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "Product 1"
    assert data["sku"] == "PRD-001"
    assert float(data["stock_quantity"]) == 0.0
    assert data["stock_status"] == "out_of_stock"
    assert data["is_archived"] is False


def test_create_product_rejects_direct_stock_quantity(client: TestClient) -> None:
    payload = _sample_product_payload(stock_quantity=25)
    response = client.post("/api/products", json=payload)
    assert response.status_code == 422


def test_create_product_rejects_negative_prices(client: TestClient) -> None:
    response = client.post(
        "/api/products",
        json=_sample_product_payload(purchase_price="-1.00"),
    )
    assert response.status_code == 422


def test_duplicate_sku_case_insensitive_rejected(client: TestClient) -> None:
    first = client.post("/api/products", json=_sample_product_payload(sku="Gen-100"))
    assert first.status_code == 201

    second = client.post(
        "/api/products",
        json=_sample_product_payload(name="Product 2", sku="  gen-100 "),
    )
    assert second.status_code == 409


def test_archived_product_retains_sku_uniqueness(client: TestClient) -> None:
    created = client.post("/api/products", json=_sample_product_payload(sku="ARC-01"))
    assert created.status_code == 201
    product_id = created.json()["id"]

    archived = client.post(f"/api/products/{product_id}/archive")
    assert archived.status_code == 200
    assert archived.json()["is_archived"] is True

    duplicate = client.post(
        "/api/products",
        json=_sample_product_payload(name="Product 2", sku="arc-01"),
    )
    assert duplicate.status_code == 409


def test_category_creation_and_duplicate_prevention(client: TestClient) -> None:
    first = client.post("/api/categories", json={"name": "General"})
    assert first.status_code == 201
    cat_id = first.json()["id"]

    dup = client.post("/api/categories", json={"name": "  general "})
    assert dup.status_code == 409

    product = client.post(
        "/api/products",
        json=_sample_product_payload(category_id=cat_id),
    )
    assert product.status_code == 201
    assert product.json()["category_name"] == "General"


def test_list_search_filter_sort_pagination_and_archive_restore(client: TestClient) -> None:
    p1 = client.post(
        "/api/products",
        json=_sample_product_payload(name="Product 1", sku="P-01", selling_price="20.00"),
    ).json()
    client.post(
        "/api/products",
        json=_sample_product_payload(name="Product 2", sku="P-02", selling_price="10.00"),
    )

    # Default active list
    res = client.get("/api/products?sort_by=selling_price&sort_order=asc")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 2
    assert body["items"][0]["sku"] == "P-02"
    assert body["summary"]["active_count"] == 2
    assert body["summary"]["out_of_stock_count"] == 2

    # Search by SKU
    search_res = client.get("/api/products?search=P-01")
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1

    # Archive P-01 -> excluded from default active list
    arch = client.post(f"/api/products/{p1['id']}/archive")
    assert arch.status_code == 200
    active_after = client.get("/api/products")
    assert active_after.json()["total"] == 1
    assert active_after.json()["summary"]["archived_count"] == 1

    # Restore P-01
    restored = client.post(f"/api/products/{p1['id']}/restore")
    assert restored.status_code == 200
    assert restored.json()["is_archived"] is False


def test_update_product_and_reject_direct_stock_edit(client: TestClient) -> None:
    created = client.post("/api/products", json=_sample_product_payload()).json()
    pid = created["id"]

    updated = client.patch(
        f"/api/products/{pid}",
        json={"name": "Product 1 Updated", "selling_price": "19.99"},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Product 1 Updated"
    assert updated.json()["selling_price"] == "19.99"

    bad_update = client.patch(f"/api/products/{pid}", json={"stock_quantity": 50})
    assert bad_update.status_code == 422


def test_dashboard_reflects_products_and_zero_sales_when_no_invoices(client: TestClient) -> None:
    client.post("/api/products", json=_sample_product_payload())
    res = client.get("/api/dashboard/summary")
    assert res.status_code == 200
    data = res.json()
    assert data["metrics"]["total_products"]["available"] is True
    assert data["metrics"]["total_products"]["value"] == 1
    assert data["metrics"]["todays_sales"]["available"] is True
    assert data["metrics"]["todays_sales"]["value"] == 0.0
    assert data["stock_overview"]["available"] is True
    assert data["stock_overview"]["out_of_stock_count"] == 1


def test_product_transactions_endpoint(client: TestClient) -> None:
    prod = client.post("/api/products", json=_sample_product_payload()).json()
    pid = prod["id"]

    empty_res = client.get(f"/api/products/{pid}/transactions")
    assert empty_res.status_code == 200
    assert empty_res.json() == {"product_id": pid, "purchases": [], "invoices": []}

    sup = client.post(
        "/api/suppliers",
        json={"name": "Acme Supply", "phone": "9999999999"},
    ).json()
    po = client.post(
        "/api/purchases",
        json={
            "supplier_id": sup["id"],
            "purchase_date": "2026-11-01",
            "items": [
                {"product_id": pid, "ordered_quantity": "10", "unit_cost": "10.00"},
            ],
        },
    ).json()
    adj = client.post(
        "/api/stock-adjustments",
        json={
            "product_id": pid,
            "adjustment_type": "increase",
            "quantity": "10",
            "reason": "Opening stock",
        },
    )
    assert adj.status_code == 201

    inv = client.post(
        "/api/billing/checkout",
        json={
            "items": [{"product_id": pid, "quantity": "2"}],
            "payment_method": "cash",
            "paid_amount": "30.00",
        },
    )
    assert inv.status_code == 201

    tx_res = client.get(f"/api/products/{pid}/transactions")
    assert tx_res.status_code == 200
    tx_data = tx_res.json()
    assert len(tx_data["purchases"]) == 1
    assert tx_data["purchases"][0]["purchase_id"] == po["id"]
    assert float(tx_data["purchases"][0]["ordered_quantity"]) == 10.0
    assert len(tx_data["invoices"]) == 1
    assert float(tx_data["invoices"][0]["quantity"]) == 2.0

    missing_res = client.get("/api/products/999999/transactions")
    assert missing_res.status_code == 404
