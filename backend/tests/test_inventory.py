from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.product import Category, Product


def test_inventory_overview_empty(client: TestClient) -> None:
    response = client.get("/api/inventory/overview")
    assert response.status_code == 200
    data = response.json()
    assert data["summary"]["total_products"] == 0
    assert Decimal(data["summary"]["total_stock_quantity"]) == Decimal("0")
    assert Decimal(data["summary"]["total_inventory_value"]) == Decimal("0.00")
    assert data["summary"]["valuation_method"] == "cost_basis"
    assert data["items"] == []
    assert data["total"] == 0


def test_inventory_overview_metrics_filters_search_sort_and_pagination(
    client: TestClient, db_session: Session
) -> None:
    cat_a = Category(name="Category A", normalized_name="category a")
    cat_b = Category(name="Category B", normalized_name="category b")
    db_session.add_all([cat_a, cat_b])
    db_session.flush()

    products = [
        Product(
            name="Product 1",
            sku="INV-001",
            normalized_sku="INV-001",
            category_id=cat_a.id,
            unit="pcs",
            purchase_price=Decimal("10.00"),
            selling_price=Decimal("15.00"),
            stock_quantity=Decimal("20.000"),
            min_stock_threshold=Decimal("5.000"),
            is_archived=False,
        ),
        Product(
            name="Product 2",
            sku="INV-002",
            normalized_sku="INV-002",
            category_id=cat_b.id,
            unit="box",
            purchase_price=Decimal("25.50"),
            selling_price=Decimal("40.00"),
            stock_quantity=Decimal("4.000"),
            min_stock_threshold=Decimal("5.000"),
            is_archived=False,
        ),
        Product(
            name="Product 3",
            sku="INV-003",
            normalized_sku="INV-003",
            category_id=cat_a.id,
            unit="pcs",
            purchase_price=Decimal("5.00"),
            selling_price=Decimal("8.00"),
            stock_quantity=Decimal("0.000"),
            min_stock_threshold=Decimal("2.000"),
            is_archived=False,
        ),
        Product(
            name="Product 4 Archived",
            sku="INV-004",
            normalized_sku="INV-004",
            category_id=cat_a.id,
            unit="pcs",
            purchase_price=Decimal("100.00"),
            selling_price=Decimal("150.00"),
            stock_quantity=Decimal("10.000"),
            min_stock_threshold=Decimal("2.000"),
            is_archived=True,
        ),
    ]
    db_session.add_all(products)
    db_session.flush()

    res = client.get("/api/inventory/overview")
    assert res.status_code == 200
    body = res.json()

    # Summary excludes archived product (only active: P1=20*10=200, P2=4*25.50=102, P3=0)
    summary = body["summary"]
    assert summary["total_products"] == 3
    assert summary["archived_count"] == 1
    assert summary["healthy_count"] == 1
    assert summary["low_stock_count"] == 1
    assert summary["out_of_stock_count"] == 1
    assert Decimal(summary["total_stock_quantity"]) == Decimal("24.000")
    assert Decimal(summary["total_inventory_value"]) == Decimal("302.00")
    assert body["total"] == 3

    # Filter by stock_status=low_stock
    low_res = client.get("/api/inventory/overview?stock_status=low_stock")
    assert low_res.status_code == 200
    assert low_res.json()["total"] == 1
    assert low_res.json()["items"][0]["sku"] == "INV-002"

    # Filter by category_id
    cat_res = client.get(f"/api/inventory/overview?category_id={cat_a.id}")
    assert cat_res.status_code == 200
    assert cat_res.json()["total"] == 2

    # Search by SKU
    search_res = client.get("/api/inventory/overview?search=INV-003")
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1
    assert search_res.json()["items"][0]["stock_status"] == "out_of_stock"

    # Include archived
    arch_res = client.get("/api/inventory/overview?include_archived=true")
    assert arch_res.status_code == 200
    assert arch_res.json()["total"] == 4

    # Sort by stock_value desc + pagination
    page_res = client.get(
        "/api/inventory/overview?sort_by=stock_value&sort_order=desc&page=1&page_size=2"
    )
    assert page_res.status_code == 200
    page_body = page_res.json()
    assert len(page_body["items"]) == 2
    assert page_body["total_pages"] == 2
    assert page_body["items"][0]["sku"] == "INV-001"
