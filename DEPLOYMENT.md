# Legacy August Bistro Deployment

## What Goes Where

- Inleed FTP serves only the built frontend files from `dist-vite/`.
- DigitalOcean runs `platform-api` as a Node.js process.
- PostgreSQL stays on DigitalOcean.
- Do not upload `.env`, `.env.production`, `src/`, `node_modules/`, or `platform-api/` to the Inleed FTP host.

The admin CMS is part of the frontend build at `/ab-admin-portal`, but CMS saves go through `platform-api`.

## Secret Handling

- Do not commit or paste real passwords, API keys, login keys, session secrets, FTP credentials, database credentials, or reset tokens into this file.
- Use placeholders in documentation and keep real values only in local ignored env files, the production server env, or the relevant provider consoles.
- If an env file already exists in production, edit only the required keys. Do not replace it from an example file.
- Frontend `VITE_` values are public because they are bundled into browser JavaScript.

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

The backend production env should match the required keys in `platform-api/.env.production.example`, but with the real rotated production credentials on the server. It contains private values: database credentials, booking email credentials, admin account credentials, session secrets, Resend credentials, and the DirectAdmin Login Key used for hosted CMS image uploads.

Production `CORS_ORIGINS` must contain exact frontend origins only, for example:

```env
CORS_ORIGINS=https://augustbistro.se,https://www.augustbistro.se,https://atreb.se
```

Do not use wildcard CORS origins. Admin auth uses an HttpOnly cookie, so the browser must be allowed to send credentials and the API must echo only matched origins from this allowlist. Include `https://atreb.se` for the A3B dashboard.

For admin accounts, configure:

```env
ADMIN_USER=replace-with-master-admin-username
ADMIN_PASS=replace-with-long-random-master-admin-password
ADMIN_EMAIL=replace-with-master-admin-email
TENANT_ADMIN_DEFAULT_USER=replace-with-tenant-admin-username
TENANT_ADMIN_DEFAULT_PASS=replace-with-long-random-tenant-admin-password
TENANT_ADMIN_DEFAULT_EMAIL=replace-with-tenant-admin-email
```

The master admin is env-only emergency/support access. Tenant admins are editable client-facing `public.admin_auth` rows associated to `public.tenants` by `tenant_id`; keep one tenant admin per tenant for now.

For tenant/client admin password reset email, configure:

```env
AUTH_FROM_EMAIL=no-reply@augustbistro.se
ADMIN_RESET_LINK_BASE_URL=https://augustbistro.se/ab-admin-portal/reset-password
ADMIN_RESET_TOKEN_TTL_MS=1800000
```

`AUTH_FROM_EMAIL` falls back to `BOOKING_FROM_EMAIL` when unset. A real no-reply mailbox is not required if the Resend domain verification allows sending from that address.

For A3B platform/team-user onboarding and reset email, configure:

```env
PLATFORM_FROM_EMAIL=platform@augustbistro.se
PLATFORM_FROM_NAME=A3B Platform
PLATFORM_ADMIN_EMAIL=
PLATFORM_ADMIN_RESET_LINK_BASE_URL=https://atreb.se/reset-password
```

`BOOKING_*` is only for August Bistro booking notifications. `AUTH_FROM_EMAIL` / `ADMIN_RESET_LINK_BASE_URL` is for tenant admin password reset. `PLATFORM_*` is for A3B platform/team-user onboarding and reset emails. `PLATFORM_FROM_EMAIL` may temporarily use an `augustbistro.se` sender because Resend only has one verified domain on the free plan.

A3B dashboard forgot-password requests are scoped to DB-backed `account_type = 'team'` users and use the platform reset link when the request comes from the configured `PLATFORM_ADMIN_RESET_LINK_BASE_URL` host or explicitly sends `context: "team"`.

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

## Environment loading and proxy configuration

`dotenv/config` reads `.env` by default; naming a file `.env.production` does not load it automatically. If PM2 does not inject all required values, configure `DOTENV_CONFIG_PATH=/absolute/server/path/platform-api/.env.production` in the process environment and keep it stable across releases. Never copy the example credentials over existing server values.

Set `TRUST_PROXY` to the actual reverse proxy IPs/subnets so rate limits identify clients correctly. For Nginx on the same server, `loopback` is appropriate only if the Node port is restricted to trusted local traffic. Do not trust arbitrary forwarded headers or all addresses.

Run the read-only schema/configuration check from `platform-api/` with the same environment as the API:

```bash
DOTENV_CONFIG_PATH=/absolute/server/path/platform-api/.env.production npm run check:deployment -- --tenant=a3d_dev
```

This checks configuration and database compatibility without running migrations, changing data or sending email. A pass is necessary but does not replace authenticated staging tests, delivery/upload verification, backups or rollback planning. See [RELEASE_READINESS.md](RELEASE_READINESS.md).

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
  - `PLATFORM_FROM_EMAIL`
  - `PLATFORM_FROM_NAME`
  - `PLATFORM_ADMIN_EMAIL`
  - `PLATFORM_ADMIN_RESET_LINK_BASE_URL`

`ADMIN_USER` / `ADMIN_PASS` is the master admin and never seeds or overwrites `public.admin_auth`.
After `007_admin_auth.sql` is applied, an empty tenant admin row can be seeded from `TENANT_ADMIN_DEFAULT_*`;
after `008_admin_password_reset.sql` is applied, that tenant profile can store `admin_email` for reset links;
after `009_tenant_admins.sql` is applied, tenant admin rows are associated to tenant IDs;
after `010_tenant_active.sql` is applied, tenants have an `active` flag for non-destructive disabling.

Later tenant username/email changes and password changes are stored in `public.admin_auth`; passwords are stored as salted one-way hashes, not decryptable values.
The API does not return plaintext tenant admin passwords or reset tokens.

Forgot-password applies only to `public.admin_auth.admin_email`. It must not match or reset `ADMIN_EMAIL`; master admin recovery is a manual server/env operation.

The `/ab-admin-portal/tenant-admins` UI and `/api/admin/tenants*` routes are master-admin-only.
Tenant admins receive `403` from the tenant management routes and should only use `Profil` for their own username, email, and password.
Tenant admin sessions can write CMS content only for the tenant slug attached to their `public.admin_auth.tenant_id`; the master admin can operate across tenants.

Tenant deletion is intentionally not implemented; set `active=false` instead.

The public website remains configured by `VITE_TENANT_SLUG`. The authenticated admin CMS uses the tenant slug from `GET /api/admin/session` for tenant admins, so a tenant admin for a newly created tenant edits that tenant instead of the frontend build's public tenant slug. Master admin content editing falls back to `VITE_TENANT_SLUG`.

Do not use `VITE_ADMIN_USER` or `VITE_ADMIN_PASS` in production. Any `VITE_` variable is bundled into browser JavaScript.

## Missing Production Tenant Recovery

The current production public tenant slug is `a3d_dev`. This must match the frontend production `VITE_TENANT_SLUG`; otherwise public pages will read from the wrong tenant. The optional `dev_tenant` slug is only for local/dev seed data.

The API returns `404` with `Tenant "a3d_dev" not found` when the production tenant row is missing.

To re-add the production tenant:

1. Log in as the env-only master admin.
2. Open `/ab-admin-portal/tenant-admins`.

3. Create the tenant with:
   - Slug: `slugName`
   - Display name: `displayName`
   - Active: `true`

4. Create or update the tenant admin row for that tenant with the correct admin username and admin email.
5. Send a tenant admin reset link instead of writing a password into documentation.
6. Restore missing content, categories, and items from the latest database backup or re-enter them through the CMS.
7. Verify `https://api.augustbistro.se/api/public/slugName/hours` and the public site.

Important: `tenant_content`, `categories`, `items`, and DB-backed tenant admin rows cascade from `public.tenants`. Re-adding a missing tenant creates a new empty tenant row; it does not restore deleted content by itself.

## Deployment / Update Path

Use this path only after explicit deployment authorization. Prepare the frontend locally, then update and verify the backend before uploading the new frontend. The new CMS requires `GET /api/public/:tenant/admin/items`, which the old deployed backend does not provide.

### 1. Build Frontend Locally

From the repo root, check and build the frontend:

```bash
npm ci
npm run lint
npm run build:legacy
```

Before building, create or update `.env.production` from `.env.production.example` only if needed. It must contain only public `VITE_` build-time values.

Confirm `dist-vite/` contains the current built static output.

### 2. Sync API to DigitalOcean (before frontend upload)

Sync `platform-api/` to the DigitalOcean server with `rsync`.

Example:

```bash
rsync -avz \
  --exclude node_modules \
  --exclude .git \
  --exclude '.env*' \
  --exclude uploads \
  --exclude storage \
  ./platform-api/ user@server:/path/to/new-release/platform-api/
```

On the DigitalOcean server:

```bash
cd /path/to/platform-api
npm ci
```

Run `npm ci` after `platform-api/package.json` changes. This is required when backend dependencies change, for example compression.

Compare env requirements before restarting:

- `platform-api/.env.example`
- `platform-api/.env.production.example`
- The real production env file or server-managed environment

Only add or update required keys. Do not overwrite existing production secrets.

If migrations changed or the production database has unapplied migrations, run the required migration files in the order documented in [README.md](./README.md#database-migrations) before restarting the API.

Restart and inspect the API:

```bash
pm2 restart august-bistro-api --update-env
pm2 status
pm2 logs august-bistro-api --lines 100
```

In production, keep the Node process under a supervisor such as `pm2` or `systemd`, and put Nginx/Caddy in front of it for HTTPS.

If the browser shows CORS errors but the network request is actually `502 Bad Gateway`, the API is probably down or crashing. Check PM2 logs first. A missing `npm ci` after a new dependency can cause this.

### 3. Upload Frontend to Inleed (after backend verification)

Upload the contents of `dist-vite/` to the Inleed web root, normally `public_html`, with `lftp` or the configured FTP/SFTP client.

Use mirror/delete behavior only after confirming the remote path is the actual public web root.
Do not upload `.env`, `.env.production`, `src/`, `node_modules/`, or `platform-api/` to Inleed.

The `public/.htaccess` file is copied into `dist-vite/.htaccess` by Vite.
It rewrites direct visits like `/meny` and `/ab-admin-portal/login` to `index.html`, and points host-level 404/504 error documents at the frontend `/404` and `/504` routes.

### 4. Verify

Expected public API health URL:

```text
https://api.augustbistro.se/health
```

Expected frontend API setting:

```env
VITE_API_URL=https://api.augustbistro.se
VITE_TENANT_SLUG=a3d_dev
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
- `https://api.augustbistro.se/api/public/a3d_dev/hours` returns HTTP 200.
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
