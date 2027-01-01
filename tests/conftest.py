import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient


@pytest.fixture
def user(db):
    return get_user_model().objects.create_user("analyst", "analyst@example.com", "pw-12345-xyz")


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def auth_api(user):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
    return client


@pytest.fixture
def reference_data(db):
    """Seed original Kruxova reference data: 6 value types, 4 factors, 8 sources, 175 locations."""
    call_command("seed_demo_data", "--reference-only", "--skip-caches")


@pytest.fixture
def data_rows(reference_data):
    from apps.main import models as m

    indicator = m.Indicator.objects.first()
    datasource = m.Datasource.objects.first()
    value_type = m.ValueType.objects.first()
    locations = list(m.Location.objects.all()[:3])
    return [
        m.Data.objects.create(
            indicator=indicator,
            period=period,
            location=location,
            datasource=datasource,
            value_type=value_type,
            value=str(i),
        )
        for i, (location, period) in enumerate(zip(locations, ["2019", "2019", "2020"]))
    ]
