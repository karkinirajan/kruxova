import json
import os

import pytest
from django.conf import settings
from django.core.management import call_command

from apps.data_caches.models import CHOICES_STATUS_COMPLETED, DataCacheStatus
from apps.main.models import Data, Indicator, Location
from shared.data_caching import cache_to_files


@pytest.mark.django_db
def test_healthz_and_readyz_probes(api):
    health = api.get("/healthz")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["service"] == "kruxova-api"

    ready = api.get("/readyz")
    assert ready.status_code == 200
    body = ready.json()
    assert body["status"] == "ready"
    assert body["database"] == "ok"
    assert body["cache"] == "ok"


@pytest.mark.django_db
def test_token_endpoint_issues_valid_token_without_password(api, user):
    bad = api.post(
        "/api/account/token/",
        {"username": "analyst", "password": "wrong-password"},
        format="json",
    )
    assert bad.status_code == 401

    res = api.post(
        "/api/account/token/",
        {"username": "analyst", "password": "pw-12345-xyz"},
        format="json",
    )
    assert res.status_code == 200
    payload = res.json()
    assert "token" in payload and len(payload["token"]) >= 20
    assert "password" not in payload["user"]
    assert "pbkdf2" not in json.dumps(payload)

    missing = api.post("/api/account/token/", {"username": "analyst"}, format="json")
    assert missing.status_code == 400


@pytest.mark.django_db
def test_seed_demo_data_is_idempotent_and_builds_caches(api, monkeypatch):
    monkeypatch.setenv("KRUXOVA_DEMO_USERNAME", "kruxova_test_analyst")
    monkeypatch.setenv("KRUXOVA_DEMO_PASSWORD", "SafeTestPass!99")

    call_command("seed_demo_data")
    first_obs_count = Data.objects.count()
    assert Indicator.objects.count() >= 30
    assert Location.objects.count() == 925
    assert first_obs_count > 500
    assert DataCacheStatus.objects.filter(status=CHOICES_STATUS_COMPLETED).count() == 4

    # Re-run to verify idempotency
    call_command("seed_demo_data")
    assert Data.objects.count() == first_obs_count

    # Verify analytics endpoints return rich, consistent payloads
    overview = api.get("/api/analytics/overview/")
    assert overview.status_code == 200
    ov = overview.json()
    assert ov["kpis"]["locations"] == 925
    assert ov["kpis"]["observations"] == first_obs_count
    assert ov["kpis"]["caches_ready"] == 4
    assert len(ov["featured_indicators"]) >= 5
    assert len(ov["trend_series"]) >= 4

    explorer = api.get("/api/analytics/explorer/?limit=20&offset=0")
    assert explorer.status_code == 200
    ex = explorer.json()
    assert ex["selected_indicator"] is not None
    assert ex["total_count"] > 0
    assert len(ex["rows"]) <= 20
    assert len(ex["trend_by_source"]) >= 4

    system = api.get("/api/analytics/system/")
    assert system.status_code == 200
    sys_data = system.json()
    assert sys_data["database"]["status"] == "ok"
    assert sys_data["cache"]["status"] == "ok"
    assert len(sys_data["caches"]) == 4

    audit = api.get("/api/analytics/audit/")
    assert audit.status_code == 200
    aud = audit.json()
    assert aud["total_count"] >= 1
    assert "Authorization" not in json.dumps(aud)

    catalog = api.get("/api/analytics/catalog/")
    assert catalog.status_code == 200
    cat = catalog.json()
    assert len(cat["indicators"]) >= 30
    assert len(cat["datasources"]) >= 10
    assert len(cat["interests"]) >= 4


@pytest.mark.django_db
def test_cache_file_download_and_allowlist(api, db):
    cache_to_files.refresh()
    target = os.path.join(settings.MEDIA_ROOT, "master_sheet.json")
    assert os.path.isfile(target)

    ok = api.get("/api/caches/file/master_sheet/")
    assert ok.status_code == 200
    assert ok["Content-Type"] == "application/json"

    unknown = api.get("/api/caches/file/not_a_real_cache/")
    assert unknown.status_code == 404

    traversal = api.get("/api/caches/file/..%2Fsettings/")
    assert traversal.status_code == 404
