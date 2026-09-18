# August Bistro 2.0 — quality review

> Historical audit of `master` before fixes. The current working branch is `design-revision`; see [the completed fixes and verification report](DESIGN_REVISION_FIXES.md). Statements below about unchanged source describe the original audit only.

Reviewed 18 September 2026. Repository: [antwreger/August-2.0](https://github.com/antwreger/August-2.0), branch `master`, commit `c6176c5b8428daaf90909e3017a226b5492b9fe0`.

**Assessment: fix the high-priority findings before release.** The normal pages render across the tested sizes, but failure handling can lose menu data, public API responses expose internal stock metadata, long drinks lists are clipped, and the admin interface becomes inaccessible on short landscape screens. There are also keyboard, accessibility, content, and build-portability defects.

Application source and tracked files were not changed. The local checkout is `/Users/anton/Desktop/august`; all audit artifacts are in this `qa` directory.

## Coverage and limits

| Area | Work completed |
| --- | --- |
| Source review | Frontend pages, components, hooks, data provider, CSS, API routes/helpers/authentication, SQL migrations, build and deployment configuration. Static inventory: 85 code/style/SQL files, 18,304 lines, excluding generated `docs` output. |
| Public/auth page matrix | 336 page/viewport/browser combinations: 288 Chromium and 48 WebKit. Twelve routes, including content pages, missing article, error pages, login and password reset. |
| Screen sizes | Chromium: 320×568, 360×800, 390×844, 430×932, 560×800, 561×800, 600×800, 720×900, 721×900, 768×1024, 800×900, 801×900, 900×900, 901×900, 1024×768, 1150×900, 1151×900, 1280×800, 1440×900, 1920×1080, 2560×1440, 3840×2160, 844×390 and 667×375. WebKit: 390×844, 768×1024, 1440×900 and 844×390. |
| Admin matrix | Seven sections at five widths: 320, 390, 768, 1024 and 1440 pixels; 35 layouts. Additional editor and landscape checks in Chromium and WebKit. |
| Interaction and edge cases | 14 focused interaction/failure scenarios, 16 additional browser scenarios, five content checks, and ten local API/auth/validation checks. Some scenarios contain multiple assertions/pages. |
| Accessibility | 24 public/auth axe scans, seven admin scans, keyboard/modal checks, reduced-motion check and 200% root-font-size checks. |
| Visual evidence | 64 screenshots, with selected desktop, tablet, mobile, modal and failure layouts visually inspected. |
| Build/dependencies | Production build, configured lint, explicit JS/JSX static checks, TypeScript configuration check, root lockfile dependency audit. |

Normal fixture pages had **no uncaught runtime errors, broken visible images or measured horizontal overflow in the 336-combination matrix**. This is a baseline result, not an overall pass: hidden/clipped content and interaction defects require the additional tests below.

Browser tests use local fixtures and intercepted API requests. Fixtures include the repository's menu and bottle seeds, eight news articles and eight tastings; larger and malformed data were tested separately. Google fonts were allowed and font loading awaited in the final runs. API tests execute actual Express routes/helpers with a stubbed database. No production records were edited, emails sent or bookings created.

Firefox was installed but could not launch: `Could not find profile folder`, including after retrying with a different temporary directory. Firefox coverage is incomplete; see `browser-launch-failures.json`. Playwright WebKit is useful Safari-engine coverage, but is not a physical iPhone or a full installed-Safari test. These are representative emulated viewports, not every possible device. Real database migrations, production proxy/TLS behavior, email delivery, upload hosting and physical-device keyboards remain unverified. Root-font resizing is not a substitute for an actual browser-zoom test.

## High-priority findings

### 1. Internal stock quantities and inactive inventory are publicly readable

**Evidence:** `platform-api/routes/public.js:392`, `platform-api/helpers/bottles.js:56`; `api-results.json`, “Unauthenticated stock and inactive item exposure”.

The unauthenticated item route returns raw `metadata`, including `lagerantal`. The admin UI describes this field as visible only to staff. Supplying `activeOnly=false` also allows callers to request inactive items. The local route test returned HTTP 200 with an inactive item and stock quantity 42. The database query selects the metadata without a public-field filter; this is not just an issue in how the frontend hides it.

**Reproduce:** request `/api/public/{tenant}/items?activeOnly=false` without a session against a test tenant containing stock metadata and inactive items.

**Fix:** create an explicit public item representation, omit internal fields, and always enforce active-only results publicly. Provide a separately authorized admin read path for full inventory. Verify against a real test database before deployment.

### 2. A failed menu load can lead to overwriting the existing menu

**Evidence:** `src/components/admin/FoodMenuManager.jsx:26`; `interaction-results.json`, “Failed admin load can overwrite menu”.

When the initial load fails, the editor falls back to an empty array and remains editable. Creating a section then submits a full replacement containing only that new section. The browser test forced GET failure and captured the subsequent PUT body: `{"value":[{"title":"QA new section","items":[]}]}`. If that save succeeds after a transient read failure, existing menu sections are replaced.

**Fix:** distinguish loading, loaded-empty and failed states. Block writes until a successful read, provide retry, and consider version checks for full-document replacement. Add a regression test for failed-load-then-successful-save.

### 3. Admin content is unreachable on short landscape screens

**Evidence:** `src/admin.css:1` and the mobile column layout near line 1197; `edge-results.json`; [Chromium screenshot](screenshots/chromium-admin-landscape.png), [WebKit screenshot](screenshots/webkit-admin-landscape.png).

At 667×375, the navigation is 417px tall in Chromium and 416px in WebKit. The content begins below the viewport. The fixed-height layout hides overflow, leaving the management controls inaccessible.

**Reproduce:** open an authenticated admin section at 667×375.

**Fix:** use a collapsible or compact mobile navigation, or allow the whole small-screen layout to scroll. Avoid combining a full-height fixed container with a non-shrinking vertical navigation that exceeds its height.

### 4. Long drinks catalogs are silently cut off

**Evidence:** `src/dryck.css:303` and `src/dryck.css:312`; `edge-results.json`, “Large drinks catalog clipped”.

An expanded category has `max-height: 5000px` and `overflow: hidden`. With 150 test entries, content needs about 13,806px, but only 54 entries are fully visible in both tested engines at 390px width. The rest cannot be reached by scrolling the page. The fixed cap applies beyond mobile as well; the exact item threshold depends on wrapping and expanded details.

**Fix:** let expanded content use its natural height, or use an animation approach that does not impose a permanent cap. Retest large categories and expanded descriptions.

### 5. Accepted content shapes can blank public pages

**Evidence:** `src/pages/Dryck.jsx:138`, `src/utils/dataProvider.js:594`, `src/components/Menu.jsx`, content PUT handling in `platform-api/routes/public.js`; `interaction-results.json`, `content-results.json`, `api-results.json`.

Two independent reproductions:

- A numeric age in bottle metadata causes `ageStr.match is not a function`, leaving the React root empty.
- An authenticated content PUT accepts a menu section with `items: null`. Rendering that menu then throws `Cannot read properties of null (reading 'map')` and blanks the page.

**Fix:** validate payload structure at the API boundary, normalize age values and guard optional arrays before rendering. Add an error boundary so one malformed record cannot remove the whole interface. Test imported/legacy data as well as data created by the current editor.

### 6. A case-sensitive deployment can fail to build

**Evidence:** `src/components/Hero.jsx:4`; `static-results.json`.

The import is `./Hero.css`, while the tracked filename is `src/components/hero.css`. The build passes on this macOS filesystem, but exact-case resolution on a typical Linux checkout cannot find the imported filename. This is a source-confirmed portability defect; a Linux build was not run here.

**Fix:** make the import and tracked filename match exactly, then run the production build in Linux CI. A separate unused component, `BookingHero.jsx`, also references a missing `./images/table.jpg` asset and should be corrected or removed before reuse.

## Other confirmed defects

### 7. Failed menu saves still mutate local state — medium

`FoodMenuManager.jsx` shallow-copies the outer array and mutates nested section/items objects. After a simulated failed deletion request, the next render showed 15 dishes instead of the original 16. See `interaction-results.json`, “Failed food-menu save mutates state”. Use immutable nested updates and commit state after success, or implement a complete optimistic rollback.

### 8. Mobile navigation has four interaction failures — medium

Evidence: `src/components/MobileNav.jsx`, `src/components/Header.jsx`, `src/pages/Blob.jsx:41`, `src/index.css:828`; `interaction-results.json`.

- Closed links remain in the tab order despite the menu being visually hidden. Two tab presses focus the invisible “Meny” link.
- At 667×375, the open menu is 427px tall and the last link ends at y=423. Body scrolling is disabled and the menu has no scrollable height constraint. [Screenshot](screenshots/landscape-menu.png).
- Opening the mobile menu and resizing to desktop leaves its overlay visible while the hamburger disappears. The `nav-open` class also remains. Desktop body scrolling itself is not locked in this reproduction.
- Missing-article and loading branches render a header without the mobile-navigation component; the hamburger does nothing on `/news/missing`.

Hide/inert closed menu contents, constrain open-menu height with internal scrolling, clear open state at the desktop breakpoint, and mount navigation consistently across page states.

### 9. Booking accessibility, prefill and validation need correction — medium

Evidence: `src/components/BookingModal.jsx:139`, `src/pages/Blob.jsx:164`, `platform-api/helpers/bookings.js:114`; interaction and API results.

Opening the modal leaves keyboard focus on the background trigger. There is no dialog role/`aria-modal`, no focus containment, and the background remains scrollable. Tabbing past the last control leaves the modal. Escape does close it. At 320px its layout and internal scrolling fit correctly.

A tasting dated 15 October at 18:30 prefills the date but leaves time empty and displays “Boka bord”. Carry the tasting time through and use an appropriate heading. The API booking normalizer accepts negative/zero guests, impossible dates and arbitrary time strings; the browser inputs for time/guests are plain text. Validate real calendar dates, a valid time and a positive bounded guest count on the server, with corresponding form constraints and clear messages. Apply the business rule for past dates explicitly.

A valid booking produced the expected success state with a mocked response. This does not verify email delivery or production booking processing.

### 10. Seed-format opening hours can disappear — medium

Evidence: `src/utils/dataProvider.js:322`, migration `005_seed_dev_tenant.sql`; `content-results.json`.

For `{lines: [...], extraLines: [...]}`, the presence of `extraLines` selects the explicit-line normalization branch and drops the main `lines` array. The test displayed only “Holiday exception”. This shape is used by the seed migration. Normalize the supported formats consistently and preserve both regular and exceptional hours.

### 11. Public content failures look like empty business content — medium

When content requests return HTTP 500, the menu disappears and news/tastings show zero records with ordinary pagination. Visitors cannot distinguish an outage from an empty offering. See `interaction-results.json`, “Failed public content loading”. Preserve a distinct error state, offer retry and optionally show clearly identified cached content.

### 12. Small-screen overlaps and text clipping — medium

- At 320px, the fixed-position header logo and Instagram control overlap by 22.72px in Chromium and WebKit. See `edge-results.json` and [menu screenshot](screenshots/chromium-320-_meny.png). Adjust the logo's available width/scale or use a layout that reserves space for both controls.
- At 320px, the admin “Ny tenant” button ends at x=345, outside the viewport. Wrap the header row. [Screenshot](screenshots/admin-tenant-admins-320.png). The tenant table's own horizontal scrolling is intentional and is not counted as this defect.
- At 200% root-font sizing and a 390px viewport, the home about-content box is 412px wide and starts at x=-11. Global horizontal overflow hiding clips it. Correct minimum widths and padding rather than hiding the excess.
- A long article URL expands rich-text content to 1,590px inside a 308px region and is clipped. Add appropriate overflow wrapping to rich-text links/content. [Screenshot](screenshots/long-article-link.png).

### 13. Accessibility issues beyond the navigation/modal — medium

Evidence: `accessibility-results.json`, `admin-results.json`, `src/components/Seo.jsx:78`, `src/components/menu.css`, admin form components.

- The document language becomes `sv_SE`, which is invalid for HTML language tagging. Use `sv-SE` for `lang`; the Open Graph locale can remain `sv_SE`.
- The Instagram icon link lacks an accessible name.
- Login/reset each have two inputs without programmatically associated labels; profile has four.
- The tested menu manager has 12 unnamed icon buttons and tastings has 16. Give each an action-specific name.
- Thirteen menu text nodes fail contrast in both scanned widths, including small ingredient text at approximately 3.65:1 against black. Increase contrast to at least 4.5:1 for normal-size text.
- Several pages lack a main landmark, have duplicate banner landmarks or skip heading levels. Multiple page-level headings also warrant structural cleanup.
- Reduced-motion preference still leaves the `heroZoom` animation running. Respect that preference for the animation and carousel behavior.

Axe findings are supporting evidence, not a complete accessibility certification. Retest using keyboard and a screen reader after corrections.

### 14. Quill bullet formatting changes after sanitization — medium

Evidence: `src/utils/sanitizeHtml.js`, API sanitizer, `content-results.json`.

Quill represents bullets using an ordered-list element plus `data-list="bullet"`. Sanitization strips that attribute and Quill's styling hooks, leaving an ordinary ordered list. Published bullet content can become numbered. Convert editor-specific markup to semantic `ul`/`ol` HTML before sanitizing, and retain strict HTML safety rules. Test a saved editor-to-public round trip.

### 15. Tenant deactivation is not enforced on public reads — medium

Evidence: `platform-api/helpers/bottles.js:101`, tenant lookup query; `api-results.json`, “Disabled tenant remains readable”.

Tenant resolution does not reject `active: false`; the local route test returned HTTP 200 for a disabled tenant. If deactivation is intended to suspend the tenant site, enforce it on reads and writes and address cached responses. Review session handling too: deactivation should have a clearly defined effect on existing tenant sessions. The deployed tenant state was not inspected.

## Engineering and deployment follow-up

### 16. Current quality gates do not cover the application — medium

`npm run lint` exits successfully, but `eslint.config.js` configures `**/*.{ts,tsx}` while the application is JavaScript/JSX. That success does not establish that the application was linted. The separate audit configured JS/JSX rules explicitly: no errors for the selected correctness rules, and two hook-dependency warnings in `Dryck.jsx` near lines 310 and 328.

`npx tsc -b --pretty false` fails with TS18003 because the TypeScript configuration finds no source inputs. Decide whether to migrate to TypeScript or use deliberate JS checking, then make CI run the real configuration. Add focused regression tests for the defects above. The audit scripts collect observations and are not yet a maintained pass/fail CI test suite.

### 17. Dependencies need triage and updates

The root lockfile audit returned **21 advisories: 12 high, seven moderate and two low**. See `npm-audit.json` for dependency paths, affected ranges and advisory links. These include runtime and build-time dependencies; the counts do **not** mean 12 demonstrated exploitable production vulnerabilities. Assess the installed versions and actual feature use, update compatible versions and rerun the build and UI checks.

The backend has no committed lockfile. A fresh resolution of its declared dependencies reported zero vulnerabilities during installation, which does not establish the versions or security state of a deployed server. Commit and use a reviewed lockfile for reproducible installs.

### 18. Forwarded IP trust may allow rate-limit bypass — deployment-dependent

The local API test hit the configured three-request limit, then obtained HTTP 200 by changing `X-Forwarded-For`. This matters if callers can reach the API directly or the reverse proxy preserves caller-provided forwarding headers. Verify proxy sanitization and configure trusted proxies explicitly; use the resulting trusted client IP consistently. This is a confirmed local behavior, not proof of an exploitable production configuration.

### 19. Initial load includes avoidable work — medium

The production build succeeds on macOS but emits a 568.92kB JavaScript chunk, 172.25kB gzipped, and a chunk-size warning. Admin/editor modules are eagerly included. The nine carousel images total about 2.78MB in build output and are all rendered eagerly. Split admin/editor routes and avoid fetching every hero image immediately. Measure actual production loading and Core Web Vitals after changes; this audit did not produce a Lighthouse score or a real-user performance measurement.

### 20. Content and maintenance cleanup — low

The home page still says it is under construction, and the footer has a hard-coded 2025 copyright year. Confirm the intended launch copy. Opening hours and image references in structured data are hard-coded separately from CMS content, creating a drift risk. Review unused components/styles and broad global admin selectors, which make styling harder to reason about. These are cleanup items, separate from the confirmed data-loss and UI failures above.

## Checks that behaved correctly

- Normal public/auth fixtures rendered across all completed matrix combinations without runtime exceptions or visible broken images.
- News pagination changed from six cards to two; drink search returned the expected match and detail expansion worked.
- The tested menu anchor positioned the target below the fixed header.
- Booking and the tested admin editor dialogs fit at 320px with internal scrolling where needed.
- Unauthenticated writes returned 401; missing CSRF and cross-tenant writes returned 403 in the local API harness.
- A script tag in news content was removed by the API sanitizer while safe paragraph content remained. This is a focused check, not an exhaustive XSS assessment.
- SQL parameter binding and tenant-scoped constraints are present in the reviewed paths.

## Suggested repair order

1. Protect internal inventory data and prevent menu overwrite after load failures.
2. Fix case-sensitive imports, validate saved content and prevent whole-page crashes.
3. Repair landscape admin navigation and remove the drinks-list height cap.
4. Fix mobile navigation, booking semantics/validation and opening-hours normalization.
5. Address accessibility, rich-text formatting, remaining clipping and error states.
6. Correct lint/type configuration, triage dependencies and add regression checks; then repeat cross-browser testing, including Firefox and physical mobile devices.

## Evidence and rerunning

See [README.md](README.md) for the harness setup and commands. Machine-readable observations are in `responsive-results.json`, `interaction-results.json`, `admin-results.json`, `edge-results.json`, `content-results.json`, `api-results.json`, `accessibility-results.json` and `static-results.json`. Build/lint/type output and the dependency audit are saved alongside them. Screenshots are in `screenshots/`.
