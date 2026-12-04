# Hisaab – full-stack shared expense splitter

**Problem:** Roommates and friends lose track of who paid for what, so settling up turns into awkward maths and a pile of small transfers.

**Solution:** Hisaab lets a group record shared expenses, shows each person's balance, and computes the **minimum number of payments** needed to settle everyone. Each payment has a one-tap **UPI** button and the summary can be shared on WhatsApp.

## Features
- Sign up / log in (passwords hashed with bcrypt, sessions via JWT)
- Create groups and add friends by email; everyone in the group sees the same data from any device
- Add expenses split equally between any subset of members
- Live balances: who gets back, who owes
- Minimum-payment settlement (greedy debtor/creditor matching)
- UPI deep link per payment, WhatsApp share, mark as paid, undo
- Money stored in paise (integers), so no floating-point errors

## Tech stack
- **Frontend:** HTML, CSS, vanilla JavaScript
- **Backend:** Node.js, Express
- **Database:** MySQL (`schema.sql`, applied automatically on startup)
- **Auth:** bcryptjs + JSON Web Tokens
- **Hosting:** Render (web service) + a hosted MySQL database

## Project structure
```
server.js       Express API (auth, groups, expenses, settlements)
schema.sql      MySQL tables
public/         Frontend (index.html)
render.yaml     Render deploy config
FLOWCHART.md    Flow and architecture diagrams
```

## Run locally
1. Install Node 20+ and MySQL 8 (or use a free hosted MySQL).
2. `cp .env.example .env` and fill in `DATABASE_URL` and `JWT_SECRET` (add `DB_SSL=off` for local MySQL without SSL).
3. `npm install`
4. `npm run dev` then open http://localhost:3000

## Deploy
1. Create a free MySQL database at [TiDB Cloud Serverless](https://tidbcloud.com) (MySQL-compatible) or Aiven. Copy its connection string.
2. Push this repo to GitHub.
3. On Render: **New → Web Service**, pick the repo, Build command `npm install`, Start command `npm start`.
4. Add environment variables: `DATABASE_URL` (your connection string) and `JWT_SECRET` (any long random string).
5. Deploy. The tables are created automatically on first start.

## Security notes
Parameterised SQL queries, hashed passwords, group membership checked on every request, input validation on the server.

## Flowcharts
See [FLOWCHART.md](FLOWCHART.md).
