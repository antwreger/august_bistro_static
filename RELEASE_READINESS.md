# August Bistro replacement release readiness

Status on 18 September 2026: **local release checks pass; server compatibility and authenticated integration still require verification. Do not deploy yet.**

The target is the existing `augustbistro.se` site and DigitalOcean API/database. The currently deployed application comes from another repository. That repository and the server configuration have not yet been supplied for comparison. No deployment, restart, migration, production write or email was performed during this check.

## Confirmed against the live service

Read-only HTTPS requests to `api.augustbistro.se` succeeded with certificate verification enabled:

- `/health` returned HTTP 200 with `ok: true` and `db: true`.
- Tenant `a3d_dev` returned hours, four menu sections, an empty news list, one tasting, 169 inventory items and three categories.
- Responses allow the production origin `https://augustbistro.se` with credentials.
- **The new authenticated inventory route `/api/public/a3d_dev/admin/items` returned 404 on the old API.** The replacement frontend therefore requires this repository's backend changes before it is published. Do not replace only the frontend.

Evidence: `qa/design/live-read-checks.json`. Public data checks confirm the old service can read its database; they do not prove that the replacement API matches every database table, constraint, account or server setting.

## Preparation completed locally

- Production build compiled with `VITE_API_URL=https://api.augustbistro.se` and `VITE_TENANT_SLUG=a3d_dev`, into `/private/tmp/august-release-check` only.
- Twenty mobile/desktop page checks passed in Chromium and WebKit using public production GET snapshots rendered in the local production build. No runtime errors, alerts, overflow or broken visible images were detected. These checks do not exercise live writes or the new backend. Evidence: `qa/design/live-content-results.json`.
- Production builds now reject missing API/tenant configuration, non-HTTPS API URLs and mock-data mode. Pages preview builds remain separate.
- Updated the production example to the existing tenant slug and replaced concrete tenant bootstrap credentials with placeholders.
- Added `platform-api/scripts/check-deployment.js`, available through `npm run check:deployment -- --tenant=a3d_dev`. It checks configuration, required table columns, table privileges, an active tenant, a tenant admin and content shapes. Database inspection uses a read-only transaction; it never applies migrations, bootstraps accounts or sends messages. Its successful database path still needs to run against the intended server.
- Documented explicit `.env.production` loading via `DOTENV_CONFIG_PATH`, trusted proxy configuration, backend-first deployment, lockfile-based installs and protected server environment/storage directories.
- The sync examples use a separate release directory and no delete flag. They are documentation only and have not been executed.

## Required before approval to deploy

1. Compare the currently deployed repository and API routes with this replacement. Preserve any shared dashboard endpoints or server-specific changes absent here.
2. Inspect DigitalOcean Node/process/proxy configuration and run the preflight with the existing server-managed environment. The local tested runtime is Node 24.15.0; check dependency engine requirements before choosing the server runtime.
3. Compare actual schema and constraints with migrations 001–003 and 007–011 used by this application. Review migration 012 if the shared platform uses chat. Do not blindly run every file: 005 seeds development data and 006 drops a legacy table. Confirm backups and existing data before planning any migration.
4. Test the replacement API against a staging copy of the database with email/upload integrations directed to test targets: master/tenant login, session/CSRF, tenant isolation, inventory and CMS save/reload, password reset, uploads and booking delivery.
5. Confirm actual trusted proxy addresses, HTTPS cookies/CORS, environment loading and persistent upload/storage paths. Preserve existing credentials; never replace them from templates. If example bootstrap credentials were ever used in production, rotate them through an authorized account change.
6. Retain a restorable database backup and the old frontend/API release. Record rollback commands and any migration compatibility constraints.
7. Obtain explicit user approval before executing any deployment. Update and verify the API first, then publish the frontend and run post-release checks.

## Existing QA and limits

See `qa/DESIGN_REVISION_FIXES.md` for the 336 responsive combinations, Chromium/WebKit regression tests and remaining low-severity Quill dependency advisories. Firefox launch was unavailable. Live public GET checks add database-backed read evidence; they do not substitute for authenticated writes, email/upload verification or replacement-backend tests.
