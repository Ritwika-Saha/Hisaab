# 💸 RiSplit

**Split shared expenses with friends and settle up in the fewest payments.**

🔗 **Live demo: [hisaab-t57i.onrender.com](https://hisaab-t57i.onrender.com/)**

> The first load may take 30-60 seconds if the server has been idle (free hosting wakes it up).

<!-- Add 2-3 screenshots here, e.g. dashboard, group balances, settle-up screen -->
<!-- ![Dashboard](docs/dashboard.png) -->

## The problem
Roommates and friends lose track of who paid for what, so settling up turns into awkward maths and a pile of small transfers.

## The solution
RiSplit lets a group record shared expenses, shows each person's balance, and works out a short list of payments that settles everyone. Each payment has a one-tap **UPI** button, and the summary can be shared on **WhatsApp**.

## How settlement works
Balances are netted first, then debtors are matched to creditors.

| Person | Balance |
|--------|---------|
| Asha   | +₹500 (gets back) |
| Ravi   | −₹200 (owes) |
| Meera  | −₹300 (owes) |

**Result: 2 payments instead of many**
- Ravi pays Asha ₹200
- Meera pays Asha ₹300

RiSplit first splits people into as many groups that net to zero as it can, then pairs the largest debtor with the largest creditor inside each. This gives the fewest payments for up to 15 people with a balance; above that it uses the pairing step alone (at most *n − 1* payments).

## Features
- 🔐 Sign up / log in (bcrypt-hashed passwords, JWT sessions)
- 👥 Create groups and add friends by email; everyone sees the same data on any device
- 🧾 Add and edit expenses: split equally, by exact amount, percentage or shares
- 🤝 Friends list, all-tracker activity timeline, totals owed and owing
- ⚙️ Rename or delete a tracker, record part payments, monthly comparison, CSV export
- 📊 Live balances: who gets back, who owes
- ✅ Settlement suggestions with UPI deep links, WhatsApp sharing, mark as paid, and undo
- 🧮 Money stored in **paise (integers)**, so no floating-point errors

## Tech stack
| Layer | Tools |
|-------|-------|
| Frontend | HTML, CSS, vanilla JavaScript |
| Backend | Node.js, Express |
| Database | MySQL (`schema.sql`, applied automatically on startup) |
| Auth | bcryptjs, JSON Web Tokens |
| Hosting | Render (web service) + hosted MySQL |

## Project structure
```
server.js             Express API (auth, groups, expenses, settlements)
schema.sql            MySQL tables
public/               Frontend (index.html, style.css, app.js)
email/mail-relay.gs   Optional Google Apps Script email relay
render.yaml           Render deploy config
docs/                 Flow and architecture diagrams (FLOWCHART.md)
```

## Run locally
**Requirements:** Node 20+ and MySQL 8 (or a free hosted MySQL)

```bash
git clone https://github.com/Ritwika-Saha/RiSplit.git
cd RiSplit
cp .env.example .env     # then fill in the values below
npm install
npm run dev              # opens on http://localhost:3000
```

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | MySQL connection string |
| `JWT_SECRET` | Long random string (32+ chars) used to sign tokens |
| `APP_URL` | Public URL of your app for password reset emails (optional) |
| `DB_SSL` | Set to `off` for local MySQL without SSL (optional) |
| `MAIL_URL` / `MAIL_SECRET` | Google Apps Script relay for verification & reset emails (optional) |
| `MAIL_LOG` | Set to `1` to log verification codes to the console during local development |

## Deploy
1. Create a free MySQL database on [TiDB Cloud Serverless](https://tidbcloud.com) or Aiven and copy the connection string.
2. Push this repo to GitHub.
3. On Render: **New → Web Service**, select the repo, build command `npm install`, start command `npm start`.
4. Add `DATABASE_URL` and `JWT_SECRET` as environment variables.
5. Deploy. Tables are created automatically on first start.

## Security
- Parameterised SQL queries (protects against SQL injection)
- Passwords hashed with bcrypt, never stored in plain text
- Group membership verified on every request
- Server-side input validation

## Roadmap
- [ ] Receipt and profile photos
- [ ] Google / phone login
- [ ] Add friends by phone or QR
- [ ] Push notifications, multiple currencies
- [ ] Export as PDF
- [ ] Installable PWA / offline support

## Flowcharts
See [docs/FLOWCHART.md](docs/FLOWCHART.md) for flow and architecture diagrams.

## Author
**Ritwika Saha** · [GitHub](https://github.com/Ritwika-Saha)
