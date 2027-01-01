# Versions

## Backend Stack (Locked in `uv.lock`)

| Component | Version | Note |
|---|---|---|
| Python | 3.13 (resolved 3.13.18) | `requires-python >=3.13` |
| Django | 5.2.18 | LTS line |
| Django REST Framework | 3.18.3 | |
| django-filter | 26.2 | |
| django-cors-headers | 4.9.0 | |
| drf-yasg | 1.21.18 | OpenAPI / Swagger / ReDoc |
| setuptools | 84.2.1 | Runtime dependency for `drf-yasg` |
| Celery | 5.6.3 | `celery[redis]` |
| kombu | 5.6.2 | |
| redis (client) | 6.4.0 | `RedisCache` + Celery broker |
| django-celery-results | 2.6.0 | Task execution persistence |
| dj-database-url | 3.1.2 | `DATABASE_URL` |
| psycopg | 3.3.6 (binary) | PostgreSQL adapter |
| WhiteNoise | 6.12.0 | Compressed static asset serving |
| pymemcache | 4.0.0 | Optional Memcached backend |
| gunicorn | 26.2.0 | Production WSGI server |

Dev tooling: `pytest 9.2.0`, `pytest-django 4.14.0`, `ruff 0.17.3`.

## Frontend & Infrastructure Stack

| Component | Version | Note |
|---|---|---|
| Next.js | 16.5.3 (Turbopack, standalone) | Same-origin `/api/*` BFF proxy with `skipTrailingSlashRedirect` |
| React | 19 | Strict async effects, in-memory DRF token context |
| Tailwind CSS | 4.x | `@theme inline` tokens in `globals.css`, light/dark modes |
| Recharts | 2.15 | Area, Bar, Line charts with responsive containers |
| Zod | 3.25 | Runtime response & form validation |
| TypeScript | 5.8 | `strict: true`, `noUncheckedIndexedAccess: true` |
| Vitest | 3.2 | Unit tests for schemas, formatters, and CSV escaping |
| Node.js | 22 (slim runtime) | Multi-stage Dockerfile, non-root `nextjs` UID 10001 |
| PostgreSQL | 17-alpine | Primary production & Compose database |
| Redis | 7-alpine | `RedisCache` backend (DB 1) + Celery broker (DB 0) |
| Celery Beat | 5.6.3 | Scheduled 30-minute `task_update_data_caches` refresh |
