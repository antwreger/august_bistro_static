# Legacy August Bistro Deployment / Update Checklist

Use this path for both routine updates and full deployments. Keep real secrets out of this file; use placeholders in commands and store real values only in ignored env files, the production server env, or provider consoles.

## Frontend / Static Site

1. Pull or apply latest repo changes locally.
2. Check and build from the repo root:

   ```bash
   npm ci
   npm run lint
   npm run build:legacy
   ```

3. Confirm `dist-vite/` contains the built static output.
4. Upload `dist-vite/` to the public web root for `https://augustbistro.se` with `lftp` or the configured FTP/SFTP client.
5. Use mirror/delete behavior only if the remote path is confirmed correct.

Do not upload `.env`, `.env.production`, `src/`, `node_modules/`, or `platform-api/` to the Inleed FTP host.

## Backend / Platform API

1. Sync `platform-api/` to the DigitalOcean server using `rsync`.
2. Exclude generated/local folders:
   - `node_modules`
   - `.git`
   - local temp files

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

3. SSH into the server.
4. Go to the deployed backend folder:

   ```bash
   cd /path/to/platform-api
   ```

5. Run `npm ci` after `platform-api/package.json` changes. This is required when backend dependencies change, for example compression.

   ```bash
   npm ci
   ```

6. Check whether the production env needs updating. The backend env on DigitalOcean should match the required keys in `platform-api/.env.production.example`, but with the real rotated credentials kept only on the server. Compare:
   - `platform-api/.env.example`
   - `platform-api/.env.production.example`
   - the real production env file or server-managed environment

   Only add/update real env values that are actually required. Do not overwrite secrets.

7. Run any unapplied migrations in the order documented in [README.md](./README.md#database-migrations).
8. Restart PM2 with updated environment:

   ```bash
   pm2 restart august-bistro-api --update-env
   ```

9. Check PM2 status/logs:

   ```bash
   pm2 status
   pm2 logs august-bistro-api --lines 100
   ```

Common failure: if the browser shows CORS errors but the network request is actually `502 Bad Gateway`, the API is probably down or crashing. Check PM2 logs first. A missing `npm ci` after a new dependency can cause this.

## Missing Production Tenant Recovery

The current production public tenant slug is `a3d_dev`. This slug must match the frontend `VITE_TENANT_SLUG`; do not use the optional local/dev seed slug `dev_tenant` for production recovery.

Symptoms:

- `https://api.augustbistro.se/api/public/a3d_dev/hours` returns `404` with `Tenant "a3d_dev" not found`.
- Public pages cannot load DB-backed content for the production tenant.

Recovery:

1. Log in as the env-only master admin.
2. Open `/ab-admin-portal/tenant-admins`.

3. Create or re-add the tenant with:
   - Slug: `a3d_dev`
   - Display name: `August Bistro`
   - Active: `true`

4. Create or update the tenant admin row for that tenant with the correct admin username and admin email.
5. Send a tenant admin reset link instead of writing a password into documentation.
6. Restore missing content, categories, and items from the latest database backup or re-enter them through the CMS.
7. Re-run the public API and browser/CORS checks below.

Important: `tenant_content`, `categories`, `items`, and DB-backed tenant admin rows cascade from `public.tenants`. Re-adding a missing tenant creates a new empty tenant row; it does not restore deleted content by itself.

## Post-Deploy Checks

1. Check frontend:

   ```bash
   curl -I https://augustbistro.se/
   ```

2. Check robots.txt:

   ```bash
   curl https://augustbistro.se/robots.txt
   ```

3. Check sitemap:

   ```bash
   curl https://augustbistro.se/sitemap.xml
   ```

4. Check public API directly:

   ```bash
   curl -i https://api.augustbistro.se/api/public/a3d_dev/hours
   ```

5. Check browser/CORS behavior:

   ```bash
   curl -i \
     -H "Origin: https://augustbistro.se" \
     https://api.augustbistro.se/api/public/a3d_dev/hours
   ```

Expected API result:

- HTTP 200
- JSON response body
- `Access-Control-Allow-Origin: https://augustbistro.se` when the `Origin` header is sent
- `Cache-Control: public, max-age=60, stale-while-revalidate=600`

## Crawler / Cost Protection

- `robots.txt` allows normal crawling.
- `robots.txt` blocks common AI/training crawlers.
- `sitemap.xml` lists stable public routes.
- Public API GET responses are cached.
- Public API GET responses are rate-limited.
- Large item/bottle endpoint has stricter rate limiting.
- Compression is enabled for JSON/text responses.

Important: `robots.txt` is voluntary and only affects well-behaved bots. Real cost protection comes from backend caching, rate limiting, avoiding huge initial API loads, and compression.

Current public API cache behavior:

- Public GET responses are cached for 10 minutes by default.
- Successful public GET responses include browser/proxy cache headers.
- Admin save/delete routes should invalidate related public cache after successful writes.
- If something does not update instantly, verify cache invalidation first; otherwise wait for cache TTL.

## Deployment Order Summary

Only execute deployment steps after explicit user authorization. See [RELEASE_READINESS.md](RELEASE_READINESS.md) for the repository replacement checks.

1. Build/check locally using the production API URL and tenant slug.
2. Confirm a restorable database backup and retain the previous frontend/API release.
3. Sync the API to a separate release directory, preserving server env and upload/storage directories.
4. Run `npm ci` using the committed backend lockfile.
5. Verify production environment loading and required schema; apply only reviewed missing migrations.
6. Switch/restart the backend with the existing environment, then verify health and authenticated inventory access.
7. Upload the frontend only after the new backend passes those checks.
8. Check public pages, admin functionality, API and CORS. Retain rollback releases.
