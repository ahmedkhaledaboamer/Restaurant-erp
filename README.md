# Apex Aora Restaurant ERP — Frontend

Frontend of the Apex Aora restaurant ERP for multi-branch restaurants in Dubai, UAE. Every page works in Arabic (RTL) and English (LTR), in light and dark mode, on phones, tablets and desktops. Amounts are in AED and times are in Asia/Dubai.

| Phase | Scope                                                                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Foundation: app shell, sign-in (email and PIN), lock screen, users, roles & permissions, audit log, settings, design system                                         |
| 2     | Customer storefront: public menu, table QR ordering, cart, checkout, order tracking, customer account                                                               |
| 3     | Operations: POS, shifts and cash, floor plan, waiter mode, kitchen display (KDS), orders and delivery board, offline queue                                          |
| 4     | Back office: menu management, recipes and costing, inventory, stock counts, waste, suppliers, purchasing                                                            |
| 5     | People and customers (HR, payroll, CRM, loyalty, marketing, reviews, reservations), finance (expenses, accounting, VAT), dashboard and reports, settings, app shell |

The app runs entirely in the browser against a **mock REST API** (Mock Service Worker + seeded data). Switching to the real backend takes one environment variable. See [Backend handover](#backend-handover), which also lists every endpoint the frontend calls.

---

## Quick start

Requirements: **Node.js 20+** and npm 10+.

```bash
npm install
cp .env.example .env      # optional — the defaults already use the mock API
npm run dev               # http://localhost:5173
```

Sign in with any account from [Test users](#test-users-and-roles). In development the login page also shows these accounts, and clicking one fills in the form.

| Script                    | What it does                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`             | Vite dev server with MSW                                                             |
| `npm run build`           | Generate routes → type-check → production build into `dist/`                         |
| `npm run preview`         | Serve the production build locally                                                   |
| `npm run typecheck`       | Generate routes and run `tsc -b`                                                     |
| `npm run lint`            | ESLint with zero warnings allowed                                                    |
| `npm test`                | Vitest unit tests (pricing, costing, stock, payroll, gratuity, VAT, reports, seeds…) |
| `npm run format`          | Prettier (with the Tailwind class sorter); `npm run format:check` only checks        |
| `npm run i18n:check`      | Verifies `en.json` and `ar.json` match and every key used in code exists             |
| `npm run routes:generate` | Regenerates `src/routeTree.gen.ts` (the Vite plugin does this in dev)                |

Environment variables are documented in [`.env.example`](.env.example): `VITE_USE_MOCKS`, `VITE_API_BASE_URL`, `VITE_SHOW_DEMO_CREDENTIALS` and `VITE_SITE_URL`.

---

## Test users and roles

Every account uses the password **`Apex@1234`**. The PIN is for the PIN-login screen (`/pin`), the lock screen, manager approvals in the POS, and clocking in.

| Role        | Email                     | PIN    | Branches         | What they can reach                                                                                                                                     |
| ----------- | ------------------------- | ------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner       | `owner@apexaora.ae`       | `1111` | All              | Everything. The role's permissions are locked. Is offered the onboarding tour on first sign-in.                                                         |
| Manager     | `manager@apexaora.ae`     | `2222` | Downtown, Marina | Everything except editing roles, deleting users, closing accounting periods and editing settings                                                        |
| Cashier     | `cashier@apexaora.ae`     | `3333` | Downtown         | Dashboard, POS with payments, discounts and cash drawer, shifts and cash, orders, tables (view), customers (view, add), loyalty and reservations (view) |
| Waiter      | `waiter@apexaora.ae`      | `4444` | Downtown         | Waiter mode (home), POS without payment, tables (move/merge/split), orders, reservations (view, add), menu (view), KDS (view)                           |
| Kitchen     | `kitchen@apexaora.ae`     | `5555` | Downtown         | KDS (home): bump, recall, item status; orders (view); menu and recipes (view); stock counts and waste; the chef dashboard                               |
| Storekeeper | `storekeeper@apexaora.ae` | `6666` | Downtown, Marina | Dashboard, inventory (no delete), purchasing (create, edit; approval needs a manager), suppliers, menu (view)                                           |
| Accountant  | `accountant@apexaora.ae`  | `7777` | All              | Accountant dashboard, expenses, accounting, VAT, reports (with export), payroll (view, approve), purchasing approvals, suppliers, orders, audit log     |
| Driver      | `driver@apexaora.ae`      | `8888` | Downtown         | Orders and the delivery board (view, edit), customers (view), attendance and mobile check-in                                                            |

The seed also includes 52 generated staff with HR files, 4 branches (Business Bay is inactive), a custom "Shift Supervisor" role (cashier + voids, refunds, approvals and attendance approval), 1,500 customers, and order, purchasing, payroll and accounting history, so every dashboard and report has data. Storefront test customers, promo codes and cards are listed under [Customer storefront](#customer-storefront-phase-2).

Roles and their permissions are in [`src/mocks/seed/roles.ts`](src/mocks/seed/roles.ts). Owners can change any role (except Owner) in **Roles**, and create custom roles.

**Mock data is saved in `localStorage`** (`apex.mockdb`), so changes survive a page reload. To return to the original seed, go to **Settings → Preferences → Mock API → Reset demo data**. That panel also sets simulated latency and a random error rate (default 300–800 ms and 5% of reads; writes fail at half that rate, sign-in never), so you can test loading and error states. **Start a live service now** in the same panel fills the floor, the KDS and the delivery board at any hour (see [Seed timing](#seed-timing)). The mock database fills part of the browser's storage quota; see [Known limits](#quality-performance-and-known-limits).

---

## Modules at a glance

| Area           | Module                         | Route                                                | Highlights                                                                                                     |
| -------------- | ------------------------------ | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Storefront     | Menu, cart, checkout, tracking | `/menu`, `/t/{table}`                                | Bilingual menu, table QR sessions, pickup and delivery, online card payment (mock), live tracking, loyalty     |
| Operations     | POS                            | `/pos`                                               | Touch and keyboard, split bills, discounts, voids and refunds with manager PIN, offline queue                  |
|                | Shifts & cash                  | `/shifts`                                            | Float, cash in/out, X and Z reports                                                                            |
|                | Tables, waiter mode            | `/tables`, `/waiter`                                 | Live floor plan and editor, move/merge/split, guest requests                                                   |
|                | Kitchen display                | `/kds`                                               | Stations, expo and recall views, timers, bump and undo                                                         |
|                | Orders                         | `/orders`                                            | Every channel, refunds, reprints, delivery board                                                               |
|                | Reservations                   | `/reservations`                                      | Bookings by table, waitlist, guest messages                                                                    |
| Menu & stock   | Menu management                | `/menu-management`                                   | Items, sizes, channel prices, modifiers, deals, availability                                                   |
|                | Recipes & costing              | `/recipes`                                           | Food cost %, sub-recipes, what-if prices                                                                       |
|                | Inventory                      | `/inventory`                                         | Stock by store at WAC, transfers, counts, waste, usage variance, alerts                                        |
|                | Suppliers & purchasing         | `/suppliers`, `/purchasing`                          | POs with approval, GRN, invoices, payments, returns, reorder suggestions                                       |
| Customers      | Customers                      | `/customers`                                         | Profiles, visit history, segments                                                                              |
|                | Loyalty, marketing, reviews    | `/loyalty`, `/marketing`, `/reviews`                 | Points and tiers, promo codes, campaigns to segments, ratings with replies                                     |
| People         | Employees                      | `/employees`                                         | Profiles, documents with expiry alerts, contracts and salaries                                                 |
|                | Attendance, scheduling, leave  | `/attendance`, `/scheduling`, `/leaves`, `/check-in` | PIN and mobile check-in, weekly rota with labour cost, leave requests and balances                             |
|                | Payroll                        | `/payroll`                                           | Monthly runs, approval, payslips, WPS SIF file, advances, end-of-service gratuity                              |
| Finance        | Expenses                       | `/expenses`                                          | Receipts, VAT, recurring monthly bills                                                                         |
|                | Accounting                     | `/accounting`                                        | Chart of accounts, journal, cash & bank, platform settlements, statements, VAT 201, period close               |
| Insights       | Dashboard                      | `/dashboard`                                         | Owner, manager, chef and accountant views; compare periods                                                     |
|                | Reports                        | `/reports`                                           | 29 reports with filters, charts, export, print, saved views and schedules; end-of-day summary                  |
| Administration | Users, roles, audit log        | `/users`, `/roles`, `/audit-log`                     | Staff accounts, permission matrix, before/after audit trail                                                    |
|                | Settings                       | `/settings`                                          | Profile, branches, tax, receipt designer, channels, delivery zones, printers, limits, HR, loyalty, brand, data |

Every module page has loading skeletons, an empty state with a next step, and an error state with Retry. Sensitive actions are checked in the UI and again in the mock API, and written to the audit log.

---

## Customer storefront (Phase 2)

The storefront is a separate, light route group (`src/routes/_shop*`). It never loads admin code: the admin layout, DataTable and admin pages live in their own chunks, and each language's strings are their own chunk too.

### Public routes

| Route                         | What it is                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| `/menu`                       | Menu home: offers, categories with scroll-spy, search, filters, best sellers, order again |
| `/menu/item/$itemId`          | Item details (bottom sheet on mobile, dialog on desktop); links can be shared             |
| `/t/$tableToken`              | The menu opened from a table's QR code: dine-in, table locked, call waiter, running bill  |
| `/t/$tableToken/item/$itemId` | Item details inside a table session                                                       |
| `/cart`                       | Cart: edit lines, kitchen note, promo code, upsell                                        |
| `/checkout`                   | Dine-in, pickup (ASAP or time slot) or delivery (zone fee and minimum), payment           |
| `/order/$orderId`             | Confirmation and live tracking (the link works without signing in)                        |
| `/account`                    | Sign in with phone + OTP, profile                                                         |
| `/account/orders`             | Order history with reorder                                                                |
| `/account/addresses`          | Saved addresses                                                                           |
| `/account/loyalty`            | Points, tier, history and coupons                                                         |

The admin menu module moved to `/menu-management`, because `/menu` is now public.

### Test table QR links

Open these after `npm run dev` (replace the host for a deployed build):

| Link                                    | Table                                                                                         |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| http://localhost:5173/t/dxb01-t12-1298c | Downtown, table 12: already has an open session and a bill (when seeded during opening hours) |
| http://localhost:5173/t/dxb01-t1-hk1sm  | Downtown, table 1: empty, starts a new session                                                |
| http://localhost:5173/t/mar02-t4-lgqz7  | Marina, table 4                                                                               |
| http://localhost:5173/t/jbr03-t2-vv0zq  | JBR, table 2                                                                                  |
| http://localhost:5173/t/bby04-t1-13ve8  | Business Bay (inactive branch): shows the invalid-QR page                                     |

Tokens are `tableToken(branchCode, number)` in `src/mocks/seed/storefront.ts`, so every table of an active branch has one.

### Test customers, codes and cards

- **Customers:** sign in at `/account` with **50 123 4567** (Layla, Gold member, with past orders and coupons) or **55 987 6543** (Omar, Silver). Any other UAE mobile (`5X XXX XXXX`) creates a new customer with 100 welcome points. In mock mode the OTP is shown in a toast; it lasts 5 minutes, can be resent after 30 seconds, and locks after 5 wrong tries.
- **Promo codes:**

  | Code        | Rule                                                          |
  | ----------- | ------------------------------------------------------------- |
  | `WELCOME10` | 10% off, minimum AED 50                                       |
  | `FAMILY25`  | AED 25 off, minimum AED 200                                   |
  | `DINEIN15`  | 15% off, dine-in only                                         |
  | `GOLD20`    | 20% off orders over AED 100 (up to AED 50), Gold members only |
  | `APEX5`     | AED 5 off, pickup and delivery only, minimum AED 30           |
  | `SUMMER20`  | Expired: shows the "expired" message                          |

- **Test cards (online payment):** `4242 4242 4242 4242` is approved; `4000 0000 0000 0002` is declined. Any future expiry and any 3-digit CVC. Apple Pay and Google Pay are mocked. Only the last 4 digits ever leave the browser.

### Things to try

- **Live tracking:** the mock kitchen runs a sped-up timeline (received → preparing → ready → out for delivery → delivered in about 2½ minutes). The tracking page polls every 5 seconds and stops once the order is finished.
- **Closed restaurant:** change the branch's opening hours in **Settings** (admin) so it is closed now. The menu shows when it opens next, and checkout offers only scheduled pickup or delivery.
- **Breakfast window:** breakfast items show "Available from 7:00 AM" outside their hours and can still be scheduled.
- **Sold-out items** are greyed out and cannot be added. A cart that holds an item that became unavailable asks you to remove it at checkout.
- **Errors and slow networks:** the Mock API panel (Settings → Preferences) sets latency and the error rate for the storefront too.

### Install, share and SEO

`public/manifest.webmanifest` makes the storefront installable (start URL `/menu`). `index.html` carries Open Graph and Twitter tags with `public/og-image.jpg`. Social apps need absolute image URLs, so set `VITE_SITE_URL` to the public origin before a production build (see `.env.example`).

Menu photos live in `public/media/menu` (from Unsplash, under the Unsplash License). The login page photo lives in `public/media/auth` (also from Unsplash). Only large screens download it.

### Unit tests

`npm test` runs Vitest: cart totals (VAT inclusive/exclusive, discounts, service charge, delivery fee, promos), menu filtering and Arabic search, opening hours and time slots, and card validation.

---

## Operations (Phase 3)

The staff screens for service: POS, shifts and cash, the floor plan, waiter mode, the kitchen display (KDS) and the orders back office. They use the same mock API and data as the storefront. A storefront order appears in POS, the KDS and the orders list, and its status flows back to `/order/{id}`. Staff routes live under the signed-in app and check permissions. POS and KDS code never loads on storefront pages.

### Routes

| Route              | Permission                   | What it is                                                                                                                                  |
| ------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `/pos`             | `pos.view`                   | Point of sale, full screen. `?tableId=` starts or opens a table's order; `?orderId=` opens an order.                                        |
| `/shifts`          | `pos.pay`                    | Open and close a shift, cash in and out, X and Z reports, shift history.                                                                    |
| `/tables`          | `tables.view`                | Live floor plan and list. Tap a table to start or open its order, request the bill, pay, mark it clean, or move, merge and split it.        |
| `/tables/editor`   | `tables.create`              | Floor plan editor: drag, resize with the corner handle, rotate, add, duplicate and delete tables, and manage areas. Saves the whole layout. |
| `/waiter`          | `tables.view` + `pos.create` | Waiter mode for phones and tablets: my tables, the floor and a notifications inbox.                                                         |
| `/kds`             | `kds.view`                   | Kitchen display, full screen. `?station=all\|grill\|cold\|drinks\|desserts` and `?view=kitchen\|expo\|recall`.                              |
| `/orders`          | `orders.view`                | All orders with filters, saved views (Today's delivery, Voided), CSV export and a details drawer (`?orderId=`) with refund and reprint.     |
| `/orders/delivery` | `orders.view`                | Delivery board: drag cards from new to preparing, ready, out and delivered, and assign drivers.                                             |

Sign in as a waiter and you land in `/waiter`. Sign in as kitchen staff and you land in `/kds`.

### POS shortcuts

| Key               | Action                                                               |
| ----------------- | -------------------------------------------------------------------- |
| `F1` or `?`       | Shortcut help                                                        |
| `F2` or `/`       | Search. `Enter` adds the item whose code matches, or the only result |
| `F3`              | New order                                                            |
| `F4`              | Send to the kitchen                                                  |
| `F6`              | Hold                                                                 |
| `F7`              | Recall held and open orders                                          |
| `F8`              | Order discount                                                       |
| `F9`              | Pay                                                                  |
| `F10`             | Print the bill                                                       |
| `Alt+1` … `Alt+4` | Dine-in, takeaway, delivery, aggregator                              |
| `+` / `-`         | Quantity of the selected line (not yet sent)                         |
| `Delete`          | Remove the selected line (not yet sent)                              |
| `Esc`             | Clear the selection or leave the search                              |

On touch screens, long-press an item tile (or use its ⋮ button) to add it with a note, star it as a favourite or mark it sold out. A sold-out ("86") item shows as sold out in the storefront within 30 seconds. Swipe an order line to remove it, or to void it once it has been sent.

### Manager PINs and test PINs

Each user's PIN is in the [Test users](#test-users-and-roles) table. To open a shift, a cashier counts the float and confirms with their own PIN. Cash payments need an open shift; card payments do not.

These actions ask for a manager PIN. Use `2222` (manager) or `1111` (owner), or any user whose role has `pos.approve`, such as the seeded "Shift Supervisor" role.

- Void an item after it was sent to the kitchen, cancel a sent order, or refund (always).
- A discount above 15% or above AED 50.
- Cash out above AED 200, or by someone without `pos.openDrawer`.
- Close a shift with a cash difference above AED 20.

An approval works once and expires after 2 minutes. Each approval and each sensitive action is written to the audit log. The mock card terminal returns only the last 4 digits, and only those are saved.

### KDS on a separate screen

Open `/kds` and press **Open on another screen** to get `/kds?station=…&view=…`. Move that window to the kitchen monitor and press **Full screen**. The mock database syncs between tabs of the same browser, so tickets, bumps and recalls appear on both screens within a poll; if two tabs write at once, the last write wins. Settings are saved per device: warning and late thresholds, sound, theme and column count.

On the kitchen view, tap an item to move it from new to preparing to ready, and press **Bump** when the ticket is done. **Undo bump** brings back any of the last 10 bumped tickets. The expo view shows each ticket's progress across stations and marks orders served or handed over. The recall view lists bumped tickets.

### Offline

The wifi button in the POS header simulates going offline; turning off the network in DevTools works too. A banner appears and new orders and payments are queued in IndexedDB with temporary `OFF-…` numbers. When the connection returns they sync in order, and they get real order numbers.

### Storefront links

- QR table orders (`/t/{code}`) join the table's open bill and go to the kitchen like POS rounds.
- A guest's **Call waiter** or **Request bill** makes the table pulse on the floor plan, and the request appears in the waiter's inbox with a chime.
- When the kitchen marks a round ready, the waiter gets a "Food ready for table …" notification.

### Seed timing

The seed builds its data around the time you first load the app (or reset the demo data). Every seeded order falls inside the opening hours (Asia/Dubai, from **Settings → Profile**), so charts never show trading while the doors are shut.

- **History:** the last three services, from opening to last orders 30 minutes before closing. Before today's opening, the most recent service is yesterday's.
- **While open:** a live service runs at Downtown: occupied tables, tickets on the KDS, deliveries on the road, a held order and an open shift. Within 70 minutes of opening it is squeezed into the time since the doors opened. Within the first 15 minutes it is skipped.
- **While closed:** the last service has ended. Every order is paid, every shift is closed, and no table, ticket or delivery is in progress. The table 12 QR session is not there either.
- **Demo action, at any hour:** **Start a live service now** (Settings → Preferences → Mock API, or the prompt on an empty KDS or floor plan while closed) adds the same live service, timestamped from now, and ignores opening hours. It is mock-only (`POST /api/mock/live-service`), and owners, managers and anyone with `settings.edit` can use it. It refuses while a live service is still in progress.

### Unit tests (Phase 3)

`src/features/orders/lib/order-totals.test.ts` covers order totals, change and quick-cash amounts, and split bills (equal, by item, by seat, by weight). `src/features/shifts/lib/shift-report.test.ts` covers the X/Z report and the expected cash. `src/mocks/seed/operations.test.ts` seeds at six Dubai times (opening, mid-morning, afternoon, closing, a late service after midnight, before opening). It checks that no order happens outside opening hours, and that the live service is there only while the restaurant is open. Totals use the same `pricing.ts` as the storefront cart.

---

## Back office (Phase 4)

Menu management, recipes and costing, inventory, stock counts, waste, suppliers and purchasing. The menu here is the only menu: the storefront, POS and KDS read the same items, prices and availability. Stock is kept in each ingredient's base unit (g, ml or piece) and valued at weighted average cost (WAC). Amounts are in AED. VAT is 5%.

### Routes

| Route                         | Permission                            | What it is                                                                                                                                                                      |
| ----------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/menu-management`            | `menu.view`                           | Items as a table or a grid, bulk actions, and the item editor (`/menu-management/items/{id}`). The editor covers details, sizes, channel prices, modifiers, recipe and history. |
| `/menu-management/categories` | `menu.view`                           | Categories, reordered by drag and drop.                                                                                                                                         |
| `/menu-management/modifiers`  | `menu.view`                           | The modifier group library. Each option can use stock (for example, an extra scoop).                                                                                            |
| `/menu-management/deals`      | `menu.view`                           | Deals and combos.                                                                                                                                                               |
| `/recipes`                    | `menu.view`                           | Costing for every dish: cost, cost %, margin and suggested price. Cost % above the threshold is highlighted.                                                                    |
| `/recipes/preps`              | `menu.view`                           | Sub-recipes (sauces, doughs, marinades) with a yield. They can be nested.                                                                                                       |
| `/recipes/what-if`            | `menu.view`                           | Change ingredient prices and see which dishes move.                                                                                                                             |
| `/inventory`                  | `inventory.view`                      | Stock per store and in total, value, average cost and status (OK, Low, Out, Expiring). Adjustments and new ingredients start here.                                              |
| `/inventory/ingredients/{id}` | `inventory.view`                      | One ingredient: stock by store, batches with expiry, price history, the recipes that use it and every movement.                                                                 |
| `/inventory/transfers`        | `inventory.view`                      | Transfers go from draft to sent to received. The receiver confirms quantities, and a short receipt asks for confirmation.                                                       |
| `/inventory/counts`           | `inventory.view`                      | Stock counts: full or partial, with daily, weekly and monthly templates. `/inventory/counts/{id}` is the tablet count sheet.                                                    |
| `/inventory/waste`            | `inventory.view`                      | Log waste for an ingredient or a dish (a dish deducts its recipe). The report charts waste by day, reason and item.                                                             |
| `/inventory/usage`            | `inventory.view`                      | Theoretical vs actual usage between two counts. The variance column is highlighted.                                                                                             |
| `/inventory/alerts`           | `inventory.view` or `purchasing.view` | Low, out, expiring, price rise and overdue invoice alerts. The top bar bell shows the same alerts.                                                                              |
| `/suppliers`                  | `suppliers.view`                      | Suppliers with balance, terms and rating. Each profile (`/suppliers/{id}`) has ingredients, orders, invoices, payments, returns and a statement.                                |
| `/purchasing`                 | `purchasing.view`                     | Purchase orders. `/purchasing/orders/{id}` (or `new`) is the PO editor.                                                                                                         |
| `/purchasing/reorder`         | `purchasing.view`                     | Reorder suggestions grouped by supplier. One click creates a draft PO for each supplier.                                                                                        |
| `/purchasing/receipts`        | `purchasing.view`                     | Goods received notes (GRN). `/purchasing/receipts/new?po={id}` receives a PO; without `po` it records a delivery that has no PO.                                                |
| `/purchasing/invoices`        | `purchasing.view`                     | Supplier invoices matched to GRNs: unpaid, partially paid, paid or overdue.                                                                                                     |
| `/purchasing/payments`        | `purchasing.view`                     | Payments by cash, bank transfer or cheque, split across open invoices.                                                                                                          |
| `/purchasing/returns`         | `purchasing.view`                     | Returns to suppliers. They reduce stock and the supplier balance.                                                                                                               |

Sensitive actions check permissions in the UI and in the mock API, and go to the audit log. These include price changes, stock adjustments, count approval, PO approval, GRN posting, payments and returns.

### Settings

The **Settings** button on the stock page, and **Settings → Limits & thresholds**, set the following values (`PATCH /api/back-office/settings`):

| Setting               | Default   | Effect                                                      |
| --------------------- | --------- | ----------------------------------------------------------- |
| Cost % warning        | 35%       | Dishes above it are highlighted in costing.                 |
| Target cost %         | 30%       | Used for the suggested price.                               |
| PO approval threshold | AED 5,000 | Orders above it (incl. VAT) need a manager's approval.      |
| Price rise alert      | 10%       | A GRN price this much above the last price raises an alert. |
| Expiry warning        | 7 days    | Batches expiring within this many days are flagged.         |

### Data model

```mermaid
erDiagram
  MENU_ITEM ||--o{ RECIPE : "has one per size"
  RECIPE ||--|{ RECIPE_LINE : contains
  RECIPE_LINE }o--|| INGREDIENT : "uses (qty, unit, wastage %)"
  RECIPE_LINE }o--|| PREP : "or uses a sub-recipe"
  PREP ||--|{ RECIPE_LINE : contains
  MODIFIER_GROUP ||--|{ MODIFIER_OPTION : has
  MODIFIER_OPTION }o--o{ INGREDIENT : consumes
  INGREDIENT }o--o| SUPPLIER : "default supplier"
  INGREDIENT ||--o{ STOCK_BATCH : "stock (base unit, cost, expiry)"
  STORE ||--o{ STOCK_BATCH : holds
  INGREDIENT ||--o{ MOVEMENT : "purchase, sale, transfer, waste, adjustment, count, return"
  SUPPLIER ||--o{ PURCHASE_ORDER : receives
  PURCHASE_ORDER ||--|{ PO_LINE : contains
  PURCHASE_ORDER ||--o{ GOODS_RECEIPT : "received by (partial allowed)"
  GOODS_RECEIPT ||--|{ GRN_LINE : "received, damaged, actual price, expiry"
  SUPPLIER_INVOICE }o--|{ GOODS_RECEIPT : covers
  SUPPLIER_PAYMENT }o--|{ SUPPLIER_INVOICE : "allocated to"
  SUPPLIER ||--o{ SUPPLIER_RETURN : "sent back to"
  STOCK_COUNT ||--|{ COUNT_LINE : "system qty vs counted"
  TRANSFER ||--|{ TRANSFER_LINE : moves
  WASTE_ENTRY }o--o| INGREDIENT : "ingredient or"
  WASTE_ENTRY }o--o| MENU_ITEM : "a dish (deducts its recipe)"
```

### Stock flow

```mermaid
flowchart LR
  PO[Purchase order] -->|approve if above threshold, send| SENT[Sent]
  SENT -->|GRN: received minus damaged| IN((Stock batches<br/>per store))
  IN -->|new WAC = old value + received value over total qty| WAC[Average cost]
  IN -->|transfer: sent, then received| IN
  IN -->|POS, waiter, QR, web and aggregator orders<br/>explode recipe and modifiers| SALE[Sale movements]
  IN -->|waste log| WASTE[Waste]
  IN -->|return to supplier| RET[Return, lowers balance]
  COUNT[Approved count] -->|variance becomes an adjustment| IN
  ADJ[Manual adjustment with reason] --> IN
  GRN2[GRN] --> INV[Supplier invoice] --> PAY[Payment]
```

Stock is used first-expiring-first-out across the stores in issue order. If stock runs out, the shortfall is recorded instead of being blocked, and it shows as negative on hand.

### Links to Phase 3

- **Menu.** POS, the KDS and the storefront read `db.menu`, and menu management writes to it. A price, availability or modifier change shows up on the next poll. Marking an item sold out in the POS (`POST /api/ops/menu/items/{id}/availability`) and toggling it in menu management are the same flag.
- **Sales.** Order items that reach the kitchen (`db.orders` from POS, waiter, QR, web and aggregators) deduct stock. The deduction uses the item's recipe for its size plus the chosen modifier options. It runs when inventory data is read, and each line is synced once. It creates one sale movement per ingredient, store and day.
- **Theoretical usage.** The usage report gets its theoretical usage from the same sold quantities.

### Unit tests (Phase 4)

- `src/features/inventory/lib/units.test.ts` covers unit conversion, purchase units and display units.
- `src/features/recipes/lib/costing.test.ts` covers recipe cost with wastage and nested sub-recipes, and cost %, margin and suggested price.
- `src/features/inventory/lib/stock-math.test.ts` covers WAC, theoretical vs actual variance, and stock status and reorder quantity.
- `src/features/purchasing/lib/po-totals.test.ts` covers PO totals with VAT and price change %.
- `src/mocks/seed/back-office.test.ts` checks that the seed is consistent.

---

## People and customers (Phase 5)

HR, payroll and CRM share the same staff, orders and customers as the rest of the app. A POS sale earns loyalty points, a storefront rating appears in Reviews, clock-ins from the POS PIN pad feed attendance and payroll, and an approved payroll run posts to the journal.

| Route                | Permission                            | What it is                                                                                                                                      |
| -------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `/employees`         | `employees.view`                      | Staff profiles, documents (visa, Emirates ID, labour card) with expiry alerts, contracts and salaries                                           |
| `/employees/{id}`    | `employees.view`                      | One employee's file: details, documents, salary, attendance and leave                                                                           |
| `/attendance`        | `attendance.view`                     | Clock-ins from the POS PIN pad and the mobile check-in, with manual corrections and approval                                                    |
| `/check-in`          | signed in                             | Mobile check-in and check-out at the branch                                                                                                     |
| `/scheduling`        | `attendance.view`                     | Weekly rota by branch, with labour cost against forecast sales, and warnings for double bookings, too many weekly hours and shifts during leave |
| `/leaves`            | `attendance.view` or `employees.view` | Leave requests, approvals, balances and the team calendar                                                                                       |
| `/payroll`           | `payroll.view`                        | Monthly runs, advances, end-of-service gratuity and staff performance. `?tab=rules` holds the HR rules                                          |
| `/payroll/runs/{id}` | `payroll.view`                        | One run: lines per employee, adjustments, approval, payslips and the WPS SIF file                                                               |
| `/customers`         | `customers.view`                      | Guest profiles, visit history, segments and loyalty                                                                                             |
| `/customers/{id}`    | `customers.view`                      | One guest's profile, visits, orders and loyalty                                                                                                 |
| `/loyalty`           | `loyalty.view`                        | The points program (earn and redeem rates, tiers, expiry, welcome points) and promo codes                                                       |
| `/marketing`         | `customers.view` or `loyalty.view`    | WhatsApp, SMS and email campaigns to customer segments (sending is mocked)                                                                      |
| `/reviews`           | `customers.view`                      | Ratings from online orders and review sites, with replies                                                                                       |
| `/reservations`      | `reservations.view`                   | Bookings by table, the waitlist and guest messages                                                                                              |

---

## Finance and insights (Phase 5)

Sales, purchases, payroll and expenses post to the general ledger automatically, so the statements and the VAT return are built from the same journal.

| Route                     | Permission        | What it is                                                                                                        |
| ------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `/dashboard`              | `dashboard.view`  | Owner, manager, chef or accountant view, chosen by permission. Date presets, branch and compare live in the URL   |
| `/reports`                | `reports.view`    | The reports library. Star the ones you use most                                                                   |
| `/reports/{id}`           | `reports.view`    | One report: filters, KPIs, chart, table with totals, CSV/Excel export, print/PDF, saved views and a mock schedule |
| `/reports/end-of-day`     | `reports.view`    | One day's numbers for the manager on duty, with a WhatsApp share (mocked)                                         |
| `/expenses`               | `expenses.view`   | Running costs with receipts and VAT, plus bills that repeat every month                                           |
| `/accounting`             | `accounting.view` | Chart of accounts with live balances. Group accounts add up their sub-accounts                                    |
| `/accounting/journal`     | `accounting.view` | Every posting: automatic entries from sales, purchases, payroll and expenses, plus manual entries                 |
| `/accounting/cash-bank`   | `accounting.view` | Cash drawers, bank accounts and card clearing, with shift cash deposits from Z-reports                            |
| `/accounting/settlements` | `accounting.view` | Payouts from delivery platforms, matched against the orders they cover                                            |
| `/accounting/statements`  | `accounting.view` | Profit and loss, balance sheet, trial balance and general ledger                                                  |
| `/accounting/vat`         | `accounting.view` | Output VAT against input VAT, laid out like the FTA VAT 201 return                                                |

Export, print and schedule need `reports.export`. Closing an accounting period needs `accounting.closePeriod` (owner only by default).

**The dashboard** shows KPI cards with the change against the previous period or last year, sales charts (Recharts), and panels for low stock, finance follow-ups, today's reservations, the latest reviews and expiring staff documents (the last needs `employees.view`). Kitchen staff have `dashboard.view` for the chef view, but still land on the KDS.

**The 29 reports**

| Area                       | Reports                                                                                                                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sales (9)                  | Daily sales summary · Sales by hour · Day & hour heatmap · Sales by channel · Payment methods · Sales by branch · Discounts, voids & refunds · Shift history (X/Z) · Delivery platforms |
| Menu (3)                   | Item performance · Category mix · Menu engineering (popularity × margin scatter)                                                                                                        |
| Kitchen (1)                | Kitchen prep time                                                                                                                                                                       |
| Inventory & purchasing (4) | Stock usage & variance · Waste · Purchases by supplier · Payables aging                                                                                                                 |
| Finance (5)                | Profit & loss · Expenses by category · VAT return (201) · Cash not yet banked · Platform settlements                                                                                    |
| Staff (4)                  | Labour cost · Staff performance · Attendance · Payroll summary                                                                                                                          |
| Customers (3)              | Customers & loyalty · Reservations & no-shows · Reviews                                                                                                                                 |

**Payroll accrual.** For any month without an approved payroll run, the ledger carries an estimated payroll entry (debit 6100 Salaries and wages, credit 2400 Accrued salaries) so the P&L is not understated. It is dropped as soon as the real run is approved.

---

## Settings and app shell (Phase 5)

All settings live under **`/settings`**, grouped as Business, Operations, People and System. Every tab checks `settings.view`; saving needs `settings.edit` (owner by default), is checked again by the mock API and writes an audit entry. Unsaved changes show a save bar.

| Route                     | What it sets                                                                                                                     | Where it shows up                             |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `/settings/profile`       | Restaurant name, logo, contact details, opening hours                                                                            | Storefront, receipts, documents               |
| `/settings/branches`      | Branches, their codes, addresses and hours                                                                                       | Branch switcher, storefront, reports          |
| `/settings/tax`           | VAT rate, TRN, prices with or without VAT, service charge                                                                        | Cart, POS, receipts, VAT return               |
| `/settings/receipt`       | Receipt designer with a live 80 mm / 58 mm preview: language (EN, AR or both), header and footer lines, which details to print   | POS bill, receipts and reprints               |
| `/settings/channels`      | Order types, delivery platforms, payment methods (cash, card, online, wallets), card terminal, tip presets                       | POS payment, storefront order types, checkout |
| `/settings/delivery`      | Delivery zones with fee, minimum order, free-delivery threshold and time (map placeholder)                                       | Checkout delivery fee and minimum             |
| `/settings/kitchen`       | Printers (kitchen, receipt, label) and kitchen stations: which printer, copies, KDS on or off                                    | KDS stations, ticket and bill printing        |
| `/settings/limits`        | POS limits (discount and cash-out thresholds that need a manager) and back-office thresholds (food cost %, PO approval, expiry)  | POS approvals, costing, purchasing            |
| `/settings/hr`            | Overtime rate, late tolerance, weekly hours, tips pool, gratuity rules                                                           | Payroll, scheduling warnings, gratuity        |
| `/settings/loyalty`       | Earn and redeem rates, tiers, point expiry, welcome points                                                                       | POS and storefront points                     |
| `/settings/notifications` | Which notifications to mute, email and WhatsApp copies, daily summary time                                                       | Notification bell                             |
| `/settings/appearance`    | Brand colour preset and corner radius, with a live preview                                                                       | The whole app and the storefront              |
| `/settings/data`          | CSV export of menu items, ingredients, customers and suppliers; CSV import with column mapping and a validation preview (mocked) | —                                             |
| `/settings/preferences`   | Personal: language, theme, sidebar, lock timeout, guided tour, mock API controls                                                 | Only for the signed-in user                   |

**App shell**

- **Command palette** (`Ctrl+K` / `⌘K`, or the search box in the top bar): every page you can open, every settings tab, and common actions such as New order, Open shift, New reservation, Log waste, Receive goods, New PO, Add expense, New journal entry, Run payroll and End of day. Only what your role allows is listed. Actions that open a form use `?new=1`, which the page reads once and removes.
- **Onboarding tour**: owners are offered a six-step tour the first time they sign in. It can be skipped with `Esc`, is remembered per user, and can be restarted from the palette or **Settings → Preferences**.
- **Errors**: each route has its own error boundary. A crash shows a friendly page with Retry and Go home (technical details only in development); an API error shows the error state with Retry; an outdated build after a deploy offers Reload. Unknown URLs show the 404 page.
- **Lock screen** after the idle timeout in Preferences; unlock with the PIN.

---

## UAE tax, WPS and gratuity

These rules are built in as defaults and can be changed in Settings. They follow common UAE practice; **confirm them with the restaurant's accountant** before going live.

**VAT**

- Standard rate **5%**, set in **Settings → Tax**. Prices can include VAT (the usual choice for menus) or exclude it; totals are computed in one place (`src/features/cart/lib/pricing.ts`) and shared by the storefront, POS and receipts.
- The restaurant's **TRN** (15 digits) prints on every receipt, titled **Tax invoice**. The TRN, totals and VAT lines cannot be switched off in the receipt designer. Receipts can be English, Arabic or bilingual.
- Supplier TRNs are validated (15 digits, unique) and supplier invoices record input VAT.
- **VAT return**: `/accounting/vat` and the "VAT return (201)" report lay output VAT (sales less refunds) against input VAT (purchases and expenses less supplier returns) in the FTA VAT 201 box layout. Standard-rated sales are reported by emirate (boxes 1a–1g, Dubai is 1b). Zero-rated, exempt, reverse-charge and import boxes stay at zero for a restaurant.
- The service charge (dine-in only) and the delivery fee are part of the taxable amount. Totals are computed in fils (1/100 AED) to avoid rounding drift.

**Payroll and WPS**

- Gross = basic + housing, transport, food and other allowances + overtime + tips. Overtime defaults to **125%** of the hourly basic (`basic ÷ 30 ÷ 8`). Absence deducts the daily gross rate; lateness beyond a 10-minute tolerance deducts the hourly basic. Net never goes below zero.
- The tips pool is shared by the departments chosen in the HR rules, split by hours worked.
- **WPS**: an approved run can be downloaded as a **Salary Information File (SIF)**, one `EDR` line per employee and an `SCR` control record with the MOHRE employer ID and the bank routing code (`src/features/payroll/lib/wps.ts`). Banks and exchange houses publish their own SIF variants, so confirm the layout with the paying agent.
- Payslips can be printed in English or Arabic.

**End-of-service gratuity** (`src/features/payroll/lib/gratuity.ts`, rules in Settings → HR)

- Based on the **basic salary**; daily wage = basic ÷ 30 (or basic × 12 ÷ 365).
- **21 days** per year for the first 5 years, **30 days** per year after that; partial years count pro rata.
- Nothing before **1 year** of continuous service; unpaid leave days do not count as service.
- Capped at **2 years** of basic salary.

---

## Quality, performance and known limits

**Checks.** `npm run build`, `npm run lint`, `npm test` (25 files, 162 tests), `npm run i18n:check` and `npm run format:check` pass with no errors or warnings. A headless sweep opens 88 of the 89 staff and storefront routes (all but user details) in English and Arabic, light and dark, at phone (390 px), tablet (820 px) and desktop (1440 px) widths: 440 page views. It checks for console errors, untranslated keys, the page direction and horizontal overflow: the final run found no console errors, no untranslated keys, the right direction on every page and no horizontal overflow.

**Accessibility.** axe-core (WCAG 2.1 A and AA rules) runs on every route in English/light and Arabic/dark. The final pass fixed, across the app:

- contrast: sidebar group labels, status colours (success, warning, info, destructive) on white and on badge tints, violet text in dark mode (`--primary-text`), and red in dark mode (now light red with dark text on solid fills, like the other dark status colours). A custom brand colour gets white or dark button text, whichever reads at 4.5:1 or more;
- faded text: unavailable menu items, schedule times and "Off" cells no longer lower the text opacity;
- `aria-sort` moved from the sort button to the column header cell;
- labels: form fields built with the shared field helpers, the currency field, the CSV file input;
- accessible names that contain the visible text: branch switcher, search, account menu, language buttons, floor-plan and editor tables, reservation blocks, KDS items, rating filters, schedule cells;
- no focusable controls nested inside the schedule cells, keyboard-scrollable photo gallery and receipt preview, valid description lists, named chart segments.

The first run found 401 violations (about 4,000 elements). In the final sweep the only findings were export buttons scanned during their 150 ms fade from disabled to enabled; re-checking the 33 routes concerned after a 0.7 s pause found no violations.

**Performance.**

- Every route is its own chunk (TanStack Router `autoCodeSplitting`), and React, TanStack and Radix are long-lived vendor chunks. The storefront never loads admin code, and each language's strings are a separate chunk.
- Initial load: about 296 kB of JavaScript and CSS (gzip). Recharts, the POS, Excel export and each module load only when needed.
- In mock mode the MSW worker and handlers (about 224 kB gzip) and the seed with Faker (about 194 kB) load before the first render, and a first visit generates the demo data. With `VITE_USE_MOCKS=false` none of this ships.
- Long grids are virtualised (POS item grid). Lists are paginated on the server (at most 100 rows per page), and report tables page on the client, so no table renders thousands of rows. Report rows and totals are memoised.
- **Lighthouse** on `/menu` (mobile emulation, simulated slow 4G and 4× CPU, mock build, first visit): Performance 25, Accessibility 100, Best practices 100, SEO 100. Layout shift is 0. A repeat visit, with the demo data already saved, scores about the same. The performance score measures the mock layer more than the app: with 4× CPU throttling, the MSW handlers and the demo database (generated on a first visit, read from `localStorage` later) take 7 to 9 seconds of main-thread time before the menu renders, and every mock call waits 300–800 ms by design. A build for a real API (`VITE_USE_MOCKS=false`) ships none of this, so measure again against the backend.

To see the bundle, build with `rollup-plugin-visualizer` (not a project dependency) and open its treemap.

**Known limits** (mock mode and demo scope)

- The mock database lives in `localStorage` and uses about 3.3 of the roughly 5.2 million characters browsers allow. If a save fails because storage is full, the app shows a one-time warning ("Demo data could not be saved: browser storage is full") and logs a `console.warn`; changes then last until the tab is reloaded. **Reset demo data** frees the space.
- Tabs of the same browser share the mock database; if two tabs save within about 150 ms, the last save wins.
- The demo-only `/mock/live-service` endpoints (Start a live service now) must not be implemented by the backend.
- Messages (WhatsApp, SMS, email), card terminals, printers, report schedules and the CSV import are simulated: nothing leaves the browser, and the import validates and counts rows without changing data.
- Delivery zones show a map placeholder; drawing zone boundaries needs a map provider.
- The WPS SIF layout follows the common format; confirm the variant with the paying bank or exchange house.
- Seeded live service and table sessions depend on the time the seed runs (see [Seed timing](#seed-timing)).

---

## Tech stack

React 18 · TypeScript · Vite · Tailwind CSS (CSS-variable theme) · shadcn/ui on Radix · Redux Toolkit (session, permissions, UI preferences, cart) · TanStack Query (all server state) · TanStack Table (every table) · TanStack Router (file-based, type-safe, guarded, code-split per route) · TanStack Virtual (long grids) · React Hook Form + Zod · i18next · Recharts · dnd-kit · cmdk · MSW + Faker · lucide-react · sonner · date-fns (+ `@date-fns/tz`, Asia/Dubai) · write-excel-file (Excel export) · idb-keyval (offline queue).

---

## Folder structure

```
src/
├── app/                 # Store, query client, router, providers, UI slice (theme, language, sidebar, branch)
├── routes/              # TanStack Router file routes: thin files with guards (beforeLoad) and search validation
│   ├── __root.tsx       # Root: 404 page, error boundary, document title and direction
│   ├── login.tsx  pin.tsx  lock.tsx
│   ├── _app.tsx         # Signed-in layout (sidebar + top bar), auth guard, onboarding tour
│   ├── _app/            # Every staff module: dashboard, pos, kds, orders, menu-management, inventory,
│   │                    #   purchasing, employees, payroll, customers, accounting, reports, settings/…
│   └── _shop/           # Public storefront: menu, table QR, cart, checkout, order tracking, account
├── features/
│   └── <feature>/       # One folder per module (41 features, from accounting to waste)
│       ├── api/         # TanStack Query hooks (queries, mutations, optimistic updates)
│       ├── components/  # Pages and feature components
│       ├── lib/         # Pure logic with unit tests (pricing, costing, payroll, VAT, reports…)
│       ├── schemas/     # Zod schemas + inferred types (the API contract)
│       └── slice.ts     # Redux slice, if the feature has client state
├── services/api/        # The ONLY layer that knows URLs: http client, config, typed endpoints, query-string contract
├── mocks/               # MSW worker, handlers (one file per area), seed data, localStorage-backed mock DB
├── components/
│   ├── ui/              # shadcn/ui primitives
│   ├── shared/          # DataTable, PageHeader, EmptyState, Can, ConfirmDialog, ImageUpload, Logo…
│   ├── back-office/     # Print sheets and shared back-office pieces
│   └── layout/          # Sidebar, top bar, command palette, branch switcher, notifications, tour, route states
├── hooks/               # usePermission, useLocale, useTheme, useIdle, useCreateIntent…
├── lib/                 # Module + permission registry, formatters (AED, dates), route guards, i18n setup
├── locales/             # en.json, ar.json — every visible string lives here
├── styles/              # theme.css (design tokens), globals
└── assets/brand/        # Logo files
```

### Rules the code follows

- **Components never call `fetch`.** They use feature Query hooks. The hooks call `services/api/endpoints/*`, and only `services/api` builds URLs.
- **Every response is typed** (`Paginated<T>`, `ApiErrorBody`, feature types inferred from Zod).
- **Every list and page has loading skeletons, an empty state with a call to action, and an error state with Retry.**
- **No hard-coded UI text.** `npm run i18n:check` fails if a key is missing in either language, or if Arabic is missing one of its 6 plural forms.
- **RTL-safe styling:** only logical classes (`ms-*`, `pe-*`, `start-*`, `text-start`). Directional icons flip with `rtl:-scale-x-100`.
- **Money** is computed in fils and shown as `AED 1,250.00`; dates use Asia/Dubai.

---

## Permissions in code

```tsx
const canEdit = usePermission('users.edit')                       // boolean
const canAny = usePermission(['audit.view', 'audit.export'], 'any')
const can = usePermissions()                                      // checker for many tests
can('settings.edit')

<Can permission="users.create">
  <Button>New user</Button>
</Can>
```

Permissions are strings in the form `module.action` (for example `users.edit` or `pos.discount`); the registry is [`src/lib/modules.ts`](src/lib/modules.ts). Routes are protected in `beforeLoad` with `requirePermission('users.view')`. The sidebar and the command palette list only the modules the current user can open. The mock API checks the same permissions, so a hidden button is never the only guard.

---

## Brand & design system

The palette comes from the Apex Aora logo. The master file is `docs/brand/apex-aora-logo.png`.

| Role             | Token                                       | Use                                                                        |
| ---------------- | ------------------------------------------- | -------------------------------------------------------------------------- |
| Primary · violet | `primary`, `brand-50…950`                   | Actions, links, focus, selection                                           |
| Accent · gold    | `gold`, `gold-text`, `gold-50…950`          | Premium touches only (main branch, featured items, wordmark), never status |
| Loop gradient    | `bg-brand-gradient`                         | Brand moments: auth panel, hero buttons                                    |
| Ink neutrals     | `background`, `card`, `muted`, `border`     | Cool near-black surfaces in dark mode, matching the logo                   |
| Status           | `success`, `warning`, `destructive`, `info` | Always shown with a text or icon label                                     |
| Charts           | `chart-1…5`                                 | Checked for colorblind separation and contrast in both modes               |

All tokens are CSS variables in [`src/styles/theme.css`](src/styles/theme.css), with separate light and dark values. **Settings → Appearance** can swap the brand ramp for another preset at runtime. To browse the tokens, open **`/design`** in the app (sidebar → Design system). Click any swatch there to copy its token.

Formatting is shared across the app: currency renders as `AED 1,250.00`, dates as `dd MMM yyyy`, and times in Asia/Dubai. Fonts are Inter for English and IBM Plex Sans Arabic for Arabic.

---

## Backend handover

The frontend is finished against a mock API. A backend that answers the same requests the same way can replace it without frontend changes. The mock handlers in [`src/mocks/handlers`](src/mocks/handlers) are the reference implementation: they validate input, check permissions, return the documented errors and write audit entries.

### Switching from MSW to the real API

1. Set the environment variables (`.env`, `.env.production`, or your CI):

   ```bash
   VITE_USE_MOCKS=false
   VITE_API_BASE_URL=https://api.apexaora.ae/v1
   ```

   With `VITE_USE_MOCKS=false`, the MSW worker, Faker and the seed are never imported, so they are left out of the production bundle. The demo-credentials panel is hidden too.

2. These settings are read in one file: [`src/services/api/config.ts`](src/services/api/config.ts). The HTTP client in [`src/services/api/client.ts`](src/services/api/client.ts) sends:
   - `Authorization: Bearer <token>`: the staff token, or the customer token for paths under `/public/`
   - `Accept-Language: en | ar`
   - JSON bodies

   A `401` signs the staff user out (or the customer, for `/public/` paths). Staff screens do not call the API while the device is offline; the POS queues orders and payments in IndexedDB instead and replays them in order.

### Contract

**Errors**: a non-2xx status with

```json
{
  "code": "EMAIL_TAKEN",
  "message": "…",
  "fieldErrors": { "email": "validation.emailTaken" },
  "details": {}
}
```

The `code` is looked up in `errors.codes.*` for the toast, so new codes need a translation. `fieldErrors` values are i18n keys and are attached to the form fields. `details` carries machine-readable context (for example `{ "itemIds": [...] }` with `ITEM_UNAVAILABLE`). Validation errors are `422 VALIDATION_ERROR`, missing permissions `403 FORBIDDEN`, an expired session `401 UNAUTHORIZED`.

**Lists** that use the shared data table take:

```
page=1&pageSize=20&sort=name:asc,lastLoginAt:desc&q=ali
&role=role_manager,role_cashier                  # select / multi-select filters (comma-separated)
&lastLoginFrom=2025-01-01&lastLoginTo=2025-01-31 # date ranges: <key>From / <key>To (Asia/Dubai dates)
&totalMin=100&totalMax=500                       # number ranges: <key>Min / <key>Max
```

and respond with `{ "data": T[], "meta": { "total", "page", "pageSize", "pageCount" } }` (`Paginated<T>`).

**Analytics and finance** reads take `AnalyticsParams = { from, to, branchId?, compare?: 'previous' | 'lastYear' }` or `FinanceRange = { from, to, branchId? }`. Dates are `yyyy-MM-dd` in Asia/Dubai; timestamps are ISO 8601. Amounts are AED numbers with two decimals. IDs are strings.

**Branch scope**: users only see their branches. The active branch is sent as `branchId` where a request is branch-specific; without it the response covers all of the user's branches.

**Audit**: every write that changes business data creates an audit entry `{ id, createdAt, actor, action, module, record: { id, label }, ip, userAgent, branchId, changes: [{ field, before, after }] }`, shown in `/audit-log`. Sensitive POS actions also record the approving manager.

**Manager approvals**: `POST /ops/approvals` checks a manager PIN and returns an `approvalId` that is valid once for 2 minutes. Voids, refunds, cancellations, large discounts and large cash-outs send it with the request.

### Types

Request and response types are the TypeScript types named in the tables below. They live in `src/features/*/schemas/*.ts` (most are inferred from Zod schemas, so the validation rules are next to them) and in `src/services/api/types.ts`. The typed client for each area is in [`src/services/api/endpoints`](src/services/api/endpoints).

### Endpoints

All paths are relative to `VITE_API_BASE_URL`. **Access** is the permission the mock API checks ("or" means any one of them). "public" endpoints need no staff session; storefront account endpoints need the customer session. **Notes** list the success status when it is not 200, whether the call writes an audit entry, and the specific errors it can return besides validation, `401` and `403`.

**Mock only.** `GET` and `POST /mock/live-service` (the **Start a live service now** demo action) exist only in the mock API. The backend must not implement them; with `VITE_USE_MOCKS=false` the button, the KDS prompt and the floor-plan banner are hidden.

<details>
<summary><b>Auth & session</b> — Phase 1, 6 endpoints (<code>src/mocks/handlers/auth.ts</code>)</summary>

| Method | Path               | Access             | Request                               | Response        | Notes                                                  |
| ------ | ------------------ | ------------------ | ------------------------------------- | --------------- | ------------------------------------------------------ |
| `POST` | `/auth/login`      | public             | `LoginRequest`                        | `AuthSession`   | audited; 401 INVALID_CREDENTIALS, 403 ACCOUNT_INACTIVE |
| `POST` | `/auth/pin-login`  | public (staff PIN) | `PinLoginRequest`                     | `AuthSession`   | audited; 401 INVALID_PIN, 404 NOT_FOUND                |
| `GET`  | `/auth/staff`      | public             | `query: { branchId: string \| null }` | `StaffMember[]` | —                                                      |
| `GET`  | `/auth/me`         | signed in          | —                                     | `MeResponse`    | —                                                      |
| `POST` | `/auth/verify-pin` | signed in          | `{ pin: string }`                     | `void`          | 204; 401 INVALID_PIN                                   |
| `POST` | `/auth/logout`     | signed in          | —                                     | `void`          | 204; audited                                           |

</details>

<details>
<summary><b>Users</b> — Phase 1, 8 endpoints (<code>src/mocks/handlers/users.ts</code>)</summary>

| Method   | Path                   | Access                | Request                                     | Response               | Notes                                |
| -------- | ---------------------- | --------------------- | ------------------------------------------- | ---------------------- | ------------------------------------ |
| `GET`    | `/users`               | `users.view`          | `query: ListQuery`                          | `Paginated<User>`      | —                                    |
| `GET`    | `/users/:id`           | `users.view`          | —                                           | `User`                 | —                                    |
| `POST`   | `/users`               | `users.create`        | `UserPayload`                               | `User`                 | 201; audited                         |
| `PATCH`  | `/users/:id`           | `users.edit`          | `Partial<UserPayload>`                      | `User`                 | audited; 400 CANNOT_DEACTIVATE_SELF  |
| `POST`   | `/users/:id/status`    | `users.edit`          | `{ status: UserStatus }`                    | `User`                 | audited; 400 CANNOT_DEACTIVATE_SELF  |
| `POST`   | `/users/:id/reset-pin` | `users.resetPin`      | —                                           | `{ pin: string }`      | audited                              |
| `DELETE` | `/users/:id`           | `users.delete`        | —                                           | `void`                 | 204; audited; 400 CANNOT_DELETE_SELF |
| `POST`   | `/users/bulk`          | permission per action | `{ action: BulkUserAction, ids: string[] }` | `{ affected: number }` | audited                              |

</details>

<details>
<summary><b>Roles & permissions</b> — Phase 1, 6 endpoints (<code>src/mocks/handlers/roles.ts</code>)</summary>

| Method   | Path                     | Access                       | Request                         | Response | Notes                                          |
| -------- | ------------------------ | ---------------------------- | ------------------------------- | -------- | ---------------------------------------------- |
| `GET`    | `/roles`                 | `roles.view` or `users.view` | —                               | `Role[]` | —                                              |
| `GET`    | `/roles/:id`             | `roles.view` or `users.view` | —                               | `Role`   | —                                              |
| `POST`   | `/roles`                 | `roles.create`               | `RolePayload`                   | `Role`   | 201; audited                                   |
| `PATCH`  | `/roles/:id`             | `roles.edit`                 | `Partial<RolePayload>`          | `Role`   | audited                                        |
| `PUT`    | `/roles/:id/permissions` | `roles.edit`                 | `{ permissions: Permission[] }` | `Role`   | audited; 400 ROLE_LOCKED                       |
| `DELETE` | `/roles/:id`             | `roles.delete`               | —                               | `void`   | 204; audited; 400 SYSTEM_ROLE, 409 ROLE_IN_USE |

</details>

<details>
<summary><b>Audit log</b> — Phase 1, 2 endpoints (<code>src/mocks/handlers/audit.ts</code>)</summary>

| Method | Path              | Access    | Request            | Response              | Notes         |
| ------ | ----------------- | --------- | ------------------ | --------------------- | ------------- |
| `GET`  | `/audit-logs`     | signed in | `query: ListQuery` | `Paginated<AuditLog>` | —             |
| `GET`  | `/audit-logs/:id` | signed in | —                  | `AuditLog`            | 404 NOT_FOUND |

</details>

<details>
<summary><b>Restaurant profile & branches</b> — Phase 1, 6 endpoints (<code>src/mocks/handlers/settings.ts</code>)</summary>

| Method  | Path                | Access          | Request                  | Response            | Notes                                            |
| ------- | ------------------- | --------------- | ------------------------ | ------------------- | ------------------------------------------------ |
| `GET`   | `/settings/profile` | `settings.view` | —                        | `RestaurantProfile` | —                                                |
| `PUT`   | `/settings/profile` | `settings.edit` | `RestaurantProfile`      | `RestaurantProfile` | audited                                          |
| `GET`   | `/branches/options` | public          | —                        | `Branch[]`          | —                                                |
| `GET`   | `/branches`         | `settings.view` | `query: ListQuery`       | `Paginated<Branch>` | —                                                |
| `POST`  | `/branches`         | `settings.edit` | `BranchPayload`          | `Branch`            | 201; audited                                     |
| `PATCH` | `/branches/:id`     | `settings.edit` | `Partial<BranchPayload>` | `Branch`            | audited; 400 MAIN_BRANCH_INACTIVE, 404 NOT_FOUND |

</details>

<details>
<summary><b>Notifications & summary</b> — Phase 1, 4 endpoints (<code>src/mocks/handlers/dashboard.ts</code>)</summary>

| Method | Path                      | Access           | Request                               | Response            | Notes              |
| ------ | ------------------------- | ---------------- | ------------------------------------- | ------------------- | ------------------ |
| `GET`  | `/dashboard/summary`      | `dashboard.view` | `query: { branchId: string \| null }` | `DashboardSummary`  | —                  |
| `GET`  | `/notifications`          | signed in        | —                                     | `AppNotification[]` | —                  |
| `POST` | `/notifications/read-all` | signed in        | —                                     | `void`              | 204                |
| `POST` | `/notifications/:id/read` | signed in        | —                                     | `void`              | 204; 404 NOT_FOUND |

</details>

<details>
<summary><b>Storefront: menu & table QR</b> — Phase 2, 6 endpoints (<code>src/mocks/handlers/storefront.ts</code>)</summary>

| Method | Path                             | Access | Request                                  | Response             | Notes                                           |
| ------ | -------------------------------- | ------ | ---------------------------------------- | -------------------- | ----------------------------------------------- |
| `GET`  | `/public/menu`                   | public | —                                        | `MenuResponse`       | —                                               |
| `GET`  | `/public/menu/items/:id`         | public | —                                        | `MenuItem`           | 404 ITEM_NOT_FOUND                              |
| `GET`  | `/public/delivery-zones`         | public | —                                        | `DeliveryZone[]`     | —                                               |
| `POST` | `/public/promos/validate`        | public | `{ code: string, orderType: OrderType }` | `Promo`              | 422 PROMO_INVALID                               |
| `GET`  | `/public/tables/:token`          | public | —                                        | `PublicTable`        | —                                               |
| `POST` | `/public/tables/:token/requests` | public | `{ type: TableRequestType }`             | `TableRequestResult` | 201; 422 VALIDATION_ERROR, 429 REQUEST_COOLDOWN |

</details>

<details>
<summary><b>Customer account</b> — Phase 2, 12 endpoints (<code>src/mocks/handlers/customer.ts</code>)</summary>

| Method   | Path                               | Access           | Request                               | Response           | Notes                                            |
| -------- | ---------------------------------- | ---------------- | ------------------------------------- | ------------------ | ------------------------------------------------ |
| `POST`   | `/public/auth/otp`                 | public           | `{ phone: string }`                   | `OtpRequestResult` | 201; 422 VALIDATION_ERROR, 429 OTP_RATE_LIMITED  |
| `POST`   | `/public/auth/otp/verify`          | public           | `{ requestId: string, code: string }` | `CustomerSession`  | 410 OTP_EXPIRED, 422 OTP_INVALID, 429 OTP_LOCKED |
| `POST`   | `/public/auth/logout`              | public           | —                                     | `void`             | 204                                              |
| `GET`    | `/public/me`                       | customer session | —                                     | `Customer`         | —                                                |
| `PATCH`  | `/public/me`                       | customer session | `Partial<ProfileFormValues>`          | `Customer`         | 422 VALIDATION_ERROR                             |
| `GET`    | `/public/me/orders`                | customer session | —                                     | `CustomerOrder[]`  | —                                                |
| `GET`    | `/public/me/loyalty`               | customer session | —                                     | `LoyaltySummary`   | —                                                |
| `GET`    | `/public/me/addresses`             | customer session | —                                     | `Address[]`        | —                                                |
| `POST`   | `/public/me/addresses`             | customer session | `AddressPayload`                      | `Address`          | 201; 422 ADDRESS_LIMIT                           |
| `PATCH`  | `/public/me/addresses/:id`         | customer session | `Partial<AddressPayload>`             | `Address`          | —                                                |
| `DELETE` | `/public/me/addresses/:id`         | customer session | —                                     | `void`             | 204                                              |
| `POST`   | `/public/me/addresses/:id/default` | customer session | —                                     | `Address[]`        | —                                                |

</details>

<details>
<summary><b>Online orders & tracking</b> — Phase 2, 3 endpoints (<code>src/mocks/handlers/customer-orders.ts</code>)</summary>

| Method | Path                        | Access | Request             | Response        | Notes                                                                                                                        |
| ------ | --------------------------- | ------ | ------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/public/orders`            | public | `PlaceOrderRequest` | `CustomerOrder` | 201; 402 PAYMENT_DECLINED, 409 ITEM_UNAVAILABLE, 422 BELOW_MINIMUM, 422 BRANCH_NOT_FOUND, 422 EMPTY_CART, 422 INVALID_SLOT … |
| `GET`  | `/public/orders/:id`        | public | —                   | `CustomerOrder` | —                                                                                                                            |
| `POST` | `/public/orders/:id/rating` | public | `RatingPayload`     | `CustomerOrder` | 409 ALREADY_RATED, 409 NOT_RATEABLE, 422 VALIDATION_ERROR                                                                    |

</details>

<details>
<summary><b>POS & orders</b> — Phase 3, 32 endpoints (<code>src/mocks/handlers/ops-orders.ts</code>)</summary>

| Method   | Path                                     | Access                                                         | Request                                                                                        | Response                  | Notes                                                                                                        |
| -------- | ---------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GET`    | `/ops/events`                            | signed in                                                      | `query: { after: number, branchId: string \| null }`                                           | `OrderEventsPage`         | —                                                                                                            |
| `GET`    | `/ops/menu`                              | `pos.view` or `kds.view` or `tables.view` or `orders.view`     | —                                                                                              | `OpsMenu`                 | —                                                                                                            |
| `GET`    | `/ops/settings`                          | `pos.view` or `kds.view` or `tables.view` or `orders.view`     | —                                                                                              | `OpsSettings`             | —                                                                                                            |
| `PUT`    | `/ops/settings`                          | `settings.edit`                                                | `OpsSettings`                                                                                  | `OpsSettings`             | audited; 422 VALIDATION_ERROR                                                                                |
| `POST`   | `/ops/menu/items/:id/availability`       | `pos.soldOut` or `menu.edit`                                   | `{ isAvailable: boolean }`                                                                     | `MenuItem`                | audited; 404 ITEM_NOT_FOUND                                                                                  |
| `GET`    | `/ops/drivers`                           | `orders.view` or `pos.view`                                    | `query: { branchId: string \| null }`                                                          | `Driver[]`                | —                                                                                                            |
| `GET`    | `/mock/live-service`                     | owner or manager role, or `settings.edit`                      | —                                                                                              | `LiveServiceStatus`       | **mock only — not for the backend**                                                                          |
| `POST`   | `/mock/live-service`                     | owner or manager role, or `settings.edit`                      | —                                                                                              | `LiveServiceResult`       | **mock only — not for the backend**; audited; 409 LIVE_SERVICE_RUNNING, 409 LIVE_SERVICE_UNAVAILABLE         |
| `GET`    | `/ops/staff`                             | `orders.view`                                                  | —                                                                                              | `StaffOptions`            | —                                                                                                            |
| `GET`    | `/ops/customers/lookup`                  | `pos.view` or `customers.view`                                 | `query: { phone: string }`                                                                     | `CustomerLookup`          | 404 CUSTOMER_NOT_FOUND, 422 VALIDATION_ERROR                                                                 |
| `POST`   | `/ops/approvals`                         | signed in                                                      | `ApprovalRequest`                                                                              | `Approval`                | audited; 403 APPROVER_NOT_ALLOWED, 422 INVALID_PIN, 422 VALIDATION_ERROR                                     |
| `GET`    | `/ops/orders/active`                     | `pos.view` or `orders.view` or `tables.view`                   | `query: { branchId: string \| null }`                                                          | `OrderListRow[]`          | —                                                                                                            |
| `GET`    | `/ops/delivery`                          | `orders.view`                                                  | `query: { branchId: string \| null }`                                                          | `OrderListRow[]`          | —                                                                                                            |
| `GET`    | `/ops/orders`                            | `orders.view`                                                  | `query: ListQuery`                                                                             | `Paginated<OrderListRow>` | —                                                                                                            |
| `GET`    | `/ops/orders/:id`                        | `orders.view` or `pos.view` or `tables.view` or `kds.view`     | —                                                                                              | `OrderListRow`            | —                                                                                                            |
| `POST`   | `/ops/orders`                            | `pos.create` or `orders.create`                                | `CreateOrderRequest`                                                                           | `OrderListRow`            | 201; audited; 409 TABLE_HAS_ORDER, 422 EMPTY_ORDER, 422 TABLE_NOT_FOUND, 422 VALIDATION_ERROR                |
| `PATCH`  | `/ops/orders/:id`                        | `pos.create` or `orders.edit`                                  | `Partial<Pick<Order, 'guests' \| 'notes' \| 'customer' \| 'address' \| 'aggregatorRef'>>`      | `OrderListRow`            | —                                                                                                            |
| `POST`   | `/ops/orders/:id/items`                  | `pos.create` or `orders.edit`                                  | `{ batchId: string; items: NewItem[]; send: boolean; approvalId?: string \| null }`            | `OrderListRow`            | 422 EMPTY_ORDER                                                                                              |
| `POST`   | `/ops/orders/:id/send`                   | `pos.create` or `orders.edit`                                  | —                                                                                              | `OrderListRow`            | 409 NOTHING_TO_SEND, 409 ORDER_CLOSED                                                                        |
| `POST`   | `/ops/orders/:id/hold`                   | `pos.create`                                                   | —                                                                                              | `OrderListRow`            | —                                                                                                            |
| `POST`   | `/ops/orders/:id/resume`                 | `pos.create`                                                   | —                                                                                              | `OrderListRow`            | —                                                                                                            |
| `POST`   | `/ops/orders/:id/discount`               | `pos.create` or `orders.edit`                                  | `{ discount: Discount \| null, approvalId: string \| null }`                                   | `OrderListRow`            | audited                                                                                                      |
| `POST`   | `/ops/orders/:id/items/:itemId/discount` | `pos.create` or `orders.edit`                                  | `{ discount: Discount \| null, approvalId: string \| null }`                                   | `OrderListRow`            | audited                                                                                                      |
| `PATCH`  | `/ops/orders/:id/items/:itemId`          | `pos.create` or `orders.edit`                                  | `Partial<Pick<OrderItem, 'quantity' \| 'note' \| 'allergy' \| 'seat' \| 'course'>>`            | `OrderListRow`            | 409 ITEM_SENT                                                                                                |
| `DELETE` | `/ops/orders/:id/items/:itemId`          | `pos.create` or `orders.edit`                                  | —                                                                                              | `OrderListRow`            | 409 ITEM_SENT                                                                                                |
| `POST`   | `/ops/orders/:id/items/:itemId/void`     | signed in; `pos.voidItem` or a manager approval (`approvalId`) | `VoidItemRequest`                                                                              | `OrderListRow`            | audited; 409 ALREADY_VOIDED, 409 ITEM_NOT_SENT, 422 VALIDATION_ERROR                                         |
| `POST`   | `/ops/orders/:id/items/:itemId/status`   | `kds.edit` or `orders.edit` or `tables.edit`                   | `{ status: KitchenStatus }`                                                                    | `OrderListRow`            | 409 ALREADY_VOIDED, 422 VALIDATION_ERROR                                                                     |
| `POST`   | `/ops/orders/:id/cancel`                 | `pos.create`                                                   | `{ reason: string, approvalId: string \| null }`                                               | `OrderListRow`            | audited; 409 ORDER_HAS_PAYMENTS                                                                              |
| `POST`   | `/ops/orders/:id/payments`               | `pos.pay`                                                      | `PayRequest`                                                                                   | `OrderListRow`            | 409 SHIFT_REQUIRED, 422 CASH_SHORT, 422 OVERPAYMENT, 422 VALIDATION_ERROR                                    |
| `POST`   | `/ops/orders/:id/refunds`                | signed in; `pos.refund` or a manager approval (`approvalId`)   | `RefundRequest`                                                                                | `OrderListRow`            | audited; 409 NOT_PAID, 409 SHIFT_REQUIRED, 422 ALREADY_REFUNDED, 422 NOTHING_TO_REFUND, 422 VALIDATION_ERROR |
| `POST`   | `/ops/orders/:id/driver`                 | `orders.edit`                                                  | `{ driverId: string \| null }`                                                                 | `OrderListRow`            | 404 DRIVER_NOT_FOUND, 409 NOT_DELIVERY                                                                       |
| `POST`   | `/ops/orders/:id/delivery`               | `orders.edit`                                                  | `{ stage: 'new' \| 'preparing' \| 'ready' \| 'out' \| 'delivered', driverId: string \| null }` | `OrderListRow`            | 409 ALREADY_DELIVERED, 409 NOT_DELIVERY, 422 DRIVER_REQUIRED                                                 |

</details>

<details>
<summary><b>Floor plan & tables</b> — Phase 3, 10 endpoints (<code>src/mocks/handlers/ops-floor.ts</code>)</summary>

| Method | Path                                       | Access                      | Request                               | Response               | Notes                                                                       |
| ------ | ------------------------------------------ | --------------------------- | ------------------------------------- | ---------------------- | --------------------------------------------------------------------------- |
| `GET`  | `/ops/floor`                               | `tables.view` or `pos.view` | `query: { branchId: string \| null }` | `FloorView`            | —                                                                           |
| `PUT`  | `/ops/floor`                               | `tables.create`             | `FloorLayout`                         | `FloorView`            | audited; 409 TABLE_IN_USE, 422 DUPLICATE_TABLE_NUMBER, 422 VALIDATION_ERROR |
| `POST` | `/ops/tables/:id/clean`                    | `tables.view`               | —                                     | `FloorView`            | —                                                                           |
| `POST` | `/ops/tables/:id/bill-request`             | `tables.view` or `pos.view` | —                                     | `FloorView`            | 409 TABLE_EMPTY                                                             |
| `POST` | `/ops/orders/:id/move`                     | `tables.transfer`           | `MoveOrderRequest`                    | `FloorView`            | audited; 409 ORDER_CLOSED, 409 TABLE_OCCUPIED, 422 TABLE_NOT_FOUND          |
| `POST` | `/ops/tables/:id/merge`                    | `tables.transfer`           | `MergeTablesRequest`                  | `FloorView`            | audited; 409 MERGE_PAID_ORDER, 409 TABLE_EMPTY, 422 VALIDATION_ERROR        |
| `POST` | `/ops/tables/:id/split`                    | `tables.transfer`           | `SplitTableRequest`                   | `FloorView`            | 409 ORDER_CLOSED, 422 VALIDATION_ERROR                                      |
| `GET`  | `/ops/waiter/inbox`                        | `tables.view` or `pos.view` | `query: { branchId: string \| null }` | `WaiterNotification[]` | —                                                                           |
| `POST` | `/ops/waiter/calls/:id/done`               | `tables.view` or `pos.view` | —                                     | `WaiterNotification[]` | 404 NOT_FOUND                                                               |
| `POST` | `/ops/waiter/ready/:orderId/:round/served` | `tables.view` or `pos.view` | —                                     | `WaiterNotification[]` | —                                                                           |

</details>

<details>
<summary><b>Kitchen display</b> — Phase 3, 4 endpoints (<code>src/mocks/handlers/ops-kds.ts</code>)</summary>

| Method | Path                          | Access                      | Request                                                                   | Response   | Notes                     |
| ------ | ----------------------------- | --------------------------- | ------------------------------------------------------------------------- | ---------- | ------------------------- |
| `GET`  | `/ops/kds/tickets`            | `kds.view`                  | `query: { branchId: string \| null, station: KdsStation, view: KdsView }` | `KdsBoard` | —                         |
| `POST` | `/ops/kds/tickets/:id/bump`   | `kds.bump`                  | `{ station: KdsStation }`                                                 | `void`     | 204; 404 TICKET_NOT_FOUND |
| `POST` | `/ops/kds/tickets/:id/recall` | `kds.bump`                  | `{ station: KdsStation }`                                                 | `void`     | 204; 404 TICKET_NOT_FOUND |
| `POST` | `/ops/kds/tickets/:id/serve`  | `kds.bump` or `orders.edit` | —                                                                         | `void`     | 204                       |

</details>

<details>
<summary><b>Shifts & cash</b> — Phase 3, 7 endpoints (<code>src/mocks/handlers/ops-shifts.ts</code>)</summary>

| Method | Path                        | Access     | Request                                           | Response                   | Notes                                                                |
| ------ | --------------------------- | ---------- | ------------------------------------------------- | -------------------------- | -------------------------------------------------------------------- |
| `GET`  | `/ops/shifts/current`       | `pos.view` | —                                                 | `ShiftWithSummary \| null` | —                                                                    |
| `GET`  | `/ops/shifts`               | `pos.view` | `query: { branchId: string \| null }`             | `ShiftWithSummary[]`       | —                                                                    |
| `POST` | `/ops/shifts/open`          | `pos.pay`  | `OpenShiftRequest & { branchId: string \| null }` | `ShiftWithSummary`         | 201; audited; 409 SHIFT_ALREADY_OPEN, 422 INVALID_PIN                |
| `GET`  | `/ops/shifts/:id`           | `pos.view` | —                                                 | —                          | —                                                                    |
| `GET`  | `/ops/shifts/:id/report`    | `pos.view` | —                                                 | `ShiftReport`              | —                                                                    |
| `POST` | `/ops/shifts/:id/movements` | signed in  | `CashMovementRequest`                             | `ShiftWithSummary`         | audited; 409 SHIFT_CLOSED, 422 NOT_ENOUGH_CASH, 422 VALIDATION_ERROR |
| `POST` | `/ops/shifts/:id/close`     | signed in  | `CloseShiftRequest`                               | `ShiftReport`              | audited; 403 APPROVAL_REQUIRED, 409 SHIFT_CLOSED                     |

</details>

<details>
<summary><b>Menu management & recipes</b> — Phase 4, 34 endpoints (<code>src/mocks/handlers/bo-menu.ts</code>)</summary>

| Method   | Path                              | Access                                                                                          | Request                                                | Response                   | Notes                                               |
| -------- | --------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------ | -------------------------- | --------------------------------------------------- |
| `GET`    | `/menu-admin/items`               | `menu.view`                                                                                     | `query: ListQuery`                                     | `Paginated<AdminMenuItem>` | —                                                   |
| `GET`    | `/menu-admin/items/:id`           | `menu.view`                                                                                     | —                                                      | `ItemDetail`               | —                                                   |
| `POST`   | `/menu-admin/items`               | `menu.create`                                                                                   | `ItemPayload`                                          | `AdminMenuItem`            | 201; audited                                        |
| `PATCH`  | `/menu-admin/items/:id`           | `menu.edit` (+ `menu.changePrice` for prices)                                                   | `ItemPayload`                                          | `AdminMenuItem`            | audited                                             |
| `DELETE` | `/menu-admin/items/:id`           | `menu.delete`                                                                                   | —                                                      | `void`                     | 204; audited                                        |
| `POST`   | `/menu-admin/items/price-preview` | `menu.view`                                                                                     | `{ ids: string[], update: PriceUpdateValues }`         | `PriceChangePreview[]`     | —                                                   |
| `POST`   | `/menu-admin/items/bulk`          | permission per action                                                                           | `{ ids: string[], action: BulkItemAction }`            | `{ updated: number }`      | audited; 422 VALIDATION_ERROR                       |
| `PUT`    | `/menu-admin/items/:id/recipes`   | `menu.recipes` or `menu.edit`                                                                   | `{ recipes: RecipePayload[] }`                         | `ItemRecipe[]`             | audited                                             |
| `GET`    | `/menu-admin/items/:id/history`   | `menu.view`                                                                                     | —                                                      | `MenuChange[]`             | —                                                   |
| `GET`    | `/menu-admin/categories`          | `menu.view`                                                                                     | —                                                      | `AdminCategory[]`          | —                                                   |
| `POST`   | `/menu-admin/categories`          | `menu.create`                                                                                   | `CategoryFormValues`                                   | `AdminCategory`            | 201; audited                                        |
| `PATCH`  | `/menu-admin/categories/:id`      | `menu.edit`                                                                                     | `CategoryFormValues`                                   | `AdminCategory`            | audited; 404 NOT_FOUND                              |
| `POST`   | `/menu-admin/categories/reorder`  | `menu.edit`                                                                                     | `{ ids: string[] }`                                    | `AdminCategory[]`          | audited                                             |
| `DELETE` | `/menu-admin/categories/:id`      | `menu.delete`                                                                                   | —                                                      | `void`                     | 204; audited; 404 NOT_FOUND, 409 CATEGORY_NOT_EMPTY |
| `GET`    | `/menu-admin/modifier-groups`     | `menu.view`                                                                                     | —                                                      | `ModifierGroupRow[]`       | —                                                   |
| `POST`   | `/menu-admin/modifier-groups`     | `menu.create`                                                                                   | `ModifierGroupFormValues`                              | `ModifierGroupRow`         | 201; audited                                        |
| `PATCH`  | `/menu-admin/modifier-groups/:id` | `menu.edit`                                                                                     | `ModifierGroupFormValues`                              | `ModifierGroupRow`         | audited; 404 NOT_FOUND                              |
| `DELETE` | `/menu-admin/modifier-groups/:id` | `menu.delete`                                                                                   | —                                                      | `void`                     | 204; audited; 404 NOT_FOUND, 409 GROUP_IN_USE       |
| `GET`    | `/menu-admin/deals`               | `menu.view`                                                                                     | —                                                      | `DealRow[]`                | —                                                   |
| `POST`   | `/menu-admin/deals`               | `menu.create`                                                                                   | `DealFormValues`                                       | `DealRow`                  | 201; audited                                        |
| `PATCH`  | `/menu-admin/deals/:id`           | `menu.edit`                                                                                     | `DealFormValues`                                       | `DealRow`                  | audited; 404 NOT_FOUND                              |
| `DELETE` | `/menu-admin/deals/:id`           | `menu.delete`                                                                                   | —                                                      | `void`                     | 204; audited; 404 NOT_FOUND                         |
| `GET`    | `/recipes/components`             | `menu.view`                                                                                     | —                                                      | `RecipeComponent[]`        | —                                                   |
| `GET`    | `/recipes/costing`                | `menu.view`                                                                                     | `query: ListQuery`                                     | `Paginated<ItemCosting>`   | —                                                   |
| `GET`    | `/recipes/costing/summary`        | `menu.view`                                                                                     | —                                                      | `CostingSummary`           | —                                                   |
| `POST`   | `/recipes/what-if`                | `menu.view`                                                                                     | `{ changes: { ingredientId: string; pct: number }[] }` | `WhatIfResult`             | —                                                   |
| `GET`    | `/recipes/preps`                  | `menu.view`                                                                                     | `query: ListQuery`                                     | `Paginated<PrepCosting>`   | —                                                   |
| `GET`    | `/recipes/preps/:id`              | `menu.view`                                                                                     | —                                                      | `PrepDetail`               | 404 NOT_FOUND                                       |
| `POST`   | `/recipes/preps`                  | `menu.recipes` or `menu.edit`                                                                   | `PrepFormValues`                                       | `PrepCosting`              | 201; audited                                        |
| `PATCH`  | `/recipes/preps/:id`              | `menu.recipes` or `menu.edit`                                                                   | `PrepFormValues`                                       | `PrepCosting`              | audited; 404 NOT_FOUND, 422 VALIDATION_ERROR        |
| `DELETE` | `/recipes/preps/:id`              | `menu.recipes` or `menu.delete`                                                                 | —                                                      | `void`                     | 204; audited; 404 NOT_FOUND, 409 PREP_IN_USE        |
| `POST`   | `/recipes/cost`                   | `menu.view`                                                                                     | `{ lines: RecipeLine[], price: number }`               | `RecipeCostResult`         | —                                                   |
| `GET`    | `/back-office/settings`           | `menu.view` or `inventory.view` or `purchasing.view`                                            | —                                                      | `BackOfficeSettingsView`   | —                                                   |
| `PATCH`  | `/back-office/settings`           | `inventory.approve` or `purchasing.approve` or `menu.approve` (+ `menu.changePrice` for prices) | `BackOfficeSettings`                                   | `BackOfficeSettingsView`   | audited                                             |

</details>

<details>
<summary><b>Inventory</b> — Phase 4, 23 endpoints (<code>src/mocks/handlers/bo-inventory.ts</code>)</summary>

| Method  | Path                                   | Access                                                                   | Request                                                                              | Response                             | Notes                                                           |
| ------- | -------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------ | --------------------------------------------------------------- |
| `GET`   | `/inventory/stock`                     | `inventory.view`                                                         | —                                                                                    | `Paginated<StockRow>`                | —                                                               |
| `GET`   | `/inventory/summary`                   | `inventory.view`                                                         | `query: { store: string }`                                                           | `StockSummary`                       | —                                                               |
| `GET`   | `/inventory/lookups`                   | `inventory.view` or `purchasing.view` or `suppliers.view` or `menu.view` | —                                                                                    | `InventoryLookups`                   | —                                                               |
| `GET`   | `/inventory/ingredients/:id`           | `inventory.view`                                                         | —                                                                                    | `IngredientDetail`                   | —                                                               |
| `GET`   | `/inventory/ingredients/:id/movements` | `inventory.view`                                                         | `query: ListQuery`                                                                   | `Paginated<StockMovement>`           | —                                                               |
| `POST`  | `/inventory/ingredients`               | `inventory.create`                                                       | `IngredientFormValues`                                                               | `Ingredient`                         | 201; audited; 409 SKU_TAKEN                                     |
| `PATCH` | `/inventory/ingredients/:id`           | `inventory.edit`                                                         | `IngredientFormValues`                                                               | `Ingredient`                         | audited; 409 SKU_TAKEN, 409 UNIT_LOCKED                         |
| `POST`  | `/inventory/stores`                    | `inventory.edit`                                                         | —                                                                                    | —                                    | 201; audited                                                    |
| `POST`  | `/inventory/adjustments`               | `inventory.adjustStock`                                                  | `AdjustmentFormValues`                                                               | `{ number: string; onHand: number }` | 201; audited; 422 VALIDATION_ERROR                              |
| `GET`   | `/inventory/transfers`                 | `inventory.view`                                                         | `query: ListQuery`                                                                   | `Paginated<TransferRow>`             | —                                                               |
| `POST`  | `/inventory/transfers`                 | `inventory.create` or `inventory.edit`                                   | `TransferFormValues & { send: boolean }`                                             | `StockTransfer`                      | 201; audited                                                    |
| `POST`  | `/inventory/transfers/:id/:action`     | `inventory.create` or `inventory.edit`                                   | `body ?? {}`                                                                         | `StockTransfer`                      | audited; 404 NOT_FOUND, 409 INVALID_STATE                       |
| `GET`   | `/inventory/usage`                     | `inventory.view`                                                         | `query: { from: string, to: string }`                                                | `UsageReport`                        | —                                                               |
| `GET`   | `/inventory/alerts`                    | `inventory.view` or `purchasing.view`                                    | —                                                                                    | `StockAlert[]`                       | —                                                               |
| `POST`  | `/inventory/alerts/read`               | `inventory.view` or `purchasing.view`                                    | `{ ids: string[] }`                                                                  | `{ read: number }`                   | —                                                               |
| `GET`   | `/stock-counts`                        | `inventory.view`                                                         | `query: ListQuery`                                                                   | `Paginated<StockCountListRow>`       | —                                                               |
| `GET`   | `/stock-counts/:id`                    | `inventory.view`                                                         | —                                                                                    | `StockCountDetail`                   | 404 NOT_FOUND                                                   |
| `POST`  | `/stock-counts`                        | `inventory.count` or `inventory.edit`                                    | `CountFormValues`                                                                    | `StockCount`                         | 201; audited; 422 VALIDATION_ERROR                              |
| `PATCH` | `/stock-counts/:id/lines`              | `inventory.count` or `inventory.edit`                                    | `{ lines: { ingredientId: string; storeId: string; countedQty: number \| null }[] }` | `StockCountRow`                      | 404 NOT_FOUND, 409 INVALID_STATE                                |
| `POST`  | `/stock-counts/:id/:action`            | permission per action                                                    | —                                                                                    | `StockCountRow`                      | audited; 404 NOT_FOUND, 409 INVALID_STATE, 422 COUNT_INCOMPLETE |
| `GET`   | `/waste`                               | `inventory.view`                                                         | `query: ListQuery`                                                                   | `Paginated<WasteRow>`                | —                                                               |
| `GET`   | `/waste/report`                        | `inventory.view`                                                         | `query: { from: string, to: string }`                                                | `WasteReport`                        | —                                                               |
| `POST`  | `/waste`                               | `inventory.waste` or `inventory.create`                                  | `WasteFormValues`                                                                    | `WasteRow`                           | 201; audited; 422 NO_RECIPE, 422 VALIDATION_ERROR               |

</details>

<details>
<summary><b>Suppliers & purchasing</b> — Phase 4, 21 endpoints (<code>src/mocks/handlers/bo-purchasing.ts</code>)</summary>

| Method  | Path                             | Access                                       | Request                                                                           | Response                                                       | Notes                                                  |
| ------- | -------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------ |
| `GET`   | `/suppliers`                     | `suppliers.view` or `purchasing.view`        | `query: ListQuery`                                                                | `Paginated<SupplierRow>`                                       | —                                                      |
| `GET`   | `/suppliers/:id`                 | `suppliers.view` or `purchasing.view`        | —                                                                                 | `{ supplier: SupplierRow; ingredients: SuppliedIngredient[] }` | —                                                      |
| `POST`  | `/suppliers`                     | `suppliers.create`                           | `SupplierFormValues`                                                              | `SupplierRow`                                                  | 201; audited; 409 TRN_TAKEN                            |
| `PATCH` | `/suppliers/:id`                 | `suppliers.edit`                             | `SupplierFormValues`                                                              | `SupplierRow`                                                  | audited; 409 TRN_TAKEN                                 |
| `GET`   | `/suppliers/:id/statement`       | `suppliers.view` or `purchasing.view`        | `query: { from: string, to: string }`                                             | `SupplierStatement`                                            | —                                                      |
| `GET`   | `/purchasing/reorder`            | `purchasing.view`                            | —                                                                                 | `ReorderSuggestion[]`                                          | —                                                      |
| `POST`  | `/purchasing/reorder/draft`      | `purchasing.create`                          | `{ lines: { ingredientId: string; qty: number; supplierId: string \| null }[] }`  | `PurchaseOrderRow[]`                                           | 201; audited; 422 VALIDATION_ERROR                     |
| `GET`   | `/purchasing/orders`             | `purchasing.view` or `suppliers.view`        | `query: ListQuery`                                                                | `Paginated<PurchaseOrderRow>`                                  | —                                                      |
| `GET`   | `/purchasing/orders/:id`         | `purchasing.view` or `suppliers.view`        | —                                                                                 | `PurchaseOrderDetail`                                          | —                                                      |
| `POST`  | `/purchasing/orders`             | `purchasing.create`                          | `PoFormValues`                                                                    | `PurchaseOrderRow`                                             | 201; audited                                           |
| `PATCH` | `/purchasing/orders/:id`         | `purchasing.edit`                            | `PoFormValues`                                                                    | `PurchaseOrderRow`                                             | audited; 409 INVALID_STATE                             |
| `POST`  | `/purchasing/orders/:id/:action` | permission per action                        | `{ via: 'email' \| 'whatsapp' }`                                                  | `PoActionResult`                                               | audited; 404 NOT_FOUND, 409 INVALID_STATE              |
| `GET`   | `/purchasing/receipts`           | `purchasing.view` or `suppliers.view`        | `query: ListQuery`                                                                | `Paginated<GoodsReceiptRow>`                                   | —                                                      |
| `GET`   | `/purchasing/receipts/:id`       | `purchasing.view` or `suppliers.view`        | —                                                                                 | `GoodsReceipt & { receivedByName: string }`                    | 404 NOT_FOUND                                          |
| `POST`  | `/purchasing/receipts`           | `purchasing.edit` or `inventory.create`      | `GrnFormValues & { poId: string \| null; supplierId?: string; storeId?: string }` | `GoodsReceiptResult`                                           | 201; audited; 409 INVALID_STATE, 422 VALIDATION_ERROR  |
| `GET`   | `/purchasing/invoices`           | `purchasing.view` or `suppliers.view`        | `query: ListQuery`                                                                | `Paginated<SupplierInvoiceRow>`                                | —                                                      |
| `POST`  | `/purchasing/invoices`           | `purchasing.edit` or `purchasing.approve`    | `InvoiceFormValues`                                                               | `SupplierInvoiceRow`                                           | 201; audited; 409 INVOICE_EXISTS, 422 VALIDATION_ERROR |
| `GET`   | `/purchasing/payments`           | `purchasing.view` or `suppliers.view`        | `query: ListQuery`                                                                | `Paginated<SupplierPaymentRow>`                                | —                                                      |
| `POST`  | `/purchasing/payments`           | `purchasing.edit` or `purchasing.approve`    | `PaymentFormValues`                                                               | `SupplierPayment`                                              | 201; audited; 422 VALIDATION_ERROR                     |
| `GET`   | `/purchasing/returns`            | `purchasing.view` or `suppliers.view`        | `query: ListQuery`                                                                | `Paginated<SupplierReturnRow>`                                 | —                                                      |
| `POST`  | `/purchasing/returns`            | `purchasing.edit` or `inventory.adjustStock` | `ReturnFormValues`                                                                | `SupplierReturn`                                               | 201; audited; 422 VALIDATION_ERROR                     |

</details>

<details>
<summary><b>HR: employees, attendance, scheduling, leave, payroll</b> — Phase 5, 42 endpoints (<code>src/mocks/handlers/hr.ts</code>)</summary>

| Method   | Path                                     | Access                                                                         | Request                                                                    | Response                       | Notes                                                              |
| -------- | ---------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------ |
| `GET`    | `/hr/employees`                          | `employees.view`                                                               | `query: ListQuery`                                                         | `Paginated<EmployeeRow>`       | —                                                                  |
| `GET`    | `/hr/employees/options`                  | `employees.view` or `attendance.view` or `payroll.view` or `reservations.view` | —                                                                          | `EmployeeOption[]`             | —                                                                  |
| `GET`    | `/hr/employees/:id`                      | `employees.view`                                                               | —                                                                          | `EmployeeRow`                  | —                                                                  |
| `GET`    | `/hr/employees/:id/overview`             | `employees.view`                                                               | —                                                                          | `EmployeeOverview`             | —                                                                  |
| `POST`   | `/hr/employees`                          | `employees.create`                                                             | `EmployeePayload`                                                          | `EmployeeRow`                  | 201; audited                                                       |
| `PATCH`  | `/hr/employees/:id`                      | `employees.edit`                                                               | `EmployeePayload`                                                          | `EmployeeRow`                  | audited                                                            |
| `DELETE` | `/hr/employees/:id`                      | `employees.delete`                                                             | —                                                                          | `void`                         | 204; audited; 409 EMPLOYEE_HAS_PAYROLL                             |
| `PUT`    | `/hr/employees/:id/documents/:type`      | `employees.edit`                                                               | `DocumentPayload`                                                          | `EmployeeRow`                  | audited                                                            |
| `DELETE` | `/hr/employees/:id/documents/:type`      | `employees.edit`                                                               | —                                                                          | `EmployeeRow`                  | audited                                                            |
| `GET`    | `/hr/documents/expiring`                 | `employees.view` or `dashboard.view`                                           | `query`                                                                    | `ExpiringDocument[]`           | —                                                                  |
| `GET`    | `/hr/schedule`                           | `attendance.view`                                                              | `query: { week: string, branchId: string \| null }`                        | `ScheduleWeek`                 | —                                                                  |
| `PUT`    | `/hr/schedule`                           | `attendance.edit`                                                              | `{ weekStart: string, branchId: string \| null, shifts: ScheduleShift[] }` | `{ ok: true }`                 | audited                                                            |
| `POST`   | `/hr/schedule/copy-previous`             | `attendance.edit`                                                              | `{ weekStart: string, branchId: string \| null }`                          | `{ ok: true; copied: number }` | audited                                                            |
| `GET`    | `/hr/attendance`                         | `attendance.view`                                                              | `query: ListQuery`                                                         | `Paginated<AttendanceRecord>`  | —                                                                  |
| `GET`    | `/hr/attendance/summary`                 | `attendance.view` or `dashboard.view`                                          | `query: RangeQuery`                                                        | `AttendanceSummaryRow[]`       | —                                                                  |
| `GET`    | `/hr/attendance/calendar`                | `attendance.view`                                                              | `query: { employeeId: string, month: string }`                             | `AttendanceCalendar`           | —                                                                  |
| `PATCH`  | `/hr/attendance/:id`                     | `attendance.edit`                                                              | `AttendanceEditPayload`                                                    | `AttendanceRecord`             | audited; 422 VALIDATION                                            |
| `POST`   | `/hr/clock`                              | public (staff PIN)                                                             | `{ userId: string, pin: string }`                                          | `ClockResult`                  | 401 INVALID_PIN, 404 NOT_FOUND, 404 NO_EMPLOYEE                    |
| `GET`    | `/hr/me/check-in`                        | signed in                                                                      | —                                                                          | `CheckInStatus`                | —                                                                  |
| `POST`   | `/hr/me/check-in`                        | signed in                                                                      | `{ lat: number; lng: number; accuracy: number }`                           | `ClockResult`                  | 404 NO_EMPLOYEE, 422 NO_BRANCH_LOCATION, 422 OUT_OF_RANGE          |
| `GET`    | `/hr/leaves`                             | `attendance.view` or `employees.view`                                          | `query: ListQuery`                                                         | `Paginated<LeaveRequest>`      | —                                                                  |
| `GET`    | `/hr/leaves/balances`                    | `attendance.view` or `employees.view`                                          | `query: { employeeId: string, year: string }`                              | `LeaveBalance[]`               | —                                                                  |
| `GET`    | `/hr/leaves/calendar`                    | `attendance.view` or `employees.view`                                          | `query: { from: string, to: string, branchId: string \| null }`            | `LeaveRequest[]`               | —                                                                  |
| `POST`   | `/hr/leaves`                             | `attendance.view` or `attendance.create`                                       | `LeavePayload`                                                             | `LeaveRequest`                 | 201; audited; 409 LEAVE_OVERLAP, 422 LEAVE_BALANCE, 422 VALIDATION |
| `POST`   | `/hr/leaves/:id/decision`                | `attendance.approve`                                                           | `{ decision: 'approved' \| 'rejected', comment: string }`                  | `LeaveRequest`                 | audited; 409 LEAVE_DECIDED                                         |
| `POST`   | `/hr/leaves/:id/cancel`                  | `attendance.view` or `attendance.approve`                                      | —                                                                          | `LeaveRequest`                 | audited; 409 LEAVE_LOCKED                                          |
| `GET`    | `/hr/payroll/runs`                       | `payroll.view`                                                                 | `query: ListQuery`                                                         | `Paginated<PayrollRunSummary>` | —                                                                  |
| `GET`    | `/hr/payroll/runs/:id`                   | `payroll.view`                                                                 | —                                                                          | `PayrollRun`                   | —                                                                  |
| `POST`   | `/hr/payroll/runs`                       | `payroll.create`                                                               | `{ period: string, branchId: string \| null }`                             | `PayrollRun`                   | 201; audited; 409 RUN_EXISTS, 422 VALIDATION                       |
| `POST`   | `/hr/payroll/runs/:id/recalculate`       | `payroll.edit`                                                                 | —                                                                          | `PayrollRun`                   | audited                                                            |
| `PATCH`  | `/hr/payroll/runs/:id/lines/:employeeId` | `payroll.edit`                                                                 | `PayrollLinePatch`                                                         | `PayrollRun`                   | audited; 404 NOT_FOUND                                             |
| `POST`   | `/hr/payroll/runs/:id/approve`           | `payroll.approve`                                                              | —                                                                          | `PayrollRun`                   | audited                                                            |
| `POST`   | `/hr/payroll/runs/:id/pay`               | `payroll.approve`                                                              | `{ paidFrom: PaidFrom }`                                                   | `PayrollRun`                   | audited; 409 RUN_NOT_APPROVED                                      |
| `DELETE` | `/hr/payroll/runs/:id`                   | `payroll.edit`                                                                 | —                                                                          | `void`                         | 204; audited                                                       |
| `GET`    | `/hr/payroll/preview`                    | `payroll.view`                                                                 | `query: { employeeId: string, period: string }`                            | `PayrollLine`                  | —                                                                  |
| `GET`    | `/hr/payroll/advances`                   | `payroll.view` or `employees.view`                                             | —                                                                          | `Advance[]`                    | —                                                                  |
| `POST`   | `/hr/payroll/advances`                   | `payroll.create`                                                               | `AdvancePayload`                                                           | `Advance`                      | 201; audited; 422 VALIDATION                                       |
| `DELETE` | `/hr/payroll/advances/:id`               | `payroll.edit`                                                                 | —                                                                          | `void`                         | 204; audited; 404 NOT_FOUND, 409 ADVANCE_IN_PROGRESS               |
| `GET`    | `/hr/performance`                        | `payroll.view` or `employees.view` or `reports.view`                           | `query: RangeQuery`                                                        | `StaffPerformance[]`           | —                                                                  |
| `GET`    | `/hr/labour`                             | `payroll.view` or `dashboard.view` or `reports.view`                           | `query: RangeQuery`                                                        | `LabourSummary`                | —                                                                  |
| `GET`    | `/hr/settings`                           | `settings.view` or `payroll.view` or `attendance.view`                         | —                                                                          | `HrRules`                      | —                                                                  |
| `PUT`    | `/hr/settings`                           | `settings.edit`                                                                | `HrRules`                                                                  | `HrRules`                      | audited                                                            |

</details>

<details>
<summary><b>CRM: customers, loyalty, marketing, reviews, reservations</b> — Phase 5, 39 endpoints (<code>src/mocks/handlers/crm.ts</code>)</summary>

| Method   | Path                            | Access                                                 | Request                                                  | Response                 | Notes                                           |
| -------- | ------------------------------- | ------------------------------------------------------ | -------------------------------------------------------- | ------------------------ | ----------------------------------------------- |
| `GET`    | `/crm/customers`                | `customers.view` or `loyalty.view`                     | `query: ListQuery`                                       | `Paginated<CrmCustomer>` | —                                               |
| `GET`    | `/crm/customers/stats`          | `customers.view` or `dashboard.view` or `reports.view` | —                                                        | `CustomerStats`          | —                                               |
| `GET`    | `/crm/customers/:id`            | `customers.view`                                       | —                                                        | `CustomerProfile`        | —                                               |
| `POST`   | `/crm/customers`                | `customers.create`                                     | `CustomerPayload`                                        | `CrmCustomer`            | 201; audited; 409 PHONE_TAKEN                   |
| `PATCH`  | `/crm/customers/:id`            | `customers.edit`                                       | `CustomerPayload`                                        | `CrmCustomer`            | audited; 409 PHONE_TAKEN                        |
| `DELETE` | `/crm/customers/:id`            | `customers.delete`                                     | —                                                        | `void`                   | 204; audited; 409 CUSTOMER_HAS_ACCOUNT          |
| `POST`   | `/crm/customers/:id/points`     | `loyalty.adjustPoints`                                 | `{ points: number, reason: string }`                     | `CrmCustomer`            | audited; 422 POINTS_NEGATIVE, 422 VALIDATION    |
| `GET`    | `/crm/segments`                 | `customers.view` or `loyalty.view`                     | —                                                        | `SegmentWithCount[]`     | —                                               |
| `POST`   | `/crm/segments`                 | `customers.edit`                                       | `Pick<Segment, 'nameEn' \| 'nameAr' \| 'filters'>`       | `SegmentWithCount`       | 201; audited; 422 VALIDATION                    |
| `DELETE` | `/crm/segments/:id`             | `customers.edit`                                       | —                                                        | `void`                   | 204; audited; 404 NOT_FOUND, 409 SEGMENT_LOCKED |
| `GET`    | `/reservations`                 | `reservations.view`                                    | `query: ListQuery`                                       | `Paginated<Reservation>` | —                                               |
| `GET`    | `/reservations/timeline`        | `reservations.view`                                    | `query: { date: string, branchId: string \| null }`      | `ReservationTimeline`    | —                                               |
| `GET`    | `/reservations/availability`    | `reservations.view`                                    | `query: { q: { }`                                        | `TableSuggestion[]`      | —                                               |
| `POST`   | `/reservations`                 | `reservations.create`                                  | `ReservationPayload`                                     | `Reservation`            | 201; audited                                    |
| `PATCH`  | `/reservations/:id`             | `reservations.edit`                                    | `Partial<ReservationPayload>`                            | `Reservation`            | audited                                         |
| `POST`   | `/reservations/:id/status`      | `reservations.edit`                                    | `{ status: ReservationStatus }`                          | `Reservation`            | audited                                         |
| `POST`   | `/reservations/:id/message`     | `reservations.edit` or `reservations.create`           | `{ channel: MessageChannel, template: MessageTemplate }` | `Reservation`            | —                                               |
| `DELETE` | `/reservations/:id`             | `reservations.delete`                                  | —                                                        | `void`                   | 204; audited                                    |
| `GET`    | `/waitlist`                     | `reservations.view`                                    | `query: { branchId: string \| null }`                    | `WaitlistEntry[]`        | —                                               |
| `POST`   | `/waitlist`                     | `reservations.create`                                  | `WaitlistPayload & { branchId: string }`                 | `WaitlistEntry`          | 201; audited                                    |
| `PATCH`  | `/waitlist/:id`                 | `reservations.edit`                                    | `{ status: WaitlistEntry['status'] }`                    | `WaitlistEntry`          | 404 NOT_FOUND                                   |
| `GET`    | `/loyalty/settings`             | `loyalty.view` or `settings.view`                      | —                                                        | `LoyaltySettings`        | —                                               |
| `PUT`    | `/loyalty/settings`             | `loyalty.edit` or `settings.edit`                      | `LoyaltySettings`                                        | `LoyaltySettings`        | audited                                         |
| `GET`    | `/loyalty/summary`              | `loyalty.view` or `dashboard.view`                     | —                                                        | `LoyaltyProgramSummary`  | —                                               |
| `GET`    | `/promos`                       | `loyalty.view` or `customers.view`                     | —                                                        | `AdminPromo[]`           | —                                               |
| `GET`    | `/promos/:code/stats`           | `loyalty.view`                                         | —                                                        | `PromoStats`             | 404 NOT_FOUND                                   |
| `POST`   | `/promos`                       | `loyalty.create`                                       | `PromoPayload`                                           | `AdminPromo`             | 201; audited; 409 PROMO_CODE_TAKEN              |
| `PUT`    | `/promos/:code`                 | `loyalty.edit`                                         | `PromoPayload`                                           | `AdminPromo`             | audited; 404 NOT_FOUND                          |
| `POST`   | `/promos/:code/toggle`          | `loyalty.edit`                                         | `{ active: boolean }`                                    | `AdminPromo`             | audited; 404 NOT_FOUND                          |
| `DELETE` | `/promos/:code`                 | `loyalty.delete`                                       | —                                                        | `void`                   | 204; audited; 404 NOT_FOUND, 409 PROMO_IN_USE   |
| `GET`    | `/marketing/campaigns`          | `customers.view` or `loyalty.view`                     | —                                                        | `Campaign[]`             | —                                               |
| `POST`   | `/marketing/audience`           | `customers.view` or `loyalty.view`                     | `{ filters: Record<string, string> }`                    | `AudiencePreview`        | —                                               |
| `POST`   | `/marketing/campaigns`          | `customers.edit` or `loyalty.edit`                     | `CampaignPayload`                                        | `Campaign`               | 201; audited                                    |
| `POST`   | `/marketing/campaigns/:id/send` | `customers.edit` or `loyalty.edit`                     | —                                                        | `Campaign`               | audited; 404 NOT_FOUND, 409 CAMPAIGN_SENT       |
| `DELETE` | `/marketing/campaigns/:id`      | `customers.edit` or `loyalty.edit`                     | —                                                        | `void`                   | 204; audited; 404 NOT_FOUND, 409 CAMPAIGN_SENT  |
| `GET`    | `/reviews`                      | `customers.view`                                       | `query: ListQuery`                                       | `Paginated<Review>`      | —                                               |
| `GET`    | `/reviews/summary`              | `customers.view` or `dashboard.view` or `reports.view` | `query: RangeQuery`                                      | `ReviewSummary`          | —                                               |
| `POST`   | `/reviews/:id/reply`            | `customers.edit`                                       | `{ text: string }`                                       | `Review`                 | audited; 422 VALIDATION                         |
| `POST`   | `/reviews/:id/resolve`          | `customers.edit`                                       | `{ resolved: boolean }`                                  | `Review`                 | audited                                         |

</details>

<details>
<summary><b>Finance: expenses, accounting, VAT</b> — Phase 5, 34 endpoints (<code>src/mocks/handlers/finance.ts</code>)</summary>

| Method   | Path                                | Access                               | Request                                                                         | Response                             | Notes                                                                |
| -------- | ----------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------- |
| `GET`    | `/finance/expenses`                 | `expenses.view`                      | `query: ListQuery`                                                              | `Paginated<ExpenseRow>`              | —                                                                    |
| `GET`    | `/finance/expenses/summary`         | `expenses.view`                      | `query: FinanceRange`                                                           | `ExpenseSummary`                     | —                                                                    |
| `POST`   | `/finance/expenses`                 | `expenses.create`                    | `ExpensePayload`                                                                | `ExpenseRow`                         | 201; audited                                                         |
| `PATCH`  | `/finance/expenses/:id`             | `expenses.edit`                      | `ExpensePayload`                                                                | `ExpenseRow`                         | audited                                                              |
| `DELETE` | `/finance/expenses/:id`             | `expenses.delete`                    | —                                                                               | `void`                               | 204; audited                                                         |
| `GET`    | `/finance/recurring-expenses`       | `expenses.view`                      | —                                                                               | `RecurringExpense[]`                 | —                                                                    |
| `POST`   | `/finance/recurring-expenses`       | `expenses.create`                    | `RecurringPayload`                                                              | `RecurringExpense`                   | 201; audited                                                         |
| `PATCH`  | `/finance/recurring-expenses/:id`   | `expenses.edit`                      | `RecurringPayload`                                                              | `RecurringExpense`                   | audited; 404 NOT_FOUND                                               |
| `DELETE` | `/finance/recurring-expenses/:id`   | `expenses.delete`                    | —                                                                               | `void`                               | 204; audited; 404 NOT_FOUND                                          |
| `POST`   | `/finance/recurring-expenses/run`   | `expenses.create`                    | —                                                                               | `{ created: number; total: number }` | audited; 404 NOT_FOUND                                               |
| `GET`    | `/finance/accounts`                 | `accounting.view`                    | `query: { p: { asOf?: string; branchId?: string \| null } }`                    | `AccountRow[]`                       | —                                                                    |
| `POST`   | `/finance/accounts`                 | `accounting.create`                  | `AccountFormValues`                                                             | `Account`                            | 201; audited                                                         |
| `PATCH`  | `/finance/accounts/:id`             | `accounting.edit`                    | `AccountFormValues`                                                             | `Account`                            | audited; 409 SYSTEM_ACCOUNT                                          |
| `DELETE` | `/finance/accounts/:id`             | `accounting.delete`                  | —                                                                               | `void`                               | 204; audited; 409 HAS_CHILDREN, 409 HAS_POSTINGS, 409 SYSTEM_ACCOUNT |
| `GET`    | `/finance/journals`                 | `accounting.view`                    | `query: ListQuery`                                                              | `Paginated<JournalRow>`              | —                                                                    |
| `GET`    | `/finance/journals/:id`             | `accounting.view`                    | —                                                                               | `JournalDetail`                      | 404 NOT_FOUND                                                        |
| `POST`   | `/finance/journals`                 | `accounting.create`                  | `JournalPayload`                                                                | `JournalDetail`                      | 201; audited                                                         |
| `POST`   | `/finance/journals/:id/reverse`     | `accounting.edit`                    | `{ date: string }`                                                              | `JournalDetail`                      | 201; audited; 404 NOT_FOUND, 409 ALREADY_REVERSED, 409 READ_ONLY     |
| `GET`    | `/finance/cash-bank`                | `accounting.view`                    | `query: { branchId: string \| null }`                                           | `CashBankOverview`                   | —                                                                    |
| `POST`   | `/finance/deposits`                 | `accounting.create`                  | `DepositFormValues`                                                             | `DepositResult`                      | 201; audited; 409 ALREADY_DEPOSITED                                  |
| `POST`   | `/finance/transfers`                | `accounting.create`                  | `TransferFormValues`                                                            | `{ id: string; number: string }`     | 201; audited                                                         |
| `GET`    | `/finance/settlements`              | `accounting.view`                    | `query: ListQuery`                                                              | `Paginated<SettlementRow>`           | —                                                                    |
| `GET`    | `/finance/settlements/summary`      | `accounting.view`                    | `query: { branchId: string \| null }`                                           | `SettlementSummary`                  | —                                                                    |
| `POST`   | `/finance/settlements/:id/receive`  | `accounting.edit`                    | `SettlementReceiveValues`                                                       | `SettlementRow`                      | audited; 404 NOT_FOUND, 409 ALREADY_RECEIVED                         |
| `GET`    | `/finance/statements/pnl`           | `accounting.view` or `reports.view`  | `query: StatementParams`                                                        | `PnlReport`                          | —                                                                    |
| `GET`    | `/finance/statements/balance-sheet` | `accounting.view` or `reports.view`  | `query: { p: { asOf: string; compare?: CompareTo } }`                           | `BalanceSheet`                       | —                                                                    |
| `GET`    | `/finance/statements/trial-balance` | `accounting.view` or `reports.view`  | `query: FinanceRange`                                                           | `TrialBalance`                       | —                                                                    |
| `GET`    | `/finance/ledger`                   | `accounting.view`                    | `query: FinanceRange & { accountId: string; page?: number; pageSize?: number }` | `LedgerPage`                         | —                                                                    |
| `GET`    | `/finance/vat/settings`             | `accounting.view` or `settings.view` | —                                                                               | `VatSettings`                        | —                                                                    |
| `PUT`    | `/finance/vat/settings`             | `settings.edit` or `accounting.edit` | `VatSettingsValues`                                                             | `VatSettings`                        | audited                                                              |
| `GET`    | `/finance/vat/periods`              | `accounting.view`                    | —                                                                               | `VatPeriod[]`                        | —                                                                    |
| `GET`    | `/finance/vat/summary`              | `accounting.view`                    | `query: FinanceRange`                                                           | `VatSummary`                         | —                                                                    |
| `GET`    | `/finance/vat/documents`            | `accounting.view`                    | `query: { query: ListQuery, r: { from: string; to: string } }`                  | `Paginated<VatDocument>`             | —                                                                    |
| `POST`   | `/finance/vat/periods/:key/file`    | `accounting.closePeriod`             | —                                                                               | `VatPeriod`                          | audited; 404 NOT_FOUND, 409 ALREADY_FILED, 409 PERIOD_OPEN           |

</details>

<details>
<summary><b>Dashboard analytics & reports</b> — Phase 5, 8 endpoints (<code>src/mocks/handlers/analytics.ts</code>)</summary>

| Method | Path                   | Access                             | Request                               | Response           | Notes |
| ------ | ---------------------- | ---------------------------------- | ------------------------------------- | ------------------ | ----- |
| `GET`  | `/analytics/kpis`      | `dashboard.view` or `reports.view` | `query: AnalyticsParams`              | `KpiResponse`      | —     |
| `GET`  | `/analytics/trend`     | `dashboard.view` or `reports.view` | `query: AnalyticsParams`              | `TrendResponse`    | —     |
| `GET`  | `/analytics/hourly`    | `dashboard.view` or `reports.view` | `query: AnalyticsParams`              | `HourlyResponse`   | —     |
| `GET`  | `/analytics/mix`       | `dashboard.view` or `reports.view` | `query: AnalyticsParams`              | `MixResponse`      | —     |
| `GET`  | `/analytics/items`     | `dashboard.view` or `reports.view` | `query: AnalyticsParams`              | `ItemsResponse`    | —     |
| `GET`  | `/analytics/prep-time` | `dashboard.view` or `reports.view` | `query: AnalyticsParams`              | `PrepTimeResponse` | —     |
| `GET`  | `/analytics/daily`     | `dashboard.view` or `reports.view` | `query: AnalyticsParams`              | `DailySales[]`     | —     |
| `GET`  | `/analytics/forecast`  | `dashboard.view` or `reports.view` | `query: { branchId: string \| null }` | `ForecastResponse` | —     |

</details>

<details>
<summary><b>System settings</b> — Phase 5, 9 endpoints (<code>src/mocks/handlers/system-config.ts</code>)</summary>

| Method   | Path                            | Access          | Request                                                 | Response         | Notes                                                            |
| -------- | ------------------------------- | --------------- | ------------------------------------------------------- | ---------------- | ---------------------------------------------------------------- |
| `GET`    | `/settings/config`              | `settings.view` | —                                                       | `SystemConfig`   | —                                                                |
| `PUT`    | `/settings/config/:section`     | `settings.edit` | `SystemConfig[S]`                                       | `SystemConfig`   | audited; 404 NOT_FOUND                                           |
| `GET`    | `/config/runtime`               | signed in       | —                                                       | `RuntimeConfig`  | —                                                                |
| `GET`    | `/public/config`                | public          | —                                                       | `PublicConfig`   | —                                                                |
| `GET`    | `/settings/delivery-zones`      | `settings.view` | —                                                       | `DeliveryZone[]` | —                                                                |
| `POST`   | `/settings/delivery-zones`      | `settings.edit` | `ZoneFormValues`                                        | `DeliveryZone`   | 201; audited                                                     |
| `PATCH`  | `/settings/delivery-zones/:id`  | `settings.edit` | `ZoneFormValues`                                        | `DeliveryZone`   | audited; 404 ZONE_NOT_FOUND                                      |
| `DELETE` | `/settings/delivery-zones/:id`  | `settings.edit` | —                                                       | `void`           | 204; audited; 404 ZONE_NOT_FOUND, 409 ZONE_IN_USE, 409 ZONE_LAST |
| `POST`   | `/settings/data/:entity/import` | `settings.edit` | `{ rows: Record<string, unknown>[], keyField: string }` | `ImportResult`   | audited; 404 NOT_FOUND, 422 IMPORT_EMPTY, 422 IMPORT_TOO_LARGE   |

</details>
