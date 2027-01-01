"""Idempotent, self-contained seeder for the Kruxova Analytics Platform (CARD v1.2.0)."""

import json
import os
import random

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.core.management.color import no_style
from django.db import IntegrityError, connection
from rest_framework.authtoken.models import Token

from apps.data_caches import models as cache_models
from apps.event_trail import models as trail_models
from apps.main import models as main_models
from apps.subdashboard import models as subdashboard_models
from shared.data_caching import cache_to_files

PERIODS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"]

HIERARCHY_LEVELS = [
    (1, "Federation"),
    (2, "Regions"),
    (3, "Provinces"),
    (4, "Districts"),
    (5, "Zones"),
]

VALUE_TYPES = [
    (1, "Estimate"),
    (2, "Verified"),
    (3, "Lower Bound"),
    (4, "Upper Bound"),
    (5, "Routine"),
    (6, "Projected"),
]

FACTORS = [
    (1, 1000, "Per 1,000"),
    (2, 100, "Percentage"),
    (3, 100000, "Per 100,000"),
    (4, 1, "Index"),
]

DATASOURCES = [
    (
        1,
        "KHIS",
        "Kruxova Health Information System",
        "Monthly facility-level routine health reporting aggregated from regional clinics.",
        "2019 - 2026",
        "2026",
        "Continuous digital reporting with automated completeness and outlier verification.",
        "Yes",
        "Routine",
    ),
    (
        2,
        "FHS",
        "Federation Household Survey",
        "Stratified national household survey measuring health, nutrition, and access outcomes.",
        "2019, 2021, 2023, 2025",
        "2025/2026",
        "Two-stage probability sampling across all 6 regions and 24 provinces.",
        "Yes",
        "Survey",
    ),
    (
        3,
        "NCHS",
        "National Child Health Surveillance",
        "Dedicated surveillance program covering immunization, growth, and pediatric care.",
        "2019 - 2026",
        "2026",
        "Sentinel facility monitoring paired with annual cluster coverage checks.",
        "Yes",
        "Survey",
    ),
    (
        4,
        "VRS",
        "Vital Registration System",
        "Civil registry capturing births, deaths, and cause-of-mortality indicators.",
        "2019 - 2026",
        "2026",
        "Digital civil registration reconciled with quarterly demographic audits.",
        "Yes",
        "Routine",
    ),
    (
        5,
        "GHO",
        "Global Health Observatory Feed",
        "Harmonized international modeled estimates for cross-country benchmarking.",
        "2019 - 2026",
        "2026",
        "Bayesian hierarchical modeling over verified survey and registry inputs.",
        "No",
        "Estimate",
    ),
    (
        6,
        "EPR",
        "Epidemic Preparedness Registry",
        "Vector-borne and infectious disease surveillance feed for rapid response teams.",
        "2019 - 2026",
        "2026",
        "Weekly laboratory-confirmed case reporting linked to regional dispatch centers.",
        "Yes",
        "Routine",
    ),
    (
        7,
        "NMS",
        "Nutrition Monitoring Series",
        "Standardized anthropometric and micronutrient monitoring across provinces.",
        "2020 - 2026",
        "2026",
        "Annual community-based cluster assessment following harmonized protocols.",
        "Yes",
        "Survey",
    ),
    (
        8,
        "CMS",
        "Clinic Maturity Scorecard",
        "Quarterly primary-care readiness, staffing, and essential supply index.",
        "2019 - 2026",
        "2026",
        "Structured facility audits covering diagnostics, cold-chain, and medicines.",
        "Yes",
        "Estimate",
    ),
]

# 24 original indicators across 6 program areas:
# (pk, short_name, full_name, factor_id, slope, type, program_area, nat_target, sdg_target)
INDICATORS = [
    (
        1,
        "Prenatal Care (4+ visits)",
        "Share of expectant parents completing at least four prenatal care visits",
        2,
        "Positive",
        "Outcome",
        "Maternal & Child",
        "85.00",
        "90%",
    ),
    (
        2,
        "Skilled Delivery Coverage",
        "Share of births attended by accredited clinical personnel",
        2,
        "Positive",
        "Outcome",
        "Maternal & Child",
        "82.00",
        "90%",
    ),
    (
        3,
        "Postnatal Follow-Up Rate",
        "Share of families receiving postnatal checkups within 48 hours",
        2,
        "Positive",
        "Outcome",
        "Maternal & Child",
        "80.00",
        None,
    ),
    (
        4,
        "Maternal Mortality Ratio",
        "Maternal deaths per 100,000 live births",
        3,
        "Negative",
        "Impact",
        "Maternal & Child",
        "140.00",
        "70",
    ),
    (
        5,
        "DPT3 Vaccine Coverage",
        "Infants completing three doses of diphtheria-pertussis-tetanus vaccine",
        2,
        "Positive",
        "Outcome",
        "Immunization",
        "92.00",
        "95%",
    ),
    (
        6,
        "Measles First-Dose Rate",
        "Children receiving first-dose measles immunization by 12 months",
        2,
        "Positive",
        "Outcome",
        "Immunization",
        "95.00",
        "95%",
    ),
    (
        7,
        "Full Immunization (Age 1)",
        "Share of children fully immunized by their first birthday",
        2,
        "Positive",
        "Outcome",
        "Immunization",
        "88.00",
        "90%",
    ),
    (
        8,
        "Cold-Chain Uptime Index",
        "Share of vaccine clinics maintaining verified cold-chain storage",
        2,
        "Positive",
        "Output",
        "Immunization",
        "96.00",
        None,
    ),
    (
        9,
        "Exclusive Breastfeeding <6m",
        "Infants under six months exclusively breastfed",
        2,
        "Positive",
        "Outcome",
        "Nutrition",
        "60.00",
        "70%",
    ),
    (
        10,
        "Child Stunting Prevalence",
        "Share of children under five experiencing moderate or severe stunting",
        2,
        "Negative",
        "Impact",
        "Nutrition",
        "15.00",
        "10%",
    ),
    (
        11,
        "Vitamin A Coverage",
        "Eligible children receiving semi-annual Vitamin A supplementation",
        2,
        "Positive",
        "Output",
        "Nutrition",
        "92.00",
        None,
    ),
    (
        12,
        "Acute Wasting Rate",
        "Share of children under five classified with acute wasting",
        2,
        "Negative",
        "Impact",
        "Nutrition",
        "5.00",
        "3%",
    ),
    (
        13,
        "Vector Screening Rate",
        "Fever cases receiving rapid diagnostic screening within 24 hours",
        2,
        "Positive",
        "Output",
        "Disease Control",
        "90.00",
        None,
    ),
    (
        14,
        "Pediatric Malaria Prevalence",
        "Laboratory-confirmed malaria prevalence in children under five",
        2,
        "Negative",
        "Impact",
        "Disease Control",
        "4.50",
        "2%",
    ),
    (
        15,
        "First-Line Treatment Rate",
        "Confirmed cases completing recommended first-line therapy",
        2,
        "Positive",
        "Outcome",
        "Disease Control",
        "92.00",
        None,
    ),
    (
        16,
        "TB Treatment Success",
        "Confirmed respiratory cases completing curative treatment",
        2,
        "Positive",
        "Outcome",
        "Disease Control",
        "90.00",
        "90%",
    ),
    (
        17,
        "Primary Clinic Readiness",
        "Composite facility readiness index across staffing and diagnostics",
        2,
        "Positive",
        "Output",
        "Primary Care",
        "85.00",
        None,
    ),
    (
        18,
        "Essential Medicine Stock",
        "Clinics reporting zero stockouts of core medicines over 30 days",
        2,
        "Positive",
        "Output",
        "Primary Care",
        "92.00",
        None,
    ),
    (
        19,
        "Digital Reporting Timeliness",
        "Facilities submitting monthly surveillance logs before deadline",
        2,
        "Positive",
        "Output",
        "Primary Care",
        "95.00",
        None,
    ),
    (
        20,
        "Preventive Visit Utilization",
        "Registered households completing an annual preventive checkup",
        2,
        "Positive",
        "Outcome",
        "Primary Care",
        "72.00",
        None,
    ),
    (
        21,
        "Neonatal Mortality Rate",
        "Deaths within the first 28 days per 1,000 live births",
        1,
        "Negative",
        "Impact",
        "Population Health",
        "14.00",
        "12",
    ),
    (
        22,
        "Infant Mortality Rate",
        "Deaths under age one per 1,000 live births",
        1,
        "Negative",
        "Impact",
        "Population Health",
        "26.00",
        "20",
    ),
    (
        23,
        "Under-5 Mortality Rate",
        "Deaths under age five per 1,000 live births",
        1,
        "Negative",
        "Impact",
        "Population Health",
        "38.00",
        "25",
    ),
    (
        24,
        "Health Coverage Index",
        "Composite universal service access index (0–100 scale)",
        4,
        "Positive",
        "Impact",
        "Population Health",
        "80.00",
        "80",
    ),
]

# 6 Regions -> 4 Provinces each -> 4 Districts + 2 Zones per Province => 1+6+24+96+48 = 175
REGION_TREE = [
    ("Northern Highlands", 4.5, ["Aldercrest", "Northvale", "Highbridge", "Pinehurst"]),
    ("Eastern Basin", -5.2, ["Eastbrook", "Riverton", "Sunmere", "Basinfield"]),
    ("Central Plains", 2.1, ["Fairview", "Midland", "Heartford", "Meadows"]),
    ("Western Coast", 8.6, ["Westport", "Bayhaven", "Cliffside", "Harborline"]),
    ("Southern Delta", -2.4, ["Southmarsh", "Deltaview", "Creekside", "Tidewater"]),
    ("Coastal Archipelago", 6.3, ["Coralsea", "Isleridge", "Windward", "Bluebay"]),
]

# Deterministic curves for 16 flagship indicators across 3 data sources each
# (indicator_pk, base_value, annual_step, min_val, max_val, datasource_pks)
INDICATOR_TRAJECTORIES = [
    (1, 64.2, 2.6, 35.0, 97.0, [1, 2, 5]),
    (2, 59.5, 2.8, 30.0, 96.0, [1, 2, 5]),
    (3, 54.0, 3.0, 28.0, 95.0, [1, 2, 8]),
    (4, 245.0, -14.0, 68.0, 340.0, [4, 2, 5]),
    (5, 68.8, 3.1, 40.0, 99.0, [1, 3, 5]),
    (6, 70.4, 3.0, 42.0, 99.0, [1, 3, 5]),
    (7, 56.5, 3.6, 30.0, 97.0, [1, 2, 3]),
    (8, 76.0, 2.7, 52.0, 99.0, [1, 8, 3]),
    (9, 41.2, 2.4, 20.0, 82.0, [2, 7, 3]),
    (10, 26.8, -1.4, 7.0, 42.0, [2, 7, 5]),
    (11, 63.0, 3.5, 36.0, 98.0, [1, 7, 3]),
    (13, 62.5, 3.4, 35.0, 98.0, [1, 6, 8]),
    (14, 13.8, -1.1, 1.8, 25.0, [6, 2, 5]),
    (17, 61.0, 3.0, 34.0, 96.0, [8, 1, 5]),
    (19, 71.5, 3.2, 46.0, 99.0, [1, 8, 6]),
    (21, 22.8, -1.1, 7.5, 34.0, [4, 2, 5]),
]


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
    help = "Seed original Kruxova reference taxonomies, 175 jurisdictions, and demo analytics data."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reference-only",
            action="store_true",
            help="Seed only reference taxonomies and locations (no Data observations).",
        )
        parser.add_argument(
            "--skip-caches",
            action="store_true",
            help="Skip regenerating materialized JSON cache artifacts.",
        )

    def handle(self, *args, **options):
        rng = random.Random(20270101)

        zone_offsets = self._seed_reference_data()
        _reset_postgres_sequences()

        if options["reference_only"]:
            return

        self._seed_groups()
        self._seed_observations(rng, zone_offsets)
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

    def _seed_reference_data(self):
        if not main_models.ValueType.objects.exists():
            main_models.ValueType.objects.bulk_create(
                [main_models.ValueType(id=pk, value_type=name) for pk, name in VALUE_TYPES]
            )

        if not main_models.Factor.objects.exists():
            main_models.Factor.objects.bulk_create(
                [
                    main_models.Factor(id=pk, multiplier_factor=mult, display_factor=label)
                    for pk, mult, label in FACTORS
                ]
            )

        if not main_models.Datasource.objects.exists():
            main_models.Datasource.objects.bulk_create(
                [
                    main_models.Datasource(
                        id=pk,
                        datasource=code,
                        full_name=full_name,
                        description=desc,
                        year_available=years,
                        period_available=period,
                        methodology=method,
                        subnational_data=subnat,
                        classification=cls,
                    )
                    for pk, code, full_name, desc, years, period, method, subnat, cls in DATASOURCES
                ]
            )

        if not main_models.LocationHierarchyLevel.objects.exists():
            main_models.LocationHierarchyLevel.objects.bulk_create(
                [
                    main_models.LocationHierarchyLevel(id=pk, name=name)
                    for pk, name in HIERARCHY_LEVELS
                ]
            )

        if not main_models.Indicator.objects.exists():
            main_models.Indicator.objects.bulk_create(
                [
                    main_models.Indicator(
                        id=pk,
                        short_name=short_name,
                        full_name=full_name,
                        factor_id=factor_id,
                        desirable_slope=slope,
                        indicator_type=ind_type,
                        program_area=area,
                        national_target=nat_target,
                        national_source="Kruxova Policy Framework 2026",
                        sdg_target=sdg_target,
                    )
                    for (
                        pk,
                        short_name,
                        full_name,
                        factor_id,
                        slope,
                        ind_type,
                        area,
                        nat_target,
                        sdg_target,
                    ) in INDICATORS
                ]
            )

        region_offsets = {}
        if not main_models.Location.objects.exists():
            locations = [
                main_models.Location(id=1, name="Aurelia Federation", parent=None, level_id=1)
            ]
            next_id = 2
            region_ids = []
            for region_name, offset, provinces in REGION_TREE:
                reg_id = next_id
                next_id += 1
                region_offsets[reg_id] = offset
                region_ids.append((reg_id, provinces))
                locations.append(
                    main_models.Location(id=reg_id, name=region_name, parent=1, level_id=2)
                )

            prov_ids = []
            for reg_id, provinces in region_ids:
                for prov_name in provinces:
                    pid = next_id
                    next_id += 1
                    prov_ids.append((pid, prov_name))
                    locations.append(
                        main_models.Location(id=pid, name=prov_name, parent=reg_id, level_id=3)
                    )

            for pid, prov_name in prov_ids:
                for idx in range(1, 5):
                    locations.append(
                        main_models.Location(
                            id=next_id,
                            name=f"{prov_name} District {idx}",
                            parent=pid,
                            level_id=4,
                        )
                    )
                    next_id += 1

            for pid, prov_name in prov_ids:
                for label in ("North", "South"):
                    locations.append(
                        main_models.Location(
                            id=next_id,
                            name=f"{prov_name} {label} Zone",
                            parent=pid,
                            level_id=5,
                        )
                    )
                    next_id += 1

            main_models.Location.objects.bulk_create(locations, batch_size=500)
        else:
            for loc, (_, offset, _) in zip(
                main_models.Location.objects.filter(level_id=2).order_by("id"),
                REGION_TREE,
            ):
                region_offsets[loc.id] = offset

        if not main_models.DatasourceSpecificIndicator.objects.exists():
            dsi_rows = []
            for ind_pk, _, _, _, _, ds_pks in INDICATOR_TRAJECTORIES:
                for ds_pk in ds_pks:
                    dsi_rows.append(
                        main_models.DatasourceSpecificIndicator(
                            datasource_id=ds_pk,
                            indicator_id=ind_pk,
                            datasource_indicator=f"KRX-{ds_pk:02d}-{ind_pk:02d}",
                            measurement_numerator="Verified target events reported in period",
                            measurement_denominator="Eligible reference population in jurisdiction",
                            frequency="Annual",
                            methodology_estimation="Standardized CARD v1.2 aggregation pipeline",
                            indicator_definition="Harmonized Kruxova multi-sectoral metric",
                            data_level="Federation / Region / Province",
                            national=True,
                            zonal=True,
                            state=True,
                            senatorial=False,
                            lga=False,
                        )
                    )
            main_models.DatasourceSpecificIndicator.objects.bulk_create(dsi_rows)

        if not main_models.Link.objects.exists():
            link_rows = [
                main_models.Link(
                    datasource_id=ds_pk,
                    indicator_id=ind_pk,
                    period="2026",
                    link=f"https://docs.kruxova.io/card/ds-{ds_pk}/ind-{ind_pk}",
                )
                for ind_pk, _, _, _, _, ds_pks in INDICATOR_TRAJECTORIES[:8]
                for ds_pk in ds_pks[:1]
            ]
            main_models.Link.objects.bulk_create(link_rows)

        return region_offsets

    def _seed_groups(self):
        if main_models.Group.objects.exists():
            return
        groups = [
            ("Maternal & Child Core", "Core reproductive, maternal, and pediatric indicators."),
            ("Immunization & Surveillance", "Vaccine coverage and infectious disease tracking."),
            (
                "Primary Care & Readiness",
                "Clinic infrastructure, medicines, and reporting quality.",
            ),
        ]
        main_models.Group.objects.bulk_create(
            [main_models.Group(name=name, decription=desc) for name, desc in groups]
        )

    def _seed_observations(self, rng, region_offsets):
        if main_models.Data.objects.count() >= 500:
            return

        fed_loc = main_models.Location.objects.filter(level_id=1).first()
        reg_locs = list(main_models.Location.objects.filter(level_id=2).order_by("id"))
        prov_locs = list(main_models.Location.objects.filter(level_id=3).order_by("id"))
        if not fed_loc:
            return

        selected_locations = [fed_loc] + reg_locs + prov_locs
        vt_estimate = main_models.ValueType.objects.filter(pk=1).first()
        vt_routine = main_models.ValueType.objects.filter(pk=5).first() or vt_estimate
        if not vt_estimate:
            return

        ind_map = {ind.id: ind for ind in main_models.Indicator.objects.all()}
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

            scale = 1.0 if max_val <= 100 else (max_val / 100.0)
            direction = -1.0 if step < 0 else 1.0
            for idx, period in enumerate(PERIODS):
                national_base = base_val + step * idx
                for loc in selected_locations:
                    if loc.level_id == 1:
                        loc_offset = 0.0
                    elif loc.level_id == 2:
                        loc_offset = region_offsets.get(loc.id, 0.0) * direction * scale
                    else:
                        base_reg = region_offsets.get(loc.parent or 2, 0.0)
                        jitter = rng.uniform(-3.8, 3.8)
                        loc_offset = (base_reg + jitter) * direction * scale

                    for ds in valid_ds:
                        if loc.level_id == 3 and idx < 4 and ds.id != valid_ds[0].id:
                            continue
                        ds_bias = rng.uniform(-1.8, 1.8) * scale
                        value = max(min_val, min(max_val, national_base + loc_offset + ds_bias))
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
                ("maternal.desk@kruxova.io", "Maternal & Child Scorecard"),
                ("vaccine.ops@kruxova.io", "Immunization Coverage"),
                ("disease.unit@kruxova.io", "Disease Control Monitor"),
                ("nutrition.desk@kruxova.io", "Nutrition Outcomes"),
                ("clinics.qa@kruxova.io", "Primary Care Readiness"),
                ("policy.brief@kruxova.io", "SDG Health Progress"),
            ]
            subdashboard_models.Interest.objects.bulk_create(
                [
                    subdashboard_models.Interest(
                        email=email, dashboard=dashboard, created="2027-01-01"
                    )
                    for email, dashboard in sample_interests
                ]
            )

        if not main_models.Subscriber.objects.exists():
            sample_subs = [
                ("Operations Desk", "ops.desk@kruxova.io"),
                ("Epidemiology Unit", "epi.unit@kruxova.io"),
                ("Policy Analytics Team", "policy.team@kruxova.io"),
                ("Data Quality Office", "quality.office@kruxova.io"),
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
                    "last_name": "Operator",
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
            ("PATCH", "/api/crud/indicator/5/", 200, ["national_target"]),
            ("POST", "/api/subdashboard/interest/", 201, ["dashboard", "email"]),
            (
                "POST",
                "/api/crud/data/",
                201,
                ["datasource", "indicator", "location", "period", "value"],
            ),
            ("PUT", "/api/crud/datasource/1/", 200, ["period_available", "year_available"]),
            ("POST", "/api/subdashboard/interest/", 201, ["dashboard", "email"]),
            ("PATCH", "/api/crud/data/18/", 200, ["value"]),
            ("DELETE", "/api/subdashboard/interest/archive@kruxova.io/", 204, []),
        ]
        entries = []
        for method, route, status_code, fields in events:
            req_payload = {
                "route": route,
                "method": method,
                "meta": {
                    "REMOTE_ADDR": "10.24.0.15",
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
