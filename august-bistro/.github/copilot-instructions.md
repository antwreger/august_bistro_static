# Copilot / AI agent instructions — August Bistro (static site)

Purpose: short, actionable guidance so an AI coding agent can be immediately productive.

Overview
- This is a simple single-page static site. The entry point is [index.html](index.html).
- No build tooling or package.json — JS lives in `helpers/`, CSS in `CSS/`, assets in `images/`.
- Primary runtime responsibilities are client-side: menu fetching/parsing, small UI helpers (nav/carousel/fade effects), and a booking form that posts to Web3Forms.

Key files to read first (examples)
- Site shell: [index.html](index.html)
- Dynamic menu loader and parser: [helpers/menu.js](helpers/menu.js) — this contains the Google Doc PUB_URL, caching, and parsing logic.
- Mobile navigation toggle: [helpers/mobileNav.js](helpers/mobileNav.js) — looks for `#hamburger`, `#primary-nav`, `#nav-overlay`.
- Hero background carousel: [helpers/carousel.js](helpers/carousel.js) — images listed inline (images/carousel/*).
- Fade helpers: [helpers/fadeOnScroll.js](helpers/fadeOnScroll.js) and [helpers/fadeOnHeader.js](helpers/fadeOnHeader.js) — classes `fade-on-scroll` and `fade-near-header-text` are used in templates.
- Styles: [CSS/style.css](CSS/style.css) and [CSS/menu.css](CSS/menu.css).

Important runtime patterns (do not refactor without checking behavior)
- Dynamic menu flow (see `helpers/menu.js`):
  - Lazy-loaded using `IntersectionObserver` when `#meny` intersects the viewport.
  - Fetches a Google Doc published URL via a readable proxy: the file uses `r.jina.ai/http://...` to convert the doc into plaintext.
  - Results are cached in `localStorage` under key `dynamicMenu_raw_v1` and compared with a non-crypto hash (function `menuHash`) to decide re-rendering.
  - On fetch failure it shows a static fallback in [index.html](index.html) (`#static-menu`).
  - If you change the menu source, update the `PUB_URL` constant in [helpers/menu.js](helpers/menu.js).

- Accessibility & controls:
  - Mobile menu toggling is aria-aware: `hamburger` button toggles `aria-expanded` and focuses the first link.
  - Booking form posts to `https://api.web3forms.com/submit` with a placeholder `access_key` in [index.html](index.html) — replace with the real key before production.

Project conventions and patterns
- No external JS frameworks; helpers are tiny and use `DOMContentLoaded` and `defer` scripts.
- Prefer DOM-ready, self-contained functions (IIFEs or named init functions) rather than global build pipelines.
- Image assets are referenced directly from `images/` and some important lists (carousel) are inline in code.

How to run & debug locally
- This is a static site — open [index.html](index.html) in a browser for quick checks, but some features (fetch of remote doc) require serving over HTTP.
- Quick local server (macOS):
  - `python3 -m http.server 8000` then open `http://localhost:8000`.
  - Or `npx serve .` if `node` is available.
- Debugging tips:
  - Open DevTools → Console/Network. Look for requests to `r.jina.ai/http://...` when the menu lazy-loads.
  - If menu doesn't appear: check `localStorage.dynamicMenu_raw_v1` and network timeouts (fetch timeout = 7000ms in `fetchWithTimeout`).

Typical edits & safe shortcuts
- To change the published menu source: edit `PUB_URL` in [helpers/menu.js](helpers/menu.js) and clear `localStorage.dynamicMenu_raw_v1` in the console.
- To adjust carousel images or timing: edit the array and `interval` in [helpers/carousel.js](helpers/carousel.js).
- To change mobile nav behavior: edit [helpers/mobileNav.js](helpers/mobileNav.js) — it uses minimal DOM APIs and toggles `nav-open` on `<body>`.

What NOT to change blindly
- The menu parser `renderStructuredMenu()` contains heuristics tuned to the Google Doc formatting (headers, price detection, add-ons). Refactor only with tests or visual checks.
- Avoid introducing bundlers or transpilers unless you add a reproducible developer workflow (package.json, build scripts).

Suggested first tasks for an AI agent
- Add basic E2E smoke test steps in a README (how to run the local server and confirm menu loads).
- Replace the placeholder Web3Forms key with an environment-aware pattern (document where to set it).

If anything in these notes is unclear, tell me which area you want expanded (menu parser heuristics, lazy-load behavior, or local run/debug examples) and I will iterate.
