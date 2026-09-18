# August Bistro — design-revision fixes

Completed local verification on 18 September 2026 in `/Users/anton/Desktop/august`.

Working branch: **design-revision**, based on `fe018ffe0be0e2fd23bf615d754ea34c2c6cd0da` from [antwreger/August-2.0](https://github.com/antwreger/August-2.0). Earlier audit fixes were reconciled into this branch while retaining its revised design, filters, pagination and booking layout. The fixes are committed locally on this branch. Nothing was pushed, published or deployed. The earlier checkpoint stash is retained.

## Changes

- Fixed narrow-screen header overlap, clipped drinks catalogs, mobile navigation scrolling and resize cleanup, landscape admin reachability, enlarged-text overflow and long content wrapping.
- Fixed booking focus trapping and restoration in Chromium and WebKit, Escape behavior, tasting prefills, duplicate submission protection, scroll locking and stale asynchronous responses.
- Protected admin editors against failed initial loads, accidental overwrites and concurrent saves. Failed updates/deletes preserve existing data. Public pages now distinguish loading failures from empty content and offer retry controls.
- Preserved rich-text bullets through editing and sanitization, retained additional opening-hours lines and normalized numeric inventory values.
- Added accessible names, semantic headings and controls, page landmarks, hidden-navigation focus protection and reduced-motion behavior. Added a top-level rendering error boundary.
- Restricted public inventory fields and inactive records, separated authenticated admin inventory reads, enforced tenant activity and tenant isolation, sanitized submitted rich text, validated menus and booking inputs, and stopped trusting spoofed forwarding headers for rate limits.
- Updated dependencies, added a backend lockfile, expanded lint coverage, corrected TypeScript project configuration and made local preview fallback generation respect the selected output directory. Split admin/editor code from the public bundle and reduced eager carousel image loading.

## Final verification

Results below refer to `qa/design/`, superseding root-level baseline results and `qa/after/`.

| Check | Result |
| --- | --- |
| Responsive page matrix | 336 combinations: 288 Chromium, 48 WebKit; no recorded runtime/test errors, broken visible images or page overflow |
| Screen range | 320–3840 pixels, mobile landscape, tablets, desktops and breakpoint boundaries |
| Public/auth accessibility | 24 axe scans with no violations |
| UI regression suite | 26 passing cases across Chromium and WebKit |
| API regression suite | 14 passing route/helper test groups using a stub database |
| Interaction/admin observations | 49 observations including 35 admin layouts; no recorded test/page errors |
| Final layout rechecks | 32 passing checks; affected matrix and accessibility entries refreshed |
| Source inventory | 82 source/style/SQL files; no exact-case import problems recorded |
| Build and tooling | Production build, local Pages preview build, lint, TypeScript configuration check and root lockfile consistency check passed |
| Diff | No whitespace errors or unresolved merge conflicts |

The UI regressions include a 150-item drinks catalog, filters and pagination, keyboard navigation, booking submission with mocked delivery, editor bullets, failed saves/deletes, malformed menu responses, 200% root-font-size layouts and short landscape screens. Admin accessibility was also checked in the interaction and regression suites. Screenshots and detailed JSON evidence are in `qa/design/`.

## Deployment follow-up

Subsequent read-only checks reached the live API and confirmed database-backed public responses. See [RELEASE_READINESS.md](../RELEASE_READINESS.md) for evidence, the backend-first compatibility requirement and remaining release gates. No live database writes were performed.

## Remaining limitations

- Firefox could not launch on this machine (profile-folder error). Coverage uses Chromium and WebKit, not physical devices or every possible browser/screen combination.
- Browser API calls were intercepted locally. API tests exercised real route/helper code with a stub database. Live PostgreSQL, email delivery and production infrastructure were not tested or modified.
- The dependency audit has two low-severity frontend findings associated with Quill and its wrapper, with no high, moderate or critical findings; the backend audit has none. The recorded [Quill advisory](https://github.com/advisories/GHSA-v3m3-f69x-jf25) had no patched release available during the audit. Frontend/backend sanitization and injection regression checks mitigate application exposure; the upstream advisory remains open.
- `TRUST_PROXY` must match the actual trusted proxy addresses/subnets before any future deployment. Production API/environment settings also require verification against the intended infrastructure.
- The TypeScript check validates project configuration; JavaScript `checkJs` remains disabled and this is not full JavaScript type checking.
- Automated accessibility and overflow checks cannot guarantee every visual or assistive-technology behavior. The original audit and current regression evidence document the tested scope.

Deployment is explicitly prohibited until the user authorizes it. The builds produced temporary local artifacts only and did not update the checked-in published site.
