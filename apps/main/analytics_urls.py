"""URL routing for Kruxova analytics, explorer, system status, audit trail, and catalog APIs."""

from django.urls import path

from apps.main.api_routes.api_routes_custom import route_analytics

urlpatterns = [
    path("overview/", route_analytics.overview, name="analytics-overview"),
    path("explorer/", route_analytics.explorer, name="analytics-explorer"),
    path("system/", route_analytics.system_status, name="analytics-system"),
    path("audit/", route_analytics.audit_trail, name="analytics-audit"),
    path("catalog/", route_analytics.catalog, name="analytics-catalog"),
]
