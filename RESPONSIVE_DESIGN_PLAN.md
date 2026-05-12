# Responsive Design Plan for August Bistro

## Overview

The goal is to ensure a seamless experience across all devices (Mobile, Tablet, Desktop) with a focus on a "Mobile First" approach where applicable, or at least robust degradation.

## 1. Global Layout & Typography

- **Container Widths**: Ensure `.max-width-container` and similar utility classes have proper padding on mobile (e.g., `padding: 0 20px`) so content doesn't touch edges.
- **Typography**: Check `h1`-`h6` sizes on mobile. Reduce `font-size` for headers on screens < 768px to prevent overflow or excessive wrapping.
- **Spacing**: Verify vertical margins/paddings. Large desktop spacers should be reduced on mobile.

## 2. Navigation

- **Header**:
  - Desktop: Horizontal menu.
  - Mobile: Hamburger menu. Verify `MobileNav` component integration and styling. Ensure it doesn't overlap content when open and closes on navigation.
- **Fixed/Sticky**: Check behavior of sticky headers on mobile.

## 3. Core Pages & Components

### Landing Page (App.jsx)

- **Hero**: Ensure background images center correctly on portrait mode. Text overlay should remain readable (maybe add darker overlay on mobile).
- **Carousel**: Check `HeroCarousel` swipe/touch behavior and visibility.
- **Menu Section**: Grid of menu items should stack vertically on mobile.
- **About / Find Us**: Flex containers should switch to `flex-direction: column` on mobile.

### Dryck.jsx (Drink List)

- **Filters**: The sidebar filter should be accessible. on Mobile, it might need to change to a top-bar horizontal scroll or a collapsible "Filter" button to save screen real estate.
- **Header spacing**: Keep top whitespace under the fixed header on `.dryck-content-wrapper` (padding), not on the first card margin, to avoid nested margin-collapse issues.
- **List Items**: Verify the new list view renders well on narrow screens.

### Dryckesprovningar.jsx (Tastings)

- **Cards**: News/Event cards are currently grid-based. Ensure they stack 1 per row on mobile.
- **Header spacing**: Use the same top spacing wrapper as `Aktuellt` (`.news-content.aktuellt-content` + `.news-text-content`) so card grid spacing stays consistent between pages.

### Aktuellt.jsx (News)

- **Header spacing**: Keep top whitespace under the fixed header on `.aktuellt-content` using `padding-top: 6.5rem`.
- **Background image**: Use `BackgroundImage` with `src/images/august2.avif`; for composition, scale `.aktuellt-section .background-image-img` and offset it left so the face is less centered.

### Admin Dashboard (Protected)

- **Sidebar**: On mobile, the sidebar usually takes up too much space.
  - _Strategy_: Hide sidebar behind a toggle button or move navigation to a bottom tab bar or top bar.
- **Tables/Grid**: `BottleManager`, `MenuManager` use grids.
  - _Strategy_: Use the "Card View" which is already implemented as the default/option, ensuring it works well on mobile.

## 4. Components

### Booking Modal

- **Size**: Ensure modal width is `100%` or `95%` on mobile with `max-width`.
- **Scrolling**: Modal content must scroll within the viewport if it exceeds height.
- **Close Button**: Accessible and large enough for touch targets.

### Images

- **Aspect Ratio**: Ensure images don't stretch; use `object-fit: cover`.

## Implementation Steps

1.  **Audit CSS**: Go through `src/index.css` and component-specific CSS files.
2.  **Add Breakpoints**: Standardize breakpoints.
    - Mobile: < 768px
    - Tablet: 768px - 1024px
    - Desktop: > 1024px
3.  **Apply Flex/Grid Adjustments**:
    - `.layout-row-between`, `.layout-row-center` -> change to column on mobile.
4.  **Test Touch Targets**: Ensure buttons (like "Boka") are at least 44px high.

## Current responsive standards

- Test narrow phones at 320px and 360px wide, plus common 390px/430px mobile widths and a 768px tablet width.
- Pages should not create document-level horizontal scrolling at those widths.
- Interactive controls should preserve a practical 44px touch target on mobile.
- Mobile navigation items should close the opened menu after either link or button activation.
- Drink-page controls stack below 600px so search and filter actions do not compress each other.

## Specific files to check

- `src/index.css`: Main imported responsive rules.
- `src/components/Header.jsx` & `MobileNav.jsx`.
- `src/components/BookingModal.jsx`: Modal responsiveness.
- `src/admin.css` & `src/components/admin/manager.css`: Dashboard mobile layout.
- `src/dryck.css`: Drink-page filter/search controls and category toggles.
- `src/aktuellt.css`: News/tasting pagination controls and card grids.
