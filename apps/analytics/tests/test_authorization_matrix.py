import pytest
from fastapi.testclient import TestClient
from greenalert_analytics.config import Settings
from greenalert_analytics.main import create_app


def test_every_internal_route_denies_missing_or_user_credentials_without_mongo_or_cpu():
    settings = Settings(internal_token="s" * 40, mongo_uri="mongodb://unused:27017")
    app = create_app(settings)
    # Sin lifespan: si se atravesara autorización faltaría repository/runtime y la prueba fallaría.
    client = TestClient(app)
    rows = []
    for route in app.routes:
        if not (route.path.startswith("/internal/") or route.path == "/health/ready"):
            continue
        path = route.path.replace("{run_id}", "00000000-0000-4000-8000-000000000001")
        for method in route.methods - {"HEAD", "OPTIONS"}:
            for headers in [{}, {"Authorization": "Bearer user-jwt-is-not-a-service-token"}]:
                response = client.request(method, path, headers=headers, json={} if method == "POST" else None)
                assert response.status_code == 401, (method, path, response.text)
            rows.append((method, route.path))
    assert len(rows) >= 9
