const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const dns = require('dns').promises;
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { DATABASE_URL, JWT_SECRET, PORT = 3000, NODE_ENV } = process.env;
if (!DATABASE_URL || !JWT_SECRET) {
  console.error('Set DATABASE_URL and JWT_SECRET.');
  process.exit(1);
}
if (JWT_SECRET.length < 32) {
  console.warn('Warning: JWT_SECRET should be at least 32 random characters for strong security.');
}

const dbSsl = process.env.DB_SSL === 'off' ? undefined : { minVersion: 'TLSv1.2' };
const pool = mysql.createPool({
  uri: DATABASE_URL,
  multipleStatements: false,
  connectionLimit: 5,
  ssl: dbSsl
});

const { MAIL_URL, MAIL_SECRET } = process.env;
const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  try { return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex')); }
  catch { return false; }
}

// Validation constants shared conceptually with the UI
const NAME_RE = /^[\p{L}][\p{L}\s.'-]{1,49}$/u;
const EMAIL_RE = /^[^\s@,;<>()[\]\\]+@[^\s@,;<>()[\]\\]+\.[^\s@,;<>()[\]\\]{2,}$/;
const UPI_RE = /^[\w.\-]{2,50}@[a-zA-Z0-9]{2,20}$/;
const CTRL_RE = /[\u0000-\u001F\u007F]/;
const ALLOWED_CATS = new Set(['Food', 'Groceries', 'Health', 'Rent', 'Bills', 'Travel', 'Shopping', 'Fun', 'Other']);
const MAX_AMOUNT_PAISE = 1_000_000_000; // ₹1,00,00,000 (₹1 Crore)
const MAX_GROUP_MEMBERS = 50;
const MAX_SPLIT_MEMBERS = 50;
const MAX_RATE_KEYS = 20_000;

const getBody = req => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});
const collapseSpaces = s => String(s || '').trim().replace(/\s+/g, ' ');
const validId = v => /^\d+$/.test(String(v || '')) && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const validPw = p => typeof p === 'string' && p.length >= 8 && p.length <= 72 && p.trim().length >= 8;

function validateName(raw) {
  if (typeof raw !== 'string') return { error: 'Enter a valid name (2–50 letters).' };
  const name = collapseSpaces(raw);
  if (name.length < 2 || name.length > 50 || CTRL_RE.test(name) || !NAME_RE.test(name)) {
    return { error: 'Name must be 2–50 characters using letters, spaces, dots, hyphens or apostrophes.' };
  }
  return { value: name };
}

function validateLabel(raw, min, max, label) {
  if (typeof raw !== 'string') return { error: `${label} is required.` };
  const val = collapseSpaces(raw);
  if (val.length < min || val.length > max || CTRL_RE.test(val)) {
    return { error: `${label} must be ${min}–${max} valid characters.` };
  }
  return { value: val };
}

function validateEmail(raw) {
  if (typeof raw !== 'string') return { error: 'Enter a valid email.' };
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 120 || !EMAIL_RE.test(email)) {
    return { error: 'Enter a valid email address (max 120 characters).' };
  }
  return { value: email };
}

function validateUpi(raw) {
  if (raw == null || raw === '') return { value: '' };
  if (typeof raw !== 'string') return { error: 'UPI ID should look like name@bank.' };
  const upi = raw.trim();
  if (!upi) return { value: '' };
  if (upi.length > 80 || !UPI_RE.test(upi)) {
    return { error: 'UPI ID should look like name@bank (max 80 characters).' };
  }
  return { value: upi };
}

// Gmail via an Apps Script web app (HTTPS, because free Render blocks SMTP). Returns true only if sent.
async function mail(to, subject, text) {
  try {
    if (!MAIL_URL) {
      if (process.env.MAIL_LOG) console.log(to, subject, text);
      return !!process.env.MAIL_LOG;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const r = await fetch(MAIL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: MAIL_SECRET, to, subject, text }),
        signal: controller.signal
      });
      if ((await r.text()).trim() === 'ok') return true;
      console.error('Mail relay refused the message');
    } finally { clearTimeout(timer); }
  } catch (e) { console.error('Mail failed:', e.message); }
  return false;
}

// Bounded sliding-window rate limiter
function createLimiter({ windowMs, max, message }) {
  const hits = new Map();
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, list] of hits) {
      const kept = list.filter(t => t > cutoff);
      if (kept.length) hits.set(k, kept); else hits.delete(k);
    }
  }, Math.min(windowMs, 5 * 60 * 1000)).unref();

  return (req, res, next) => {
    const now = Date.now(), cutoff = now - windowMs;
    const routeKey = req.route ? req.route.path : 'global';
    const k = `${req.ip || 'unknown'}:${routeKey}`;
    if (!hits.has(k) && hits.size >= MAX_RATE_KEYS) {
      const oldest = hits.keys().next().value;
      if (oldest) hits.delete(oldest);
    }
    const recent = (hits.get(k) || []).filter(t => t > cutoff);
    if (recent.length >= max) {
      res.set('Retry-After', String(Math.ceil(windowMs / 1000)));
      return bad(res, message || 'Too many requests. Please wait a moment and try again.', 429);
    }
    recent.push(now);
    hits.set(k, recent);
    next();
  };
}

const apiLimit = createLimiter({ windowMs: 60 * 1000, max: 180, message: 'Too many requests. Please slow down.' });
const authLimit = createLimiter({ windowMs: 15 * 60 * 1000, max: 12, message: 'Too many attempts. Wait 15 minutes.' });
const mailLimit = createLimiter({ windowMs: 15 * 60 * 1000, max: 5, message: 'Too many email requests. Wait 15 minutes.' });
const pwLimit = createLimiter({ windowMs: 15 * 60 * 1000, max: 8, message: 'Too many password attempts. Wait 15 minutes.' });
const memberLimit = createLimiter({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many member invites. Wait 15 minutes.' });

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
// Allow the Capacitor Android app to access the API
app.use((req, res, next) => {
  const allowedOrigins = [
    'https://localhost',
    'http://localhost'
  ];

  const origin = req.headers.origin;

  if (allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});
// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self'; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src 'self' https://fonts.gstatic.com data:; " +
    "img-src 'self' data: https:; " +
    "connect-src 'self' https://generativelanguage.googleapis.com; " +
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
  );
  if (NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(express.json({ limit: '50kb' }));
app.use((err, req, res, next) => {
  if (err && (err.type === 'entity.parse.failed' || err.type === 'entity.too.large')) {
    return bad(res, err.type === 'entity.too.large' ? 'Request payload is too large.' : 'Invalid JSON payload.', 400);
  }
  next(err);
});

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', apiLimit);
app.use(express.static(path.join(__dirname, '..', 'frontend'), { dotfiles: 'ignore', etag: true }));

const wrap = fn => (req, res) => Promise.resolve(fn(req, res)).catch(e => {
  console.error(e);
  res.status(500).json({ error: 'Something went wrong. Try again.' });
});
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

// v ties a session to the current password hash, so changing password logs out other devices
const signToken = (id, hash) => jwt.sign(
  { uid: id, v: sha(hash).slice(0, 16) },
  JWT_SECRET,
  { algorithm: 'HS256', expiresIn: '7d' }
);

function auth(req, res, next) {
  const hdr = req.headers.authorization || '';
  if (!hdr.startsWith('Bearer ')) return bad(res, 'Please log in again.', 401);
  const raw = hdr.slice(7).trim();
  if (!raw || raw.length > 2048) return bad(res, 'Please log in again.', 401);
  let t;
  try { t = jwt.verify(raw, JWT_SECRET, { algorithms: ['HS256'] }); }
  catch { return bad(res, 'Please log in again.', 401); }
  if (!t || !validId(t.uid) || typeof t.v !== 'string') return bad(res, 'Please log in again.', 401);
  pool.query('SELECT password_hash FROM users WHERE id=?', [t.uid]).then(([r]) => {
    if (!r.length || !safeEqualHex(sha(r[0].password_hash).slice(0, 16), t.v)) {
      return bad(res, 'Please log in again.', 401);
    }
    req.uid = Number(t.uid);
    next();
  }).catch(() => bad(res, 'Something went wrong. Try again.', 500));
}

// Only members of a group may touch it
function groupMember(req, res, next) {
  if (!validId(req.params.gid)) return bad(res, 'Group not found.', 404);
  pool.query('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?', [req.params.gid, req.uid])
    .then(([r]) => r.length ? next() : bad(res, 'Group not found.', 404))
    .catch(() => bad(res, 'Something went wrong. Try again.', 500));
}

/* ---------- auth ---------- */
async function domainTakesMail(email) {
  try { return (await dns.resolveMx(email.split('@')[1])).some(m => m.exchange); }
  catch (e) { return !['ENOTFOUND', 'ENODATA'].includes(e.code); }
}

app.post('/api/register/code', mailLimit, wrap(async (req, res) => {
  const em = validateEmail(getBody(req).email);
  if (em.error) return bad(res, em.error);
  const email = em.value;
  if (!(await domainTakesMail(email))) return bad(res, 'That email domain cannot receive mail. Check the spelling.');
  const [u] = await pool.query('SELECT 1 FROM users WHERE email=?', [email]);
  if (u.length) return bad(res, 'That email is already registered. Log in instead.', 409);
  const code = String(crypto.randomInt(100000, 1000000));
  await pool.query('REPLACE INTO email_codes (email,code_hash,attempts,expires_at) VALUES (?,?,0,NOW() + INTERVAL 10 MINUTE)', [email, sha(code)]);
  if (!(await mail(email, 'Your RiSplit code', `Your verification code is ${code}. It expires in 10 minutes. If you didn't request this, ignore this email.`))) {
    return bad(res, 'Could not send the email. Try again later.', 502);
  }
  res.json({ ok: true });
}));

app.post('/api/register', authLimit, wrap(async (req, res) => {
  const body = getBody(req);
  const nm = validateName(body.name);
  if (nm.error) return bad(res, nm.error);
  const em = validateEmail(body.email);
  if (em.error) return bad(res, em.error);
  const pw = typeof body.password === 'string' ? body.password : '';
  if (!validPw(pw)) return bad(res, 'Password must be 8 to 72 characters.');
  const up = validateUpi(body.upi);
  if (up.error) return bad(res, up.error);
  const rawCode = String(body.code || '').trim();
  if (!/^\d{6}$/.test(rawCode)) return bad(res, 'Enter the 6-digit verification code.');

  const name = nm.value, email = em.value, upi = up.value;

  // Atomic check + increment inside transaction with timing-safe comparison
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [rows] = await c.query(
      'SELECT code_hash, attempts FROM email_codes WHERE email=? AND expires_at>NOW() FOR UPDATE',
      [email]
    );
    if (!rows.length || rows[0].attempts >= 5) {
      await c.rollback();
      return bad(res, 'Wrong or expired code. Request a new one.');
    }
    await c.query('UPDATE email_codes SET attempts=attempts+1 WHERE email=?', [email]);
    if (!safeEqualHex(rows[0].code_hash, sha(rawCode))) {
      await c.commit();
      return bad(res, 'Wrong or expired code.');
    }
    const hash = await bcrypt.hash(pw, 12);
    const [r] = await c.query('INSERT INTO users (name,email,password_hash,upi_id) VALUES (?,?,?,?)', [name, email, hash, upi || null]);
    await c.query('DELETE FROM email_codes WHERE email=?', [email]);
    await c.commit();
    mail(email, 'Welcome to RiSplit', `Hi ${name}, your RiSplit account is ready.`);
    res.json({ token: signToken(r.insertId, hash), user: { id: r.insertId, name, email, upi: upi || '' } });
  } catch (e) {
    await c.rollback().catch(() => {});
    if (e.code === 'ER_DUP_ENTRY') return bad(res, 'That email is already registered. Log in instead.', 409);
    throw e;
  } finally { c.release(); }
}));

// Dummy hash prevents timing-based user enumeration on login
const DUMMY_HASH = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO7eL5wJ7zX8e5y2sK9vL3qR4nT6wP1eG';

app.post('/api/login', authLimit, wrap(async (req, res) => {
  const body = getBody(req);
  const em = validateEmail(body.email);
  const pw = typeof body.password === 'string' ? body.password : '';
  if (em.error || !pw || pw.length > 72) return bad(res, 'Invalid email or password.', 401);

  const [r] = await pool.query('SELECT id,name,email,upi_id AS upi,password_hash FROM users WHERE email=?', [em.value]);
  const ok = await bcrypt.compare(pw, r.length ? r[0].password_hash : DUMMY_HASH);
  if (!r.length || !ok) return bad(res, 'Invalid email or password.', 401);

  mail(em.value, 'New RiSplit login', `Your account was just logged in to. If this was not you, reset your password: ${APP_URL}`);
  res.json({
    token: signToken(r[0].id, r[0].password_hash),
    user: { id: r[0].id, name: r[0].name, email: r[0].email, upi: r[0].upi || '' }
  });
}));

app.get('/api/me', auth, wrap(async (req, res) => {
  const [r] = await pool.query('SELECT id,name,email,upi_id AS upi FROM users WHERE id=?', [req.uid]);
  if (!r.length) return bad(res, 'Please log in again.', 401);
  res.json({ ...r[0], upi: r[0].upi || '' });
}));

app.post('/api/forgot', mailLimit, wrap(async (req, res) => {
  const em = validateEmail(getBody(req).email);
  if (em.error) return bad(res, em.error);
  const email = em.value;
  const [u] = await pool.query('SELECT id FROM users WHERE email=?', [email]);
  if (u.length) {
    const token = crypto.randomBytes(32).toString('hex');
    await pool.query('DELETE FROM password_resets WHERE user_id=?', [u[0].id]);
    await pool.query('INSERT INTO password_resets (token_hash,user_id,expires_at) VALUES (?,?,NOW() + INTERVAL 30 MINUTE)', [sha(token), u[0].id]);
    await mail(
      email,
      'Reset your RiSplit password',
      `Open this link within 30 minutes to set a new password:\n${APP_URL}/#reset=${token}`
    );
  }
  // Always return generic OK to avoid revealing which emails are registered
  res.json({ ok: true, message: 'If an account exists for that email, a reset link has been sent.' });
}));

async function setPassword(id, pw) {
  const hash = await bcrypt.hash(pw, 12);
  await pool.query('UPDATE users SET password_hash=? WHERE id=?', [hash, id]);
  await pool.query('DELETE FROM password_resets WHERE user_id=?', [id]);
  const [[u]] = await pool.query('SELECT email FROM users WHERE id=?', [id]);
  if (u) mail(u.email, 'Your RiSplit password was changed', `If you did not do this, reset it now: ${APP_URL}`);
  return hash;
}

app.post('/api/reset', pwLimit, wrap(async (req, res) => {
  const body = getBody(req);
  const pw = typeof body.password === 'string' ? body.password : '';
  const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
  if (!validPw(pw)) return bad(res, 'Password must be 8 to 72 characters.');
  if (!/^[a-f0-9]{64}$/i.test(rawToken)) return bad(res, 'This reset link is invalid or expired.');
  const h = sha(rawToken);
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.query('SELECT user_id FROM password_resets WHERE token_hash=? AND expires_at>NOW() FOR UPDATE', [h]);
    if (!r.length) {
      await c.rollback();
      return bad(res, 'This link has expired or was already used.');
    }
    await c.query('DELETE FROM password_resets WHERE token_hash=?', [h]);
    await c.commit();
    await setPassword(r[0].user_id, pw);
    res.json({ ok: true });
  } catch (e) {
    await c.rollback().catch(() => {});
    throw e;
  } finally { c.release(); }
}));

app.post('/api/password', pwLimit, auth, wrap(async (req, res) => {
  const body = getBody(req);
  const current = typeof body.current === 'string' ? body.current : '';
  const pw = typeof body.password === 'string' ? body.password : '';
  if (!validPw(pw)) return bad(res, 'New password must be 8 to 72 characters.');
  const [[u]] = await pool.query('SELECT password_hash FROM users WHERE id=?', [req.uid]);
  if (!u || !(await bcrypt.compare(current, u.password_hash))) return bad(res, 'Current password is wrong.');
  if (current === pw) return bad(res, 'Choose a different password from your current one.');
  res.json({ token: signToken(req.uid, await setPassword(req.uid, pw)) });
}));

// Personal spending over the last year, across all groups
app.get('/api/stats', auth, wrap(async (req, res) => {
  const [r] = await pool.query(
    `SELECT e.id, e.created_at AS ts, e.description AS descr, e.category AS cat, g.name AS grp,
            COALESCE(s.share_paise,0) AS share, IF(e.paid_by=?,e.amount_paise,0) AS paid
     FROM expenses e
     JOIN expense_groups g ON g.id=e.group_id
     JOIN group_members gm ON gm.group_id=e.group_id AND gm.user_id=?
     LEFT JOIN expense_splits s ON s.expense_id=e.id AND s.user_id=?
     WHERE (s.user_id IS NOT NULL OR e.paid_by=?) AND e.created_at > NOW() - INTERVAL 366 DAY
     ORDER BY e.created_at DESC`,
    [req.uid, req.uid, req.uid, req.uid]
  );
  res.json(r);
}));

app.patch('/api/me', auth, wrap(async (req, res) => {
  const body = getBody(req);
  const nm = validateName(body.name);
  if (nm.error) return bad(res, nm.error);
  const up = validateUpi(body.upi);
  if (up.error) return bad(res, up.error);
  const [[u]] = await pool.query('SELECT email,upi_id FROM users WHERE id=?', [req.uid]);
  await pool.query('UPDATE users SET name=?, upi_id=? WHERE id=?', [nm.value, up.value || null, req.uid]);
  if (u && (u.upi_id || '') !== up.value) {
    mail(u.email, 'Your RiSplit UPI ID was changed', `If this was not you, change your password now: ${APP_URL}`);
  }
  res.json({ ok: true });
}));

/* ---------- groups ---------- */
app.get('/api/groups', auth, wrap(async (req, res) => {
  const [r] = await pool.query(
    'SELECT g.id,g.name,g.type FROM expense_groups g JOIN group_members m ON m.group_id=g.id WHERE m.user_id=? ORDER BY g.id DESC',
    [req.uid]
  );
  res.json(r);
}));

app.post('/api/groups', auth, wrap(async (req, res) => {
  const body = getBody(req);
  const nm = validateLabel(body.name, 2, 60, 'Tracker name');
  if (nm.error) return bad(res, nm.error);
  const type = body.type === 'individual' ? 'individual' : 'team';
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.query('INSERT INTO expense_groups (name,created_by,type) VALUES (?,?,?)', [nm.value, req.uid, type]);
    await c.query('INSERT INTO group_members (group_id,user_id) VALUES (?,?)', [r.insertId, req.uid]);
    await c.commit();
    res.json({ id: r.insertId, name: nm.value, type });
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}));

// Everything needed for cross-tracker totals, friends and the activity timeline
app.get('/api/overview', auth, wrap(async (req, res) => {
  const mine = 'SELECT group_id FROM group_members WHERE user_id=?';
  const q = sql => pool.query(sql, [req.uid]).then(r => r[0]);
  const [groups, members, expenses, splits, settlements] = await Promise.all([
    q(`SELECT id,name FROM expense_groups WHERE id IN (${mine})`),
    q(`SELECT m.group_id AS gid,u.id,u.name FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id IN (${mine})`),
    q(`SELECT id,group_id AS gid,description AS descr,category AS cat,amount_paise AS amount,paid_by AS paidBy,created_at AS ts FROM expenses WHERE group_id IN (${mine})`),
    q(`SELECT s.expense_id AS eid,s.user_id AS uid,s.share_paise AS share FROM expense_splits s JOIN expenses e ON e.id=s.expense_id WHERE e.group_id IN (${mine})`),
    q(`SELECT group_id AS gid,from_user AS \`from\`,to_user AS \`to\`,amount_paise AS amount,created_at AS ts FROM settlements WHERE group_id IN (${mine})`)
  ]);
  res.json({ groups, members, expenses, splits, settlements });
}));

async function creatorOnly(req, res) {
  const [r] = await pool.query('SELECT 1 FROM expense_groups WHERE id=? AND created_by=?', [req.params.gid, req.uid]);
  if (!r.length) bad(res, 'Only the person who created this tracker can do that.', 403);
  return r.length > 0;
}

app.patch('/api/groups/:gid', auth, groupMember, wrap(async (req, res) => {
  const nm = validateLabel(getBody(req).name, 2, 60, 'Tracker name');
  if (nm.error) return bad(res, nm.error);
  if (!(await creatorOnly(req, res))) return;
  await pool.query('UPDATE expense_groups SET name=? WHERE id=?', [nm.value, req.params.gid]);
  res.json({ ok: true });
}));

app.delete('/api/groups/:gid', auth, groupMember, wrap(async (req, res) => {
  if (!(await creatorOnly(req, res))) return;
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    await c.query('DELETE s FROM expense_splits s JOIN expenses e ON e.id=s.expense_id WHERE e.group_id=?', [req.params.gid]);
    await c.query('DELETE FROM expense_groups WHERE id=?', [req.params.gid]);
    await c.commit();
    res.json({ ok: true });
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}));

app.get('/api/groups/:gid', auth, groupMember, wrap(async (req, res) => {
  const gid = req.params.gid;
  const [[group]] = await pool.query('SELECT id,name,type,created_by AS createdBy FROM expense_groups WHERE id=?', [gid]);
  if (!group) return bad(res, 'Group not found.', 404);
  const [members] = await pool.query(
    'SELECT u.id,u.name,u.upi_id AS upi FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY u.id',
    [gid]
  );
  const [exps] = await pool.query(
    'SELECT id,description AS `desc`,category AS cat,amount_paise AS amount,paid_by AS paidBy,created_at AS ts FROM expenses WHERE group_id=? ORDER BY id',
    [gid]
  );
  const [splits] = await pool.query(
    'SELECT s.expense_id,s.user_id,s.share_paise FROM expense_splits s JOIN expenses e ON e.id=s.expense_id WHERE e.group_id=? ORDER BY s.expense_id,s.user_id',
    [gid]
  );
  const [settlements] = await pool.query(
    'SELECT id,from_user AS `from`,to_user AS `to`,amount_paise AS amount,created_at AS ts FROM settlements WHERE group_id=? ORDER BY id',
    [gid]
  );
  res.json({
    group,
    members: members.map(m => ({ ...m, upi: m.upi || '' })),
    settlements,
    expenses: exps.map(e => {
      const es = splits.filter(s => s.expense_id === e.id);
      return {
        ...e,
        split: es.map(s => s.user_id),
        shares: Object.fromEntries(es.map(s => [s.user_id, s.share_paise]))
      };
    })
  });
}));

app.post('/api/groups/:gid/members', memberLimit, auth, groupMember, wrap(async (req, res) => {
  const em = validateEmail(getBody(req).email);
  if (em.error) return bad(res, em.error);
  const email = em.value;
  const [[own]] = await pool.query('SELECT name,type FROM expense_groups WHERE id=?', [req.params.gid]);
  if (!own) return bad(res, 'Group not found.', 404);
  if (own.type === 'individual') return bad(res, 'A personal tracker is only for you. Create a team group to split costs.');
  const [[cnt]] = await pool.query('SELECT COUNT(*) AS n FROM group_members WHERE group_id=?', [req.params.gid]);
  if (cnt.n >= MAX_GROUP_MEMBERS) return bad(res, `A group can have at most ${MAX_GROUP_MEMBERS} members.`);
  const [u] = await pool.query('SELECT id FROM users WHERE email=?', [email]);
  if (!u.length) return bad(res, 'No RiSplit account with that email. Ask them to sign up first.', 404);
  const [ins] = await pool.query('INSERT IGNORE INTO group_members (group_id,user_id) VALUES (?,?)', [req.params.gid, u[0].id]);
  if (!ins.affectedRows) return bad(res, 'That person is already in this tracker.', 409);
  mail(email, 'You were added to a RiSplit group', `You are now in "${own.name}": ${APP_URL}`);
  res.json({ ok: true });
}));

/* ---------- expenses ---------- */
async function readExpense(rawBody, gid) {
  const body = rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody) ? rawBody : {};
  const ds = validateLabel(body.desc, 1, 80, 'Description');
  if (ds.error) return { error: ds.error };
  const desc = ds.value;
  const amount = Number(body.amount);
  const paidBy = Number(body.paidBy);
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_AMOUNT_PAISE) {
    return { error: 'Amount must be between ₹0.01 and ₹1,00,00,000.' };
  }
  if (!Number.isSafeInteger(paidBy) || paidBy < 1) return { error: 'Choose who paid.' };
  const rawSplit = Array.isArray(body.split) ? body.split : [];
  if (rawSplit.length > MAX_SPLIT_MEMBERS) return { error: `Split supports up to ${MAX_SPLIT_MEMBERS} people.` };
  const split = [...new Set(rawSplit.map(Number))].filter(n => Number.isSafeInteger(n) && n > 0).sort((a, b) => a - b);
  if (!split.length) return { error: 'Pick at least one person to split with.' };
  const cat = ALLOWED_CATS.has(body.cat) ? body.cat : 'Other';
  const [m] = await pool.query('SELECT user_id FROM group_members WHERE group_id=?', [gid]);
  const ids = new Set(m.map(r => Number(r.user_id)));
  if (!ids.has(paidBy) || !split.every(i => ids.has(i))) return { error: 'Everyone must be a member of this group.' };

  const mode = ['exact', 'percent', 'shares'].includes(body.mode) ? body.mode : 'equal';
  const vals = body.values && typeof body.values === 'object' && !Array.isArray(body.values) ? body.values : {};
  const w = split.map(id => mode === 'equal' ? 1 : Math.round(Number(vals[id]) * 100));
  if (!w.every(x => Number.isInteger(x) && x > 0 && x <= MAX_AMOUNT_PAISE)) {
    return { error: 'Give every selected person a positive value within range.' };
  }
  const total = w.reduce((t, x) => t + x, 0);
  if (mode === 'exact' && total !== amount) return { error: 'The exact amounts must add up to the total.' };
  if (mode === 'percent' && total !== 10000) return { error: 'The percentages must add up to 100%.' };

  const shares = w.map(x => Number(BigInt(amount) * BigInt(x) / BigInt(total)));
  let rem = amount - shares.reduce((t, x) => t + x, 0);
  for (let i = 0; rem > 0; i++, rem--) shares[i]++;
  return { desc, amount, paidBy, cat, rows: split.map((uid, i) => [uid, shares[i]]) };
}

async function saveExpense(gid, e, id) {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    if (id) {
      await c.query('UPDATE expenses SET description=?,amount_paise=?,paid_by=?,category=? WHERE id=? AND group_id=?', [e.desc, e.amount, e.paidBy, e.cat, id, gid]);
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
  if (!validId(req.params.id)) return bad(res, 'Expense not found.', 404);
  const [r] = await pool.query(
    'SELECT e.id,e.group_id FROM expenses e JOIN group_members m ON m.group_id=e.group_id JOIN expense_groups g ON g.id=e.group_id WHERE e.id=? AND m.user_id=? AND (e.paid_by=? OR g.created_by=?)',
    [req.params.id, req.uid, req.uid, req.uid]
  );
  if (!r.length) return bad(res, 'Only the payer or group creator can edit this.', 404);
  const e = await readExpense(req.body, r[0].group_id);
  if (e.error) return bad(res, e.error);
  await saveExpense(r[0].group_id, e, r[0].id);
  res.json({ ok: true });
}));

app.delete('/api/expenses/:id', auth, wrap(async (req, res) => {
  if (!validId(req.params.id)) return bad(res, 'Expense not found.', 404);
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.query(
      'SELECT e.id FROM expenses e JOIN group_members m ON m.group_id=e.group_id JOIN expense_groups g ON g.id=e.group_id WHERE e.id=? AND m.user_id=? AND (e.paid_by=? OR g.created_by=?)',
      [req.params.id, req.uid, req.uid, req.uid]
    );
    if (!r.length) {
      await c.rollback();
      return bad(res, 'Only the payer or group creator can delete this.', 404);
    }
    await c.query('DELETE FROM expense_splits WHERE expense_id=?', [r[0].id]);
    await c.query('DELETE FROM expenses WHERE id=?', [r[0].id]);
    await c.commit();
    res.json({ ok: true });
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}));

/* ---------- settlements ---------- */
app.post('/api/groups/:gid/settlements', auth, groupMember, wrap(async (req, res) => {
  const body = getBody(req);
  const from = Number(body.from), to = Number(body.to), amount = Number(body.amount);
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to < 1 || from === to) {
    return bad(res, 'Invalid payment participants.');
  }
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_AMOUNT_PAISE) {
    return bad(res, 'Payment amount must be between ₹0.01 and ₹1,00,00,000.');
  }
  const [m] = await pool.query('SELECT user_id FROM group_members WHERE group_id=?', [req.params.gid]);
  const ids = new Set(m.map(r => Number(r.user_id)));
  if (!ids.has(from) || !ids.has(to)) return bad(res, 'Both people must be in this group.');
  await pool.query('INSERT INTO settlements (group_id,from_user,to_user,amount_paise) VALUES (?,?,?,?)', [req.params.gid, from, to, amount]);
  res.json({ ok: true });
}));

app.delete('/api/settlements/:id', auth, wrap(async (req, res) => {
  if (!validId(req.params.id)) return bad(res, 'Payment not found.', 404);
  const [r] = await pool.query(
    'DELETE t FROM settlements t JOIN group_members m ON m.group_id=t.group_id WHERE t.id=? AND m.user_id=? AND (t.from_user=? OR t.to_user=?)',
    [req.params.id, req.uid, req.uid, req.uid]
  );
  if (!r.affectedRows) return bad(res, 'Only the two people in this payment can undo it.', 404);
  res.json({ ok: true });
}));

app.use('/api', (req, res) => bad(res, 'Not found.', 404));

(async () => {
  const initConn = await mysql.createConnection({ uri: DATABASE_URL, multipleStatements: true, ssl: dbSsl });
  try {
    await initConn.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    await initConn.query("ALTER TABLE expense_groups ADD COLUMN type VARCHAR(10) NOT NULL DEFAULT 'team'")
      .catch(e => { if (e.code !== 'ER_DUP_FIELDNAME') throw e; });
    await initConn.query("ALTER TABLE expenses ADD COLUMN category VARCHAR(20) NOT NULL DEFAULT 'Other'")
      .catch(e => { if (e.code !== 'ER_DUP_FIELDNAME') throw e; });
  } finally {
    await initConn.end();
  }

  const server = app.listen(PORT, () => console.log(`RiSplit running on port ${PORT}`));
  const shutdown = () => {
    server.close(() => pool.end().finally(() => process.exit(0)));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
})().catch(e => { console.error('Startup failed:', e.message); process.exit(1); });
