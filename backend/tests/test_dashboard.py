from fastapi.testclient import TestClient

from app.main import app


def test_dashboard_summary_default_period() -> None:
    client = TestClient(app)
    response = client.get("/api/dashboard/summary")

    assert response.status_code == 200
    data = response.json()
    assert data["period"] == "7d"
    assert isinstance(data["database_connected"], bool)
    assert "metrics" in data
    assert len(data["metrics"]) == 6

    for metric in data["metrics"].values():
        assert "label" in metric
        assert "available" in metric
        if not metric["available"]:
            assert metric["value"] is None

    assert len(data["quick_actions"]) == 4
    assert "sales_overview" in data
    assert "recent_sales" in data
    assert "low_stock_alerts" in data
    assert "stock_overview" in data


def test_dashboard_summary_accepts_valid_periods() -> None:
    client = TestClient(app)
    for period in ("7d", "30d", "90d"):
        response = client.get(f"/api/dashboard/summary?period={period}")
        assert response.status_code == 200
        assert response.json()["period"] == period


def test_dashboard_summary_rejects_invalid_period() -> None:
    client = TestClient(app)
    response = client.get("/api/dashboard/summary?period=365d")
    assert response.status_code == 422
