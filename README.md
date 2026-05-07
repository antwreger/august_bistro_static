# August Bistro

This repository contains:

- A Vite + React frontend (`/`)
- A Node.js + Express + PostgreSQL API (`/platform-api`)

## Repository structure

```text
.
├── src/                    # Frontend source
├── platform-api/           # Backend API
│   ├── server.js
│   ├── db.js
│   ├── routes/
│   ├── helpers/
│   ├── package.json
│   └── .env.example
├── docs/                   # Build output
└── vite.config.ts
```

## Prerequisites

- Node.js + npm
- PostgreSQL (for `platform-api`)

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the production deployment walkthrough.

The short version:

- Upload only the built `docs/` contents to the Inleed web root.
- Run `platform-api` on DigitalOcean, not on FTP hosting.
- Use `.env.production` for frontend build-time values and `platform-api/.env.production` or server-managed environment variables for backend secrets.
- Keep `VITE_ADMIN_USER` and `VITE_ADMIN_PASS` out of production builds; admin credentials are backend-only (`ADMIN_USER`, `ADMIN_PASS`).

## Local development

### 1) Start backend API

```bash
cd platform-api
cp .env.example .env
npm install
npm run start
```

The backend loads `platform-api/.env` by default via `dotenv/config`. Keep [platform-api/.env.example](/Users/andershofsten/_dev/A3B/_dev/august_bistro/platform-api/.env.example:1) as the template and put real runtime values in `platform-api/.env`.

For booking emails, configure Resend with:

```env
JSON_BODY_LIMIT=5mb
ADMIN_USER=admin
ADMIN_PASS=changeme
ADMIN_SESSION_SECRET=replace-with-local-session-secret
ADMIN_SESSION_TTL_MS=43200000
RESEND_API_KEY=changeme
RESEND_REQUEST_TIMEOUT_MS=10000
BOOKING_RATE_LIMIT_WINDOW_MS=60000
BOOKING_RATE_LIMIT_MAX_REQUESTS=5
BOOKING_FROM_NAME=August Bistro
BOOKING_FROM_EMAIL=mailer@example.com
BOOKING_ADMIN_EMAIL=admin@example.com
```

`BOOKING_FROM_EMAIL` must be a sender address you have registered and verified in Resend.
`BOOKING_RATE_LIMIT_*` are optional and control the basic anti-spam throttle for booking submissions.
`ADMIN_*` values are required for CMS login and CMS write requests.

### 2) Start frontend

In the repo root, create/update `.env` with:

```env
VITE_API_URL=http://localhost:3001
VITE_TENANT_SLUG=a3d_dev
```

Frontend `.env` files must not contain admin passwords. `VITE_` values are visible in the browser bundle.

Then run:

```bash
npm install
npm run dev
```

## Frontend routes

Configured in `src/main.jsx` (BrowserRouter):

- `/`
- `/ab-admin-portal/*`
- `/aktuellt`
- `/meny`
- `/dryckesprovningar`
- `/dryck` (supports `?category=whiskey` and `?category=rom`)
- `/news/:id`
- `/tasting/:id`
- `/404`
- `/504`
- `*` catch-all -> custom 404 page

## Header UI

- The header language dropdown (`src/components/Header.jsx`) uses `SV`/`EN` option labels and custom SVG flag icons for Sweden (`sv`) and UK (`en`) rendered from CSS in `src/index.css`.
- The Instagram icon link and language dropdown are aligned with shared fixed control heights in `src/index.css`.
- The language flag graphics are sized to match the Instagram icon size for consistent header icon scale.

## Admin behavior

- In `Matmeny` admin (`/ab-admin-portal/menu`), section titles are edited explicitly:
  - Click the section edit icon (`pencil`) to start editing.
  - `Spara` commits the new title, `Avbryt` discards it.
  - Keyboard shortcuts: `Enter` = save, `Escape` = cancel.
- In `Aktuellt` and `Dryckesprovningar` admin:
  - News inline images and tasting thumbnails are resized and compressed in the browser before saving.
  - Images are temporarily stored inline inside `tenant_content` while the project still uses DB-backed image storage.
  - Deleting a news item or tasting also removes its associated image data because that image data is stored inside the deleted item payload.
  - A later migration should move these images to hosted file storage and rewrite the existing DB-backed image references.

## Backend API routes

- `GET /health`
  - Healthy DB: `200` with `{ "ok": true, "db": true }`
  - Unhealthy DB: `500` with `{ "ok": true, "db": false }`
- `GET /api/public/:tenant/items`
  - Returns tenant-scoped items joined with category data
  - Optional query params:
    - `category=<category-name-or-slug>`
    - `activeOnly=true|false` (default: `true`)
- `GET /api/public/:tenant/categories`
  - Returns category rows from `public.categories`
- `GET /api/public/:tenant/content/:key`
  - Returns tenant content blob:
    - `{ "key": "...", "value": { ... }, "updated_at": "..." }`
- `GET /api/public/:tenant/content`
  - Returns all tenant content entries:
    - `[{ "key": "...", "value": <json>, "updated_at": "..." }]`
- `GET /api/public/:tenant/hours`
  - Alias for `GET /api/public/:tenant/content/hours`
- `POST /api/public/:tenant/bookings`
  - Sends an admin email for a booking request
  - Request body:
    - `{ "booking_type": "middag", "name": "...", "email": "...", "date": "...", "time": "...", "guests": "...", "special_needs": "...", "tastingTitle": "..." }`
- `POST /api/admin/login`
  - Validates `ADMIN_USER` and `ADMIN_PASS`
  - Returns a signed admin bearer token for CMS write requests
- `GET /api/admin/session`
  - Verifies the current admin bearer token
- `PUT /api/public/:tenant/items/replace`
  - Requires admin bearer token
  - Replaces items for categories present in request payload:
    - `{ "items": [{ "category": "...", "name": "...", "price_text": "...", "metadata": { ... } }] }`
- `PUT /api/public/:tenant/content/:key`
  - Requires admin bearer token
  - Upserts tenant content blob:
    - `{ "value": <any-json> }`
- `PUT /api/public/:tenant/hours`
  - Requires admin bearer token
  - Alias write endpoint for hours content (`key = "hours"`)
- `DELETE /api/public/:tenant/items/:itemId`
  - Requires admin bearer token
  - Deletes one tenant-scoped item
  - If that item was the last row in its category, the category row is deleted too
- `DELETE /api/public/:tenant/content/:key`
  - Requires admin bearer token
  - Deletes one tenant content blob by key
- `DELETE /api/public/:tenant/hours`
  - Requires admin bearer token
  - Alias delete endpoint for hours content (`key = "hours"`)

## Database migrations

Apply migrations in this order:

1. `platform-api/migrations/001_init.sql`
2. `platform-api/migrations/002_categories_items.sql`
3. `platform-api/migrations/003_tenant_content.sql`
4. `platform-api/migrations/006_drop_legacy_bottles.sql` (existing databases upgrading from the old legacy bottles schema only)
5. `platform-api/migrations/005_seed_dev_tenant.sql` (optional local/dev seed)

Notes:

- `003` adds generic tenant-scoped JSON content (`tenant_content`), including support for `hours` under key `"hours"`.
- `006` removes the legacy `public.bottles` table after you have moved fully to the tenant/category/item model.
- `005` seeds `dev_tenant` with:
  - categories: `Whiskey`, `Rum`
  - sample items in each category
  - content key `hours`

## Frontend data behavior

- Tenant public fetches use:
  - `${VITE_API_URL}/api/public/${VITE_TENANT_SLUG || 'a3d_dev'}/*`
- For local seeded testing, set:
  - `VITE_TENANT_SLUG=dev_tenant`
- Frontend runtime content is DB-backed API only. News, menu, tastings, drink items, and hours are read from the API and are not cached in `localStorage`.
- News rich-text images and tasting thumbnails are temporarily stored inline in `tenant_content` until hosted file storage is introduced.
- Public API read responses are cached in-process inside `platform-api/routes/public.js` for `PUBLIC_CACHE_TTL_MS` milliseconds (default `30000`).
- Public API cache entries are invalidated immediately on API writes for the affected tenant/scope (`items`, `categories`, `content`, `hours`).
- TTL remains as a fallback for out-of-band DB writes that bypass the API process.
- `getBottles()` fetches generic `/items` and maps them to the current `{ whiskey, rums }` UI shape used by the drink list editor and frontend pages.
- Opening hours (`Hitta Oss`, booking modal) fetch from:
  - `GET /api/public/:tenant/hours`
- Booking requests post to:
  - `POST /api/public/:tenant/bookings`
  - The API sends the notification email using the configured Resend API key over HTTPS.
- Admin writes go directly to the API:
  - Login: `POST /api/admin/login`
  - Bottles add/edit: `PUT /api/public/:tenant/items/replace`
  - Bottles delete: `DELETE /api/public/:tenant/items/:itemId`
  - Hours: `PUT /api/public/:tenant/content/hours`
  - News: `PUT /api/public/:tenant/content/news`
  - Menu: `PUT /api/public/:tenant/content/menu`
  - Tastings: `PUT /api/public/:tenant/content/tastings`
- Missing tenant content keys resolve to empty UI state until content is created in the DB.

## Scripts

Repo root (`package.json`):

- `npm run dev` -> start Vite dev server
- `npm run build` -> production build to `docs/`
- `npm run preview` -> preview build
- `npm run lint` -> run ESLint
- `npm run deploy` -> deploy `docs/` via `gh-pages`

Backend (`platform-api/package.json`):

- `npm run start` -> start API (`node server.js`)
- `npm run dev` -> start API (`node server.js`)

## Deployment notes

- Frontend build uses:
  - `outDir: 'docs'`
- Frontend routing uses `BrowserRouter`, so production hosting must rewrite app routes to `index.html`.
- If the frontend is served from a subpath instead of `/`, set Vite `base` to that subpath.
- Nginx and PM2 are not managed in this repository.
- The API JSON parser limit is controlled by `JSON_BODY_LIMIT` and defaults to `5mb` to support the temporary inline image workflow for admin-managed news and tastings.
- If a reverse proxy sits in front of the API, its request body limit must be kept in sync with the API JSON limit for these temporary inline image uploads to work.
- Public API caching is process-local memory. If the API is later scaled to multiple Node processes or updated directly in the DB, use a shared invalidation mechanism such as Postgres `LISTEN/NOTIFY` or Redis.
