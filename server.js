const express = require('express');
const path = require('path');
const fs = require('fs');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { DATABASE_URL, JWT_SECRET, PORT = 3000 } = process.env;
if (!DATABASE_URL || !JWT_SECRET) { console.error('Set DATABASE_URL and JWT_SECRET.'); process.exit(1); }

const pool = mysql.createPool({
  uri: DATABASE_URL,
  multipleStatements: true,
  connectionLimit: 5,
  ssl: process.env.DB_SSL === 'off' ? undefined : { minVersion: 'TLSv1.2' }
});

const crypto = require('crypto');
const { MAIL_URL, MAIL_SECRET, APP_URL = 'http://localhost:3000' } = process.env;
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

const dns = require('dns').promises;

// Gmail via an Apps Script web app (HTTPS, because free Render blocks SMTP). Returns true only if sent.
async function mail(to, subject, text) {
  try {
    if (!MAIL_URL) { if (process.env.MAIL_LOG) console.log(to, subject, text); return !!process.env.MAIL_LOG; }
    const r = await fetch(MAIL_URL, { method: 'POST', body: JSON.stringify({ secret: MAIL_SECRET, to, subject, text }) });
    if ((await r.text()) === 'ok') return true;
    console.error('Mail relay refused the message');
  } catch (e) { console.error('Mail failed:', e.message); }
  return false;
}

// Simple in-memory limit: 10 tries per IP per route in 15 minutes
const hits = new Map();
setInterval(() => hits.clear(), 15 * 60 * 1000).unref();
function limit(req, res, next) {
  const k = req.ip + req.route.path, n = (hits.get(k) || 0) + 1;
  hits.set(k, n);
  n > 10 ? bad(res, 'Too many tries. Wait 15 minutes.', 429) : next();
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const wrap = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e);
  res.status(500).json({ error: 'Something went wrong. Try again.' });
});
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
// v ties a session to the current password, so changing it logs out other devices
const signToken = (id, hash) => jwt.sign({ uid: id, v: sha(hash).slice(0, 16) }, JWT_SECRET, { expiresIn: '7d' });
const UPI = /^[\w.\-]{2,}@[\w]{2,}$/;

function auth(req, res, next) {
  let t;
  try { t = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), JWT_SECRET); }
  catch (e) { return bad(res, 'Please log in again.', 401); }
  pool.query('SELECT password_hash FROM users WHERE id=?', [t.uid]).then(([r]) => {
    if (!r.length || sha(r[0].password_hash).slice(0, 16) !== t.v) return bad(res, 'Please log in again.', 401);
    req.uid = t.uid; next();
  }).catch(() => bad(res, 'Something went wrong. Try again.', 500));
}

// Only members of a group may touch it
function groupMember(req, res, next) {
  if (!/^\d+$/.test(req.params.gid)) return bad(res, 'Group not found.', 404);
  pool.query('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?', [req.params.gid, req.uid])
    .then(([r]) => r.length ? next() : bad(res, 'Group not found.', 404))
    .catch(() => bad(res, 'Something went wrong. Try again.', 500));
}

/* ---------- auth ---------- */
// Can this domain receive email at all? Catches typos before sending a code.
async function domainTakesMail(email) {
  try { return (await dns.resolveMx(email.split('@')[1])).some(m => m.exchange); }
  catch (e) { return !['ENOTFOUND', 'ENODATA'].includes(e.code); }
}

app.post('/api/register/code', limit, wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (email.length > 120 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)) return bad(res, 'Enter a valid email.');
  if (!(await domainTakesMail(email))) return bad(res, 'That email domain cannot receive mail. Check the spelling.');
  const [u] = await pool.query('SELECT 1 FROM users WHERE email=?', [email]);
  if (u.length) return bad(res, 'That email is already registered. Log in instead.', 409);
  const code = String(crypto.randomInt(100000, 1000000));
  await pool.query('REPLACE INTO email_codes VALUES (?,?,0,NOW() + INTERVAL 10 MINUTE)', [email, sha(code)]);
  if (!(await mail(email, 'Your RiSplit code', 'Your code is ' + code + '. It expires in 10 minutes.')))
    return bad(res, 'Could not send the email. Try again later.', 502);
  res.json({ ok: true });
}));

app.post('/api/register', limit, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 60);
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 120);
  const pw = String(req.body.password || '');
  const upi = String(req.body.upi || '').trim();
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return bad(res, 'Enter your name and a valid email.');
  if (pw.length < 8 || pw.length > 72) return bad(res, 'Password must be 8 to 72 characters.');
  if (upi && !UPI.test(upi)) return bad(res, 'UPI ID should look like name@bank.');
  // Only the person who can read the inbox knows the code. 5 guesses per code.
  const [t] = await pool.query('UPDATE email_codes SET attempts=attempts+1 WHERE email=? AND expires_at>NOW() AND attempts<5', [email]);
  const [c] = await pool.query('SELECT 1 FROM email_codes WHERE email=? AND code_hash=?', [email, sha(String(req.body.code || '').trim())]);
  if (!t.affectedRows || !c.length) return bad(res, 'Wrong or expired code.');
  try {
    const hash = await bcrypt.hash(pw, 10);
    const [r] = await pool.query('INSERT INTO users (name,email,password_hash,upi_id) VALUES (?,?,?,?)',
      [name, email, hash, upi || null]);
    await pool.query('DELETE FROM email_codes WHERE email=?', [email]);
    mail(email, 'Welcome to RiSplit', 'Your RiSplit account is ready.');
    res.json({ token: signToken(r.insertId, hash), user: { id: r.insertId, name, email } });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return bad(res, 'That email is already registered. Log in instead.', 409);
    throw e;
  }
}));

app.post('/api/login', limit, wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const [r] = await pool.query('SELECT id,name,email,password_hash FROM users WHERE email=?', [email]);
  if (!r.length) return bad(res, 'No account with that email. Sign up first.', 404);
  if (!(await bcrypt.compare(String(req.body.password || ''), r[0].password_hash)))
    return bad(res, 'Wrong password.', 401);
  mail(email, 'New RiSplit login', 'Your account was just logged in to. If this was not you, reset your password: ' + APP_URL);
  res.json({ token: signToken(r[0].id, r[0].password_hash), user: { id: r[0].id, name: r[0].name, email: r[0].email } });
}));

app.get('/api/me', auth, wrap(async (req, res) => {
  const [r] = await pool.query('SELECT id,name,email,upi_id AS upi FROM users WHERE id=?', [req.uid]);
  if (!r.length) return bad(res, 'Please log in again.', 401);
  res.json(r[0]);
}));

app.post('/api/forgot', limit, wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const [u] = await pool.query('SELECT id FROM users WHERE email=?', [email]);
  if (!u.length) return bad(res, 'No account with that email. Sign up first.', 404);
  {
    const token = crypto.randomBytes(32).toString('hex');
    await pool.query('DELETE FROM password_resets WHERE user_id=?', [u[0].id]);
    await pool.query('INSERT INTO password_resets VALUES (?,?,NOW() + INTERVAL 30 MINUTE)', [sha(token), u[0].id]);
    if (!(await mail(email, 'Reset your RiSplit password', 'Open this link within 30 minutes to set a new password:\n' + APP_URL + '/#reset=' + token))) return bad(res, 'Could not send the email. Try again later.', 502);
  }
  res.json({ ok: true });
}));

async function setPassword(id, pw) {
  await pool.query('UPDATE users SET password_hash=? WHERE id=?', [await bcrypt.hash(pw, 10), id]);
  await pool.query('DELETE FROM password_resets WHERE user_id=?', [id]);
  const [[u]] = await pool.query('SELECT email,password_hash FROM users WHERE id=?', [id]);
  mail(u.email, 'Your RiSplit password was changed', 'If you did not do this, reset it now: ' + APP_URL);
  return u.password_hash;
}
const validPw = p => p.length >= 8 && p.length <= 72;

app.post('/api/reset', limit, wrap(async (req, res) => {
  const pw = String(req.body.password || ''), h = sha(String(req.body.token || ''));
  if (!validPw(pw)) return bad(res, 'Password must be 8 to 72 characters.');
  const [r] = await pool.query('SELECT user_id FROM password_resets WHERE token_hash=? AND expires_at>NOW()', [h]);
  if (!r.length) return bad(res, 'This link has expired. Request a new one.');
  const [d] = await pool.query('DELETE FROM password_resets WHERE token_hash=?', [h]);
  if (!d.affectedRows) return bad(res, 'This link was already used.');
  await setPassword(r[0].user_id, pw);
  res.json({ ok: true });
}));

app.post('/api/password', limit, auth, wrap(async (req, res) => {
  const pw = String(req.body.password || '');
  const [[u]] = await pool.query('SELECT password_hash FROM users WHERE id=?', [req.uid]);
  if (!(await bcrypt.compare(String(req.body.current || ''), u.password_hash))) return bad(res, 'Current password is wrong.');
  if (!validPw(pw)) return bad(res, 'Password must be 8 to 72 characters.');
  res.json({ token: signToken(req.uid, await setPassword(req.uid, pw)) });
}));

// Personal spending over the last year, across all groups
app.get('/api/stats', auth, wrap(async (req, res) => {
  const [r] = await pool.query(
    `SELECT e.created_at AS ts, e.description AS descr, e.category AS cat, g.name AS grp, COALESCE(s.share_paise,0) AS share, IF(e.paid_by=?,e.amount_paise,0) AS paid
     FROM expenses e JOIN expense_groups g ON g.id=e.group_id
     LEFT JOIN expense_splits s ON s.expense_id=e.id AND s.user_id=?
     WHERE (s.user_id IS NOT NULL OR e.paid_by=?) AND e.created_at > NOW() - INTERVAL 366 DAY`,
    [req.uid, req.uid, req.uid]);
  res.json(r);
}));

app.patch('/api/me', auth, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 60), upi = String(req.body.upi || '').trim().slice(0, 80);
  if (!name || (upi && !UPI.test(upi))) return bad(res, 'Enter a name, and a UPI ID like name@bank.');
  const [[u]] = await pool.query('SELECT email,upi_id FROM users WHERE id=?', [req.uid]);
  await pool.query('UPDATE users SET name=?, upi_id=? WHERE id=?', [name, upi || null, req.uid]);
  if ((u.upi_id || '') !== upi) mail(u.email, 'Your RiSplit UPI ID was changed', 'If this was not you, change your password now: ' + APP_URL);
  res.json({ ok: true });
}));

/* ---------- groups ---------- */
app.get('/api/groups', auth, wrap(async (req, res) => {
  const [r] = await pool.query(
    'SELECT g.id,g.name,g.type FROM expense_groups g JOIN group_members m ON m.group_id=g.id WHERE m.user_id=? ORDER BY g.id DESC', [req.uid]);
  res.json(r);
}));

app.post('/api/groups', auth, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 80);
  if (!name) return bad(res, 'Give the group a name.');
  const type = req.body.type === 'individual' ? 'individual' : 'team';
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.query('INSERT INTO expense_groups (name,created_by,type) VALUES (?,?,?)', [name, req.uid, type]);
    await c.query('INSERT INTO group_members (group_id,user_id) VALUES (?,?)', [r.insertId, req.uid]);
    await c.commit();
    res.json({ id: r.insertId, name, type });
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}));

// Everything needed for cross-tracker totals, friends and the activity timeline
app.get('/api/overview', auth, wrap(async (req, res) => {
  const mine = 'SELECT group_id FROM group_members WHERE user_id=?';
  const q = sql => pool.query(sql, [req.uid]).then(r => r[0]);
  const [groups, members, expenses, splits, settlements] = await Promise.all([
    q(`SELECT id,name FROM expense_groups WHERE id IN (${mine})`),
    q(`SELECT m.group_id AS gid,u.id,u.name FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id IN (${mine})`),
    q(`SELECT id,group_id AS gid,description AS descr,amount_paise AS amount,paid_by AS paidBy,created_at AS ts FROM expenses WHERE group_id IN (${mine})`),
    q(`SELECT s.expense_id AS eid,s.user_id AS uid,s.share_paise AS share FROM expense_splits s JOIN expenses e ON e.id=s.expense_id WHERE e.group_id IN (${mine})`),
    q(`SELECT group_id AS gid,from_user AS \`from\`,to_user AS \`to\`,amount_paise AS amount,created_at AS ts FROM settlements WHERE group_id IN (${mine})`)
  ]);
  res.json({ groups, members, expenses, splits, settlements });
}));

// Tracker settings: only the creator can rename or delete
async function creatorOnly(req, res) {
  const [r] = await pool.query('SELECT 1 FROM expense_groups WHERE id=? AND created_by=?', [req.params.gid, req.uid]);
  if (!r.length) bad(res, 'Only the person who created this tracker can do that.', 403);
  return r.length > 0;
}
app.patch('/api/groups/:gid', auth, groupMember, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 80);
  if (!name) return bad(res, 'Give the group a name.');
  if (!(await creatorOnly(req, res))) return;
  await pool.query('UPDATE expense_groups SET name=? WHERE id=?', [name, req.params.gid]);
  res.json({ ok: true });
}));
app.delete('/api/groups/:gid', auth, groupMember, wrap(async (req, res) => {
  if (!(await creatorOnly(req, res))) return;
  // splits first: they reference expenses and users
  await pool.query('DELETE s FROM expense_splits s JOIN expenses e ON e.id=s.expense_id WHERE e.group_id=?', [req.params.gid]);
  await pool.query('DELETE FROM expense_groups WHERE id=?', [req.params.gid]);
  res.json({ ok: true });
}));

app.get('/api/groups/:gid', auth, groupMember, wrap(async (req, res) => {
  const gid = req.params.gid;
  const [[group]] = await pool.query('SELECT id,name,type,created_by AS createdBy FROM expense_groups WHERE id=?', [gid]);
  const [members] = await pool.query(
    'SELECT u.id,u.name,u.upi_id AS upi FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY u.id', [gid]);
  const [exps] = await pool.query(
    'SELECT id,description AS `desc`,category AS cat,amount_paise AS amount,paid_by AS paidBy,created_at AS ts FROM expenses WHERE group_id=? ORDER BY id', [gid]);
  const [splits] = await pool.query(
    'SELECT s.expense_id,s.user_id,s.share_paise FROM expense_splits s JOIN expenses e ON e.id=s.expense_id WHERE e.group_id=? ORDER BY s.expense_id,s.user_id', [gid]);
  const [settlements] = await pool.query(
    'SELECT id,from_user AS `from`,to_user AS `to`,amount_paise AS amount,created_at AS ts FROM settlements WHERE group_id=? ORDER BY id', [gid]);
  res.json({
    group, members, settlements,
    expenses: exps.map(e => ({ ...e, split: splits.filter(s => s.expense_id === e.id).map(s => s.user_id),
      shares: Object.fromEntries(splits.filter(s => s.expense_id === e.id).map(s => [s.user_id, s.share_paise]))
    }))
  });
}));

app.post('/api/groups/:gid/members', limit, auth, groupMember, wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const [[own]] = await pool.query('SELECT type FROM expense_groups WHERE id=?', [req.params.gid]);
  if (own.type === 'individual') return bad(res, 'A personal tracker is only for you. Create a team group to split costs.');
  const [u] = await pool.query('SELECT id FROM users WHERE email=?', [email]);
  if (!u.length) return bad(res, 'No RiSplit account with that email. Ask them to sign up first.', 404);
  await pool.query('INSERT IGNORE INTO group_members (group_id,user_id) VALUES (?,?)', [req.params.gid, u[0].id]);
  const [[g]] = await pool.query('SELECT name FROM expense_groups WHERE id=?', [req.params.gid]);
  mail(email, 'You were added to a RiSplit group', 'You are now in "' + g.name + '": ' + APP_URL);
  res.json({ ok: true });
}));

/* ---------- expenses ---------- */
// Turns the request into one share (in paise) per person. Returns { error } or the clean expense.
async function readExpense(body, gid) {
  const desc = String(body.desc || '').trim().slice(0, 80);
  const amount = Number(body.amount), paidBy = Number(body.paidBy);
  const split = [...new Set((Array.isArray(body.split) ? body.split : []).map(Number))].sort((a, b) => a - b);
  if (!desc || !Number.isInteger(amount) || amount < 1 || amount > 1e10 || !split.length) return { error: 'Check the description, amount and split.' };
  const cat = ['Food', 'Groceries', 'Health', 'Rent', 'Bills', 'Travel', 'Shopping', 'Fun'].includes(body.cat) ? body.cat : 'Other';
  const [m] = await pool.query('SELECT user_id FROM group_members WHERE group_id=?', [gid]);
  const ids = m.map(r => r.user_id);
  if (!ids.includes(paidBy) || !split.every(i => ids.includes(i))) return { error: 'Everyone must be a member of this group.' };

  const mode = ['exact', 'percent', 'shares'].includes(body.mode) ? body.mode : 'equal';
  // values: rupees for exact, percentages for percent, counts for shares. Kept as integers (x100).
  const w = split.map(id => mode === 'equal' ? 1 : Math.round(Number((body.values || {})[id]) * 100));
  if (!w.every(x => Number.isInteger(x) && x > 0 && x <= 1e10)) return { error: 'Give every selected person a value above zero.' };
  const total = w.reduce((t, x) => t + x, 0);
  if (mode === 'exact' && total !== amount) return { error: 'The exact amounts must add up to the total.' };
  if (mode === 'percent' && total !== 10000) return { error: 'The percentages must add up to 100.' };

  // Round down, then hand the leftover paise to the first few people
  const shares = w.map(x => Number(BigInt(amount) * BigInt(x) / BigInt(total)));
  let rem = amount - shares.reduce((t, x) => t + x, 0);
  for (let i = 0; rem > 0; i++, rem--) shares[i]++;
  return { desc, amount, paidBy, cat, rows: split.map((uid, i) => [uid, shares[i]]) };
}

// Insert a new expense, or overwrite the one with this id
async function saveExpense(gid, e, id) {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    if (id) {
      await c.query('UPDATE expenses SET description=?,amount_paise=?,paid_by=?,category=? WHERE id=?', [e.desc, e.amount, e.paidBy, e.cat, id]);
      await c.query('DELETE FROM expense_splits WHERE expense_id=?', [id]);
    } else {
      const [r] = await c.query('INSERT INTO expenses (group_id,description,amount_paise,paid_by,category) VALUES (?,?,?,?,?)', [gid, e.desc, e.amount, e.paidBy, e.cat]);
      id = r.insertId;
    }
    await c.query('INSERT INTO expense_splits (expense_id,user_id,share_paise) VALUES ?', [e.rows.map(([u, s]) => [id, u, s])]);
    await c.commit();
    return id;
  } catch (err) { await c.rollback(); throw err; } finally { c.release(); }
}

app.post('/api/groups/:gid/expenses', auth, groupMember, wrap(async (req, res) => {
  const e = await readExpense(req.body, req.params.gid);
  if (e.error) return bad(res, e.error);
  res.json({ id: await saveExpense(req.params.gid, e) });
}));

app.put('/api/expenses/:id', auth, wrap(async (req, res) => {
  const [r] = await pool.query(
    'SELECT e.id,e.group_id FROM expenses e JOIN group_members m ON m.group_id=e.group_id JOIN expense_groups g ON g.id=e.group_id WHERE e.id=? AND m.user_id=? AND (e.paid_by=? OR g.created_by=?)', [req.params.id, req.uid, req.uid, req.uid]);
  if (!r.length) return bad(res, 'Only the payer or group creator can edit this.', 404);
  const e = await readExpense(req.body, r[0].group_id);
  if (e.error) return bad(res, e.error);
  await saveExpense(r[0].group_id, e, r[0].id);
  res.json({ ok: true });
}));

app.delete('/api/expenses/:id', auth, wrap(async (req, res) => {
  const [r] = await pool.query(
    'SELECT e.id FROM expenses e JOIN group_members m ON m.group_id=e.group_id JOIN expense_groups g ON g.id=e.group_id WHERE e.id=? AND m.user_id=? AND (e.paid_by=? OR g.created_by=?)', [req.params.id, req.uid, req.uid, req.uid]);
  if (!r.length) return bad(res, 'Only the payer or group creator can delete this.', 404);
  await pool.query('DELETE FROM expense_splits WHERE expense_id=?', [r[0].id]);
  await pool.query('DELETE FROM expenses WHERE id=?', [r[0].id]);
  res.json({ ok: true });
}));

/* ---------- settlements ---------- */
app.post('/api/groups/:gid/settlements', auth, groupMember, wrap(async (req, res) => {
  const from = Number(req.body.from), to = Number(req.body.to), amount = Number(req.body.amount);
  if (!Number.isInteger(amount) || amount < 1 || from === to) return bad(res, 'Invalid payment.');
  const [m] = await pool.query('SELECT user_id FROM group_members WHERE group_id=?', [req.params.gid]);
  const ids = m.map(r => r.user_id);
  if (!ids.includes(from) || !ids.includes(to)) return bad(res, 'Both people must be in this group.');
  await pool.query('INSERT INTO settlements (group_id,from_user,to_user,amount_paise) VALUES (?,?,?,?)', [req.params.gid, from, to, amount]);
  res.json({ ok: true });
}));

app.delete('/api/settlements/:id', auth, wrap(async (req, res) => {
  const [r] = await pool.query(
    'DELETE t FROM settlements t JOIN group_members m ON m.group_id=t.group_id WHERE t.id=? AND m.user_id=? AND (t.from_user=? OR t.to_user=?)', [req.params.id, req.uid, req.uid, req.uid]);
  if (!r.affectedRows) return bad(res, 'Only the two people in this payment can undo it.', 404);
  res.json({ ok: true });
}));

app.use('/api', (req, res) => bad(res, 'Not found.', 404));

(async () => {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  await pool.query("ALTER TABLE expense_groups ADD COLUMN type VARCHAR(10) NOT NULL DEFAULT 'team'")
    .catch(e => { if (e.code !== 'ER_DUP_FIELDNAME') throw e; });
  // add the category column once; later startups hit "duplicate column" and move on
  await pool.query("ALTER TABLE expenses ADD COLUMN category VARCHAR(20) NOT NULL DEFAULT 'Other'")
    .catch(e => { if (e.code !== 'ER_DUP_FIELDNAME') throw e; });
  app.listen(PORT, () => console.log('RiSplit running on port ' + PORT));
})().catch(e => { console.error('Startup failed:', e.message); process.exit(1); });
