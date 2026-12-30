<p align="center">
  <img src="docs/assets/cover.svg" alt="Simorgh: B2B commerce and ERP for auto parts" width="100%">
</p>

<h1 align="center">Simorgh</h1>

<p align="center">
  <strong>Open-source B2B commerce and ERP for auto-parts distributors.</strong><br>
  A wholesale storefront, a price list for every brand, orders, warehouse, accounting, cheques and payments, in one codebase.
</p>

<p align="center">
  <a href="https://github.com/HTTPS-CMD/simorgh/actions/workflows/pages.yml"><img src="https://github.com/HTTPS-CMD/simorgh/actions/workflows/pages.yml/badge.svg" alt="Deploy GitHub Pages"></a>
  <img src="https://img.shields.io/badge/Django-5.2-092E20?logo=django&logoColor=white" alt="Django 5.2">
  <img src="https://img.shields.io/badge/Django%20REST-API-A30000" alt="Django REST Framework">
  <img src="https://img.shields.io/badge/Celery-worker%20%26%20beat-37814A?logo=celery&logoColor=white" alt="Celery">
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL 16">
  <img src="https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white" alt="Redis 7">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker Compose">
  <img src="https://img.shields.io/badge/RTL-Persian%20UI-ff7c01" alt="Right-to-left Persian UI">
</p>

<p align="center">
  <a href="#-quick-start">Quick start</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-how-an-order-moves">Order flow</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-documentation">Docs</a>
</p>

---

## ✨ Features

| | Module | What it does |
|---|---|---|
| 🛒 | **Storefront** | Public catalogue with vehicle and brand filters, product pages, and a web app that installs on a phone. |
| 🏷️ | **Price lists per brand** | Each supplier brand is its own price list. Staff import an Excel file, preview every change, then commit it. |
| 👥 | **Customers** | Business sign-up with staff approval. Each customer is cash or credit, decided by staff. |
| 📦 | **Orders and warehouse** | Stock is reserved on approval. Every change is a stock movement. Listed supplier goods are sold without touching warehouse counts. |
| 🧾 | **Invoices** | Invoices, receipts and returns, with a shareable link and a PDF. |
| 📚 | **Accounting** | Double-entry journal entries for invoices, payments, cheques and returns. A posted document is reversed, never edited. |
| 💳 | **Payments and cheques** | Card-to-card receipts with staff review, a PayStar gateway integration, and cheque tracking. A callback is never treated as proof of payment. |
| 🔐 | **Roles and audit** | Role-based permissions, a full audit log, and secrets encrypted at rest. |
| 🎨 | **Admin panel** | Banners, announcements, SEO tools, a colour panel that repaints the whole site, and sales reports. |

---

## 🔄 How an order moves

```mermaid
flowchart LR
    A([Business applies]) --> B{Staff approve?}
    B -- yes --> C[Customer orders from a brand's price list]
    B -- no --> X([Rejected])
    C --> D[Staff approve the order]
    D --> E[(Stock reserved)]
    E --> F{Payment}
    F -- cash --> G[Paid before preparing]
    F -- credit --> H[Within the credit limit]
    G --> I[Ship]
    H --> I
    I --> J[Invoice issued and stock leaves]
    J --> K[(Journal entries posted)]
```

---

## 🏗️ Architecture

```mermaid
flowchart TB
    Browser[Browser or installed web app] --> Nginx[Nginx]
    Nginx -- "/api" --> Django[Django + DRF]
    Nginx -- "everything else" --> Next[Next.js]
    Django --> PG[(PostgreSQL 16)]
    Django --> Redis[(Redis 7)]
    Redis --> Celery[Celery worker and beat]
    Celery --> SMS[SMS driver]
    Celery --> Parsian[Parsian queue, adapter only]
```

- **Backend**: each business module is an app in `backend/apps/`. Writes go through that module's `services.py`, so locks, validation, history and audit live in one place.
- **Frontend**: Next.js pages for the public site, the customer portal and the admin panel. Types are generated from the OpenAPI schema.
- **Money** is stored in rials as `Decimal`, and sent to the frontend as a string. Toman is only a display unit.

---

## 🚀 Quick start

**Prerequisites:** Python 3.12+ with [uv](https://docs.astral.sh/uv/), Node 22 with pnpm, PostgreSQL 16, Redis.

```bash
createdb simorgh
redis-server --port 6395 --daemonize yes

# Terminal 1: backend
cd backend
uv sync
export DJANGO_SETTINGS_MODULE=config.settings.dev
uv run python manage.py migrate
uv run python manage.py seed_base
uv run python manage.py create_super_admin
uv run python manage.py runserver 8100

# Terminal 2: background jobs (SMS, reminders, the Parsian queue)
cd backend
uv run celery -A config worker -B

# Terminal 3: frontend
cd frontend
pnpm install
pnpm dev                       # http://localhost:3100
```

Optional demo data for development only: `uv run python manage.py seed_demo`. It refuses to run on a database that already has data.

With Docker, see [DEPLOYMENT](docs/DEPLOYMENT.md). The production stack uses `docker-compose.yml`, and `docker-compose.proxy.yml` puts it behind a shared reverse proxy.

### Checks

```bash
cd backend && uv run pytest && uv run ruff check .
cd frontend && pnpm typecheck && pnpm lint && pnpm build && pnpm e2e
```

---

## 🌐 GitHub Pages

[`site/`](site/) is a static showcase. The workflow in [`.github/workflows/pages.yml`](.github/workflows/pages.yml) publishes it on every push to `main`, then loads the published page to confirm it works.

The page does not connect to any shop, database or price list. The application runs on its own server and is not hosted on Pages.

---

## ✅ Status

What is verified, and what is not:

- **Verified by tests:** the backend test suites, the frontend type checks and lint, and the end-to-end flows for price lists, forms, payments and the site.
- **Not verified against live services:** SMS delivery (needs a provider key), the PayStar gateway (needs merchant credentials), and Parsian (the adapter exists, but no live connection has been tested).
- **Docker** has not been run on a development machine in this repository. The production deployment was tested on a server; see [TESTING](docs/TESTING.md).

---

## 📚 Documentation

| Document | Topic |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | Structure, rules and security |
| [Database schema](docs/DATABASE_SCHEMA.md) | Tables, constraints and triggers |
| [API](docs/API_DOCUMENTATION.md) | API contracts and routes |
| [Permissions](docs/RBAC_MATRIX.md) | Roles and permissions |
| [Order workflow](docs/ORDER_WORKFLOW.md) | Orders, stock and shipping |
| [Accounting](docs/ACCOUNTING_WORKFLOW.md) | Journal entries, cheques and credit |
| [Parsian](docs/PARSIAN_INTEGRATION.md) | Status and path to a live connection |
| [Payments](docs/PAYMENTS.md) | Card-to-card and PayStar setup |
| [Design](docs/DESIGN.md) | Colour, type, spacing and motion |
| [Brand](docs/brand/README.md) | Logo and concepts |
| [Deployment](docs/DEPLOYMENT.md) | Deploying, backups and restore |
| [Testing](docs/TESTING.md) | Tests, and what has not been tested |

---

## 🙏 Credits

Demo category photographs are CC0 from rawpixel. Vehicle images in `backend/assets/catalog` are CC0 from Wikimedia Commons; see [ARCHITECTURE](docs/ARCHITECTURE.md) for each source.
