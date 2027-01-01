"""Issue DRF authentication tokens for API operators without exposing password hashes."""

from django.contrib.auth import authenticate
from drf_yasg import openapi
from drf_yasg.utils import swagger_auto_schema
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ParseError
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.user.api_routes import serializers as msdatuser_serializers

request_def = openapi.Schema(
    type=openapi.TYPE_OBJECT,
    required=["username", "password"],
    properties={
        "username": openapi.Schema(type=openapi.TYPE_STRING, description="Account username"),
        "password": openapi.Schema(type=openapi.TYPE_STRING, description="Account password"),
    },
)


@swagger_auto_schema(
    operation_description="Exchange username and password for a DRF API token",
    methods=["POST"],
    request_body=request_def,
    responses={200: "Returns token key and sanitized user metadata"},
)
@api_view(["POST"])
@permission_classes([AllowAny])
def route(request):
    try:
        req_data = JSONParser().parse(request)
    except ParseError:
        return Response(
            {"error": "request body must be valid JSON"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    req_username = (req_data.get("username") or "").strip()
    req_password = req_data.get("password") or ""
    if not req_username or not req_password:
        return Response(
            {"error": "username and password are required"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user = authenticate(username=req_username, password=req_password)
    if not user or not user.is_active:
        return Response(
            {"error": "invalid credentials"},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    token, _ = Token.objects.get_or_create(user=user)
    serializer_instance = msdatuser_serializers.UserSerializer(user)
    return Response(
        {
            "token": token.key,
            "user": serializer_instance.data,
        },
        status=status.HTTP_200_OK,
    )
