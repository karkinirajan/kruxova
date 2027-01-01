# Development Guide — Kruxova Analytics Platform

## 1. Overview
**Kruxova** is a multi-sectoral public-health and development indicator intelligence platform structured around the **CARD v1.2.0** schema. It combines a hardened **Django 5.2 LTS + DRF** backend, **PostgreSQL 17** persistence, **Redis 7** caching/brokering, **Celery + Beat** cache materialization, and a **Next.js 16 + React 19 + Tailwind CSS v4 + Recharts** analytics console.

---

## 2. Technology Stack
| Layer | Technology | Version |
|---|---|---|
| Backend API | Django + DRF | 5.2 LTS / 3.18 |
| Language | Python | 3.13+ (`uv`) |
| Database | PostgreSQL | 17-alpine |
| Cache & Broker | Redis | 7-alpine |
| Async Workers | Celery + Celery Beat | 5.6 |
| Frontend | Next.js + React + Tailwind CSS | 16 / 19 / v4 |
| Charts & Validation | Recharts + Zod | 2.15 / 3.25 |
| OpenAPI Docs | drf-yasg (Swagger & ReDoc) | 1.21 |
| Containers | Docker Compose (multi-stage, non-root) | v2 |

---

## 3. Repository Layout
- `core/` — Environment-driven settings, URLs, WSGI/ASGI, Celery app, `/healthz` and `/readyz` probes.
- `apps/main/` — CARD data models, CRUD ViewSets, custom analytics endpoints, and `seed_demo_data` command.
- `apps/data_caches/` — Materialized JSON cache status tracking, Celery task, and allowlisted download endpoint.
- `apps/dmi/` — Bulk data query and count endpoints.
- `apps/event_trail/` — Zero-credential request audit middleware (`TrailRequests`).
- `apps/subdashboard/` — Role-based dashboard subscription routes (`Interest`).
- `apps/user/` — Account CRUD (staff-only) and DRF token exchange (`POST /api/account/token/`).
- `shared/` — Atomic file cache generator, pagination, and logging utilities.
- `frontend/` — Standalone Next.js 16 web console with same-origin `/api/*` BFF proxy.

---

## 4. Local Setup

### Single-Command Docker Stack (Recommended)
```bash
docker compose up -d --build
```
- Web Console: `http://localhost:3002`
- API & Swagger UI: `http://localhost:8001/apidoc/swag/`
- Readiness Probe: `http://localhost:8001/readyz`

### Backend Only (Local)
```bash
uv sync --frozen
export DJANGO_DEBUG=true
uv run python manage.py migrate
uv run python manage.py seed_demo_data
uv run python manage.py runserver 8001
```

### Frontend Only (Local)
```bash
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

---

## 5. Verification & CI Gates
```bash
# Backend
uv run ruff check .
uv run ruff format --check .
DJANGO_SECRET_KEY=ci-only-key uv run python manage.py makemigrations --check --dry-run
uv run pytest -q

# Frontend
cd frontend
pnpm type-check
pnpm lint
pnpm test
pnpm build
```

---

## 6. Security Notes
- Write endpoints require DRF Token authentication (`Authorization: Token <key>`).
- The frontend stores tokens strictly in React memory (never `localStorage` or `sessionStorage`).
- `TrailRequests` drops `Authorization`, `Cookie`, and WSGI environment keys and records submitted form field *names* only.
- Cache artifact downloads validate names against `CACHE_NAMES` and verify `realpath` containment within `MEDIA_ROOT`.
