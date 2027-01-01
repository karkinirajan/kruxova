"""Kruxova Analytics API URL Configuration."""

from django.conf import settings
from django.conf.urls import include
from django.contrib import admin
from django.urls import path, re_path
from drf_yasg import openapi
from drf_yasg.views import get_schema_view
from rest_framework import permissions

from core import health

admin.site.site_header = "Kruxova — Multi-Sectoral Data Analytics Tool (CARD v1.2.0)"
admin.site.site_title = "Kruxova"
admin.site.index_title = "Management interface"

schema_view = get_schema_view(
    openapi.Info(
        title="Kruxova — Multi-Sectoral Data Analytics Tool (CARD v1.2.0)",
        default_version="v1",
        description="""OpenAPI documentation for the Kruxova Multi-Sectoral Data Analytics Platform.
All mutating routes (POST, PATCH, PUT, DELETE) require DRF Token authentication:
Authorization: Token <your-token>""",
    ),
    public=True,
    permission_classes=(permissions.AllowAny,),
)

urlpatterns = [
    path("healthz", health.healthz, name="healthz"),
    path("readyz", health.readyz, name="readyz"),
    path("", schema_view.with_ui("swagger", cache_timeout=0), name="schema-swagger-ui"),
    path(
        "apidoc/swag/",
        schema_view.with_ui("swagger", cache_timeout=0),
        name="apidoc-swag",
    ),
    path(
        "apidoc/redoc/",
        schema_view.with_ui("redoc", cache_timeout=0),
        name="schema-redoc",
    ),
    re_path(
        r"^swagger(?P<format>\.json|\.yaml)$",
        schema_view.without_ui(cache_timeout=0),
        name="schema-json",
    ),
    path("youWouldNEVERHAVEguessedThiswasTHEadminurl/", admin.site.urls),
    path("api/analytics/", include("apps.main.analytics_urls")),
    path("api/", include("apps.main.urls")),
    path("api/caches/", include("apps.data_caches.urls")),
    path("api/legacy/", include("apps.legacy.urls")),
    path("api/dmi/", include("apps.dmi.urls")),
    path("api/", include("apps.user.urls")),
    path("api/subdashboard/", include("apps.subdashboard.urls")),
]

if settings.DEBUG:
    from django.conf.urls.static import static

    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
