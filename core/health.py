"""Liveness and readiness probes for container orchestrators and load balancers."""

from django.conf import settings
from django.core.cache import cache
from django.db import connection
from django.http import JsonResponse

SERVICE_NAME = "kruxova-api"
SERVICE_VERSION = "1.0.0"


def healthz(_request):
    """Lightweight liveness check with no external dependencies."""
    return JsonResponse(
        {
            "status": "ok",
            "service": SERVICE_NAME,
            "version": SERVICE_VERSION,
        }
    )


def readyz(_request):
    """Readiness check verifying database and configured cache backend."""
    db_status = "ok"
    cache_status = "ok"
    cache_backend = settings.CACHES.get("default", {}).get("BACKEND", "unknown").rsplit(".", 1)[-1]
    errors = {}

    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Exception as exc:
        db_status = "error"
        errors["database"] = str(exc)

    try:
        probe_key = "kruxova:readyz:probe"
        cache.set(probe_key, "1", timeout=10)
        if cache.get(probe_key) != "1":
            raise RuntimeError("cache read-after-write mismatch")
    except Exception as exc:
        cache_status = "error"
        errors["cache"] = str(exc)

    healthy = db_status == "ok" and cache_status == "ok"
    payload = {
        "status": "ready" if healthy else "degraded",
        "service": SERVICE_NAME,
        "version": SERVICE_VERSION,
        "database": db_status,
        "cache": cache_status,
        "cache_backend": cache_backend,
    }
    if errors:
        payload["errors"] = errors
    return JsonResponse(payload, status=200 if healthy else 503)
