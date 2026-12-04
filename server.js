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

const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const wrap = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e);
  res.status(500).json({ error: 'Something went wrong. Try again.' });
});
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const signToken = id => jwt.sign({ uid: id }, JWT_SECRET, { expiresIn: '7d' });
const UPI = /^[\w.\-]{2,}@[\w]{2,}$/;

function auth(req, res, next) {
  try { req.uid = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), JWT_SECRET).uid; next(); }
  catch (e) { bad(res, 'Please log in again.', 401); }
}

// Only members of a group may touch it
function groupMember(req, res, next) {
  if (!/^\d+$/.test(req.params.gid)) return bad(res, 'Group not found.', 404);
  pool.query('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?', [req.params.gid, req.uid])
    .then(([r]) => r.length ? next() : bad(res, 'Group not found.', 404))
    .catch(() => bad(res, 'Something went wrong. Try again.', 500));
}

/* ---------- auth ---------- */
app.post('/api/register', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 60);
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 120);
  const pw = String(req.body.password || '');
  const upi = String(req.body.upi || '').trim();
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return bad(res, 'Enter your name and a valid email.');
  if (pw.length < 8 || pw.length > 72) return bad(res, 'Password must be 8 to 72 characters.');
  if (upi && !UPI.test(upi)) return bad(res, 'UPI ID should look like name@bank.');
  try {
    const [r] = await pool.query('INSERT INTO users (name,email,password_hash,upi_id) VALUES (?,?,?,?)',
      [name, email, await bcrypt.hash(pw, 10), upi || null]);
    res.json({ token: signToken(r.insertId), user: { id: r.insertId, name, email } });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return bad(res, 'That email is already registered. Log in instead.', 409);
    throw e;
  }
}));

app.post('/api/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const [r] = await pool.query('SELECT id,name,email,password_hash FROM users WHERE email=?', [email]);
  if (!r.length || !(await bcrypt.compare(String(req.body.password || ''), r[0].password_hash)))
    return bad(res, 'Wrong email or password.', 401);
  res.json({ token: signToken(r[0].id), user: { id: r[0].id, name: r[0].name, email: r[0].email } });
}));

app.get('/api/me', auth, wrap(async (req, res) => {
  const [r] = await pool.query('SELECT id,name,email FROM users WHERE id=?', [req.uid]);
  if (!r.length) return bad(res, 'Please log in again.', 401);
  res.json(r[0]);
}));

/* ---------- groups ---------- */
app.get('/api/groups', auth, wrap(async (req, res) => {
  const [r] = await pool.query(
    'SELECT g.id,g.name FROM expense_groups g JOIN group_members m ON m.group_id=g.id WHERE m.user_id=? ORDER BY g.id DESC', [req.uid]);
  res.json(r);
}));

app.post('/api/groups', auth, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 80);
  if (!name) return bad(res, 'Give the group a name.');
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.query('INSERT INTO expense_groups (name,created_by) VALUES (?,?)', [name, req.uid]);
    await c.query('INSERT INTO group_members (group_id,user_id) VALUES (?,?)', [r.insertId, req.uid]);
    await c.commit();
    res.json({ id: r.insertId, name });
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}));

app.get('/api/groups/:gid', auth, groupMember, wrap(async (req, res) => {
  const gid = req.params.gid;
  const [[group]] = await pool.query('SELECT id,name FROM expense_groups WHERE id=?', [gid]);
  const [members] = await pool.query(
    'SELECT u.id,u.name,u.upi_id AS upi FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY u.id', [gid]);
  const [exps] = await pool.query(
    'SELECT id,description AS `desc`,amount_paise AS amount,paid_by AS paidBy,created_at AS ts FROM expenses WHERE group_id=? ORDER BY id', [gid]);
  const [splits] = await pool.query(
    'SELECT s.expense_id,s.user_id FROM expense_splits s JOIN expenses e ON e.id=s.expense_id WHERE e.group_id=? ORDER BY s.expense_id,s.user_id', [gid]);
  const [settlements] = await pool.query(
    'SELECT id,from_user AS `from`,to_user AS `to`,amount_paise AS amount,created_at AS ts FROM settlements WHERE group_id=? ORDER BY id', [gid]);
  res.json({
    group, members, settlements,
    expenses: exps.map(e => ({ ...e, split: splits.filter(s => s.expense_id === e.id).map(s => s.user_id) }))
  });
}));

app.post('/api/groups/:gid/members', auth, groupMember, wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const [u] = await pool.query('SELECT id FROM users WHERE email=?', [email]);
  if (!u.length) return bad(res, 'No Hisaab account with that email. Ask them to sign up first.', 404);
  await pool.query('INSERT IGNORE INTO group_members (group_id,user_id) VALUES (?,?)', [req.params.gid, u[0].id]);
  res.json({ ok: true });
}));

/* ---------- expenses ---------- */
app.post('/api/groups/:gid/expenses', auth, groupMember, wrap(async (req, res) => {
  const gid = req.params.gid;
  const desc = String(req.body.desc || '').trim().slice(0, 80);
  const amount = Number(req.body.amount), paidBy = Number(req.body.paidBy);
  const split = [...new Set((Array.isArray(req.body.split) ? req.body.split : []).map(Number))].sort((a, b) => a - b);
  if (!desc || !Number.isInteger(amount) || amount < 1 || amount > 1e10 || !split.length) return bad(res, 'Check the description, amount and split.');
  const [m] = await pool.query('SELECT user_id FROM group_members WHERE group_id=?', [gid]);
  const ids = m.map(r => r.user_id);
  if (!ids.includes(paidBy) || !split.every(i => ids.includes(i))) return bad(res, 'Everyone must be a member of this group.');

  // Equal split in paise: the first few people absorb the remainder
  const base = Math.floor(amount / split.length);
  let rem = amount - base * split.length;
  const rows = split.map((uid, i) => [null, uid, base + (i < rem ? 1 : 0)]);

  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.query('INSERT INTO expenses (group_id,description,amount_paise,paid_by) VALUES (?,?,?,?)', [gid, desc, amount, paidBy]);
    rows.forEach(x => x[0] = r.insertId);
    await c.query('INSERT INTO expense_splits (expense_id,user_id,share_paise) VALUES ?', [rows]);
    await c.commit();
    res.json({ id: r.insertId });
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}));

app.delete('/api/expenses/:id', auth, wrap(async (req, res) => {
  const [r] = await pool.query(
    'SELECT e.id FROM expenses e JOIN group_members m ON m.group_id=e.group_id WHERE e.id=? AND m.user_id=?', [req.params.id, req.uid]);
  if (!r.length) return bad(res, 'Expense not found.', 404);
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
    'DELETE t FROM settlements t JOIN group_members m ON m.group_id=t.group_id WHERE t.id=? AND m.user_id=?', [req.params.id, req.uid]);
  if (!r.affectedRows) return bad(res, 'Payment not found.', 404);
  res.json({ ok: true });
}));

app.use('/api', (req, res) => bad(res, 'Not found.', 404));

(async () => {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  app.listen(PORT, () => console.log('Hisaab running on port ' + PORT));
})().catch(e => { console.error('Startup failed:', e.message); process.exit(1); });
