"""Serve materialized JSON data-cache artifacts safely against an explicit allowlist."""

import os

from django.conf import settings
from django.http import FileResponse, JsonResponse
from drf_yasg.utils import swagger_auto_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticatedOrReadOnly

from apps.data_caches import models as data_caches_models


@swagger_auto_schema(
    operation_description="Download a materialized JSON data cache file by name",
    methods=["GET"],
)
@api_view(["GET"])
@permission_classes([IsAuthenticatedOrReadOnly])
def route(request, cache_name):
    if cache_name not in data_caches_models.CACHE_NAMES:
        return JsonResponse({"error": "unknown cache artifact"}, status=404)

    media_root = os.path.realpath(settings.MEDIA_ROOT)
    file_path = os.path.realpath(os.path.join(media_root, f"{cache_name}.json"))
    if not file_path.startswith(media_root + os.sep):
        return JsonResponse({"error": "invalid cache path"}, status=404)

    if not os.path.isfile(file_path):
        return JsonResponse({"error": f"cache '{cache_name}' has not been built yet"}, status=404)

    response = FileResponse(open(file_path, "rb"), content_type="application/json")
    response["Content-Disposition"] = f'inline; filename="{cache_name}.json"'
    return response
