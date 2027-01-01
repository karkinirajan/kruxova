"""Idempotent command that loads MSDAT reference fixtures and realistic demo analytics data."""

import json
import os
import random

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.core.management.color import no_style
from django.db import IntegrityError, connection
from rest_framework.authtoken.models import Token

from apps.data_caches import models as cache_models
from apps.event_trail import models as trail_models
from apps.main import models as main_models
from apps.subdashboard import models as subdashboard_models
from shared.data_caching import cache_to_files

FIXTURE_ORDER = [
    ("fixture_1_value_type", main_models.ValueType),
    ("fixture_1_factor", main_models.Factor),
    ("fixture_1_datasource", main_models.Datasource),
    ("fixture_1_location_hierarchy_level", main_models.LocationHierarchyLevel),
    ("fixture_2_indicator", main_models.Indicator),
    ("fixture_2_location", main_models.Location),
    ("fixture_3_datasource_specific_indicator", main_models.DatasourceSpecificIndicator),
    ("fixture_3_link", main_models.Link),
]

PERIODS = ["2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"]

# Authentic indicator PKs from fixture_2_indicator.json mapped to baseline -> latest curves
INDICATOR_TRAJECTORIES = [
    # (indicator_pk, base_value, annual_step, min_val, max_val, datasource_pks)
    (6, 56.8, 2.4, 30.0, 96.0, [1, 2, 6]),  # ANC Coverage (4 visits), target 80%
    (7, 43.2, 2.1, 22.0, 88.0, [1, 2, 6]),  # Skilled birth attendance, target 57%
    (8, 42.0, 2.9, 20.0, 92.0, [1, 2, 6]),  # Postnatal care coverage, target 80%
    (4, 17.5, 2.3, 6.0, 62.0, [1, 2, 6]),  # Contraceptive prevalence rate, target 43%
    (3, 18.8, -1.1, 4.0, 28.0, [1, 2]),  # Unmet need for family planning, target 8%
    (13, 28.7, 2.6, 12.0, 74.0, [1, 5, 2]),  # Exclusively breastfed <6m, target 50%
    (14, 36.8, -1.8, 12.0, 56.0, [1, 5, 2]),  # Stunting <5, target 20%
    (17, 45.0, 5.2, 20.0, 98.0, [1, 5, 6]),  # Vitamin A supplementation, target 95%
    (18, 57.2, 3.8, 28.0, 98.0, [1, 10, 6]),  # DPT3/Penta3 coverage, target 90%
    (20, 54.0, 4.1, 26.0, 98.0, [1, 10, 11]),  # Measles immunization, target 95%
    (21, 31.3, 4.6, 15.0, 92.0, [1, 2, 6]),  # Fully immunized aged 1, target 85%
    (24, 22.6, -2.0, 3.0, 38.0, [4, 2, 6]),  # Malaria prevalence <5, target 5%
    (25, 42.4, 4.1, 18.0, 90.0, [4, 2, 6]),  # Children <5 fever given ACT, target 80%
    (29, 512.0, -28.0, 140.0, 680.0, [2, 7, 9]),  # Maternal Mortality Ratio, target 288
]

# Regional offset factors for realistic subnational dispersion across Nigeria's 6 geopolitical zones
ZONE_OFFSETS = {
    2: 2.0,  # North-Central
    3: -7.5,  # North-East
    4: -9.0,  # North-West
    5: 9.5,  # South-East
    6: 6.5,  # South-South
    7: 11.0,  # South-West
}


def _reset_postgres_sequences():
    if connection.vendor != "postgresql":
        return
    models_to_reset = [
        main_models.Group,
        main_models.LocationHierarchyLevel,
        main_models.Location,
        main_models.ValueType,
        main_models.Factor,
        main_models.Datasource,
        main_models.Indicator,
        main_models.DatasourceSpecificIndicator,
        main_models.Link,
        main_models.Data,
        main_models.Subscriber,
        subdashboard_models.Interest,
        trail_models.TrailRequest,
    ]
    sql_list = connection.ops.sequence_reset_sql(no_style(), models_to_reset)
    if sql_list:
        with connection.cursor() as cursor:
            for statement in sql_list:
                cursor.execute(statement)


class Command(BaseCommand):
    help = "Load MSDAT reference fixtures and seed idempotent multi-year demo analytics data."

    def add_arguments(self, parser):
        parser.add_argument(
            "--skip-caches",
            action="store_true",
            help="Skip regenerating materialized JSON cache artifacts.",
        )

    def handle(self, *args, **options):
        rng = random.Random(20260417)

        self._load_fixtures()
        _reset_postgres_sequences()
        self._seed_groups()
        self._seed_observations(rng)
        self._seed_subscriptions()
        demo_user = self._seed_demo_user()
        if demo_user is not None:
            self._seed_audit_trail(demo_user)

        if not options["skip_caches"]:
            cache_status_count = cache_models.DataCacheStatus.objects.count()
            all_data_exists = os.path.isfile(
                os.path.join(
                    settings.MEDIA_ROOT,
                    f"{cache_models.CACHE_NAME_ALL_DATA}.json",
                )
            )
            if cache_status_count < len(cache_models.CACHE_NAMES) or not all_data_exists:
                self.stdout.write("Building materialized JSON data caches...")
                cache_to_files.refresh()

        self.stdout.write(
            self.style.SUCCESS(
                f"Seed complete: {main_models.Indicator.objects.count()} indicators, "
                f"{main_models.Location.objects.count()} locations, "
                f"{main_models.Datasource.objects.count()} datasources, "
                f"{main_models.Data.objects.count()} observations."
            )
        )

    def _load_fixtures(self):
        for fixture_name, model in FIXTURE_ORDER:
            if model.objects.exists():
                continue
            self.stdout.write(f"Loading fixture {fixture_name}...")
            call_command("loaddata", fixture_name, verbosity=0)

    def _seed_groups(self):
        if main_models.Group.objects.exists():
            return
        groups = [
            ("RMNCH Core", "Reproductive, maternal, newborn, child and adolescent health."),
            ("Immunization & Disease", "Routine immunization, malaria, and HIV surveillance."),
            ("Nutrition & Mortality", "Child nutrition outcomes and population mortality rates."),
        ]
        main_models.Group.objects.bulk_create(
            [main_models.Group(name=name, decription=desc) for name, desc in groups]
        )

    def _seed_observations(self, rng):
        if main_models.Data.objects.count() >= 500:
            return

        national_loc = main_models.Location.objects.filter(level_id=1).first()
        zone_locs = list(main_models.Location.objects.filter(level_id=2).order_by("id"))
        state_locs = list(main_models.Location.objects.filter(level_id=3).order_by("id")[:16])
        if not national_loc:
            return

        selected_locations = [national_loc] + zone_locs + state_locs
        vt_estimate = main_models.ValueType.objects.filter(pk=1).first()
        vt_routine = main_models.ValueType.objects.filter(pk=5).first() or vt_estimate
        if not vt_estimate:
            return

        ind_map = {
            ind.id: ind
            for ind in main_models.Indicator.objects.filter(
                id__in=[cfg[0] for cfg in INDICATOR_TRAJECTORIES]
            )
        }
        ds_map = {ds.id: ds for ds in main_models.Datasource.objects.all()}

        batch = []
        ind_ds_links = []
        for ind_pk, base_val, step, min_val, max_val, ds_pks in INDICATOR_TRAJECTORIES:
            ind = ind_map.get(ind_pk)
            if not ind:
                continue
            valid_ds = [ds_map[dpk] for dpk in ds_pks if dpk in ds_map]
            for ds in valid_ds:
                ind_ds_links.append((ind, ds))

            scale_factor = 1.0 if max_val <= 100 else (max_val / 100.0)
            for idx, period in enumerate(PERIODS):
                national_base = base_val + step * idx
                for loc in selected_locations:
                    if loc.level_id == 1:
                        loc_offset = 0.0
                    elif loc.level_id == 2:
                        loc_offset = (
                            ZONE_OFFSETS.get(loc.id, 0.0)
                            * (-1.0 if step < 0 else 1.0)
                            * scale_factor
                        )
                    else:
                        parent_zone = loc.parent or 2
                        base_zone = ZONE_OFFSETS.get(parent_zone, 0.0)
                        jitter = rng.uniform(-4.5, 4.5)
                        loc_offset = (
                            (base_zone + jitter) * (-1.0 if step < 0 else 1.0) * scale_factor
                        )

                    for ds in valid_ds:
                        if loc.level_id == 3 and idx < 4 and ds.id != valid_ds[0].id:
                            continue
                        ds_bias = rng.uniform(-2.0, 2.0) * scale_factor
                        value = national_base + loc_offset + ds_bias
                        value = max(min_val, min(max_val, value))
                        formatted = f"{value:.1f}" if max_val <= 100 else f"{value:.0f}"
                        vt = vt_routine if ds.classification == "Routine" else vt_estimate
                        batch.append(
                            main_models.Data(
                                indicator=ind,
                                period=period,
                                location=loc,
                                datasource=ds,
                                value_type=vt,
                                value=formatted,
                            )
                        )

        main_models.Data.objects.bulk_create(batch, ignore_conflicts=True, batch_size=1000)

        for ind, ds in ind_ds_links:
            ind.datasources.add(ds)

    def _seed_subscriptions(self):
        if not subdashboard_models.Interest.objects.exists():
            sample_interests = [
                ("maternal.health@kruxova.org", "RMNCH Scorecard"),
                ("immunization.ops@kruxova.org", "Routine Immunization"),
                ("malaria.unit@kruxova.org", "Malaria Surveillance"),
                ("nutrition.lead@kruxova.org", "Child Nutrition Monitor"),
                ("state.analytics@kruxova.org", "Subnational States View"),
                ("policy.desk@kruxova.org", "SDG 3 Progress Tracker"),
            ]
            subdashboard_models.Interest.objects.bulk_create(
                [
                    subdashboard_models.Interest(
                        email=email, dashboard=dashboard, created="2026-01-15"
                    )
                    for email, dashboard in sample_interests
                ]
            )

        if not main_models.Subscriber.objects.exists():
            sample_subs = [
                ("Dr. Amina Bello", "amina.bello@kruxova.org"),
                ("Chidi Okafor", "chidi.okafor@kruxova.org"),
                ("Fatima Yusuf", "fatima.yusuf@kruxova.org"),
                ("David Adeyemi", "david.adeyemi@kruxova.org"),
            ]
            for name, email in sample_subs:
                try:
                    main_models.Subscriber.objects.get_or_create(name=name, email=email)
                except IntegrityError:
                    pass

    def _seed_demo_user(self):
        username = (os.environ.get("KRUXOVA_DEMO_USERNAME") or "").strip()
        password = os.environ.get("KRUXOVA_DEMO_PASSWORD") or ""
        if not username or not password:
            return None

        user_model = get_user_model()
        email = f"{username}@kruxova.local"
        try:
            user, created = user_model.objects.get_or_create(
                username=username,
                defaults={
                    "email": email,
                    "first_name": "Kruxova",
                    "last_name": "Analyst",
                    "is_staff": False,
                },
            )
            if created or not user.check_password(password):
                user.set_password(password)
                user.save()
        except IntegrityError:
            user = user_model.objects.get(username=username)

        Token.objects.get_or_create(user=user)
        return user

    def _seed_audit_trail(self, user):
        if trail_models.TrailRequest.objects.exists():
            return
        events = [
            (
                "POST",
                "/api/crud/data/",
                201,
                ["datasource", "indicator", "location", "period", "value"],
            ),
            ("PATCH", "/api/crud/indicator/6/", 200, ["national_target"]),
            ("POST", "/api/subdashboard/interest/", 201, ["dashboard", "email"]),
            (
                "POST",
                "/api/crud/data/",
                201,
                ["datasource", "indicator", "location", "period", "value"],
            ),
            ("PUT", "/api/crud/datasource/6/", 200, ["period_available", "year_available"]),
            ("POST", "/api/subdashboard/interest/", 201, ["dashboard", "email"]),
            ("PATCH", "/api/crud/data/12/", 200, ["value"]),
            ("DELETE", "/api/subdashboard/interest/legacy@kruxova.org/", 204, []),
        ]
        entries = []
        for method, route, status_code, fields in events:
            req_payload = {
                "route": route,
                "method": method,
                "meta": {
                    "REMOTE_ADDR": "10.24.0.12",
                    "REQUEST_METHOD": method,
                    "PATH_INFO": route,
                    "HTTP_USER_AGENT": "Kruxova-Platform/1.0",
                },
                "form_fields": fields,
            }
            res_payload = {"status_code": status_code}
            entries.append(
                trail_models.TrailRequest(
                    user=user,
                    method=method,
                    request=json.dumps(req_payload),
                    response=json.dumps(res_payload),
                )
            )
        trail_models.TrailRequest.objects.bulk_create(entries)
