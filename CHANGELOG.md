# Changelog

## v1.0.0 — Kruxova Production Release

- Full-stack **Kruxova Analytics Platform** built on Django 5.2 LTS, Django REST Framework, PostgreSQL 17, Redis 7, Celery + Beat, Next.js 16, React 19, Tailwind CSS v4, and Recharts.
- Self-contained, idempotent **`seed_demo_data`** management command provisioning 175 hierarchical jurisdictions (`Aurelia Federation` → 6 Regions → 24 Provinces → 96 Districts → 48 Zones), 24 indicators across 6 program areas, 8 data sources, 6 value types, 4 factors, multi-year observations (2019–2026), role-based subscriptions, and sanitized audit entries.
- Analytics and operations API suite (`/api/analytics/overview/`, `/explorer/`, `/system/`, `/audit/`, `/catalog/`), `/healthz` and `/readyz` readiness probes, and `POST /api/account/token/` token exchange.
- Atomic, allowlisted JSON cache materialization (`all_data`, `master_sheet`, `estimates_data`, `lga_data`) refreshed on a 30-minute Celery Beat cycle and on demand.
- Zero-credential request audit middleware (`TrailRequests`) stripping `Authorization`, cookies, and form field values.
- Multi-stage non-root Dockerfiles, single-command `docker-compose.yml` (`WEB_PORT:-3002`, `API_PORT:-8001`), automated `pytest` + `vitest` suites, and GitHub Actions CI.
