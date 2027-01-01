"""URL routing for Kruxova account management and token authentication."""

from django.urls import include, path
from rest_framework import routers

from apps.user.api_routes.api_routes_crud import (
    api_routes_crud_registry as user_api_routes_crud_registry,
)
from apps.user.api_routes.api_routes_custom import route_account_login, route_account_token

api_router_user = routers.DefaultRouter()
user_api_routes_crud_registry.register_routes(api_router_user)

urlpatterns = [
    path("account/", include(api_router_user.urls)),
    path("account/login/", route_account_login.route, name="apps.user_route_account_login"),
    path("account/token/", route_account_token.route, name="apps.user_route_account_token"),
]
