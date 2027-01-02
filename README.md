# RiSplit

**Precision shared expense tracking, minimum-payment settlements, and on-demand Minto AI — built for groups, households, and personal budgets.**

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-111111?style=flat-square)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.x-111111?style=flat-square)](https://expressjs.com/)
[![MySQL](https://img.shields.io/badge/MySQL-8%20%2F%20TiDB-111111?style=flat-square)](https://www.mysql.com/)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-hisaab--t57i.onrender.com-3B5BDB?style=flat-square)](https://hisaab-t57i.onrender.com/)

> **Live Demo:** [hisaab-t57i.onrender.com](https://hisaab-t57i.onrender.com/)  
> *Note: Free-tier hosting may take 30–60 seconds to wake on the first cold load.*

---

## Overview

Splitting group trips, flatmate bills, and shared purchases usually spirals into messy spreadsheets and a chain of redundant bank transfers. **RiSplit** solves this with exact integer-paise arithmetic, an optimal minimum-transfer settlement solver, one-tap UPI/WhatsApp nudges, and an on-demand conversational assistant (**Minto AI**) tucked neatly behind a floating interactive orb so your workspace stays uncluttered.

---

## Key Features

### Shared & Solo Finance
- **Team & Solo Trackers** — Manage shared group ledgers alongside private personal trackers from one unified workspace.
- **Flexible Expense Splitting** — Split equally, by exact ₹ amounts, percentages, or custom share weights, with live balance validation.
- **Built-in GST / Tax & Tip Calculator** — Collapsible calculator inside the Add Expense modal (`Subtotal + Tax/GST % + Tip ₹`) that auto-populates the final split total.
- **Expandable Split Breakdowns** — Click any shared expense in Tracker History to inspect every member's exact paise-accurate share.
- **Zero-Error Paise Math** — All currency values are stored and calculated as integer paise (`₹1 = 100 paise`) to eliminate floating-point drift.

### Minimum-Payment Settlements & Nudges
- **Optimal Transfer Solver** — Nets balances first, partitions participants into maximum zero-sum subgroups (exact DP for up to 15 active balances; greedy fallback for larger groups), and pairs largest debtors with largest creditors.
- **One-Tap UPI Deep Links & Part Payments** — Launch `upi://pay` links pre-filled with recipient UPI ID and amount, record partial settlements, or undo payments with one click.
- **Friend Cards & Instant Nudges** — View combined cross-tracker net balances per friend with one-tap **Copy nudge** and **WhatsApp** reminder buttons.

### Minto AI (On-Demand Assistant)
- **Floating Interactive Minto Orb** — A compact circular miniature robot orb sits unobtrusively at the bottom-right; tap it (or press `M`) to slide open the **Minto AI Side Dock** on demand without permanently losing screen space, or expand it to full screen.
- **Offline-First + Optional Gemini LLM** — Works out of the box with natural-language expense logging (English & Hinglish, e.g., `log chai 40`), instant bill/tip splitting (`split 1450 by 4 with 10% tip`), live balance/budget queries, and polite/casual reminder drafting. Optionally plug in your own Gemini API key (stored locally on-device) for open-ended conversations.

### Executive UI, Color Palette Studio & Monochrome
- **12 UI-Harmonized Palettes** — Includes **Monochrome** (high-contrast graphite-on-alabaster in Light Mode and obsidian `#09090B` with crisp pure-white accents in Dark Mode), **Indigo Frost**, **Obsidian Pro**, **Sage Mint**, **Nordic Sea**, **Amber Gold**, **Bahi-Khata**, **Terracotta**, **Rose Quartz**, **Deep Forest**, **Royal Plum**, and **Clean Cobalt**.
- **Live Palette-Synced Analytics** — Charts, category donuts, tracker rankings, and Minto's accents adapt dynamically to the active palette, plus a live 5-chip click-to-copy hex bar and custom 3-color accent picker.
- **Layout Controls** — Toggle Light/Dark mode, Roomy/Compact density, Modern/Serif/Round typography, Sharp/Medium/Soft corner radius, and individual Dashboard widgets.

### Productivity, Budgeting & Family Controls
- **Command Palette (`⌘K` / `Ctrl+K`)** — Jump to trackers, log expenses, toggle Monochrome or Dark Mode, open Minto AI, or export reports straight from the keyboard.
- **Notifications & Alerts Center** — Topbar alert popover tracking upcoming recurring bills (with 1-click `Log`), monthly/category budget warnings, pending family approvals, and receivables.
- **Monthly & Per-Category Budgets** — Set an overall monthly budget with projected month-end pace plus optional per-category monthly ₹ caps.
- **Recurring Bill Reminders** — Track monthly bills (rent, Wi-Fi, subscriptions) with due-day countdowns in Settings and the Dashboard **Upcoming Bills** widget.
- **Family & Parental Controls** — Local-first child allowance profiles with daily caps, blocked categories, approval queues, and Web Crypto SHA-256 salted Parent PIN locking.
- **Exports & Print-Ready PDF** — Export formula-injection-safe CSV spreadsheets (all activity or per-tracker) or generate clean print/PDF summaries via **Print / PDF**.

---

## How Minimum-Payment Settlement Works

Balances are netted across all expenses and payments first, then debtors are matched to creditors:

| Person | Net Balance |
|--------|-------------|
| Asha   | +₹500 (receives) |
| Ravi   | −₹200 (owes) |
| Meera  | −₹300 (owes) |

**Optimal result (2 payments):**
- Ravi pays Asha **₹200**
- Meera pays Asha **₹300**

RiSplit partitions participants with non-zero balances into the maximum number of zero-sum subsets (exact bitmask DP for up to 15 people, yielding the provably minimum number of transfers), then greedily matches the largest debtor to the largest creditor within each subset (at most *n − 1* transfers for larger groups).

---

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `⌘K` / `Ctrl+K` | Open Command Palette |
| `M` | Toggle Minto AI Side Dock |
| `N` | Open Add Expense modal |
| `/` | Focus topbar search / ask Minto |
| `Esc` | Close active modal, drawer, popover, or AI dock |

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Semantic HTML5, modern CSS (custom properties, `color-mix`, responsive Grid/Flex), vanilla ES2022+ JavaScript |
| Backend | Node.js 20+, Express 4 |
| Database | MySQL 8 / TiDB Serverless (`mysql2/promise`, automatic startup migration from `backend/schema.sql`) |
| Authentication | `bcryptjs` password hashing, JWT bearer sessions, 6-digit email verification & password reset flow |
| Email Relay | Optional Google Apps Script webhook ([`backend/email/mail-relay.gs`](backend/email/mail-relay.gs)) |
| Hosting | Render web service ([`render.yaml`](render.yaml)) + hosted MySQL |

---

## Project Structure

```text
RiSplit/
├── backend/
│   ├── server.js             # Express REST API, auth, rate limiting, security headers & graceful shutdown
│   ├── schema.sql            # MySQL schema (users, groups, group_members, expenses, expense_splits, settlements, codes)
│   ├── seed.js               # Reusable CLI seed script for sample trackers & multi-category expenses
│   └── email/
│       └── mail-relay.gs     # Optional Google Apps Script email relay for verification & reset codes
├── frontend/
│   ├── index.html            # App shell, views, Minto orb/dock, Command Palette & modals
│   ├── style.css             # Design system, 12 palettes (incl. Light/Dark Monochrome), dense analytics & print/PDF
│   ├── app.js                # Client state, settlement solver, Minto AI engine, analytics & UI controllers
│   └── logo.svg              # Bespoke geometric split-R RiSplit vector logo & favicon
├── docs/
│   └── FLOWCHART.md          # System flow and architecture diagrams
├── .env.example              # Environment variable template
├── .gitignore                # Git ignore rules
├── LICENSE                   # Project license
├── package.json              # Dependencies and npm scripts
├── render.yaml               # Render deployment blueprint
└── README.md                 # Project documentation
```

---

## Getting Started Locally

### Prerequisites
- **Node.js 20+**
- **MySQL 8+** (local instance or free hosted MySQL such as TiDB Cloud Serverless / Aiven)

### Setup
```bash
git clone https://github.com/Ritwika-Saha/RiSplit.git
cd RiSplit
cp .env.example .env      # Fill in DATABASE_URL, JWT_SECRET, etc.
npm install
npm run dev               # Starts on http://localhost:3000
```

`backend/schema.sql` is applied automatically on startup using a dedicated migration connection, while the runtime query pool keeps `multipleStatements` disabled.

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | MySQL connection string (`mysql://user:pass@host:port/db`) |
| `JWT_SECRET` | Yes | Random secret (32+ characters) used to sign JWT sessions |
| `APP_URL` | Optional | Public origin used in password reset links (e.g., `https://your-app.onrender.com`) |
| `DB_SSL` | Optional | Set to `off` for local MySQL instances without TLS |
| `MAIL_URL` | Optional | Deployed Google Apps Script relay URL for verification/reset emails |
| `MAIL_SECRET` | Optional | Shared secret matching `MAIL_SECRET` in `backend/email/mail-relay.gs` |
| `MAIL_LOG` | Optional | Set to `1` in local dev to print 6-digit verification codes to the server console |
| `PORT` | Optional | HTTP port (defaults to `3000`) |

---

## REST API Overview

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Health check (`{ ok: true }`) |
| `POST` | `/api/register/code` | Send 6-digit email verification code |
| `POST` | `/api/register` | Verify code and create account |
| `POST` | `/api/login` | Authenticate and issue JWT |
| `POST` | `/api/forgot` / `/api/reset` | Request password reset link / set new password |
| `POST` | `/api/password` | Change password and revoke other sessions |
| `GET` / `PATCH` | `/api/me` | Fetch or update current user's name and UPI ID |
| `GET` | `/api/stats` | User's expense history across member trackers |
| `GET` | `/api/overview` | Combined cross-tracker balances, friends, and activity timeline |
| `GET` / `POST` | `/api/groups` | List trackers or create a Team / Solo tracker |
| `GET` / `PATCH` / `DELETE` | `/api/groups/:gid` | Fetch tracker details, rename, or delete (creator only) |
| `POST` | `/api/groups/:gid/members` | Add a registered user to a team tracker by email |
| `POST` | `/api/groups/:gid/expenses` | Log a new expense with equal, exact, percent, or share splits |
| `PUT` / `DELETE` | `/api/expenses/:id` | Edit or delete an expense (payer or tracker creator) |
| `POST` | `/api/groups/:gid/settlements` | Record a full or partial settlement payment |
| `DELETE` | `/api/settlements/:id` | Undo a recorded settlement payment |

---

## Deployment (Render)

1. Provision a MySQL database (e.g., [TiDB Cloud Serverless](https://tidbcloud.com/) or Aiven) and copy the connection URI.
2. Push this repository to GitHub.
3. On [Render](https://render.com/), create a **New → Web Service** (or use [`render.yaml`](render.yaml)):
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Set `DATABASE_URL`, `JWT_SECRET`, and `APP_URL` (plus optional `MAIL_URL` / `MAIL_SECRET`).
5. Deploy — tables initialize automatically on first boot, and `/api/health` is ready for health checks.

---

## Security Architecture

- **Database safety** — Parameterized SQL queries across every route; `multipleStatements` disabled on the runtime connection pool.
- **Authentication & authorization** — `bcryptjs` password hashing, JWT session verification, token invalidation on password change, and strict group-membership checks on every tracker endpoint.
- **Hardened HTTP & client** — Strict Content-Security-Policy (no `'unsafe-inline'` scripts), rate limiting on auth/email/member endpoints, XSS-safe rendering, formula-injection-safe CSV exports, and SHA-256 salted Parent PIN hashing via Web Crypto API.

---

## Roadmap

- [x] Curated Color Palette Studio with Light & Dark Monochrome
- [x] On-demand floating Minto AI orb & slide-over side dock
- [x] Command Palette (`⌘K`), Notifications Center & Recurring Bill Reminders
- [x] Per-category budgets, GST/Tax & Tip calculator, expandable splits & Print/PDF reports
- [ ] Receipt OCR scanning & profile photos
- [ ] Multi-currency trackers with live FX conversion
- [ ] OAuth / Google sign-in & invite via QR code
- [ ] Installable PWA with offline sync

---

## Architecture Diagrams

See [docs/FLOWCHART.md](docs/FLOWCHART.md) for detailed authentication, expense splitting, and settlement flowcharts.

---

## Author

**Ritwika Saha** · [GitHub](https://github.com/Ritwika-Saha)
