# Quality checks

Run `npm test` and `npm run build` from the repository root for current Astro and CMS checks. The notes below document the legacy browser audit.

For the static CMS, see the [stage 1 performance baseline and test matrix](../docs/CMS_STAGE1_BASELINE.md). It documents the isolated browser and Worker runs and the separate command for known failures.

The [stage 3 report](../docs/CMS_STAGE3_REPORT.md) documents the regression matrix, CRUD benchmarks and the Workerd/Chrome checks. Use `QA_STAGE3=1` for the current browser baseline.

The [stage 4 report](../docs/CMS_STAGE4_REPORT.md) documents navigation, cache invalidation and publication reads. Use `QA_STAGE4=1` for the current browser baseline.

## Legacy quality-audit harness

Current results: **`qa/design/`**, on `design-revision`. See [DESIGN_REVISION_FIXES.md](DESIGN_REVISION_FIXES.md) for fixes, final checks and limitations. Root-level results and `qa/after/` are historical and superseded.

Audit baseline: `c6176c5b8428daaf90909e3017a226b5492b9fe0`. See [QA_REPORT.md](QA_REPORT.md) for findings and limitations.

The scripts are observational audit tools, not a complete assertion-based CI suite. They save JSON evidence and screenshots, including intentional failure cases. They do not modify production data. The browser API is intercepted on a reserved `.invalid` hostname. The API harness uses real route code with a stubbed database and a disposable local session secret.

## Setup

Run from the repository root. Node 24.15.0/npm 11.12.1 were used for this run. The browser harness currently resolves its dependencies from the explicit temporary location below.

```sh
npm ci
npm ci --prefix platform-api --ignore-scripts
npm install --prefix /private/tmp/august-qa-tools playwright @axe-core/playwright
PLAYWRIGHT_BROWSERS_PATH=/private/tmp/august-qa-browsers /private/tmp/august-qa-tools/node_modules/.bin/playwright install chromium firefox webkit
```

Start the app in a separate terminal. The exact API URL matters because the harness intercepts it:

```sh
VITE_API_URL=https://qa-api.august.invalid VITE_TENANT_SLUG=a3d_dev npm run dev:legacy -- --host 127.0.0.1 --port 5173
```

## Run

```sh
PLAYWRIGHT_BROWSERS_PATH=/private/tmp/august-qa-browsers node qa/browser-audit.mjs
PLAYWRIGHT_BROWSERS_PATH=/private/tmp/august-qa-browsers node qa/interaction-audit.mjs
PLAYWRIGHT_BROWSERS_PATH=/private/tmp/august-qa-browsers node qa/edge-audit.mjs
PLAYWRIGHT_BROWSERS_PATH=/private/tmp/august-qa-browsers node qa/content-audit.mjs
node qa/api-audit.mjs
node qa/static-audit.mjs
npm run build:legacy -- --outDir /private/tmp/august-qa-build
npm run lint
npx tsc -b --pretty false
npm audit --json
```

Browser launch/local listening required host execution permission in the original sandbox. Firefox launch failed locally; the harness records a launch failure and continues with other engines.

`browser-audit.mjs` resumes complete engine matrices from existing JSON. **For a fresh post-fix run**, archive the existing results first, then initialize `responsive-results.json` and `accessibility-results.json` to `[]`. Other audit scripts overwrite their own results. Keep baseline screenshots/results separately if comparing changes. Browser dependency versions are not pinned by these temporary setup commands, so record versions for future comparisons.

## Artifacts

- `QA_REPORT.md`: prioritized findings, reproduction details and limitations.
- `responsive-results.json`: twelve routes across the completed browser/viewport matrix.
- `interaction-results.json`: fourteen focused scenarios plus 35 admin layouts.
- `admin-results.json`: the same 35 admin layouts, provided separately for convenience; do not double-count them.
- `edge-results.json`: large catalogs, header overlaps, enlarged text, editor modals and landscape admin reachability.
- `content-results.json`: hours, malformed menu, long links, rich text and anchor positioning.
- `api-results.json`: ten local route/helper observations plus captured SQL; database execution is stubbed.
- `accessibility-results.json`: 24 public/auth axe scans; admin axe summaries are in the admin results.
- `static-results.json`: tracked source inventory, exact-case imports and explicit JS/JSX lint observations.
- `browser-launch-failures.json`: browser coverage limitations.
- `screenshots/`: 64 captured layouts. Some are very tall full-page captures; inspect at native size for text and control details.
- `build.log`, `lint.log`, `types.log`, `npm-audit.json`: command evidence from this audit.

## Current regression checks

With the local fixture server above running, use a new output directory for a fresh matrix:

```sh
QA_OUT=qa/fresh PLAYWRIGHT_BROWSERS_PATH=/private/tmp/august-qa-browsers node qa/browser-audit.mjs
QA_OUT=qa/fresh PLAYWRIGHT_BROWSERS_PATH=/private/tmp/august-qa-browsers node qa/interaction-audit.mjs
QA_OUT=qa/fresh PLAYWRIGHT_BROWSERS_PATH=/private/tmp/august-qa-browsers node qa/ui-regression.mjs
QA_OUT=qa/fresh node qa/api-regression.mjs
QA_OUT=qa/fresh node qa/static-audit.mjs
```

The regression scripts assert the corrected behavior. The older observational `edge-audit.mjs` contains selectors for the original master design; use `ui-regression.mjs` for the current design. Fixtures live in `qa/fixtures/` and are not production seed data. No deployment command is needed to run these checks.

## Production configuration guard

Non-Pages builds require explicit production configuration. For a local-only release check:

```sh
VITE_API_URL=https://api.augustbistro.se VITE_TENANT_SLUG=a3d_dev npm run build:legacy -- --outDir /private/tmp/august-release-check
```

See [release readiness](../RELEASE_READINESS.md) for live read evidence and remaining server verification. `live-content-check.mjs` expects that build served locally on port 5174 and renders public GET snapshots in Chromium/WebKit. It does not test production writes or new backend compatibility.

## Customer catalogue fixes

Run `node --test qa/bottle-save-regression.mjs` for the individual-save contract,
including stable IDs, stale edits, retries, validation and rollback. These tests
use a simulated database. Run `node qa/bottle-ui-regression.mjs` for simulated
DOM interaction tests (the existing esbuild and jsdom dependencies are used).
They cover grouped filters, URL restoration, blocked editing after load failure,
and editor retention after save failure. They do not measure browser layout.

The catalogue editor now writes one bottle through `PUT /api/public/:tenant/items/:itemId`.
Admin reads include an opaque `revision` string. Updates must send that exact
revision; new bottles send null and a client-generated UUID. Successful retries
with the same saved content return the current revision. A 409 keeps the form
open so the editor can preserve their changes before reloading current data.

Deploy the API before the new frontend. The old whole-catalogue replacement
endpoint returns 409 with a refresh instruction, preventing older browser tabs
from overwriting newer edits. No database schema migration is required. Public
responses continue to omit private metadata and inactive items. The editor's
visibility checkbox hides/restores a bottle without deleting its record.

Before customer rollout, verify saves against a disposable PostgreSQL database,
including two simultaneous editor sessions. Check the native dialog, focus
restoration, 320px/390px layouts, enlarged text and long catalogues in real
browsers. The simulated tests do not establish those results.
