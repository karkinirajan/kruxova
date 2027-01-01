"""Authenticate a Kruxova operator account without exposing password hashes."""

from django.contrib.auth import authenticate
from drf_yasg import openapi
from drf_yasg.utils import swagger_auto_schema
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.exceptions import ParseError
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from apps.user.api_routes import serializers as user_serializers
from shared.utils import utils_logger

request_def = openapi.Schema(
    type=openapi.TYPE_OBJECT,
    properties={
        "username": openapi.Schema(type=openapi.TYPE_STRING, description="username"),
        "password": openapi.Schema(type=openapi.TYPE_STRING, description="password"),
    },
)
response_def = openapi.Response(
    "response description", user_serializers.CustomRoutesDefaultSerializerUser
)


@swagger_auto_schema(
    operation_description="Authenticate an operator account",
    methods=["POST"],
    request_body=request_def,
    responses={200: response_def},
)
@api_view(["POST"])
def route(request):
    if request.method == "POST":
        try:
            req_data = JSONParser().parse(request)
            req_username = req_data.get("username")
            req_password = req_data.get("password")
            if not req_username or not req_password:
                return Response(
                    {"error": "username and password are required"}, status.HTTP_400_BAD_REQUEST
                )

            user = authenticate(username=req_username, password=req_password)
            if user:
                serializer_instance = user_serializers.UserSerializer(user)
                return Response(serializer_instance.data, status.HTTP_200_OK)
            return Response(
                {"message": "user not found, confirm username and password"},
                status.HTTP_422_UNPROCESSABLE_ENTITY,
            )

        except ParseError:
            return Response(
                {"error": "request body must be valid JSON"}, status.HTTP_400_BAD_REQUEST
            )

        except Exception as e:
            utils_logger.log_print("", str(e), param_oneline=True)
            return Response({"error": str(e)}, status.HTTP_500_INTERNAL_SERVER_ERROR)
    return Response({"message": ""}, status.HTTP_405_METHOD_NOT_ALLOWED)
