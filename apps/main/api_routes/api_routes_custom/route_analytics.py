"""Analytics, explorer, system health, audit trail, and studio catalog API endpoints."""

import json
import os

from django.conf import settings
from django.core.cache import cache
from django.db import connection
from django.db.models import Count, Q
from django_celery_results.models import TaskResult
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from apps.data_caches import models as cache_models
from apps.event_trail import models as trail_models
from apps.main import models as main_models
from apps.subdashboard import models as subdashboard_models
from core.celery import app as celery_app


def _to_float(raw):
    if raw is None:
        return None
    try:
        return float(str(raw).strip().replace(",", ""))
    except ValueError:
        return None


def _indicator_status(latest_val, target_val, desirable_slope):
    if latest_val is None or target_val is None or target_val == 0:
        return "watch"
    slope = (desirable_slope or "Positive").lower()
    if "neg" in slope:
        if latest_val <= target_val:
            return "on_track"
        if latest_val <= target_val * 1.25:
            return "watch"
        return "gap"
    if latest_val >= target_val:
        return "on_track"
    if latest_val >= target_val * 0.8:
        return "watch"
    return "gap"


def _parse_trail_row(row):
    try:
        req_obj = json.loads(row.request or "{}")
    except json.JSONDecodeError:
        req_obj = {}
    try:
        res_obj = json.loads(row.response or "{}")
    except json.JSONDecodeError:
        res_obj = {}
    meta = req_obj.get("meta") if isinstance(req_obj.get("meta"), dict) else {}
    return {
        "id": row.id,
        "username": row.user.username if row.user_id else "system",
        "method": row.method or req_obj.get("method", "POST"),
        "route": req_obj.get("route", ""),
        "status_code": res_obj.get("status_code", 200),
        "remote_addr": meta.get("REMOTE_ADDR", ""),
        "user_agent": meta.get("HTTP_USER_AGENT", ""),
        "form_fields": req_obj.get("form_fields", []),
        "logged_on": row.logged_on.isoformat() if row.logged_on else None,
    }


@api_view(["GET"])
@permission_classes([IsAuthenticatedOrReadOnly])
def overview(request):
    """Executive overview KPIs, location hierarchy, program breakdown, trends, and scorecard."""
    indicators_count = main_models.Indicator.objects.count()
    locations_count = main_models.Location.objects.count()
    datasources_count = main_models.Datasource.objects.count()
    observations_count = main_models.Data.objects.count()
    value_types_count = main_models.ValueType.objects.count()
    factors_count = main_models.Factor.objects.count()
    interests_count = subdashboard_models.Interest.objects.count()
    subscribers_count = main_models.Subscriber.objects.count()
    audit_count = trail_models.TrailRequest.objects.count()
    caches_ready = cache_models.DataCacheStatus.objects.filter(
        status=cache_models.CHOICES_STATUS_COMPLETED
    ).count()

    program_areas_qs = (
        main_models.Indicator.objects.values("program_area")
        .annotate(
            indicator_count=Count("id", distinct=True),
            observation_count=Count("data", distinct=True),
        )
        .order_by("-observation_count", "-indicator_count", "program_area")
    )
    program_areas = [
        {
            "program_area": row["program_area"] or "General",
            "indicator_count": row["indicator_count"],
            "observation_count": row["observation_count"],
        }
        for row in program_areas_qs
    ]

    levels_qs = (
        main_models.LocationHierarchyLevel.objects.annotate(count=Count("location"))
        .order_by("id")
        .values("id", "name", "count")
    )
    location_hierarchy = list(levels_qs)

    # Multi-year national/aggregate trajectory for percentage indicators (factor_id=2)
    trend_buckets = {}
    period_rows = (
        main_models.Data.objects.filter(location__level_id=1)
        .select_related("indicator")
        .values("period", "value", "indicator__factor_id", "indicator__desirable_slope")
    )
    period_counts = {
        row["period"]: row["total"]
        for row in main_models.Data.objects.values("period").annotate(total=Count("id"))
    }
    for row in period_rows:
        period = row["period"]
        bucket = trend_buckets.setdefault(period, {"vals": []})
        numeric = _to_float(row["value"])
        if (
            numeric is not None
            and row["indicator__factor_id"] == 2
            and "pos" in (row["indicator__desirable_slope"] or "").lower()
            and 0 <= numeric <= 100
        ):
            bucket["vals"].append(numeric)

    trend_series = []
    for period in sorted(set(period_counts.keys()) | set(trend_buckets.keys())):
        vals = trend_buckets.get(period, {}).get("vals", [])
        avg_cov = round(sum(vals) / len(vals), 1) if vals else None
        trend_series.append(
            {
                "period": period,
                "observations": period_counts.get(period, 0),
                "avg_coverage": avg_cov,
            }
        )

    # Priority indicator scorecard from indicators that have observations (national preferred)
    obs_by_ind = {}
    for row in (
        main_models.Data.objects.filter(location__level_id=1)
        .select_related("indicator", "indicator__factor")
        .order_by("indicator_id", "period", "id")
    ):
        numeric = _to_float(row.value)
        if numeric is None:
            continue
        obs_by_ind.setdefault(row.indicator_id, {})[row.period] = obs_by_ind.get(
            row.indicator_id, {}
        ).get(row.period, []) + [numeric]

    featured_indicators = []
    candidate_inds = (
        main_models.Indicator.objects.filter(national_target__isnull=False)
        .select_related("factor")
        .order_by("id")
    )
    for ind in candidate_inds:
        by_period = obs_by_ind.get(ind.id)
        if not by_period:
            continue
        periods_sorted = sorted(by_period.keys())
        latest_period = periods_sorted[-1]
        latest_vals = by_period[latest_period]
        latest_val = round(sum(latest_vals) / len(latest_vals), 1)
        prev_val = None
        if len(periods_sorted) > 1:
            prev_vals = by_period[periods_sorted[-2]]
            prev_val = round(sum(prev_vals) / len(prev_vals), 1)
        target_val = float(ind.national_target) if ind.national_target is not None else None
        delta = round(latest_val - prev_val, 1) if prev_val is not None else None
        featured_indicators.append(
            {
                "id": ind.id,
                "short_name": ind.short_name,
                "full_name": ind.full_name,
                "program_area": ind.program_area,
                "desirable_slope": ind.desirable_slope,
                "national_target": target_val,
                "sdg_target": ind.sdg_target,
                "factor_display": ind.factor.display_factor if ind.factor else "",
                "latest_period": latest_period,
                "latest_value": latest_val,
                "previous_value": prev_val,
                "delta": delta,
                "status": _indicator_status(latest_val, target_val, ind.desirable_slope),
            }
        )
        if len(featured_indicators) >= 8:
            break

    recent_audit = [
        _parse_trail_row(row)
        for row in trail_models.TrailRequest.objects.select_related("user").order_by(
            "-logged_on", "-id"
        )[:6]
    ]

    return Response(
        {
            "kpis": {
                "indicators": indicators_count,
                "locations": locations_count,
                "datasources": datasources_count,
                "observations": observations_count,
                "value_types": value_types_count,
                "factors": factors_count,
                "interests": interests_count,
                "subscribers": subscribers_count,
                "audit_events": audit_count,
                "program_areas": len(program_areas),
                "caches_ready": caches_ready,
                "caches_total": len(cache_models.CACHE_NAMES),
            },
            "location_hierarchy": location_hierarchy,
            "program_areas": program_areas,
            "trend_series": trend_series,
            "featured_indicators": featured_indicators,
            "recent_audit": recent_audit,
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticatedOrReadOnly])
def explorer(request):
    """Filterable indicator, multi-source trend, regional comparison, and observation ledger."""
    indicators_list = list(
        main_models.Indicator.objects.select_related("factor")
        .annotate(obs_count=Count("data"))
        .order_by("-obs_count", "id")
    )
    datasources_list = list(
        main_models.Datasource.objects.annotate(obs_count=Count("data")).order_by(
            "-obs_count", "datasource"
        )
    )
    levels_list = list(
        main_models.LocationHierarchyLevel.objects.order_by("id").values("id", "name")
    )
    all_periods = sorted(
        main_models.Data.objects.values_list("period", flat=True).distinct(),
        reverse=True,
    )

    req_indicator_id = request.query_params.get("indicator_id")
    req_datasource_id = request.query_params.get("datasource_id")
    req_level_id = request.query_params.get("level_id")
    req_period = (request.query_params.get("period") or "").strip()
    search = (request.query_params.get("search") or "").strip()

    try:
        limit = max(1, min(int(request.query_params.get("limit", 50)), 200))
    except ValueError:
        limit = 50
    try:
        offset = max(0, int(request.query_params.get("offset", 0)))
    except ValueError:
        offset = 0

    selected_ind = None
    if req_indicator_id:
        selected_ind = next(
            (ind for ind in indicators_list if str(ind.id) == str(req_indicator_id)), None
        )
    if selected_ind is None and indicators_list:
        selected_ind = indicators_list[0]

    base_qs = main_models.Data.objects.select_related(
        "indicator", "location", "location__level", "datasource", "value_type"
    )
    if selected_ind is not None:
        base_qs = base_qs.filter(indicator_id=selected_ind.id)
    if req_datasource_id:
        base_qs = base_qs.filter(datasource_id=req_datasource_id)
    if req_level_id:
        base_qs = base_qs.filter(location__level_id=req_level_id)
    if req_period:
        base_qs = base_qs.filter(period=req_period)
    if search:
        base_qs = base_qs.filter(
            Q(location__name__icontains=search)
            | Q(datasource__datasource__icontains=search)
            | Q(period__icontains=search)
        )

    total_count = base_qs.count()
    page_rows = base_qs.order_by("-period", "location__level_id", "location__name", "id")[
        offset : offset + limit
    ]

    # Multi-source trend for selected indicator across periods (national level preferred)
    trend_source_qs = main_models.Data.objects.select_related("datasource", "location")
    if selected_ind is not None:
        trend_source_qs = trend_source_qs.filter(indicator_id=selected_ind.id)
    if req_datasource_id:
        trend_source_qs = trend_source_qs.filter(datasource_id=req_datasource_id)
    national_trend_qs = trend_source_qs.filter(location__level_id=1)
    if not national_trend_qs.exists():
        national_trend_qs = trend_source_qs

    by_period_source = {}
    ds_keys = set()
    for row in national_trend_qs:
        numeric = _to_float(row.value)
        if numeric is None:
            continue
        code = row.datasource.datasource
        ds_keys.add(code)
        period_map = by_period_source.setdefault(row.period, {})
        period_map.setdefault(code, []).append(numeric)

    trend_by_source = []
    for period in sorted(by_period_source.keys()):
        entry = {"period": period, "values": {}}
        for code in sorted(ds_keys):
            vals = by_period_source[period].get(code)
            if vals:
                entry["values"][code] = round(sum(vals) / len(vals), 2)
        trend_by_source.append(entry)

    # Regional comparison bar chart (latest matching period, States preferred)
    comp_qs = main_models.Data.objects.select_related("location", "location__level")
    if selected_ind is not None:
        comp_qs = comp_qs.filter(indicator_id=selected_ind.id)
    if req_datasource_id:
        comp_qs = comp_qs.filter(datasource_id=req_datasource_id)
    if req_level_id:
        comp_qs = comp_qs.filter(location__level_id=req_level_id)
    else:
        state_qs = comp_qs.filter(location__level_id=3)
        if state_qs.exists():
            comp_qs = state_qs

    comp_period = req_period
    if not comp_period:
        latest_row = comp_qs.order_by("-period").values_list("period", flat=True).first()
        comp_period = latest_row or ""
    if comp_period:
        comp_qs = comp_qs.filter(period=comp_period)

    target_val = (
        float(selected_ind.national_target)
        if selected_ind and selected_ind.national_target is not None
        else None
    )
    loc_buckets = {}
    for row in comp_qs:
        numeric = _to_float(row.value)
        if numeric is None:
            continue
        key = (row.location_id, row.location.name, row.location.level.name)
        loc_buckets.setdefault(key, []).append(numeric)

    regional_comparison = []
    for (loc_id, loc_name, level_name), vals in loc_buckets.items():
        avg_val = round(sum(vals) / len(vals), 2)
        regional_comparison.append(
            {
                "location_id": loc_id,
                "location_name": loc_name,
                "level_name": level_name,
                "period": comp_period,
                "value": avg_val,
                "target": target_val,
                "gap": round(avg_val - target_val, 2) if target_val is not None else None,
            }
        )
    regional_comparison.sort(key=lambda item: item["value"], reverse=True)
    regional_comparison = regional_comparison[:14]

    rows_payload = [
        {
            "id": row.id,
            "indicator_id": row.indicator_id,
            "indicator_short_name": row.indicator.short_name,
            "location_id": row.location_id,
            "location_name": row.location.name,
            "level_name": row.location.level.name,
            "datasource_id": row.datasource_id,
            "datasource_name": row.datasource.datasource,
            "value_type_name": row.value_type.value_type,
            "period": row.period,
            "value": row.value,
            "numeric_value": _to_float(row.value),
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        }
        for row in page_rows
    ]

    selected_meta = None
    if selected_ind is not None:
        selected_meta = {
            "id": selected_ind.id,
            "short_name": selected_ind.short_name,
            "full_name": selected_ind.full_name,
            "program_area": selected_ind.program_area,
            "indicator_type": selected_ind.indicator_type,
            "desirable_slope": selected_ind.desirable_slope,
            "national_target": target_val,
            "national_source": selected_ind.national_source,
            "sdg_target": selected_ind.sdg_target,
            "factor_display": selected_ind.factor.display_factor if selected_ind.factor else "",
        }

    return Response(
        {
            "selected_indicator": selected_meta,
            "comparison_period": comp_period,
            "filters": {
                "indicators": [
                    {
                        "id": ind.id,
                        "short_name": ind.short_name,
                        "program_area": ind.program_area,
                        "obs_count": ind.obs_count,
                    }
                    for ind in indicators_list
                ],
                "datasources": [
                    {
                        "id": ds.id,
                        "datasource": ds.datasource,
                        "full_name": ds.full_name,
                        "obs_count": ds.obs_count,
                    }
                    for ds in datasources_list
                ],
                "levels": levels_list,
                "periods": all_periods,
            },
            "datasource_keys": sorted(ds_keys),
            "trend_by_source": trend_by_source,
            "regional_comparison": regional_comparison,
            "rows": rows_payload,
            "total_count": total_count,
            "limit": limit,
            "offset": offset,
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticatedOrReadOnly])
def system_status(request):
    """Live PostgreSQL, Redis cache, Celery worker, file cache artifacts, and task history."""
    db_status = "ok"
    db_vendor = connection.vendor
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Exception:
        db_status = "error"

    cache_backend = settings.CACHES.get("default", {}).get("BACKEND", "unknown").rsplit(".", 1)[-1]
    cache_status = "ok"
    try:
        cache.set("kruxova:system:probe", "ok", timeout=15)
        if cache.get("kruxova:system:probe") != "ok":
            cache_status = "error"
    except Exception:
        cache_status = "error"

    celery_online = False
    celery_workers = []
    if not settings.CELERY_TASK_ALWAYS_EAGER:
        try:
            ping = celery_app.control.inspect(timeout=0.75).ping()
            if isinstance(ping, dict) and ping:
                celery_online = True
                celery_workers = sorted(ping.keys())
        except Exception:
            celery_online = False
            celery_workers = []

    status_map = {item.cache_name: item for item in cache_models.DataCacheStatus.objects.all()}
    caches = []
    for cache_name in cache_models.CACHE_NAMES:
        record = status_map.get(cache_name)
        file_path = os.path.join(settings.MEDIA_ROOT, f"{cache_name}.json")
        exists = os.path.isfile(file_path)
        size_bytes = os.path.getsize(file_path) if exists else 0
        caches.append(
            {
                "cache_name": cache_name,
                "cache_type": record.cache_type if record else "FILE",
                "status": record.status if record else "EMPTY",
                "error": record.error if record else None,
                "file_exists": exists,
                "size_bytes": size_bytes,
                "download_url": f"/api/caches/file/{cache_name}/",
                "updated_at": record.updated_at.isoformat()
                if record and record.updated_at
                else None,
            }
        )

    tasks_qs = TaskResult.objects.order_by("-date_done", "-id")[:15]
    recent_tasks = [
        {
            "task_id": row.task_id,
            "task_name": row.task_name or "apps.data_caches.tasks.task_update_data_caches",
            "status": row.status,
            "worker": row.worker or "",
            "date_done": row.date_done.isoformat() if row.date_done else None,
        }
        for row in tasks_qs
    ]

    beat_tasks = [
        {
            "name": name,
            "task": cfg.get("task", ""),
            "interval_seconds": cfg.get("schedule", 0),
        }
        for name, cfg in getattr(settings, "CELERY_BEAT_SCHEDULE", {}).items()
    ]

    return Response(
        {
            "database": {
                "status": db_status,
                "vendor": db_vendor,
                "table_counts": {
                    "indicators": main_models.Indicator.objects.count(),
                    "locations": main_models.Location.objects.count(),
                    "datasources": main_models.Datasource.objects.count(),
                    "observations": main_models.Data.objects.count(),
                    "interests": subdashboard_models.Interest.objects.count(),
                    "audit_events": trail_models.TrailRequest.objects.count(),
                },
            },
            "cache": {
                "status": cache_status,
                "backend": cache_backend,
            },
            "celery": {
                "status": "online" if celery_online else "offline",
                "workers": celery_workers,
                "worker_count": len(celery_workers),
                "eager_mode": bool(settings.CELERY_TASK_ALWAYS_EAGER),
                "beat_schedule": beat_tasks,
            },
            "caches": caches,
            "recent_tasks": recent_tasks,
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticatedOrReadOnly])
def audit_trail(request):
    """Sanitized event_trail ledger with method and route filters."""
    method = (request.query_params.get("method") or "").strip().upper()
    search = (request.query_params.get("search") or "").strip()
    try:
        limit = max(1, min(int(request.query_params.get("limit", 50)), 200))
    except ValueError:
        limit = 50

    summary_qs = trail_models.TrailRequest.objects.values("method").annotate(count=Count("id"))
    method_counts = {row["method"] or "UNKNOWN": row["count"] for row in summary_qs}

    qs = trail_models.TrailRequest.objects.select_related("user").order_by("-logged_on", "-id")
    if method and method != "ALL":
        qs = qs.filter(method=method)
    if search:
        qs = qs.filter(Q(request__icontains=search) | Q(user__username__icontains=search))

    total_count = qs.count()
    events = [_parse_trail_row(row) for row in qs[:limit]]

    return Response(
        {
            "total_count": total_count,
            "method_counts": {
                "POST": method_counts.get("POST", 0),
                "PATCH": method_counts.get("PATCH", 0),
                "PUT": method_counts.get("PUT", 0),
                "DELETE": method_counts.get("DELETE", 0),
            },
            "events": events,
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticatedOrReadOnly])
def catalog(request):
    """Reference taxonomies and subscriptions powering the Data & Subscriptions Studio."""
    indicators = [
        {
            "id": ind.id,
            "short_name": ind.short_name,
            "program_area": ind.program_area,
            "desirable_slope": ind.desirable_slope,
            "national_target": float(ind.national_target)
            if ind.national_target is not None
            else None,
            "factor_display": ind.factor.display_factor if ind.factor else "",
        }
        for ind in main_models.Indicator.objects.select_related("factor").order_by("id")[:60]
    ]
    datasources = [
        {
            "id": ds.id,
            "datasource": ds.datasource,
            "full_name": ds.full_name,
            "classification": ds.classification,
            "year_available": ds.year_available,
            "period_available": ds.period_available,
            "subnational_data": ds.subnational_data,
        }
        for ds in main_models.Datasource.objects.order_by("id")
    ]
    locations = [
        {
            "id": loc.id,
            "name": loc.name,
            "level_id": loc.level_id,
            "level_name": loc.level.name,
        }
        for loc in main_models.Location.objects.select_related("level")
        .filter(level_id__in=[1, 2, 3])
        .order_by("level_id", "name")
    ]
    value_types = list(main_models.ValueType.objects.order_by("id").values("id", "value_type"))
    factors = list(
        main_models.Factor.objects.order_by("id").values(
            "id", "multiplier_factor", "display_factor"
        )
    )
    interests = [
        {
            "id": row.id,
            "email": row.email,
            "dashboard": row.dashboard,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in subdashboard_models.Interest.objects.order_by("-created_at", "-id")[:50]
    ]
    subscribers = list(
        main_models.Subscriber.objects.order_by("-id").values("id", "name", "email")[:50]
    )

    return Response(
        {
            "indicators": indicators,
            "datasources": datasources,
            "locations": locations,
            "value_types": value_types,
            "factors": factors,
            "interests": interests,
            "subscribers": subscribers,
        }
    )
