# Kruxova — Multi-Sectoral Data Analytics Tool

**Kruxova** is a Crossover-styled, production full-stack **Multi-Sectoral Data Analytics Tool** built on **Django 5.2 LTS + Django REST Framework + PostgreSQL 17 + Redis 7 + Celery Beat + Next.js 16 + React 19 + Tailwind CSS v4 + Recharts + Docker Compose**.

Kruxova unifies **24 CARD v1.2 indicators** across **6 program areas** (`Maternal & Child`, `Immunization`, `Nutrition`, `Disease Control`, `Primary Care`, `Population Health`), **8 data sources** (`KHIS`, `FHS`, `NCHS`, `VRS`, `GHO`, `EPR`, `NMS`, `CMS`), and **175 hierarchical jurisdictions** (`Aurelia Federation → 6 Regions → 24 Provinces → 96 Districts → 48 Zones`) with Redis caching, scheduled Celery materialization, token-protected ingestion, and zero-credential audit logging.

---

## Showcase

### 1. Executive Overview (`/`)
KPI telemetry across indicators, 175 jurisdictions, data sources, multi-year observations, materialized caches, and audited writes — paired with coverage trajectories, geographic hierarchy distribution, and a policy-target scorecard.

![Kruxova Executive Overview](docs/showcase/01-executive-overview.png)

### 2. Indicator & Geographic Explorer (`/explorer`)
Multi-source longitudinal comparison (`KHIS`, `FHS`, `NCHS`, `VRS`, `GHO`, `EPR`, `NMS`, `CMS`), subnational province/region benchmarking with policy-target reference lines, paginated CARD observation ledger, and one-click **CSV/JSON export**.

![Kruxova Indicator Explorer](docs/showcase/02-indicator-explorer.png)

### 3. Data & Subscriptions Studio (`/studio`)
In-memory DRF Token authentication (`POST /api/account/token/`), validated CARD observation ingestion (`POST /api/crud/data/`), role-based dashboard subscriptions management, and browsable reference taxonomies.

![Kruxova Data Studio](docs/showcase/03-data-studio.png)

### 4. Pipeline, Caches & Celery Monitor (`/caches`)
Real-time PostgreSQL 17, Redis 7, Celery Worker, and Celery Beat (`30m` cycle) telemetry alongside all 4 materialized JSON cache artifacts (`all_data`, `master_sheet`, `estimates_data`, `lga_data`), sizes, allowlisted download endpoints, and task execution history.

![Kruxova Caches and Celery Monitor](docs/showcase/04-caches-and-celery.png)

### 5. Audit Trail & Developer Reference (`/audit`)
Credential-free mutation audit ledger enforced by `TrailRequests` middleware (stripping `Authorization`, `Cookie`, and form values) alongside live links to Swagger UI, ReDoc, OpenAPI JSON, and copyable `curl` examples.

![Kruxova Audit Trail and Developer Reference](docs/showcase/05-audit-and-api.png)

---

## Case Study

- **Challenge:** Multi-sectoral health and development teams struggle to reconcile household surveys, monthly routine health feeds, and modeled estimates across hierarchical jurisdictions without sacrificing read speed or auditability.
- **Solution:** **Kruxova** delivers a self-contained **Multi-Sectoral Data Analytics Tool** powered by **Django 5.2 LTS / DRF**, **PostgreSQL 17**, **Redis 7** caching, and **Celery + Beat** workers that materialize 4 downloadable JSON snapshots every 30 minutes (and on demand). A Crossover-styled **Next.js 16 + Tailwind v4 + Recharts** console sits behind a same-origin BFF proxy with in-memory token authentication.
- **Outcome:** One-command Docker Compose deployment, **100% original seeded data** (175 jurisdictions, 24 indicators, 8 sources, 2019–2026 observations, role-based subscriptions only), **60 passing pytest tests** + **5 Vitest unit tests**, strict TypeScript/Ruff/ESLint CI gates, zero-credential audit logging, and allowlisted cache delivery.

---

## Architecture

```mermaid
flowchart LR
  Browser["Browser (Kruxova Web App)"] -->|"Same-origin /api/*"| Frontend["frontend (Next.js 16 standalone :3002)"]
  Frontend -->|"BACKEND_URL=http://api:8000"| API["api (Gunicorn + Django 5.2 LTS :8001)"]
  API --> PG["postgres (PostgreSQL 17)"]
  API --> Redis["redis (Redis 7 cache & broker)"]
  API -->|"apply_async"| Redis
  Worker["worker (Celery prefork)"] -->|"consume"| Redis
  Worker --> PG
  Worker --> Media["kruxova_media volume (*.json)"]
  Beat["beat (Celery Beat 30m)"] -->|"schedule"| Redis
  API --> Media
```

---

## Quickstart (Single Command)

```bash
docker compose up -d --build
```

Default ports avoid collisions with common local services (`3000`/`3001`/`8000`):

| Service | URL | Notes |
|---|---|---|
| **Kruxova Web App** | [http://localhost:3002](http://localhost:3002) | Next.js 16 + Recharts console |
| **Interactive Swagger** | [http://localhost:8001/apidoc/swag/](http://localhost:8001/apidoc/swag/) | OpenAPI interactive reference |
| **ReDoc** | [http://localhost:8001/apidoc/redoc/](http://localhost:8001/apidoc/redoc/) | Structured API reference |
| **OpenAPI JSON** | [http://localhost:8001/swagger.json](http://localhost:8001/swagger.json) | Machine-readable schema |
| **Health / Ready** | [http://localhost:8001/readyz](http://localhost:8001/readyz) | Verifies PostgreSQL + Redis round-trip |

Override ports or credentials anytime via `.env` (see [`.env.example`](.env.example)):

```bash
WEB_PORT=4000 API_PORT=9000 docker compose up -d --build
```

### Seeded Operator Account

The `migrate` init container runs `manage.py migrate --noinput && manage.py seed_demo_data` idempotently, loading the original Kruxova reference hierarchy (175 jurisdictions, 24 indicators, 8 data sources), resetting PostgreSQL sequences, seeding deterministic 2019–2026 observations, role-based subscriptions, and the local operator account from environment variables (`KRUXOVA_DEMO_USERNAME` / `KRUXOVA_DEMO_PASSWORD`, defaulting in `docker-compose.yml` to `kruxova_analyst` / `KruxovaDemo!2026`). Set `KRUXOVA_DEMO_USERNAME=""` to skip creating it in production.

---

## Key Backend Routes

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/healthz`, `/readyz` | Liveness & DB/Redis readiness probes |
| `GET` | `/api/analytics/overview/` | KPIs, hierarchy distribution, trends, scorecard, recent audit |
| `GET` | `/api/analytics/explorer/` | Multi-source trend, regional benchmark, paginated observations |
| `GET` | `/api/analytics/system/` | PostgreSQL, Redis, Celery worker/beat, cache files, task history |
| `GET` | `/api/analytics/audit/` | Filterable credential-free `event_trail` ledger & method counts |
| `GET` | `/api/analytics/catalog/` | Indicators, datasources, locations, value types, factors, interests |
| `POST` | `/api/account/token/` | Exchange username/password for DRF token (no password hash leaked) |
| `GET` | `/api/caches/man/refresh/` | Dispatch `task_update_data_caches` to Celery worker |
| `GET` | `/api/caches/file/<name>/` | Download allowlisted cache (`all_data`, `master_sheet`, `estimates_data`, `lga_data`) |
| `CRUD` | `/api/crud/*` | Full DRF ViewSets (public read, DRF Token required for writes) |
| `POST/DEL` | `/api/subdashboard/interest/` | Dashboard email subscription management |
| `GET` | `/api/dmi/data/all/`, `/count/` | High-volume bulk query endpoints |

---

## Security & Quality

- **In-memory client tokens:** Next.js frontend stores DRF tokens strictly in React memory (never `localStorage` or `sessionStorage`).
- **Zero-credential audit logging:** `TrailRequests` middleware keeps only allowlisted `SAFE_META_KEYS`, strips `Authorization` and `Cookie`, and records form field *names* only.
- **Path-traversal protection:** Cache download route validates names against `CACHE_NAMES` and verifies `os.path.realpath` containment inside `MEDIA_ROOT`.
- **Non-root containers:** Both backend (`app`, UID `10001`) and frontend (`nextjs`, UID `10001`) run unprivileged inside minimal multi-stage images.
- **Security headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`.

---

## Verification

### Backend
```bash
uv sync --frozen
uv run ruff check .
uv run ruff format --check .
DJANGO_SECRET_KEY=dev-only uv run python manage.py makemigrations --check --dry-run
uv run pytest -q
```

### Frontend
```bash
cd frontend
pnpm install --frozen-lockfile
pnpm type-check
pnpm lint
pnpm test
pnpm build
```

See [`VERSIONS.md`](VERSIONS.md) for pinned dependency versions and [`DEVELOPMENT.md`](DEVELOPMENT.md) for architecture details.
