from fastapi.testclient import TestClient


def _sample_customer(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "name": "Customer 1",
        "phone": "+1-555-0201",
        "email": "billing@customer1.example",
        "address": "200 Market Street",
        "notes": "Preferred contact via email",
    }
    payload.update(overrides)
    return payload


def test_create_get_and_update_customer(client: TestClient) -> None:
    res = client.post("/api/customers", json=_sample_customer())
    assert res.status_code == 201
    created = res.json()
    assert created["name"] == "Customer 1"
    assert created["is_archived"] is False
    assert created["duplicate_warnings"] == []

    cid = created["id"]
    fetched = client.get(f"/api/customers/{cid}")
    assert fetched.status_code == 200
    assert fetched.json()["email"] == "billing@customer1.example"

    updated = client.patch(
        f"/api/customers/{cid}",
        json={"name": "Customer 1 Updated", "phone": "+1-555-0299"},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Customer 1 Updated"
    assert updated.json()["phone"] == "+1-555-0299"


def test_customer_validation_rejects_invalid_fields(client: TestClient) -> None:
    assert client.post("/api/customers", json={"name": "   "}).status_code == 422
    assert (
        client.post("/api/customers", json={"name": "Customer X", "email": "bad-email"})
        .status_code
        == 422
    )
    assert (
        client.post("/api/customers", json={"name": "Customer X", "phone": "123"})
        .status_code
        == 422
    )
    assert client.get("/api/customers/999999").status_code == 404


def test_customer_duplicate_warning_does_not_block(client: TestClient) -> None:
    first = client.post("/api/customers", json=_sample_customer())
    assert first.status_code == 201

    check = client.get(
        "/api/customers/check-duplicate",
        params={"name": "customer 1", "phone": "+1-555-0201"},
    )
    assert check.status_code == 200
    matches = check.json()
    assert len(matches) == 1
    assert "name" in matches[0]["matched_fields"]
    assert "phone" in matches[0]["matched_fields"]

    # Non-blocking warning allows legitimate similar records
    second = client.post(
        "/api/customers",
        json=_sample_customer(name="Customer 1", email="branch2@customer1.example"),
    )
    assert second.status_code == 201
    assert len(second.json()["duplicate_warnings"]) == 1


def test_customer_list_search_filter_sort_pagination_and_archive_restore(
    client: TestClient,
) -> None:
    c1 = client.post(
        "/api/customers",
        json=_sample_customer(name="Alpha Client", phone="+1-555-3333"),
    ).json()
    client.post(
        "/api/customers",
        json=_sample_customer(name="Beta Client", phone="+1-555-4444", email="b@example.com"),
    )

    res = client.get("/api/customers?sort_by=name&sort_order=asc&page=1&page_size=1")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 2
    assert body["total_pages"] == 2
    assert body["items"][0]["name"] == "Alpha Client"
    assert body["summary"] == {"total_all": 2, "active_count": 2, "archived_count": 0}

    search_res = client.get("/api/customers?search=4444")
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1
    assert search_res.json()["items"][0]["name"] == "Beta Client"

    arch = client.post(f"/api/customers/{c1['id']}/archive")
    assert arch.status_code == 200
    assert arch.json()["is_archived"] is True

    active_res = client.get("/api/customers")
    assert active_res.json()["total"] == 1
    assert active_res.json()["summary"]["archived_count"] == 1

    archived_res = client.get("/api/customers?status=archived")
    assert archived_res.json()["total"] == 1

    restored = client.post(f"/api/customers/{c1['id']}/restore")
    assert restored.status_code == 200
    assert restored.json()["is_archived"] is False
