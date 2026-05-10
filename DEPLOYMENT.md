# August Bistro Deployment

## What Goes Where

- Inleed FTP serves only the built frontend files from `docs/`.
- DigitalOcean runs `platform-api` as a Node.js process.
- PostgreSQL stays on DigitalOcean.
- Do not upload `.env`, `.env.production`, `src/`, `node_modules/`, or `platform-api/` to the Inleed FTP host.

The admin CMS is part of the frontend build at `/ab-admin-portal`, but CMS saves go through `platform-api`.

## Environment Files

Use separate local and production env files.

Frontend:

- Local dev: `.env`
- Production build: `.env.production`
- Template: `.env.production.example`

The production frontend file should contain only public build-time values:

```env
VITE_API_URL=https://api.augustbistro.se
VITE_TENANT_SLUG=a3d_dev
VITE_CMS_INLINE_IMAGE_MAX_WIDTH=1000
VITE_CMS_INLINE_IMAGE_MAX_HEIGHT=1000
VITE_CMS_INLINE_IMAGE_MAX_BYTES=143360
VITE_CMS_THUMBNAIL_IMAGE_MAX_WIDTH=1000
VITE_CMS_THUMBNAIL_IMAGE_MAX_HEIGHT=700
VITE_CMS_THUMBNAIL_IMAGE_MAX_BYTES=122880
VITE_CMS_IMAGE_QUALITY=0.78
VITE_CMS_IMAGE_MIN_QUALITY=0.45
VITE_CMS_IMAGE_QUALITY_STEP=0.08
VITE_CMS_IMAGE_SCALE_STEP=0.85
VITE_CMS_IMAGE_MAX_ATTEMPTS=6
```

Backend API:

- Local dev: `platform-api/.env`
- Production server: `platform-api/.env.production` or server-managed environment variables
- Template: `platform-api/.env.production.example`

The backend production env contains private values: database credentials, booking email credentials, admin account credentials, and the DirectAdmin Login Key used for hosted CMS image uploads.

Production `CORS_ORIGINS` must contain exact frontend origins only, for example:

```env
CORS_ORIGINS=https://augustbistro.se,https://www.augustbistro.se
```

Do not use wildcard CORS origins. Admin auth uses an HttpOnly cookie, so the browser must be allowed to send credentials and the API must echo only matched origins from this allowlist.

For admin accounts, configure:

```env
ADMIN_USER=replace-with-master-admin-username
ADMIN_PASS=replace-with-long-random-master-admin-password
ADMIN_EMAIL=replace-with-master-admin-email
TENANT_ADMIN_DEFAULT_USER=jeanette_bistro
TENANT_ADMIN_DEFAULT_PASS=august2024
TENANT_ADMIN_DEFAULT_EMAIL=anders.jakobsen.hofsten@gmail.com
```

The master admin is env-only emergency/support access. Tenant admins are editable client-facing `public.admin_auth` rows associated to `public.tenants` by `tenant_id`; keep one tenant admin per tenant for now.

For admin password reset email, configure:

```env
AUTH_FROM_EMAIL=no-reply@augustbistro.se
ADMIN_RESET_LINK_BASE_URL=https://augustbistro.se/ab-admin-portal/reset-password
ADMIN_RESET_TOKEN_TTL_MS=1800000
```

`AUTH_FROM_EMAIL` falls back to `BOOKING_FROM_EMAIL` when unset. A real no-reply mailbox is not required if the Resend domain verification allows sending from that address.

For hosted CMS image uploads, configure:

```env
CMS_IMAGE_UPLOAD_BODY_LIMIT=512kb
DIRECTADMIN_API_URL=https://your-directadmin-host:2222
DIRECTADMIN_USERNAME=your-directadmin-username
DIRECTADMIN_LOGIN_KEY=your-generated-directadmin-login-key
DIRECTADMIN_UPLOAD_ROOT_DIR=domains/augustbistro.se/public_html/public
DIRECTADMIN_PUBLIC_BASE_URL=https://augustbistro.se/public
DIRECTADMIN_UPLOAD_TIMEOUT_MS=15000
```

The DirectAdmin Login Key must allow `filemanager-actions` and should be restricted to the DigitalOcean droplet outbound IP. The upload root directory is relative to the DirectAdmin user home. The API uses that permission for `mkdir` and `upload`.

## Public Read Protection

`robots.txt` allows normal search crawling and points to `sitemap.xml`, while politely blocking common AI/training crawlers. Robots rules are voluntary; real cost protection is handled by the API.

The public API caches successful GET responses in memory. Configure the TTL with:

```env
PUBLIC_CACHE_TTL_MS=600000
```

CMS saves/deletes invalidate the related public cache immediately. Public GET responses also send:

```text
Cache-Control: public, max-age=60, stale-while-revalidate=600
```

Public API GET requests are rate-limited per IP. Configure the defaults with:

```env
PUBLIC_API_RATE_LIMIT_WINDOW_MS=60000
PUBLIC_API_RATE_LIMIT_MAX_REQUESTS=120
PUBLIC_API_LARGE_LIST_RATE_LIMIT_MAX_REQUESTS=30
```

The large-list limit applies to `/api/public/:tenant/items`, which serves the whisky/rum catalog. Static frontend assets are served by Inleed and are not rate-limited by `platform-api`.

The Node API uses Express compression middleware for JSON/text responses. Do not add duplicate gzip/brotli handling in a reverse proxy unless it is configured to avoid recompressing already-compressed responses.

## Minimal Production Security

Public reads and booking requests stay public.

Admin writes require:

- `POST /api/admin/login`
- An HttpOnly admin session cookie
- `X-Admin-CSRF` on unsafe admin write requests
- Frontend admin/auth requests sent with `credentials: 'include'`
- `public.admin_auth` from `platform-api/migrations/007_admin_auth.sql` for editable dashboard credentials
- `platform-api/migrations/008_admin_password_reset.sql` for admin reset email and one-time reset token fields
- `platform-api/migrations/009_tenant_admins.sql` for tenant-scoped admin ownership
- `platform-api/migrations/010_tenant_active.sql` for non-destructive tenant disabling
- Backend env values:
  - `ADMIN_USER`, `ADMIN_PASS`, and `ADMIN_EMAIL` for env-only master admin emergency/support access
  - `TENANT_ADMIN_DEFAULT_USER`, `TENANT_ADMIN_DEFAULT_PASS`, and `TENANT_ADMIN_DEFAULT_EMAIL` to seed an empty DB-backed tenant admin row
  - `ADMIN_SESSION_SECRET`
  - `ADMIN_SESSION_TTL_MS`
  - `ADMIN_LOGIN_RATE_LIMIT_WINDOW_MS`
  - `ADMIN_LOGIN_RATE_LIMIT_MAX_ATTEMPTS`
  - `AUTH_FROM_EMAIL`
  - `ADMIN_RESET_LINK_BASE_URL`
  - `ADMIN_RESET_TOKEN_TTL_MS`

`ADMIN_USER` / `ADMIN_PASS` is the master admin and never seeds or overwrites `public.admin_auth`. After `007_admin_auth.sql` is applied, an empty tenant admin row can be seeded from `TENANT_ADMIN_DEFAULT_*`; after `008_admin_password_reset.sql` is applied, that tenant profile can store `admin_email` for reset links; after `009_tenant_admins.sql` is applied, tenant admin rows are associated to tenant IDs; after `010_tenant_active.sql` is applied, tenants have an `active` flag for non-destructive disabling. Later tenant username/email changes and password changes are stored in `public.admin_auth`; passwords are stored as salted one-way hashes, not decryptable values. The API does not return plaintext tenant admin passwords or reset tokens.

Forgot-password applies only to `public.admin_auth.admin_email`. It must not match or reset `ADMIN_EMAIL`; master admin recovery is a manual server/env operation.

The `/ab-admin-portal/tenant-admins` UI and `/api/admin/tenants*` routes are master-admin-only. Tenant admins receive `403` from the tenant management routes and should only use `Profil` for their own username, email, and password. Tenant admin sessions can write CMS content only for the tenant slug attached to their `public.admin_auth.tenant_id`; the master admin can operate across tenants. Tenant deletion is intentionally not implemented; set `active=false` instead.

The public website remains configured by `VITE_TENANT_SLUG`. The authenticated admin CMS uses the tenant slug from `GET /api/admin/session` for tenant admins, so a tenant admin for a newly created tenant edits that tenant instead of the frontend build's public tenant slug. Master admin content editing falls back to `VITE_TENANT_SLUG`.

Do not use `VITE_ADMIN_USER` or `VITE_ADMIN_PASS` in production. Any `VITE_` variable is bundled into browser JavaScript.

## Build Frontend for Inleed

From the repo root:

```bash
cp .env.production.example .env.production
npm install
npm run build
```

Then upload the contents of `docs/` to the Inleed web root, normally `public_html`.

The `public/.htaccess` file is copied into `docs/.htaccess` by Vite. It rewrites direct visits like `/meny` and `/ab-admin-portal/login` to `index.html`, and points host-level 404/504 error documents at the frontend `/404` and `/504` routes.

## Run API on DigitalOcean

On the DigitalOcean server:

```bash
cd /path/to/august_bistro/platform-api
cp .env.production.example .env.production
npm install --omit=dev
DOTENV_CONFIG_PATH=.env.production npm run start
```

In production, run the process with a supervisor such as `pm2` or `systemd`, and put Nginx/Caddy in front of it for HTTPS.

For the admin password reset and tenant admin management release, deploy in this order:

1. Deploy the API code.
2. Run `platform-api/migrations/008_admin_password_reset.sql`.
3. Run `platform-api/migrations/009_tenant_admins.sql`.
4. Run `platform-api/migrations/010_tenant_active.sql`.
5. Restart PM2 or the API process with `AUTH_FROM_EMAIL`, `ADMIN_RESET_LINK_BASE_URL`, and `ADMIN_RESET_TOKEN_TTL_MS`.
6. Deploy the frontend build.

Expected public API health URL:

```text
https://api.augustbistro.se/health
```

Expected frontend API setting:

```env
VITE_API_URL=https://api.augustbistro.se
```

## DNS

Use DNS records like:

```text
augustbistro.se      -> Inleed website host
www.augustbistro.se  -> Inleed website host
api.augustbistro.se  -> DigitalOcean API server
```

The exact record type depends on the IPs and hostnames Strato/Inleed/DigitalOcean give you.

## Verification Checklist

After deploy:

- `https://augustbistro.se/` loads.
- `https://augustbistro.se/meny` loads on direct refresh.
- `https://augustbistro.se/ab-admin-portal/login` loads on direct refresh.
- An unknown frontend URL shows the custom 404 page.
- `https://augustbistro.se/504` shows the custom timeout page.
- `https://api.augustbistro.se/health` returns healthy JSON.
- Env-only master admin login succeeds.
- DB-backed tenant admin login succeeds.
- Master admin sees `/ab-admin-portal/tenant-admins`.
- Tenant admin does not see `/ab-admin-portal/tenant-admins`.
- Tenant admin receives `403` from `/api/admin/tenants`.
- Master admin can create a tenant with a unique slug and display name.
- Master admin can edit tenant display name and active status.
- Master admin can edit tenant admin username/email.
- Master admin can send a tenant admin reset link.
- Admin profile edits affect only the signed-in tenant admin profile.
- Tenant admin profile has an `Admin e-postadress` value for password reset links.
- Unknown password reset email returns the generic success message and sends no email.
- Master admin `ADMIN_EMAIL` returns the generic password reset success message but does not create or send a reset link unless it is also saved as the tenant `admin_email`.
- Tenant admin password reset email returns the generic success message and sends a one-time reset link.
- A used, expired, or invalid reset link fails and links back to admin login.
- A valid reset link updates the admin password, invalidates old admin sessions, and the new password can log in.
- Tenant admin cannot save content for another tenant slug.
- No admin auth tokens are stored in `sessionStorage` or `localStorage`.
- Editing a harmless content item in the CMS persists after page refresh.
- Public pages read the updated content.
- Booking form sends an email.
- Uploading an image in `Aktuellt` stores a public HTTPS image URL in the saved content.
- Uploading a `Dryckesprovningar` image stores a public HTTPS image URL in the saved tasting.
