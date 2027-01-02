# RiSplit — System Flowcharts & Architecture

GitHub renders all Mermaid diagrams below automatically.

---

## 1. End-to-End User Flow

```mermaid
flowchart TD
    A["Sign up (6-digit email code) or Log in"] --> B["Dashboard Workspace"]

    B --> C["Quick Log or Command Palette (Ctrl+K)"]
    B --> D["Notifications & Recurring Bill Reminders"]
    B --> E["Color Palette Studio (12 Palettes + Monochrome)"]
    B --> F["Tap Floating Minto Orb (or press M)"]
    B --> G["Trackers (Team or Solo)"]

    G --> H["Add / Edit Expense (Equal, Exact, %, Shares + GST/Tip Calc)"]
    H --> I["Server validates & saves integer paise"]
    I --> J["Live Balances, Expandable Splits & Palette-Synced Charts"]

    J --> K["Settle Up: Minimum Payments"]
    K --> L{"Choose action"}
    L -->|"Pay UPI"| M["Opens pre-filled UPI deep link"]
    L -->|"Part pay / Mark paid"| N["Records settlement & recalculates"]
    L -->|"Nudge / Share"| O["WhatsApp reminder or copy summary"]
    M --> N
    N --> J
```

---

## 2. Minimum-Payment Settlement Solver

```mermaid
flowchart TD
    A["All Tracker Expenses & Recorded Settlements"] --> B["Compute in integer paise (no floating-point drift)"]
    B --> C["For each expense: payer +amount, each member -share"]
    C --> D["For each settlement: sender +amount, receiver -amount"]
    D --> E["Net Balance per Member"]
    E --> F{"Net Balance"}
    F -->|"Positive"| G["Creditors (to receive)"]
    F -->|"Negative"| H["Debtors (to pay)"]
    F -->|"Zero"| I["Already settled"]

    G --> J{"Active non-zero members <= 15?"}
    H --> J
    J -->|"Yes"| K["Bitmask DP: partition into max zero-sum subgroups"]
    J -->|"No"| L["Single group greedy pass (at most n - 1 transfers)"]

    K --> M["Pair largest debtor with largest creditor in each subgroup"]
    L --> M
    M --> N["Transfer min(debtor, creditor) and update remainders"]
    N --> O{"Any non-zero remainders left?"}
    O -->|"Yes"| M
    O -->|"No"| P["Done: Optimal Minimum Payment Plan"]
```

---

## 3. On-Demand Minto AI Assistant Flow

```mermaid
flowchart TD
    A["User taps Floating Minto Orb, presses M, or asks in Topbar"] --> B["Slide-Over Minto AI Side Dock Opens"]
    B --> C["User sends message (English, Hinglish, or quick chip)"]
    C --> D{"Matches natural expense log? (e.g. 'log chai 40')"}
    D -->|"Yes"| E["POST /api/groups/:gid/expenses & refresh Dashboard"]
    D -->|"No"| F{"Optional local Gemini API key configured?"}
    F -->|"Yes"| G["Call Gemini 2.0 Flash with live spend/balance context"]
    F -->|"No"| H["Local Offline Minto Engine (balances, budgets, splits, math, nudges)"]
    G -->|"Fallback on error"| H
    E --> I["Render formatted reply & update Minto mood animation"]
    G --> I
    H --> I
```

---

## 4. Family & Parental Guardrails Flow

```mermaid
flowchart TD
    A["Parent creates Child Profile (monthly allowance, daily cap, approval limit)"] --> B["Record Child Expense"]
    B --> C{"Passes blocked categories, daily cap, allowance & approval threshold?"}
    C -->|"Yes"| D["Deduct from daily/monthly totals & log history"]
    C -->|"No"| E["Flag & route to Pending Approvals queue"]
    E --> F["Surface alert in Topbar Notifications & Family badge"]
    F --> G{"Child View active?"}
    G -->|"Yes"| H["Require SHA-256 salted Parent PIN to unlock"]
    G -->|"No"| I["Parent Approves or Declines"]
    H --> I
```

---

## 5. System Architecture (`backend/` & `frontend/`)

```mermaid
flowchart LR
    subgraph Client ["frontend/ (Browser SPA)"]
        UI["index.html + style.css (12 Palettes, Monochrome, Print PDF)"]
        APP["app.js (State, Settlement Solver, Minto AI, Charts, Cmd Palette)"]
        LS[("localStorage (Theme, Palettes, Budgets, Reminders, Family PIN)")]
        UI <--> APP
        APP <--> LS
    end

    subgraph Server ["backend/ (Node.js 20 + Express on Render)"]
        API["server.js (Auth, Rate Limits, CSP, REST API, Static Host)"]
        SQL["schema.sql (Auto-applied on startup)"]
        RELAY["email/mail-relay.gs (Optional Apps Script Relay)"]
    end

    DB[("MySQL 8 / TiDB Serverless (users, groups, members, expenses, splits, settlements, codes)")]
    GEMINI["Google Gemini API (Optional client-side key)"]
    EXT["UPI Deep Links & WhatsApp Share"]

    APP -->|"HTTPS + JWT Bearer"| API
    API -->|"Parameterized SQL (pool)"| DB
    SQL -.->|"Startup migration"| DB
    API -->|"Verification & reset codes"| RELAY
    APP -.->|"Optional LLM chat"| GEMINI
    APP -->|"One-tap settle / nudge"| EXT
```

---

## Worked Example

Suppose **Asha** paid **₹2,450** for groceries, **Ravi** paid **₹799** for Wi-Fi, and **Meera** paid **₹450** for snacks across a shared flat tracker. Instead of everyone sending multiple small transfers back and forth, RiSplit nets every member's share in integer paise, runs the minimum-transfer solver, and produces the fewest payments needed — complete with expandable per-expense splits, UPI deep links, and one-tap WhatsApp nudges.
