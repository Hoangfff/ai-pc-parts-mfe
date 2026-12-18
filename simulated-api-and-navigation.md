# Plan: Simulated API Layer, Cross-MFE Functionality & Navigation Progress

## Goals
1. Real Next.js `/api/*` Route Handlers in `host-shell` with simulated network latency and persistent JSON store (`.data/mock-db.json`), accessible across all 4 Multi-Zone apps.
2. Seed 8 PC component categories, 24 subcategories, and 48 products (each with selectable varieties/options) in `@repo/core-shared`.
3. Cascading home page fetches (`categories` → `subcategories` → `products` for live item counts and `"from $X"` hints) linking to `/shopping?category=...&sub=...`.
4. Shopping MFE subcategory listings, listing CTA navigating to `/shopping/products/[id]` without prematurely adding to cart, and fixed variety + quantity picker posting to `/api/cart`.
5. Live Cart & Order placement in `mfe-checkout` (`/api/cart`, `/api/orders`) and Profile fetch/update in `mfe-profile` (`/api/profile`).
6. Top `<NavigationProgress />` bar in `@repo/ui` triggered on cross-page and cross-zone navigation, plus live header cart badge sync.

## Tasks
1. **Shared Domain & Catalog (`packages/core-shared`)**: Add storefront types, 24-subcategory product seed data with varieties, and typed `fetch` API client + cart sync events.
2. **Backend Route Handlers (`apps/host-shell/src/app/api/*`)**: Implement `categories`, `subcategories`, `products`, `products/[productId]`, `cart`, `orders`, and `profile` endpoints + `/api/:path*` standalone rewrites in zone `next.config.ts` files.
3. **Navigation Progress & Header (`packages/ui`)**: Build `NavigationProgress` bar + `navigateWithProgress` helper and mount inside `SiteHeader` with live cart count fetching.
4. **Home Page (`apps/host-shell`)**: Implement `useHomeCatalog` cascading hook + live counts & `"from $X"` badges per subcategory.
5. **Shopping MFE (`apps/mfe-shopping`)**: Implement `useShoppingCatalog` query-filtered listings and dedicated `/shopping/products/[id]` route with working variety & quantity selection + `POST /api/cart`.
6. **Checkout & Profile MFEs (`apps/mfe-checkout`, `apps/mfe-profile`)**: Wire `GET/PATCH/DELETE /api/cart`, `POST /api/orders`, and `GET/PUT /api/profile`.
7. **Verification**: Run `tsc --noEmit` across all packages/apps, production `next build`, and execute live HTTP API verification against the endpoints.
