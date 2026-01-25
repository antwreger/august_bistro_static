# August Bistro - Codebase Guide

## Project Overview

This is a React Single Page Application (SPA) built with Vite for "August Bistro". It functions as a brochure site with booking capabilities and a client-side admin dashboard for managing content. Dashboard is supposed to be setup running the backend on a separate digital ocean server with a custom backend (NextJS, FastAPI, or possibly Python backend). Currently we save state to local storage and update from there.

## Architecture & Core Patterns

### 1. Data Management (Local-First)

- **Source of Truth**: The app uses `localStorage` as its primary persistence layer, falling back to static JavaScript files in `src/data/` if no local data exists.
- **Data Access**: All data interactions MUST go through `src/utils/dataProvider.js`.
  - **Pattern**: `get[Entity]()` and `save[Entity](data)` functions are exported for News, Bottles, Tastings, Menu, and Hours.
  - **Reactivity**: `save` operations dispatch custom window events (e.g., `storage-update-[key]`) to notify components of updates.

### 2. Routing

- **Router**: Uses `HashRouter` (defined in `src/main.jsx`).
- **Structure**:
  - `/` -> `App.jsx` (Landing Page / One-Page-like experience)
  - `/ab-admin-portal/*` -> `pages/Admin.jsx` (Protected admin area)
  - `/aktuellt`, `/dryckesprovningar`, `/dryck` -> Standalone pages.

### 3. Styling

- **Approach**: Plain CSS files.
- **Organization**:
  - Global styles: `index.css`, `style.css`.
  - Component/Page styles: Specific files like `admin.css`, `blob.css`, `menu.css` usually imported in the generic `main.jsx` or specific components.
  - **Note**: Ensure class names are specific to avoid collisions in the global scope. Never use inline styles, nor tailwind.
    colorscheme is dark mode centric with dark backgrounds and light text.

    Brandcolors are as follows:

  - CTA: #ca9e72
  - Primary text: white.
  - Secondary text: #ccc
  - Background for cards: #0d0d0d
  - Main background: pure black
  - Form backgrounds: #11111
  - Main borders: #333
  - Main border-radius: 14px

### 4. Admin Interface

- **Location**: `src/components/admin/` contains the management components (e.g., `NewsManager`, `BottleManager`).
- **Authentication**: Minimal/None visible in the current file structure; relies on the obscure URL `/ab-admin-portal`.

## Critical Components & Integrations

- **Booking**: Handled in `BookingSektion.jsx`.
  - Service: **Web3Forms** (API key in `import.meta.env`).
  - logic: Standard HTML form submission to external endpoint.
- **Animations**: Custom hooks in `src/hooks/` (`useFadeOnScroll`, `useFadeNearHeader`) manage scroll-based UI states directly manipulating DOM classes.

## Development Workflow

- **Run Dev Server**: `npm run dev` (Vite).
- **Build**: `npm run build` (Output to `dist/`).
- **Deploy**: `npm run deploy` (Deploys `docs/` folder to GitHub Pages - `vite.config.ts` likely configured to build to `docs` or a script moves it).

## Coding Conventions

- **Data Access**: Always use `src/utils/dataProvider.js` instead of reading `localStorage` directly.
- **Assets**: Images are in `src/images/`.
- **Imports**: Prefer absolute paths or standard relative imports.
- **Formatting**: Setup uses ESLint with React hooks plugins.
