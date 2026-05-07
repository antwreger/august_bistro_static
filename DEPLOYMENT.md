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
```

Backend API:

- Local dev: `platform-api/.env`
- Production server: `platform-api/.env.production` or server-managed environment variables
- Template: `platform-api/.env.production.example`

The backend production env contains private values: database credentials, booking email credentials, and admin credentials.

## Minimal Production Security

Public reads and booking requests stay public.

Admin writes require:

- `POST /api/admin/login`
- A signed bearer token on write requests
- Backend env values:
  - `ADMIN_USER`
  - `ADMIN_PASS`
  - `ADMIN_SESSION_SECRET`
  - `ADMIN_SESSION_TTL_MS`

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
- Admin login succeeds.
- Editing a harmless content item in the CMS persists after page refresh.
- Public pages read the updated content.
- Booking form sends an email.
