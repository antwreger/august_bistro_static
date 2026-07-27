# August Bistro Project Map

This is a source-inspected handoff map for the August Bistro repo. It is based on the current workspace state, not on assumptions.

Verification performed:

- Inspected the repository file list with `rg --files`.
- Read the frontend entry points, page components, shared components, hooks, utilities, admin CMS components, backend routes/helpers, migrations, env examples, and deploy docs.
- Ran `npm run lint`; it exits successfully.
- Ran `npx eslint --print-config src/main.jsx`; it prints `undefined`, which means the current ESLint config does not apply rules to `.jsx` files.
- Ran `npx vite build --outDir /private/tmp/august-bistro-map-build --emptyOutDir`; it succeeds without touching `docs/`, with a chunk-size warning for the main JS bundle.
- Did not start `platform-api` against a database, because that requires real local/production database env.

Current dirty worktree observed before this document was created:

- Modified: `RESPONSIVE_DESIGN_PLAN.md`, `docs/index.html`, `src/aktuellt.css`, `src/components/MobileNav.jsx`, `src/dryck.css`, `src/index.css`
- Deleted/renamed/generated docs assets: `docs/assets/index-49zkDidm.css`, `docs/assets/index-CTSLQ6ZJ.js`
- Untracked generated docs assets: `docs/assets/index-BG0VvmxW.css`, `docs/assets/index-BSvtCAxi.js`

No code behavior was changed while creating this map.

## 1. Top-Level Architecture

The project is two applications in one repo:

- Frontend: Vite + React single-page app in `src/`.
- Backend API: Node.js + Express + PostgreSQL in `platform-api/`.
- Static production frontend output: `docs/`.
- Public static files copied into builds: `public/`.

Production topology documented by the repo:

- Inleed serves only the built frontend files from `docs/`.
- DigitalOcean runs `platform-api` as the API process.
- PostgreSQL runs on DigitalOcean.
- The frontend admin CMS lives in the same SPA under `/ab-admin-portal`, but all persistent CMS reads/writes go through `platform-api`.

External services used by the backend:

- PostgreSQL via `pg`.
- Resend email API for booking emails and admin password reset emails.
- DirectAdmin File Manager API for CMS image uploads.

## 2. Repository Structure

Important paths:

- `src/main.jsx`: React root, router, global CSS import, booking provider.
- `src/App.jsx`: public home page composition.
- `src/pages/`: routed public pages and admin route tree.
- `src/components/`: shared public UI components.
- `src/components/admin/`: admin CMS managers.
- `src/context/BookingContext.jsx`: global booking modal state.
- `src/utils/dataProvider.js`: frontend API adapter and content normalization.
- `src/utils/imageProcessing.js`: browser image resizing/compression for CMS uploads.
- `src/utils/sanitizeHtml.js`: frontend rich-text sanitizer.
- `platform-api/server.js`: Express process setup.
- `platform-api/routes/`: mounted API routes.
- `platform-api/helpers/`: database helpers, auth/session helpers, booking email helpers, DirectAdmin upload helpers.
- `platform-api/migrations/`: database schema migrations and dev seed.
- `docs/`: generated static build output.
- `public/`: favicons, `robots.txt`, `sitemap.xml`, `.htaccess`.

Notable unused or legacy surface:

- `src/pages/TenantTest.jsx` exists but is not routed from `src/main.jsx`.
- `src/components/BookingHero.jsx` exists but is not imported by the routed app. It references `./images/table.jpg`, which does not match the current image location, but that does not affect runtime while unused.
- `src/components/BookingSektion.jsx` exists but is not imported by the routed app.
- `src/data/*.js` contains old/static seed-like data, but no current source imports it. Current runtime reads the API through `src/utils/dataProvider.js`.
- `src/components/admin/manager.css`, `src/components/admin/menuManager.css`, `src/login.css`, `src/provningar.css`, and `src/style.css` are not imported by the current routed app. Many styles appear to have been merged into `src/admin.css` or `src/index.css`.
- `src/components/Hero.jsx` imports `./Hero.css`, while `rg --files` reports `src/components/hero.css`. The build succeeds on the current filesystem, but this should be checked on a case-sensitive filesystem.

## 3. Frontend Boot Flow

`src/main.jsx`:

- Creates the React root at `#root`.
- Wraps the app in `React.StrictMode`.
- Uses `BrowserRouter`.
- Mounts `ScrollToTop`.
- Wraps all routes in `BookingProvider`.
- Imports global styles from `src/index.css`.

Frontend routes:

- `/` -> `App`
- `/ab-admin-portal/*` -> `AdminRoutes`
- `/aktuellt` -> `Aktuellt`
- `/meny` -> `Meny`
- `/dryckesprovningar` -> `Dryckesprovningar`
- `/dryck` -> `Dryck`
- `/news/:id` -> `Blob` with `type="news"`
- `/tasting/:id` -> `Blob` with `type="tasting"`
- `/404` -> `ErrorPage` 404
- `/504` -> `ErrorPage` 504
- `*` -> `ErrorPage` 404

`src/App.jsx` home page composition:

- `Header`
- `MobileNav`
- `Hero`
- `OmAugustBistro`
- `SpritSektion`
- `Footer`

Global booking modal:

- `BookingProvider` owns `isOpen` and sanitized `prefill`.
- `useBooking()` exposes `openModal` and `closeModal`.
- `BookingModal` is always mounted by the provider and shown only when `open` is true.
- Accepted booking prefill keys: `booking_type`, `name`, `email`, `date`, `time`, `guests`, `special_needs`, `tastingTitle`.

## 4. Frontend Source Of Truth For Data

`src/utils/dataProvider.js` is the frontend data boundary.

Environment:

- `VITE_API_URL` is required. `getApiBaseUrl()` throws if missing or invalid.
- `VITE_TENANT_SLUG` controls public-site tenant reads and defaults to `a3d_dev`.
- Admin tenant writes use the tenant slug returned by `/api/admin/session` when signed in as a tenant admin.
- Master admin content editing falls back to `VITE_TENANT_SLUG` because master sessions have no tenant.

Request security:

- Admin/authenticated requests require HTTPS API URLs except in Vite dev for `localhost`, `127.0.0.1`, or `::1`.
- Admin session requests are sent with `credentials: 'include'`.
- Unsafe authenticated admin writes include the `X-Admin-CSRF` header when the frontend has a CSRF token.
- A `401` response clears frontend in-memory admin CSRF/session state.

Public content keys used by the app:

- `news`
- `menu`
- `tastings`
- `hours`

Current frontend content behavior:

- `loadNews()` reads `GET /api/public/:tenant/content/news`, normalizes arrays, and sanitizes news rich text.
- `saveNews()` sanitizes and writes `PUT /api/public/:tenant/content/news`.
- `loadMenu()` reads `content/menu`; `saveMenu()` writes `content/menu`.
- `loadTastings()` reads `content/tastings`; `saveTastings()` writes `content/tastings`.
- `getPublicHours()` reads `/hours`.
- `getAdminHours()` reads admin tenant `/hours`.
- `saveHours()` writes `content/hours`.
- `getBottles()` reads `/items` and maps generic API item rows to the legacy UI shape `{ whiskey, rums }`.
- `saveBottles()` maps `{ whiskey, rums }` back to generic item rows and calls `/items/replace`.
- `deleteTenantItem()` deletes one item by DB item id.
- `uploadCmsImage()` posts a binary image body to `/images/:scope`.
- `submitBookingRequest()` posts to `/bookings`.

Legacy synchronous getters:

- `getNews()` returns `[]`.
- `getTastings()` returns `[]`.
- `getMenu()` returns `[]`.
- `getHours()` returns an empty normalized hours object.

These are fallback/default helpers only; live content is API-backed.

## 5. Public Frontend Pages

`Header`:

- Uses `Logo`.
- Primary nav links to menu, about, dryck, dryckesprovningar, aktuellt, findus.
- `Boka` opens the booking modal through `useBooking()`.
- Contains an Instagram SVG link.
- Contains the hamburger button that `MobileNav` wires up by DOM id.

`MobileNav`:

- Finds `#hamburger` and `#primary-nav`.
- Creates/reuses `#nav-overlay`.
- Toggles `nav.open`, `burger.is-active`, `body.nav-open`, `aria-expanded`, and overlay visibility.
- Closes on overlay click, Escape, or nav link/button click.

`Hero` and `HeroCarousel`:

- Home hero uses rotating local images.
- Carousel waits for the first image decode/load before starting a 6s interval.
- Hero CTA links to `/meny#dynamic-menu` and `/dryck`.

`Menu`:

- Loads `loadMenu()` once.
- Renders sections as `{ title, items }`.
- Each item supports `name`, `price`, `ingredients`, and optional `addons`.
- If routed/hash-linked to `#dynamic-menu`, it scrolls after menu data loads.
- Booking CTA opens the modal.

`Aktuellt`:

- Loads `loadNews()`.
- Shows paginated cards, 6 per page.
- Cards link to `/news/:id`.
- Uses `BackgroundImage` with `src/images/enigma.webp`.
- The background section expands with the card grid so cards remain in normal document flow before the footer.

`Dryckesprovningar`:

- Loads `loadTastings()`.
- Shows paginated tasting cards, 6 per page.
- Cards link to `/tasting/:id`.
- Reuses the normal document-flow card-grid behavior from `Aktuellt`.
- Has a booking section that opens the modal.
- Includes `HittaOss` and then its own footer text, instead of the shared `Footer`.

`Dryck`:

- Loads `getBottles()` once.
- Supports query param `?category=whiskey` and `?category=rom`.
- Maintains category filter, search text, tag filters, and mobile collapsible column state.
- Renders whiskey and rum lists alphabetically by their composed display names from the mapped bottle UI shape.
- A selected category is split across two desktop columns; on mobile the continuation spacer is hidden while the divider between the two column segments remains visible.
- Expanded bottle details keep `Region/Land` in the left column and place `Buteljerad`, `Buteljerare`, then `Mer info` in the right column; all details return to one-column document order on mobile.
- Search checks many fields including name, age, ABV, cask, smokiness, distillery, region, country, importer, free text, bottler, style, and price.
- Tags are derived from loaded data: age ranges, country/region, style, smokiness, cask, distillery.

`Blob`:

- Used by both news and tasting detail routes.
- Loads all news or all tastings, then finds the item where `String(entry.id) === String(route id)`.
- News detail renders sanitized rich text from `item.content`; paragraph spacing follows the editor structure so single and intentionally blank lines render as entered.
- Tasting detail renders sanitized rich text from `item.details`, followed by its thumbnail.
- Tasting metadata is shown in the order date, time, price, and spots, with each complete metadata value using the site CTA color. Legacy records without a time show `Ej angivet`.
- News booking button opens a generic booking modal.
- Tasting booking button pre-fills `booking_type`, `date`, and `tastingTitle`.

`HittaOss`:

- Loads `getPublicHours()`.
- Falls back to `getHours()` if the API call fails.
- Displays address/contact static text and the first three hours lines plus extra lines.

`BookingModal`:

- Loads public hours once on mount.
- Validates browser form fields with custom Swedish validation messages.
- Sends `submitBookingRequest(form)`.
- On success, shows a success message and closes after 1200 ms.
- On 5xx error, shows a generic temporary failure message; otherwise shows the API error message.

## 6. Admin CMS Frontend

Admin route tree is in `src/pages/Admin.jsx`.

Top-level admin paths:

- `/ab-admin-portal/login`
- `/ab-admin-portal/reset-password?token=...`
- `/ab-admin-portal/` protected dashboard
- `/ab-admin-portal/news`
- `/ab-admin-portal/menu`
- `/ab-admin-portal/bottles`
- `/ab-admin-portal/tastings`
- `/ab-admin-portal/hours`
- `/ab-admin-portal/profile` tenant-admin only
- `/ab-admin-portal/tenant-admins` master-admin only
- The shared admin content area is the vertical scroll container on mobile, including the news and tasting managers, while the outer dashboard viewport remains fixed.

Admin page behavior:

- `AdminRoutes` injects `<meta name="robots" content="noindex, nofollow">` while mounted.
- `Protected` calls `getAdminSession()` once. If valid, it provides the session through React context. If invalid, it redirects to login.
- `DashboardLayout` renders sidebar nav and logout.
- `MasterOnly` redirects non-master users to `/ab-admin-portal/news`.
- `TenantOnly` redirects master users to `/ab-admin-portal/tenant-admins`.

Login:

- Calls `loginAdmin(username, password)`.
- On success navigates to `/ab-admin-portal`; the nested index redirects to `news`.
- On failure shows a generic Swedish login error.
- Forgot-password modal calls `requestAdminPasswordReset(email)`.
- Reset request always displays the same generic success message, matching backend behavior.

Password reset:

- Requires a `token` query param.
- Validates matching password confirmation and minimum 8 characters client-side.
- Calls `confirmAdminPasswordReset(token, password)`.
- Success links back to login.
- Invalid/expired/used errors show a message and link back to login.

### Admin: Aktuellt (`NewsManager`)

Data:

- Loads `loadNews({ admin: true })`.
- Saves whole `news` array with `saveNews(updatedNews)`.
- New item ids are `Date.now()` numbers stored inside the JSON content array.
- Existing item detection treats null/undefined/empty id as new.
- Clicking a news manager card opens its preview; action buttons stop propagation and retain their individual actions.

Editor:

- Uses `react-quill-new`.
- Toolbar supports headers, bold/italic/underline/strike/blockquote, ordered/bullet lists, indent, link, image, clean.
- Image toolbar selection creates a temporary file input.
- Paste/drop of image files is intercepted.
- Images are optimized in-browser with `TEMP_DB_INLINE_IMAGE_OPTIONS`.
- Optimized images are uploaded through `uploadCmsImage(blob, 'news')`.
- Saved rich text stores hosted image URLs.
- On save, `normalizeEmbeddedImages()` also rewrites existing data URL or blob image sources to uploaded hosted URLs.
- Preview sanitizes rich text before rendering.

Backend write target:

- `PUT /api/public/:adminTenant/content/news`

Backend also sanitizes `news` content before storing.

### Admin: Matmeny (`FoodMenuManager`)

Data:

- Loads `loadMenu({ admin: true })`.
- Saves whole `sections` array with `saveMenu(newSections)`.
- Shape is `{ title, items: [{ name, price, ingredients, addons? }] }`.

Features:

- Add/delete/move sections.
- Explicit section title editing with Save/Cancel.
- Section title shortcuts: Enter saves; Escape cancels.
- Add/edit/delete items.
- Addons are edited as newline text and stored as an array when non-empty.

Backend write target:

- `PUT /api/public/:adminTenant/content/menu`

### Admin: Dryckeslista (`BottleManager`)

Data:

- Loads `getBottles({ activeOnly: false, admin: true })`.
- This reads generic API rows and maps them to `{ whiskey, rums }`.
- Saves through `saveBottles(newData)`, which sends both whiskey and rum lists to `/items/replace`.
- Delete uses `deleteTenantItem(id)`, not whole-list replacement.

Important persistence behavior:

- `saveBottles()` maps UI fields to generic items with categories `whiskey` and `rum`.
- `/items/replace` deletes all existing items in the categories present in the request, then inserts the supplied items.
- The insert path does not preserve item IDs. New DB UUIDs are generated, then `BottleManager` reloads.
- New unsaved UI items use `Date.now()` as a temporary id.
- Deleting one item calls the backend item delete endpoint and may delete the category too if it was the last item.

UI fields:

- Bottle identity is edited as `destilleri`, `serie`, and `flaska`. Saving composes the existing `namn` display value from those non-empty fields in that order.
- Other editable fields are `pris`, `ålder`, `procent`, `fat`, `rökighet`, `region`, `land`, `buteljerad`, `buteljerare`, `fritext`, `stil`, and the admin-only inventory field `lagerantal`.
- `importör` remains mapped for stored-data compatibility but is not exposed by `BottleManager`.
- The Whiskey and Rom tabs show counts from their loaded admin collections.
- Collapsed bottle rows use two left-aligned lines: the composed name, then age/ABV/price/inventory metadata. Numeric ages receive a presentation-only `år` suffix.
- `lagerantal` is stored in the existing item `metadata` JSONB object, shown in `BottleManager`, and never rendered by the customer-facing `Dryck` list.

Backend write/delete targets:

- `PUT /api/public/:adminTenant/items/replace`
- `DELETE /api/public/:adminTenant/items/:itemId`

### Admin: Dryckesprovningar (`TastingManager`)

Data:

- Loads `loadTastings({ admin: true })`.
- Saves whole `items` array with `saveTastings(newData)`.
- New item ids are `Date.now()` numbers stored inside the JSON content array.

Fields:

- `title`, `date`, `time`, `excerpt`, `details`, `price`, `spots`, `thumbnail`.
- `time` is selected in 15-minute intervals.
- `price` and `spots` are converted to numbers on save.
- `details` uses `react-quill-new` with headings, inline formatting, blockquotes, lists, indentation, links, and clean formatting.
- Existing plain-text tasting descriptions are converted to equivalent paragraph HTML when loaded.
- Tasting rich text is sanitized before storage and again before public rendering.
- Empty Quill paragraphs are normalized to `<p><br></p>` so intentional blank lines retain their height, and public rich text uses Quill's line-height.
- Tasting manager expansion uses a per-row UI key so opening one card cannot expand sibling cards with a missing or duplicate persisted id.
- The tasting grid aligns cards to the start so a card beside an expanded preview does not stretch to the same height.
- The single expanded or edited tasting card spans the full manager grid width and temporarily replaces the rest of the tasting list; closing or cancelling it restores the responsive multi-column grid.
- News and tasting previews use a single top-right X close control; clicking preview content does not close either preview.
- Tasting card price and places metadata use the site CTA color.
- Expanded tasting previews show excerpt and rich-text details without the `Utdrag:` and `Detaljer:` labels.

Images:

- Thumbnail uploads are optimized with `TEMP_DB_THUMBNAIL_IMAGE_OPTIONS`.
- File upload immediately optimizes and uploads, then stores a hosted URL in `formData.thumbnail`.
- A selected or existing thumbnail can be removed from the tasting before saving.
- If `thumbnail` is still a data URL at submit time, submit optimizes/uploads it before saving.

Backend write target:

- `PUT /api/public/:adminTenant/content/tastings`

### Admin: Öppettider (`HoursManager`)

Data:

- Loads `getAdminHours()`.
- Falls back to `getHours()` if load fails.
- Saves through `saveHours(data)`.

Shape:

- `line1`
- `line2`
- `line3`
- `extraLines`
- `lines` is generated by the data provider when persisting/normalizing.

Backend write target:

- `PUT /api/public/:adminTenant/content/hours`

### Admin: Profil (`ProfileManager`)

Only tenant admins can access this route in the UI.

Data/actions:

- Loads `getAdminProfile()`.
- Saves username/email with `updateAdminProfile(username, adminEmail)`.
- Updates password with `updateAdminPassword(currentPassword, newPassword)`.
- The new password field is prefilled client-side with a readable random password.
- If username/email fields changed while updating the password, the password update runs first, then profile update runs.

Backend targets:

- `GET /api/admin/profile`
- `PUT /api/admin/profile`
- `PUT /api/admin/profile/password`

### Admin: Tenant Management (`TenantAdminManager`)

Only master admin can access this route in the UI and backend.

Data/actions:

- Loads `getTenantAdmins()`.
- Creates tenant with `createTenant(slug, name)`.
- Updates tenant display name and active flag with `updateTenant(tenantId, name, active)`.
- Creates/updates tenant admin username/email with `saveTenantAdmin(tenantId, username, adminEmail)`.
- Sends reset link with `sendTenantAdminPasswordReset(tenantId)`.

Important:

- Tenant deletion is not implemented.
- Tenant admin password is never displayed or set directly in the UI.
- Creating a missing tenant admin stores a hidden random temporary password and, when email is present, sends a reset link.
- The `active` flag is editable here. See the backend note below: current public/backend tenant lookup does not enforce `active = true`.

Backend targets:

- `GET /api/admin/tenants`
- `POST /api/admin/tenants`
- `PUT /api/admin/tenants/:tenantId`
- `GET /api/admin/tenants/:tenantId/admin`
- `PUT /api/admin/tenants/:tenantId/admin`
- `POST /api/admin/tenants/:tenantId/admin/reset-password`

## 7. Backend Boot Flow

`platform-api/server.js`:

- Loads env with `import 'dotenv/config'`.
- Creates Express app.
- Reads `PORT`, default `3001`.
- Reads `JSON_BODY_LIMIT`, default `5mb`.
- Parses `CORS_ORIGINS` with `parseCorsOrigins()`.
- Sets `trust proxy` to `1`.
- Enables compression.
- Enables CORS with credentials and exact origin allowlist.
- Handles all CORS preflight with `app.options('*', cors(corsOptions))`.
- Adds security headers:
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- Installs global JSON parser.
- Mounts:
  - health routes at root
  - admin routes under `/api/admin`
  - public routes under `/api/public`

`platform-api/db.js`:

- Creates one `pg.Pool`.
- Reads `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`.
- `checkDbConnection()` opens a client, runs `SELECT 1`, and releases.

`platform-api/helpers/cors.js`:

- Splits comma-separated origins.
- Trims blanks.
- Throws if `*` is included.

## 8. Backend Public API

Mounted at `/api/public`.

Public GET behavior:

- `router.use(limitPublicReadRequests)` applies to all public routes, but only enforces quota for `GET`.
- General GET quota default: 120 requests per IP per 60s.
- Large-list quota default: 30 requests per IP per 60s for `/:tenant/items`.
- Successful public JSON GET responses send `Cache-Control: public, max-age=60, stale-while-revalidate=600`.
- In-process cache TTL defaults to 10 minutes if env is absent or invalid.
- Cache keys include tenant, scope, and sometimes variant.
- Writes/delete operations invalidate cache generations for affected scopes.
- Cache is process-local memory.

Public route map:

- `GET /api/public/:tenant/items`
  - Query params: `category`, `activeOnly`.
  - `activeOnly` defaults to true unless query is exactly `activeOnly=false`.
  - Uses `getItemsByTenant()`.
  - Cache scope `items`.

- `GET /api/public/:tenant/categories`
  - Uses `getCategoriesByTenant()`.
  - Cache scope `categories`.

- `GET /api/public/:tenant/content`
  - Returns all content rows for tenant.
  - Uses `getTenantContents()`.
  - Cache scope `content`.

- `GET /api/public/:tenant/content/:key`
  - Returns one tenant content blob.
  - Uses `getTenantContent()`.
  - Cache scope `content` with key variant.

- `GET /api/public/:tenant/hours`
  - Alias for content key `hours`.
  - Uses `getTenantContent(pool, tenant, 'hours')`.
  - Cache scope `hours`.

- `POST /api/public/:tenant/bookings`
  - Public route.
  - Requires tenant to exist.
  - Normalizes and validates booking payload.
  - Rate-limits by IP and email per tenant.
  - Sends booking email through Resend.
  - Returns `202 { ok: true }` on accepted send.

- `POST /api/public/:tenant/images/:scope`
  - Despite being under `/api/public`, this requires admin auth and tenant access.
  - Uses raw body parser for image content types only.
  - Supported scopes: `news`, `tastings`.
  - Uses DirectAdmin upload helper.
  - Returns hosted public URL, MIME type, and byte size.

- `PUT /api/public/:tenant/items/replace`
  - Requires admin auth, CSRF, and tenant access.
  - Body must include `items[]`.
  - Calls `replaceItemsByTenant()`.
  - Invalidates `items` and `categories`.

- `PUT /api/public/:tenant/content/:key`
  - Requires admin auth, CSRF, and tenant access.
  - Body must include `value`.
  - Sanitizes `news` values server-side.
  - Calls `upsertTenantContent()`.
  - Invalidates `content`, plus `hours` if key is `hours`.

- `PUT /api/public/:tenant/hours`
  - Requires admin auth, CSRF, and tenant access.
  - Writes content key `hours`.
  - Accepts either `{ value }` or a direct body.
  - Invalidates `content` and `hours`.

- `DELETE /api/public/:tenant/items/:itemId`
  - Requires admin auth, CSRF, and tenant access.
  - Calls `deleteItemByTenant()`.
  - Invalidates `items` and `categories`.

- `DELETE /api/public/:tenant/content/:key`
  - Requires admin auth, CSRF, and tenant access.
  - Calls `deleteTenantContent()`.
  - Invalidates `content`, plus `hours` if key is `hours`.

- `DELETE /api/public/:tenant/hours`
  - Requires admin auth, CSRF, and tenant access.
  - Deletes content key `hours`.
  - Invalidates `content` and `hours`.

Tenant access rule:

- Master admin sessions can access any tenant slug.
- Tenant admin sessions can access only `req.params.tenant === req.admin.tenantSlug`.
- Other cases get `403 Tenant admin access denied`.

Important verified mismatch:

- `public.tenants.active` exists and can be edited in master tenant management.
- The public tenant lookup in `platform-api/helpers/bottles.js` selects by slug only and does not filter `active = true`.
- Therefore, based on current code, inactive tenants are still readable/writable through the normal API as long as the slug exists and auth rules pass.

## 9. Backend Admin API

Mounted at `/api/admin`.

Admin-wide behavior:

- All admin route responses set `Cache-Control: no-store`.
- Login failures are rate-limited by both IP and username.
- Password reset requests are rate-limited by IP and email.
- Password reset confirmations are rate-limited by IP.

Admin route map:

- `POST /api/admin/password-reset/request`
  - Public route, no session required.
  - Body: `{ email }`.
  - Always returns generic success.
  - If a DB tenant admin email matches, stores a reset token hash and attempts to send email.
  - Email send errors are logged but not exposed to the requester.
  - Master admin env email is not resettable through this path unless also stored in `public.admin_auth.admin_email`.

- `POST /api/admin/password-reset/confirm`
  - Public route, no session required.
  - Body: `{ token, password }`.
  - Validates token hash, expiry, unused status, and password minimum length.
  - Updates password hash.
  - Marks reset token used.
  - Increments `token_version`.

- `POST /api/admin/login`
  - Body: `{ username, password }`.
  - Auth flow:
    - Try matching DB-backed tenant admin profiles first.
    - If admin_auth table exists and is empty, allow bootstrap tenant admin credentials from `TENANT_ADMIN_DEFAULT_*` and create the DB row.
    - Then try env-only master credentials from `ADMIN_USER` / `ADMIN_PASS`.
  - On success, sets HttpOnly cookie and returns session payload with CSRF token.

- `POST /api/admin/logout`
  - Clears admin session cookie.

- `GET /api/admin/session`
  - Verifies cookie token.
  - Returns session payload and CSRF token.
  - Clears cookie and returns 401 if invalid.

- `GET /api/admin/tenants`
  - Master only.
  - Lists tenants with admin summary.

- `POST /api/admin/tenants`
  - Master only + CSRF.
  - Creates tenant with slug and name.

- `PUT /api/admin/tenants/:tenantId`
  - Master only + CSRF.
  - Updates tenant display name and active flag.

- `GET /api/admin/tenants/:tenantId/admin`
  - Master only.
  - Returns one tenant with admin summary.

- `PUT /api/admin/tenants/:tenantId/admin`
  - Master only + CSRF.
  - Creates/updates tenant admin username and email.
  - If creating a missing admin with email, sends reset email.

- `POST /api/admin/tenants/:tenantId/admin/reset-password`
  - Master only + CSRF.
  - Sends reset link to stored tenant admin email.

- `GET /api/admin/profile`
  - Requires admin auth.
  - Helper requires tenant admin session; master sessions receive tenant-admin-required error.

- `PUT /api/admin/profile`
  - Requires tenant admin session + CSRF.
  - Updates username and admin email.
  - Increments token version and returns a fresh session.

- `PUT /api/admin/profile/password`
  - Requires tenant admin session + CSRF.
  - Validates current password.
  - Saves new password hash.
  - Increments token version and returns a fresh session.

- `POST /api/admin/profile/password`
  - Requires admin auth but always returns 405 with a message directing users to reset/update flows.

## 10. Backend Auth And Sessions

Auth helper: `platform-api/helpers/adminAuth.js`.

Credential sources:

- Master admin:
  - Env-only: `ADMIN_USER`, `ADMIN_PASS`, `ADMIN_EMAIL`.
  - Not stored in DB.
  - Not editable from CMS.
  - Not resettable through forgot-password.

- Tenant admins:
  - Stored in `public.admin_auth`.
  - Associated to `public.tenants` by `tenant_id`.
  - One tenant admin per tenant is enforced by a unique partial index on `tenant_id`.
  - Editable from master tenant management or from the tenant admin profile.

Password hashing:

- Uses Node `crypto.scrypt`.
- Stored format: `scrypt:<salt>:<hash>`.
- Salt is 16 random bytes encoded base64url.
- Hash key length is 64 bytes.

Reset tokens:

- Plain reset token is random 32 bytes encoded hex.
- DB stores SHA-256 hex hash only.
- Token expiry defaults to 30 minutes unless `ADMIN_RESET_TOKEN_TTL_MS` is set.
- Confirming a reset increments `token_version`, which invalidates old tenant sessions.

Session tokens:

- Stored in cookie named `august_admin_session`.
- Cookie is HttpOnly, `sameSite: 'lax'`, `path: '/'`.
- Cookie `secure` is true for HTTPS or non-local requests.
- Token format is `<base64url JSON payload>.<HMAC signature>`.
- HMAC uses `ADMIN_SESSION_SECRET`.
- Tenant token payload includes account type, profile id, tenant id/slug, username, token version, CSRF token, and expiry.
- Master token payload includes account type, username, CSRF token, and expiry.

CSRF:

- Unsafe methods are `DELETE`, `PATCH`, `POST`, `PUT`.
- `requireAdminAuth` verifies `x-admin-csrf` against the token payload for unsafe methods.
- Frontend sends `X-Admin-CSRF`; Express lowercases headers, so backend reads `x-admin-csrf`.

## 11. Backend Data Helpers

`platform-api/helpers/bottles.js` is the tenant data helper despite the name.

Tenant lookup:

- `requireTenant(pool, tenantSlug)` loads from `public.tenants` by slug.
- Current query selects `id`, `slug`, `name`; it does not select or enforce `active`.

Items:

- `getItemsByTenant()` joins `public.items` with `public.categories`.
- Filters by tenant.
- Optional active filter.
- Optional category filter matches category name or slug case-insensitively.
- Orders by category sort/name, then item sort/name.

Categories:

- `getCategoriesByTenant()` returns tenant categories ordered by sort order/name.

Content:

- `getTenantContent()` returns one `tenant_content` row or throws `CONTENT_NOT_FOUND`.
- `getTenantContents()` returns all content rows by key.
- `upsertTenantContent()` inserts/updates JSONB `value`.
- `deleteTenantContent()` deletes one content key or throws `CONTENT_NOT_FOUND`.

Replacing items:

- `replaceItemsByTenant()` normalizes incoming items.
- Incoming rows missing category, category key, or name are filtered out.
- Categories are described from incoming data.
- Existing matching categories are looked up by lower name or slug.
- Existing canonical categories get slug/sort order updated, but the category `name` itself is not updated on existing rows.
- Duplicate matching categories are deleted.
- Items in categories present in the payload are deleted.
- New item rows are inserted with DB-generated ids.
- Categories not present in the payload are untouched.

Deleting items:

- Validates item id as UUID.
- Deletes one item within the tenant.
- If no items remain in that item category, deletes the category row.

## 12. Booking Email Flow

Helper: `platform-api/helpers/bookings.js`.

Booking request:

- Validates required fields: name, email, date, time, guests.
- Email must look like an email address.
- `booking_type` defaults to `middag`.
- Booking type labels:
  - `middag` -> `Middag / bordsbokning`
  - `dryckesprovning` -> `Dryckesprovning`
  - `sprit-whiskey` -> `Dryckesprovning`
  - `sprit-rom` -> `Dryckesprovning`
- Formats date/time and sent-at time for Swedish locale / Europe Stockholm.
- Sends text-only email through Resend.
- `reply_to` is the booking customer's email.

Required booking env:

- `RESEND_API_KEY`
- `BOOKING_FROM_EMAIL`
- `BOOKING_ADMIN_EMAIL`

Optional booking env:

- `BOOKING_FROM_NAME`, default `August Bistro`
- `RESEND_REQUEST_TIMEOUT_MS`, default 10000
- `BOOKING_RATE_LIMIT_WINDOW_MS`, default 60000
- `BOOKING_RATE_LIMIT_MAX_REQUESTS`, default 5

Admin reset email:

- Uses the same Resend post helper.
- From email is `AUTH_FROM_EMAIL` or fallback `BOOKING_FROM_EMAIL`.
- Requires `ADMIN_RESET_LINK_BASE_URL`.
- Adds `?token=...` to that URL.

## 13. CMS Image Upload Flow

Frontend:

- Browser optimizes images before upload.
- News inline default options:
  - max width 1000
  - max height 1000
  - max bytes 140 KiB-ish (`143360` from env example)
  - preferred WebP
- Tasting thumbnail default options:
  - max width 1000
  - max height 700
  - max bytes 120 KiB-ish (`122880` from env example)
  - preferred WebP

Backend route:

- `POST /api/public/:tenant/images/:scope`
- Requires admin auth + CSRF + tenant access.
- Parses raw image body, not JSON.
- Supported MIME types:
  - `image/avif`
  - `image/gif`
  - `image/jpeg`
  - `image/png`
  - `image/webp`

DirectAdmin helper:

- Required env:
  - `DIRECTADMIN_API_URL`
  - `DIRECTADMIN_USERNAME`
  - `DIRECTADMIN_LOGIN_KEY`
  - `DIRECTADMIN_UPLOAD_ROOT_DIR`
  - `DIRECTADMIN_PUBLIC_BASE_URL`
- Optional env:
  - `DIRECTADMIN_UPLOAD_TIMEOUT_MS`, default 15000
- Creates directory through `POST /api/filemanager-actions/mkdir`.
- Uploads file through `POST /api/filemanager-actions/upload`.
- Uses Basic auth with username/login key.
- Stores files under `<root>/<tenantId>/<scope>/`.
- Public URL is `<DIRECTADMIN_PUBLIC_BASE_URL>/<tenantId>/<scope>/<filename>`.
- Filename format: `<scope>-<Date.now()>-<random hex>.<extension>`.

Node runtime note:

- The helper uses global `fetch`, `FormData`, and `Blob`. The repo does not declare an explicit Node engine, so the deployment Node version must support these globals.

## 14. Database Schema And Migrations

Migration order documented by README:

1. `001_init.sql`
2. `002_categories_items.sql`
3. `003_tenant_content.sql`
4. `006_drop_legacy_bottles.sql` for upgrades from old bottles schema
5. `007_admin_auth.sql`
6. `008_admin_password_reset.sql`
7. `009_tenant_admins.sql`
8. `010_tenant_active.sql`
9. `005_seed_dev_tenant.sql` optional local/dev seed

Tables:

`public.tenants`:

- `id uuid primary key default uuid_generate_v4()`
- `slug text unique not null`
- `name text not null`
- `created_at timestamptz default now()`
- `active boolean not null default true` added by migration 010

`public.categories`:

- Composite primary key `(tenant_id, id)`.
- `tenant_id uuid references tenants(id) on delete cascade`
- `id uuid default uuid_generate_v4()`
- `name text not null`
- `slug text`
- `sort_order int default 0`
- timestamps
- unique `(tenant_id, name)`
- index `(tenant_id, sort_order, name)`

`public.items`:

- Composite primary key `(tenant_id, id)`.
- `tenant_id uuid references tenants(id) on delete cascade`
- `id uuid default uuid_generate_v4()`
- `category_id uuid not null`
- composite FK `(tenant_id, category_id)` to `categories`
- `name text not null`
- `description text`
- `price_text text`
- `is_active boolean default true`
- `sort_order int default 0`
- `metadata jsonb default '{}'`
- timestamps
- index `(tenant_id, category_id, sort_order, name)`
- GIN index on metadata

`public.tenant_content`:

- Primary key `(tenant_id, key)`.
- `tenant_id uuid references tenants(id) on delete cascade`
- `key text not null`
- `value jsonb not null default '{}'`
- timestamps
- index `(tenant_id, key)`

`public.admin_auth`:

- `id text primary key`
- `username text not null`
- `password_hash text not null`
- `token_version int not null default 1`
- timestamps
- `admin_email text`
- reset token hash/expiry/used fields
- `tenant_id uuid references tenants(id) on delete cascade`
- unique partial index on `tenant_id where tenant_id is not null`
- index on `username`

Dev seed:

- Seeds tenant `dev_tenant`.
- Seeds categories `Whiskey` and `Rum`.
- Seeds sample whiskey/rum items.
- Seeds `hours` content.

Production tenant note from docs:

- Production public tenant slug is `a3d_dev`.
- Frontend production `VITE_TENANT_SLUG` must match that slug.

## 15. Frontend To Backend Crosswalk

Public content:

- `loadNews()` -> `GET /api/public/:tenant/content/news`
- `saveNews()` -> `PUT /api/public/:adminTenant/content/news`
- `loadMenu()` -> `GET /api/public/:tenant/content/menu`
- `saveMenu()` -> `PUT /api/public/:adminTenant/content/menu`
- `loadTastings()` -> `GET /api/public/:tenant/content/tastings`
- `saveTastings()` -> `PUT /api/public/:adminTenant/content/tastings`
- `getPublicHours()` -> `GET /api/public/:tenant/hours`
- `getAdminHours()` -> `GET /api/public/:adminTenant/hours`
- `saveHours()` -> `PUT /api/public/:adminTenant/content/hours`

Items/bottles:

- `getBottles()` -> `GET /api/public/:tenant/items`
- Admin `getBottles({ activeOnly: false, admin: true })` -> `GET /api/public/:adminTenant/items?activeOnly=false`
- `saveBottles()` -> `PUT /api/public/:adminTenant/items/replace`
- `deleteTenantItem()` -> `DELETE /api/public/:adminTenant/items/:itemId`

Booking:

- `submitBookingRequest()` -> `POST /api/public/:tenant/bookings`

CMS images:

- `uploadCmsImage(blob, 'news')` -> `POST /api/public/:adminTenant/images/news`
- `uploadCmsImage(blob, 'tastings')` -> `POST /api/public/:adminTenant/images/tastings`

Admin auth/profile/tenants:

- `loginAdmin()` -> `POST /api/admin/login`
- `getAdminSession()` -> `GET /api/admin/session`
- `logoutAdmin()` -> `POST /api/admin/logout`
- `requestAdminPasswordReset()` -> `POST /api/admin/password-reset/request`
- `confirmAdminPasswordReset()` -> `POST /api/admin/password-reset/confirm`
- `getAdminProfile()` -> `GET /api/admin/profile`
- `updateAdminProfile()` -> `PUT /api/admin/profile`
- `updateAdminPassword()` -> `PUT /api/admin/profile/password`
- `getTenantAdmins()` -> `GET /api/admin/tenants`
- `getTenantAdmin()` -> `GET /api/admin/tenants/:tenantId/admin`
- `createTenant()` -> `POST /api/admin/tenants`
- `updateTenant()` -> `PUT /api/admin/tenants/:tenantId`
- `saveTenantAdmin()` -> `PUT /api/admin/tenants/:tenantId/admin`
- `sendTenantAdminPasswordReset()` -> `POST /api/admin/tenants/:tenantId/admin/reset-password`

## 16. Build, Deploy, And Env

Root `package.json`:

- `npm run dev` -> Vite dev server.
- `npm run build` -> Vite build to `docs/`.
- `npm run lint` -> ESLint.
- `npm run preview` -> Vite preview.
- `npm run deploy` -> `gh-pages --nojekyll -d docs -b docs`.

Backend `platform-api/package.json`:

- `npm run start` -> `node server.js`.
- `npm run dev` -> `node server.js`.

Vite config:

- React plugin only.
- Build output `docs`.
- `emptyOutDir: true`.

Frontend production env example:

- `VITE_API_URL=https://api.augustbistro.se`
- `VITE_TENANT_SLUG=your_tenant_slug`
- CMS image optimizer options.

Backend env examples include:

- Port and Postgres credentials.
- CORS origin allowlist.
- JSON and image upload body limits.
- Public cache/rate-limit config.
- Master admin env credentials.
- Tenant admin bootstrap credentials.
- Session secret/TTL/login rate limit/reset TTL.
- DirectAdmin upload config.
- Resend booking/reset email config.

Deploy docs say:

- Build frontend locally.
- Upload only `docs/` contents to Inleed web root.
- Sync only `platform-api/` to DigitalOcean.
- Run migrations before restarting API when schema changes.
- Restart managed process via PM2/systemd outside this repo.

Static host support:

- `public/.htaccess` and copied `docs/.htaccess` rewrite unknown frontend routes to `/index.html`.
- It also declares `ErrorDocument 404 /404` and `ErrorDocument 504 /504`.
- Static security headers include `X-Frame-Options: DENY`.

Robots/sitemap:

- `robots.txt` allows normal crawling but disallows admin/error routes.
- It blocks several AI/training crawlers voluntarily.
- `sitemap.xml` lists stable public routes only.

## 17. Verification And Current Risks

Verified working in current workspace:

- `npm run lint` exits 0.
- Temporary Vite build to `/private/tmp/august-bistro-map-build` succeeds.

Verification limitations:

- ESLint currently does not apply to `.jsx` files; `--print-config src/main.jsx` returns `undefined`.
- Backend server and API routes were not runtime-tested because no DB/env was started for this mapping.
- Production DirectAdmin and Resend integrations were source-traced only, not called.

Observed risks or handoff notes:

- `public.tenants.active` is editable but not enforced by public tenant lookup. If backend porting expects disabled tenants to become inaccessible, add explicit active checks.
- `docs/` is dirty and contains generated asset churn. Avoid running a normal `npm run build` unless you intend to replace `docs/`.
- Root `.gitignore` ignores `.env.example` and `package-lock.json`, but root `package-lock.json` is tracked. `platform-api/package-lock.json` is not present.
- `src/components/Hero.jsx` imports `./Hero.css` while the listed source file is `src/components/hero.css`; verify on a case-sensitive filesystem.
- `BookingHero.jsx` references a non-existing relative image path but appears unused.
- `replaceItemsByTenant()` does not preserve item ids during bottle saves and does not update existing category names, only slug/sort order.
- The app stores news/tasting/menu/hours content as JSON blobs in `tenant_content`, not normalized tables.
- News and tasting JSON ids are client-generated `Date.now()` numbers.
- Public detail pages find news/tasting entries by loading the entire array and matching ids client-side.
- The admin CMS image upload route is under `/api/public`, but it is not public in behavior; it requires admin cookie and CSRF.
- `VITE_` env values are public browser bundle values. No admin passwords should be added there.
