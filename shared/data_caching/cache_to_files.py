"""Generate and atomically persist materialized JSON cache artifacts from CARD data."""

import json
import os
import tempfile

from django.conf import settings
from django.db.models import Count

from apps.data_caches import models as data_caches_models
from apps.main import models as main_models
from shared.utils import utils_logger


def change_status(paran_name, param_status, param_error=None):
    obj_exists, obj_created = data_caches_models.DataCacheStatus.objects.get_or_create(
        cache_name=paran_name,
        cache_type=data_caches_models.CHOICES_CACHE_TYPE_FILE,
        defaults={"status": param_status, "error": param_error},
    )
    if not obj_created:
        obj_exists.status = param_status
        obj_exists.error = param_error
        obj_exists.save(update_fields=["status", "error", "updated_at"])


def _write_json_atomic(cache_name, payload):
    os.makedirs(settings.MEDIA_ROOT, exist_ok=True)
    target_path = os.path.join(settings.MEDIA_ROOT, f"{cache_name}.json")
    fd, temp_path = tempfile.mkstemp(
        prefix=f"{cache_name}-", suffix=".tmp", dir=settings.MEDIA_ROOT
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(payload, handle, default=str)
        os.chmod(temp_path, 0o644)
        os.replace(temp_path, target_path)
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)


def _safe_float(raw):
    if raw is None:
        return None
    try:
        return float(str(raw).strip().replace(",", ""))
    except ValueError:
        return None


def _build_all_data():
    return list(
        main_models.Data.objects.all()
        .select_related("indicator", "location", "datasource", "value_type")
        .values("id", "indicator", "period", "location", "datasource", "value_type", "value")
    )


def _build_master_sheet():
    indicators = main_models.Indicator.objects.select_related("factor").order_by("id")
    counts = {
        row["indicator_id"]: row["total"]
        for row in main_models.Data.objects.values("indicator_id").annotate(total=Count("id"))
    }
    sheet = []
    for ind in indicators:
        sheet.append(
            {
                "indicator_id": ind.id,
                "short_name": ind.short_name,
                "full_name": ind.full_name,
                "program_area": ind.program_area,
                "indicator_type": ind.indicator_type,
                "desirable_slope": ind.desirable_slope,
                "factor": ind.factor.display_factor if ind.factor else "",
                "national_target": float(ind.national_target)
                if ind.national_target is not None
                else None,
                "sdg_target": ind.sdg_target,
                "observation_count": counts.get(ind.id, 0),
            }
        )
    return sheet


def _build_estimates_data():
    qs = (
        main_models.Data.objects.filter(location__level_id__in=[1, 2])
        .select_related("indicator", "location", "datasource", "value_type")
        .order_by("indicator_id", "period", "location_id")
    )
    rows = []
    for item in qs:
        rows.append(
            {
                "id": item.id,
                "indicator_id": item.indicator_id,
                "indicator": item.indicator.short_name,
                "program_area": item.indicator.program_area,
                "location_id": item.location_id,
                "location": item.location.name,
                "level_id": item.location.level_id,
                "datasource": item.datasource.datasource,
                "value_type": item.value_type.value_type,
                "period": item.period,
                "value": _safe_float(item.value),
            }
        )
    return rows


def _build_lga_data():
    qs = (
        main_models.Data.objects.filter(location__level_id__in=[3, 4])
        .select_related("indicator", "location", "datasource", "value_type")
        .order_by("location__level_id", "location__name", "indicator_id", "-period")
    )
    rows = []
    for item in qs:
        rows.append(
            {
                "id": item.id,
                "indicator_id": item.indicator_id,
                "indicator": item.indicator.short_name,
                "location_id": item.location_id,
                "location": item.location.name,
                "level_id": item.location.level_id,
                "datasource": item.datasource.datasource,
                "period": item.period,
                "value": _safe_float(item.value),
            }
        )
    return rows


def _refresh_single(cache_name, builder):
    try:
        change_status(cache_name, data_caches_models.CHOICES_STATUS_INPROGRESS)
        payload = builder()
        _write_json_atomic(cache_name, payload)
        change_status(cache_name, data_caches_models.CHOICES_STATUS_COMPLETED)
    except Exception as exc:
        utils_logger.log_print("", f"{cache_name}: {exc}", param_oneline=True)
        change_status(cache_name, data_caches_models.CHOICES_STATUS_FAILED, str(exc))


def refresh():
    """Generate new JSON cache snapshots and update DataCacheStatus for all 4 artifacts."""
    _refresh_single(data_caches_models.CACHE_NAME_ALL_DATA, _build_all_data)
    _refresh_single(data_caches_models.CACHE_NAME_MASTER_SHEET, _build_master_sheet)
    _refresh_single(data_caches_models.CACHE_NAME_ESTIMATES_DATA, _build_estimates_data)
    _refresh_single(data_caches_models.CACHE_NAME_LGA_DATA, _build_lga_data)
