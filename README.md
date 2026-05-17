# August Bistro

This repository contains:

- A Vite + React frontend (`/`)
- A Node.js + Express + PostgreSQL API (`/platform-api`)

## Operational docs

- [DEPLOYMENT.md](./DEPLOYMENT.md) - production deployment, backend env requirements, and missing production tenant recovery.
- [UPDATE.MD](./UPDATE.MD) - routine update checklist, post-deploy checks, and the `a3d_dev` production tenant recovery path.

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

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the production deployment walkthrough and [UPDATE.MD](./UPDATE.MD) for the routine update checklist.

The short version:

- Upload only the built `docs/` contents to the Inleed web root.
- Run `platform-api` on DigitalOcean, not on FTP hosting.
- Use `.env.production` for frontend build-time values.
- The backend production env on DigitalOcean should match the required keys in `platform-api/.env.production.example`, but with real rotated credentials kept only on the server.
- Keep `VITE_ADMIN_USER` and `VITE_ADMIN_PASS` out of production builds; admin credentials are backend-only. `ADMIN_USER` / `ADMIN_PASS` are the env-only master admin, while the editable tenant admin is stored by the API in `public.admin_auth`.
- The current production public tenant slug is `a3d_dev`; if that tenant is missing, re-add it with that exact slug and restore content from backup or the CMS.

## Local development

### 1) Start backend API

```bash
cd platform-api
cp .env.example .env
npm install
npm run start
```

The backend loads `platform-api/.env` by default via `dotenv/config`. Keep [platform-api/.env.example](/Users/andershofsten/_dev/A3B/_dev/august_bistro/platform-api/.env.example:1) as the template and put real runtime values in `platform-api/.env`.

For local dashboard work against production data, keep the frontend pointed at the local API and put the production database credentials in `platform-api/.env`:

```env
PGHOST=production-db-host
PGPORT=5432
PGDATABASE=production-db-name
PGUSER=production-db-user
PGPASSWORD=production-db-password

CORS_ORIGINS=https://augustbistro.se,https://www.augustbistro.se,https://atreb.se,http://localhost:5173,http://localhost:5174
JSON_BODY_LIMIT=5mb
CMS_IMAGE_UPLOAD_BODY_LIMIT=512kb
PUBLIC_CACHE_TTL_MS=600000
PUBLIC_API_RATE_LIMIT_WINDOW_MS=60000
PUBLIC_API_RATE_LIMIT_MAX_REQUESTS=120
PUBLIC_API_LARGE_LIST_RATE_LIMIT_MAX_REQUESTS=30

ADMIN_USER=replace-with-master-admin-username
ADMIN_PASS=replace-with-long-random-master-password
ADMIN_EMAIL=replace-with-master-admin-email
TENANT_ADMIN_DEFAULT_USER=replace-with-tenant-admin-username
TENANT_ADMIN_DEFAULT_PASS=replace-with-long-random-tenant-admin-password
TENANT_ADMIN_DEFAULT_EMAIL=replace-with-tenant-admin-email
ADMIN_SESSION_SECRET=replace-with-local-session-secret
ADMIN_SESSION_TTL_MS=43200000
ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS=900000
ADMIN_LOGIN_RATE_LIMIT_MAX_ATTEMPTS=8
ADMIN_RESET_LINK_BASE_URL=https://augustbistro.se/ab-admin-portal/reset-password
ADMIN_RESET_TOKEN_TTL_MS=1800000

DIRECTADMIN_API_URL=https://replace-with-directadmin-host:2222
DIRECTADMIN_USERNAME=your-directadmin-username
DIRECTADMIN_LOGIN_KEY=your-directadmin-login-key-value
DIRECTADMIN_UPLOAD_ROOT_DIR=domains/augustbistro.se/public_html/public
DIRECTADMIN_PUBLIC_BASE_URL=https://augustbistro.se/public
DIRECTADMIN_UPLOAD_TIMEOUT_MS=15000

RESEND_API_KEY=replace-with-resend-api-key
RESEND_REQUEST_TIMEOUT_MS=10000
AUTH_FROM_EMAIL=no-reply@augustbistro.se
PLATFORM_FROM_EMAIL=platform@augustbistro.se
PLATFORM_FROM_NAME=A3B Platform
PLATFORM_ADMIN_EMAIL=
PLATFORM_ADMIN_RESET_LINK_BASE_URL=https://atreb.se/reset-password
BOOKING_RATE_LIMIT_WINDOW_MS=60000
BOOKING_RATE_LIMIT_MAX_REQUESTS=5
BOOKING_FROM_NAME=August Bistro
BOOKING_FROM_EMAIL=replace-with-booking-sender-email
BOOKING_ADMIN_EMAIL=replace-with-booking-recipient-email
```

With this setup, CMS edits made locally are production database edits.

`BOOKING_*` is used only for August Bistro booking notifications. `BOOKING_FROM_EMAIL` must be a sender address you have registered and verified in Resend.

`AUTH_FROM_EMAIL` and `ADMIN_RESET_LINK_BASE_URL` are used for tenant/client admin password reset email and fall back to `BOOKING_FROM_EMAIL` only for the sender address when `AUTH_FROM_EMAIL` is unset. A real no-reply mailbox is not required if the Resend domain verification allows sending from that address.

`PLATFORM_*` is used for A3B platform/team-user onboarding and reset emails. `PLATFORM_FROM_EMAIL` may temporarily use an `augustbistro.se` sender because Resend only has one verified domain on the free plan. `PLATFORM_ADMIN_RESET_LINK_BASE_URL` falls back to `ADMIN_RESET_LINK_BASE_URL` when unset.

`BOOKING_RATE_LIMIT_*` are optional and control the basic anti-spam throttle for booking submissions.

`PUBLIC_CACHE_TTL_MS` controls the in-memory cache for successful public API GET responses. 
CMS saves/deletes invalidate the related public cache immediately; if the process restarts, the cache is rebuilt on demand. 
`PUBLIC_API_RATE_LIMIT_*` throttles public API reads per IP, and `PUBLIC_API_LARGE_LIST_RATE_LIMIT_MAX_REQUESTS` applies a tighter per-IP limit to the large `/items` bottle list endpoint.

`ADMIN_USER`, `ADMIN_PASS`, and `ADMIN_EMAIL` are the env-only master admin account for owner/support access. 
They are not shown in the UI, are not editable from the CMS, and are not resettable through forgot-password.

`TENANT_ADMIN_DEFAULT_USER`, `TENANT_ADMIN_DEFAULT_PASS`, and `TENANT_ADMIN_DEFAULT_EMAIL` are only used to seed an empty `public.admin_auth` tenant admin row. 
After that, the tenant admin is DB-backed and edited from `Profil`.

`ADMIN_SESSION_SECRET` is required for CMS login and CMS write requests. 
Admin sessions are stored in HttpOnly cookies and unsafe admin writes require the API-issued CSRF token. 

`ADMIN_RESET_LINK_BASE_URL` and `ADMIN_RESET_TOKEN_TTL_MS` configure one-time tenant admin password reset links.

`CORS_ORIGINS` must list exact frontend origins, including the A3B dashboard origin. Do not use `*`; the API echoes only origins that match the configured allowlist so admin cookies can be sent with `credentials: 'include'`.

### 2) Start frontend

In the repo root, create/update `.env` with:

```env
VITE_API_URL=http://localhost:3001
VITE_TENANT_SLUG=a3d_dev
```

Frontend `.env` files must not contain admin passwords. `VITE_` values are visible in the browser bundle.
Do not point local frontend development at `https://api.augustbistro.se` when you want local dashboard work through your local API process.

Then run:

```bash
npm install
npm run dev
```

## Frontend routes

Configured in `src/main.jsx` (BrowserRouter):

- `/`
- `/ab-admin-portal/*`
  - `/ab-admin-portal/reset-password` accepts `?token=...` from password reset email.
- `/aktuellt`
- `/meny`
- `/dryckesprovningar`
- `/dryck` (supports `?category=whiskey` and `?category=rom`)
- `/news/:id`
- `/tasting/:id`
- `/404`
- `/504`
- `*` catch-all -> custom 404 page

## Admin behavior

- The admin login page has `Glömt lösenord?`, which opens an email reset request modal. The request response is always the same generic success text and does not reveal whether the email exists.
- Two admin accounts exist:
  - The master admin is `ADMIN_USER` / `ADMIN_PASS` / `ADMIN_EMAIL` in backend env only. It is emergency/support access and is not editable or resettable from the CMS.
  - Tenant admins are DB-backed rows in `public.admin_auth`, associated to `public.tenants` by `tenant_id`. There is one tenant admin per tenant for now.
  
- The master admin sees the master-only `Tenant management` section. Tenant admins do not see or access this section.
- `Tenant management` lets the master admin view tenant identifiers/slugs, create tenants with slug/display name, edit tenant display name and active status, create a missing tenant admin row, edit tenant admin username/email, and send a tenant admin reset link. It never displays password hashes, plaintext passwords, or reset tokens.

- Tenant deletion is intentionally not implemented. Disable a tenant by setting `active` to `false`.
- Tenant admins use `Profil` to edit only their own username, email, and password.
- Tenant admin CMS editors read and write the tenant slug from the authenticated admin session. They do not use the public site `VITE_TENANT_SLUG`.

- In `Profil` admin, `Admin e-postadress` stores the tenant admin email address used for password reset links. If it is empty, reset requests cannot send email.
- In `Profil` admin, `Uppdatera lösenord` also saves pending username/admin email edits before completing the profile update.

- In `Matmeny` admin (`/ab-admin-portal/menu`), section titles are edited explicitly:
  - Click the section edit icon (`pencil`) to start editing.
  - `Spara` commits the new title, `Avbryt` discards it.

  - Keyboard shortcuts: `Enter` = save, `Escape` = cancel.

- In `Aktuellt` and `Dryckesprovningar` admin:
  - News inline images and tasting thumbnails are resized and compressed in the browser before saving.
  - Optimized images are uploaded through `platform-api` to DirectAdmin File Manager storage before the content is saved.
  - Saved news/tasting data stores the public HTTPS image URL, not the uploaded image bytes.
  - Existing inline DB image references are rewritten to hosted URLs when that news item or tasting is edited and saved.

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

- `POST /api/public/:tenant/images/:scope`
  - Requires admin session cookie and CSRF token
  - Uploads one optimized image body to DirectAdmin File Manager storage
  - Supported scopes: `news`, `tastings`
  - Supported request content types: `image/avif`, `image/gif`, `image/jpeg`, `image/png`, `image/webp`
  - Returns `{ "url": "https://...", "mimeType": "...", "byteSize": 123 }`

- `POST /api/admin/login`
  - Tries the DB-backed tenant admin first
  - Also allows env-only master admin credentials from `ADMIN_USER` and `ADMIN_PASS`
  - If the tenant admin row is missing, `TENANT_ADMIN_DEFAULT_*` can seed that row without using or mutating the master admin identity
  - Sets an HttpOnly admin session cookie and returns a CSRF token for CMS write requests

- `POST /api/admin/password-reset/request`
  - Public route; does not require an admin session
  - Request body: `{ "email": "..." }`
  - Always returns the same generic success message
  - If `public.admin_auth.admin_email` matches, stores only a one-time reset token hash and sends a reset email through Resend

- `POST /api/admin/password-reset/confirm`
  - Public route; does not require an admin session
  - Request body: `{ "token": "...", "password": "..." }`
  - Validates the one-time token, stores the new salted password hash, consumes the token, and increments `token_version` so old sessions are invalidated

- `POST /api/admin/logout`
  - Clears the admin session cookie

- `GET /api/admin/session`
  - Verifies the current admin session cookie and returns the CSRF token plus `accountType` / `isMasterAdmin`

- `GET /api/admin/tenants`
  - Requires env master admin session
  - Returns tenant identifiers/slugs/names, active status, and tenant admin username/email summaries

- `POST /api/admin/tenants`
  - Requires env master admin session and CSRF token
  - Creates a tenant:
    - `{ "slug": "tenant_slug", "name": "Tenant Display Name" }`
  - Slugs must be unique and contain only lowercase letters, numbers, hyphens, or underscores

- `PUT /api/admin/tenants/:tenantId`
  - Requires env master admin session and CSRF token
  - Updates tenant display name and active status:
    - `{ "name": "Tenant Display Name", "active": true }`

- `GET /api/admin/tenants/:tenantId/admin`
  - Requires env master admin session
  - Returns one tenant and its tenant admin summary, without password hash or reset token data

- `PUT /api/admin/tenants/:tenantId/admin`
  - Requires env master admin session and CSRF token
  - Creates or updates the tenant admin username/email:
    - `{ "username": "...", "adminEmail": "..." }`
  - When creating a missing tenant admin with an email, stores a hidden one-way-hashed temporary password and sends a reset link; no plaintext password is returned

- `POST /api/admin/tenants/:tenantId/admin/reset-password`
  - Requires env master admin session and CSRF token
  - Sends a tenant admin reset link to the saved tenant admin email

- `POST /api/admin/team-users`
  - Requires env master admin session and CSRF token
  - Creates a DB-backed A3B platform team user and sends an A3B dashboard password setup link using `PLATFORM_*` email settings
  - Team users authenticate as `accountType: "team"` and are accepted by platform/master-protected A3B dashboard routes

- `GET /api/admin/profile`
  - Requires tenant admin session cookie
  - Returns the signed-in tenant admin username and reset email

- `PUT /api/admin/profile`
  - Requires tenant admin session cookie and CSRF token
  - Updates the signed-in tenant admin username and reset email:
    - `{ "username": "...", "adminEmail": "..." }`

- `PUT /api/admin/profile/password`
  - Requires tenant admin session cookie and CSRF token
  - Updates the signed-in tenant admin password after validating the current password:
    - `{ "currentPassword": "...", "newPassword": "..." }`

- `PUT /api/public/:tenant/items/replace`
  - Requires admin session cookie and CSRF token
  - Tenant admins can write only their own tenant slug; master admin can write any tenant
  - Replaces items for categories present in request payload:
    - `{ "items": [{ "category": "...", "name": "...", "price_text": "...", "metadata": { ... } }] }`

- `PUT /api/public/:tenant/content/:key`
  - Requires admin session cookie and CSRF token
  - Tenant admins can write only their own tenant slug; master admin can write any tenant
  - Upserts tenant content blob:
    - `{ "value": <any-json> }`

- `PUT /api/public/:tenant/hours`
  - Requires admin session cookie and CSRF token
  - Tenant admins can write only their own tenant slug; master admin can write any tenant
  - Alias write endpoint for hours content (`key = "hours"`)

- `DELETE /api/public/:tenant/items/:itemId`
  - Requires admin session cookie and CSRF token
  - Tenant admins can delete only within their own tenant slug; master admin can delete within any tenant
  - Deletes one tenant-scoped item
  - If that item was the last row in its category, the category row is deleted too

- `DELETE /api/public/:tenant/content/:key`
  - Requires admin session cookie and CSRF token
  - Tenant admins can delete only within their own tenant slug; master admin can delete within any tenant
  - Deletes one tenant content blob by key

- `DELETE /api/public/:tenant/hours`
  - Requires admin session cookie and CSRF token
  - Tenant admins can delete only within their own tenant slug; master admin can delete within any tenant
  - Alias delete endpoint for hours content (`key = "hours"`)

## Database migrations

Apply migrations in this order (if needed):

1. `platform-api/migrations/001_init.sql`
2. `platform-api/migrations/002_categories_items.sql`
3. `platform-api/migrations/003_tenant_content.sql`
4. `platform-api/migrations/006_drop_legacy_bottles.sql` (existing databases upgrading from the old legacy bottles schema only)
5. `platform-api/migrations/007_admin_auth.sql`
6. `platform-api/migrations/008_admin_password_reset.sql`
7. `platform-api/migrations/009_tenant_admins.sql`
8. `platform-api/migrations/010_tenant_active.sql`
9. `platform-api/migrations/005_seed_dev_tenant.sql` (optional local/dev seed, currently unused)

Notes:

- `003` adds generic tenant-scoped JSON content (`tenant_content`), including support for `hours` under key `"hours"`.

- `006` removes the legacy `public.bottles` table after you have moved fully to the tenant/category/item model.

- `007` adds `public.admin_auth` for the editable tenant admin profile. `ADMIN_USER` / `ADMIN_PASS` never seed or overwrite this row; an empty row is seeded only from `TENANT_ADMIN_DEFAULT_*`.

- `008` adds `admin_email` and one-time admin password reset token fields to `public.admin_auth`.
- `009` adds `tenant_id` to `public.admin_auth`, removes the old singleton check, enforces one tenant admin per tenant, and assigns the legacy `primary` row to the only tenant when exactly one tenant exists.

- `010` adds `public.tenants.active` as the non-destructive tenant disable flag.

- `005` seeds `dev_tenant` with:
  - categories: `Whiskey`, `Rum`
  - sample items in each category
  - content key `hours`

## Frontend data behavior

- Tenant public fetches use:
  - `${VITE_API_URL}/api/public/${VITE_TENANT_SLUG || 'a3d_dev'}/*`

- For local seeded testing, set:
  - `VITE_TENANT_SLUG=dev_tenant`

- Public website pages use `VITE_TENANT_SLUG`.

- Authenticated admin CMS pages use the tenant slug returned by `GET /api/admin/session` for tenant admins, so another tenant admin can use the same admin bundle without editing the `a3d_dev` tenant. Master admin CMS content editing falls back to `VITE_TENANT_SLUG`.

- Frontend runtime content is DB-backed API only. News, menu, tastings, drink items, and hours are read from the API and are not cached in `localStorage`.

- News rich-text images and tasting thumbnails are uploaded to hosted DirectAdmin File Manager storage before saving content.
- The default CMS image optimizer limits are:
  - News inline images: `1000x1000`, `143360` bytes, WebP preferred.
  - Tasting images: `1000x700`, `122880` bytes, WebP preferred.

- Image optimization can be tuned at build time with `VITE_CMS_INLINE_IMAGE_MAX_WIDTH`, `VITE_CMS_INLINE_IMAGE_MAX_HEIGHT`, `VITE_CMS_INLINE_IMAGE_MAX_BYTES`, `VITE_CMS_THUMBNAIL_IMAGE_MAX_WIDTH`, `VITE_CMS_THUMBNAIL_IMAGE_MAX_HEIGHT`, `VITE_CMS_THUMBNAIL_IMAGE_MAX_BYTES`, `VITE_CMS_IMAGE_QUALITY`, `VITE_CMS_IMAGE_MIN_QUALITY`, `VITE_CMS_IMAGE_QUALITY_STEP`, `VITE_CMS_IMAGE_SCALE_STEP`, and `VITE_CMS_IMAGE_MAX_ATTEMPTS`.

- Public API read responses are cached in-process inside `platform-api/routes/public.js` for `PUBLIC_CACHE_TTL_MS` milliseconds (default `30000`).
- Public API cache entries are invalidated immediately on API writes for the affected tenant/scope (`items`, `categories`, `content`, `hours`).

- TTL remains as a fallback for out-of-band DB writes that bypass the API process.

- `getBottles()` fetches generic `/items` and maps them to the current `{ whiskey, rums }` UI shape used by the drink list editor and frontend pages.

- Opening hours (`Hitta Oss`, booking modal) fetch from:
  - `GET /api/public/:tenant/hours`

- Booking requests post to:
  - `POST /api/public/:tenant/bookings`
  - The API sends the notification email using the configured Resend API key over HTTPS.

- CMS image uploads post to:
  - `POST /api/public/:tenant/images/news`
  - `POST /api/public/:tenant/images/tastings`

  - The API creates the tenant/scope directory through DirectAdmin `POST /api/filemanager-actions/mkdir`.
  - The API forwards the already optimized image body to DirectAdmin `POST /api/filemanager-actions/upload`.

- Admin writes go directly to the API:
  - Authenticated writes use an HttpOnly admin session cookie plus `X-Admin-CSRF`.
  - Login: `POST /api/admin/login`

  - Password reset request: `POST /api/admin/password-reset/request`
  - Password reset confirm: `POST /api/admin/password-reset/confirm`
  
  - Session check: `GET /api/admin/session`
  - Logout: `POST /api/admin/logout`
  - Tenant management, master-only: `GET|POST /api/admin/tenants`, `PUT /api/admin/tenants/:tenantId`, `GET|PUT /api/admin/tenants/:tenantId/admin`, `POST /api/admin/tenants/:tenantId/admin/reset-password`
  - Team users, master-only: `GET|POST /api/admin/team-users`, `DELETE /api/admin/team-users/:profileId`
  
  - Profile: `GET /api/admin/profile`
  - Username change: `PUT /api/admin/profile`
  - Password change: `PUT /api/admin/profile/password`
  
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

- The API JSON parser limit is controlled by `JSON_BODY_LIMIT` and defaults to `5mb`.
- CMS image upload body size is controlled by `CMS_IMAGE_UPLOAD_BODY_LIMIT` and defaults to `512kb`.

- If a reverse proxy sits in front of the API, its request body limit must allow the configured CMS image upload limit.

- DirectAdmin image uploads require `DIRECTADMIN_API_URL`, `DIRECTADMIN_USERNAME`, `DIRECTADMIN_LOGIN_KEY`, `DIRECTADMIN_UPLOAD_ROOT_DIR`, and `DIRECTADMIN_PUBLIC_BASE_URL` in the backend runtime environment.

- Deployment/update order is documented in [DEPLOYMENT.md](./DEPLOYMENT.md#deployment--update-path) and [UPDATE.MD](./UPDATE.MD#deployment-order-summary). Run unapplied migrations in the order above before restarting the API.

- Public API caching is process-local memory. 
If the API is later scaled to multiple Node processes or updated directly in the DB, use a shared invalidation mechanism such as Postgres `LISTEN/NOTIFY` or Redis.
