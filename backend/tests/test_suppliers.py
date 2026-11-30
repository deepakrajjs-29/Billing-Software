from fastapi.testclient import TestClient


def _sample_supplier(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "name": "Supplier 1",
        "contact_person": "Jordan Lee",
        "phone": "+1-555-0101",
        "email": "orders@supplier1.example",
        "address": "100 Commerce Way",
        "notes": "Standard lead time 3 days",
    }
    payload.update(overrides)
    return payload


def test_create_get_and_update_supplier(client: TestClient) -> None:
    res = client.post("/api/suppliers", json=_sample_supplier())
    assert res.status_code == 201
    created = res.json()
    assert created["name"] == "Supplier 1"
    assert created["is_archived"] is False
    assert created["duplicate_warnings"] == []

    sid = created["id"]
    fetched = client.get(f"/api/suppliers/{sid}")
    assert fetched.status_code == 200
    assert fetched.json()["email"] == "orders@supplier1.example"

    updated = client.patch(
        f"/api/suppliers/{sid}",
        json={"contact_person": "Morgan Kim", "phone": "+1-555-0199"},
    )
    assert updated.status_code == 200
    assert updated.json()["contact_person"] == "Morgan Kim"
    assert updated.json()["phone"] == "+1-555-0199"


def test_supplier_validation_rejects_invalid_fields(client: TestClient) -> None:
    # Blank name
    assert client.post("/api/suppliers", json={"name": "   "}).status_code == 422
    # Invalid email
    assert (
        client.post("/api/suppliers", json={"name": "Supplier X", "email": "not-an-email"})
        .status_code
        == 422
    )
    # Invalid phone
    assert (
        client.post("/api/suppliers", json={"name": "Supplier X", "phone": "12"})
        .status_code
        == 422
    )
    # Not found
    assert client.get("/api/suppliers/999999").status_code == 404


def test_supplier_duplicate_warning_does_not_block(client: TestClient) -> None:
    first = client.post("/api/suppliers", json=_sample_supplier())
    assert first.status_code == 201

    check = client.get(
        "/api/suppliers/check-duplicate",
        params={"name": "supplier 1", "phone": "+1-555-0101"},
    )
    assert check.status_code == 200
    matches = check.json()
    assert len(matches) == 1
    assert "name" in matches[0]["matched_fields"]
    assert "phone" in matches[0]["matched_fields"]

    # Blueprint rule: warn rather than blindly block legitimate similar records
    second = client.post(
        "/api/suppliers",
        json=_sample_supplier(name="Supplier 1", email="branch2@supplier1.example"),
    )
    assert second.status_code == 201
    assert len(second.json()["duplicate_warnings"]) == 1


def test_supplier_list_search_filter_sort_pagination_and_archive_restore(
    client: TestClient,
) -> None:
    s1 = client.post(
        "/api/suppliers",
        json=_sample_supplier(name="Alpha Supply", phone="+1-555-1111"),
    ).json()
    client.post(
        "/api/suppliers",
        json=_sample_supplier(name="Beta Supply", phone="+1-555-2222", email="b@example.com"),
    )

    res = client.get("/api/suppliers?sort_by=name&sort_order=asc&page=1&page_size=1")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 2
    assert body["total_pages"] == 2
    assert body["items"][0]["name"] == "Alpha Supply"
    assert body["summary"] == {"total_all": 2, "active_count": 2, "archived_count": 0}

    # Search by phone
    search_res = client.get("/api/suppliers?search=2222")
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1
    assert search_res.json()["items"][0]["name"] == "Beta Supply"

    # Archive Alpha Supply -> excluded from default active list
    arch = client.post(f"/api/suppliers/{s1['id']}/archive")
    assert arch.status_code == 200
    assert arch.json()["is_archived"] is True

    active_res = client.get("/api/suppliers")
    assert active_res.json()["total"] == 1
    assert active_res.json()["summary"]["archived_count"] == 1

    archived_res = client.get("/api/suppliers?status=archived")
    assert archived_res.json()["total"] == 1

    # Restore Alpha Supply
    restored = client.post(f"/api/suppliers/{s1['id']}/restore")
    assert restored.status_code == 200
    assert restored.json()["is_archived"] is False
