/* =========================================================
   RiSplit v5 — Futuristic Executive Fintech App + Minto AI
   ========================================================= */
'use strict';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeHex = (c, fb = '#3B5BDB') => /^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? c : fb;
const fmt = p => '₹' + (Number(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: Math.round(Number(p)) % 100 ? 2 : 0, maximumFractionDigits: 2 });
const fmtNum = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtCompact = p => {
  const r = Number(p) / 100;
  if (Math.abs(r) >= 1e5) return '₹' + (r / 1e5).toFixed(1).replace(/\.0$/, '') + 'L';
  if (Math.abs(r) >= 1000) return '₹' + (r / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return fmt(p);
};
const csvCell = v => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // mitigate CSV formula injection
  return `"${s.replace(/"/g, '""')}"`;
};
const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
  json: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }
};
const dstr = ts => new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const tstr = ts => new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const dayKey = ts => {
  const d = new Date(ts), now = new Date(), same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, now)) return 'Today';
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return same(d, y) ? 'Yesterday' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

/* ---------- Validation Constants & Helpers ---------- */
const NAME_RE = /^[\p{L}][\p{L}\s.'-]{1,49}$/u;
const CHILD_NAME_RE = /^[\p{L}][\p{L}\s.'-]{1,39}$/u;
const EMAIL_RE = /^[^\s@,;<>()[\]\\]+@[^\s@,;<>()[\]\\]+\.[^\s@,;<>()[\]\\]{2,}$/;
const UPI_RE = /^[\w.\-]{2,50}@[a-zA-Z0-9]{2,20}$/;
const MAX_RUPEES = 10_000_000;

const collapseSpaces = s => String(s || '').trim().replace(/\s+/g, ' ');
function checkName(raw, re = NAME_RE, label = 'Name', max = 50) {
  const v = collapseSpaces(raw);
  if (v.length < 2 || v.length > max || !re.test(v)) {
    throw new Error(`${label} must be 2–${max} characters using letters, spaces, dots, hyphens or apostrophes.`);
  }
  return v;
}
function checkLabel(raw, min, max, label) {
  const v = collapseSpaces(raw);
  if (v.length < min || v.length > max || /[\u0000-\u001F\u007F]/.test(v)) {
    throw new Error(`${label} must be ${min}–${max} characters.`);
  }
  return v;
}
function checkAmount(raw, min, max, label = 'Amount') {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`${label} must be between ₹${min.toLocaleString('en-IN')} and ₹${max.toLocaleString('en-IN')}.`);
  }
  return n;
}

function updateCounter(id) {
  const inp = $(id);
  const el = document.querySelector(`[data-cnt="${id}"]`);
  if (!inp || !el) return;
  const max = Number(inp.getAttribute('maxlength') || 0);
  const len = (inp.value || '').length;
  el.textContent = max ? `${len}/${max}` : `${len}`;
  el.classList.toggle('near', max > 0 && len >= max * 0.85 && len < max);
  el.classList.toggle('full', max > 0 && len >= max);
}
function updateAllCounters() {
  document.querySelectorAll('[data-cnt]').forEach(el => updateCounter(el.dataset.cnt));
}

/* ---------- Icons & UI-Harmonized Color Palettes ---------- */
const SUN_ICO = '<svg class="ico ico-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2"/></svg>';
const MOON_ICO = '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>';
const EYE_ICO = '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF_ICO = '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19c-6.4 0-10-7-10-7a18.5 18.5 0 0 1 5.1-5.9M1 1l22 22"/></svg>';

const PRESETS = [
  { id: 'aurora',   label: 'Indigo Frost',  a1: '#3B5BDB', a2: '#0EA5E9', a3: '#10B981', sw: ['#3B5BDB', '#0EA5E9', '#F4F6FA'] },
  { id: 'mono',     label: 'Monochrome',    a1: '#111111', a2: '#3F3F46', a3: '#71717A', darkA1: '#FAFAFA', darkA2: '#D4D4D8', darkA3: '#A1A1AA', sw: ['#09090B', '#52525B', '#F4F4F5'] },
  { id: 'obsidian', label: 'Obsidian Pro',  a1: '#1E293B', a2: '#475569', a3: '#0F766E', darkA1: '#6366F1', darkA2: '#38BDF8', darkA3: '#10B981', sw: ['#0F172A', '#475569', '#E2E8F0'] },
  { id: 'emerald',  label: 'Sage Mint',     a1: '#059669', a2: '#0D9488', a3: '#3B82F6', sw: ['#059669', '#14B8A6', '#ECFDF5'] },
  { id: 'ocean',    label: 'Nordic Sea',    a1: '#0284C7', a2: '#2563EB', a3: '#0D9488', sw: ['#0284C7', '#2563EB', '#E0F2FE'] },
  { id: 'amber',    label: 'Amber Gold',    a1: '#B45309', a2: '#D97706', a3: '#0D9488', sw: ['#B45309', '#F59E0B', '#FEF3C7'] },
  { id: 'ledger',   label: 'Bahi-Khata',    a1: '#881337', a2: '#B45309', a3: '#D97706', sw: ['#881337', '#D97706', '#F6F2EA'] },
  { id: 'sunset',   label: 'Terracotta',    a1: '#C2410C', a2: '#E11D48', a3: '#D97706', sw: ['#C2410C', '#E11D48', '#FFEDD5'] },
  { id: 'rose',     label: 'Rose Quartz',   a1: '#E11D48', a2: '#F43F5E', a3: '#FB923C', sw: ['#E11D48', '#FB7185', '#FFF1F2'] },
  { id: 'forest',   label: 'Deep Forest',   a1: '#15803D', a2: '#0F766E', a3: '#CA8A04', sw: ['#15803D', '#0F766E', '#DCFCE7'] },
  { id: 'plum',     label: 'Royal Plum',    a1: '#7C3AED', a2: '#C026D3', a3: '#0EA5E9', sw: ['#7C3AED', '#C026D3', '#F5F3FF'] },
  { id: 'minimal',  label: 'Clean Cobalt',  a1: '#2563EB', a2: '#4F46E5', a3: '#64748B', sw: ['#F6F8FB', '#FFFFFF', '#2563EB'] }
];
const SWATCHES = ['#111111', '#3B5BDB', '#2563EB', '#0284C7', '#0D9488', '#059669', '#15803D', '#B45309', '#C2410C', '#E11D48', '#881337', '#7C3AED'];
const TRACKER_EMOJIS = ['🏠', '✈️', '🍽️', '🛒', '🎉', '💼', '🚗', '🎓', '❤️', '🧾'];
const AV_EMOJIS = ['', '🙂', '✨', '🦊', '🐱', '🚀', '☕', '🌿', '🎯', '💼'];
const WIDGET_DEFS = [
  ['quick', 'Quick-log bar'],
  ['vibe', 'Minto insight strip'],
  ['kpis', '6-metric KPI bar'],
  ['trend', 'Spending trend'],
  ['donut', 'Category breakdown'],
  ['cashflow', 'Cashflow & split mix'],
  ['months', '6-month comparison'],
  ['weekday', 'Weekday cadence'],
  ['catPace', 'Category pace & caps'],
  ['rank', 'By tracker'],
  ['presets', 'Quick presets'],
  ['bills', 'Upcoming bills'],
  ['moods', 'Spending moods'],
  ['familyPulse', 'Family pulse'],
  ['latest', 'Latest expenses']
];
const DEFAULT_WIDGETS = Object.fromEntries(WIDGET_DEFS.map(([k]) => [k, true]));

const CAT_META = {
  Food:      { bg: '#FFF1E8', fg: '#C2410C', e: '🍽️' },
  Groceries: { bg: '#ECFDF5', fg: '#047857', e: '🛒' },
  Health:    { bg: '#FFF1F2', fg: '#BE123C', e: '💊' },
  Rent:      { bg: '#EEF2FF', fg: '#4338CA', e: '🏠' },
  Bills:     { bg: '#FFFBEB', fg: '#B45309', e: '⚡' },
  Travel:    { bg: '#F0F9FF', fg: '#0369A1', e: '✈️' },
  Shopping:  { bg: '#F5F3FF', fg: '#6D28D9', e: '🛍️' },
  Fun:       { bg: '#FDF2F8', fg: '#BE185D', e: '🎉' },
  Other:     { bg: '#F1F5F9', fg: '#475569', e: '🧾' }
};
const AV_PALETTE = ['#3B5BDB', '#0284C7', '#059669', '#C2410C', '#6D28D9', '#BE123C', '#0F766E', '#334155'];
const MONO_AV_PALETTE = ['#18181B', '#27272A', '#3F3F46', '#52525B', '#71717A'];
function getChartColors() {
  const r = document.documentElement;
  const preset = r.dataset.preset || 'aurora';
  const dark = r.dataset.theme === 'dark';
  if (preset === 'mono') {
    return dark
      ? ['#FAFAFA', '#D4D4D8', '#A1A1AA', '#71717A', '#E4E4E7', '#52525B', '#F4F4F5', '#3F3F46']
      : ['#111111', '#3F3F46', '#52525B', '#71717A', '#A1A1AA', '#27272A', '#D4D4D8', '#18181B'];
  }
  if (preset === 'emerald' || preset === 'forest') return ['#059669', '#0D9488', '#10B981', '#15803D', '#3B82F6', '#CA8A04', '#14B8A6', '#64748B'];
  if (preset === 'ocean' || preset === 'minimal') return ['#2563EB', '#0284C7', '#0EA5E9', '#4F46E5', '#0D9488', '#6366F1', '#38BDF8', '#64748B'];
  if (preset === 'amber' || preset === 'sunset' || preset === 'ledger') return ['#B45309', '#C2410C', '#D97706', '#881337', '#E11D48', '#0D9488', '#F59E0B', '#64748B'];
  if (preset === 'rose' || preset === 'plum') return ['#E11D48', '#7C3AED', '#C026D3', '#F43F5E', '#0EA5E9', '#FB923C', '#8B5CF6', '#64748B'];
  const cs = getComputedStyle(r);
  const c1 = (cs.getPropertyValue('--accent') || '').trim() || '#3B5BDB';
  const c2 = (cs.getPropertyValue('--accent2') || '').trim() || '#0EA5E9';
  const c3 = (cs.getPropertyValue('--accent3') || '').trim() || '#10B981';
  return [c1, c2, c3, '#F59E0B', '#8B5CF6', '#E11D48', '#0D9488', '#64748B', '#EC4899'];
}
const avColor = n => {
  const pal = document.documentElement.dataset.preset === 'mono' ? MONO_AV_PALETTE : AV_PALETTE;
  let h = 0; for (const c of String(n || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return pal[h % pal.length];
};
const av = (n, cls = '', isMe = false) => `<span class="av ${cls}" style="background:${isMe ? 'var(--grad)' : avColor(n)};color:${isMe ? 'var(--on-accent)' : '#fff'}">${esc(isMe && prefs.avEmoji ? prefs.avEmoji : ([...String(n || '').trim()][0] || '?').toUpperCase())}</span>`;
const catBadge = cat => {
  const m = CAT_META[cat] || CAT_META.Other;
  const r = document.documentElement;
  if (r.dataset.preset === 'mono') return `<span class="cat-ico" style="background:var(--surface-3)" aria-hidden="true">${m.e}</span>`;
  const dark = r.dataset.theme === 'dark';
  return `<span class="cat-ico" style="background:${dark ? `color-mix(in srgb,${m.fg} 20%,transparent)` : m.bg}" aria-hidden="true">${m.e}</span>`;
};
const payBadge = () => `<span class="cat-ico" style="background:var(--pos-bg);color:var(--pos);font-weight:800" aria-hidden="true">→</span>`;

/* ---------- Minto Miniature Robot SVG Mascot ---------- */
let mintoMood = 'idle'; // idle | thinking | happy | alert
function mintoSvg(mood = mintoMood, withArm = false) {
  const isHappy = mood === 'happy';
  const isThink = mood === 'thinking';
  const isAlert = mood === 'alert';
  const isMono = document.documentElement.dataset.preset === 'mono';
  const dotColor = isAlert ? '#F59E0B' : isMono ? '#FAFAFA' : isThink ? '#38BDF8' : '#10B981';
  const eyeColor = isAlert ? '#FBBF24' : isMono ? '#F4F4F5' : '#38BDF8';
  const happyColor = isMono ? '#FAFAFA' : '#34D399';
  const uid = 'm' + Math.random().toString(36).slice(2, 7);

  const eyes = isHappy
    ? `<path d="M36 44q5-6 10 0" stroke="${happyColor}" stroke-width="4.2" stroke-linecap="round" fill="none"/>
       <path d="M54 44q5-6 10 0" stroke="${happyColor}" stroke-width="4.2" stroke-linecap="round" fill="none"/>`
    : isThink
      ? `<circle class="minto-eye" cx="38" cy="43" r="3.4" fill="${eyeColor}"/>
         <circle class="minto-eye" cx="50" cy="43" r="3.4" fill="${isMono ? '#A1A1AA' : '#A5B4FC'}" style="animation-delay:.18s"/>
         <circle class="minto-eye" cx="62" cy="43" r="3.4" fill="${eyeColor}" style="animation-delay:.36s"/>`
      : `<rect class="minto-eye" x="35.5" y="38.5" width="9" height="10.5" rx="4.5" fill="${eyeColor}"/>
         <rect class="minto-eye" x="55.5" y="38.5" width="9" height="10.5" rx="4.5" fill="${eyeColor}"/>
         <circle cx="41.5" cy="41.5" r="1.7" fill="#FFFFFF" opacity="0.9"/>
         <circle cx="61.5" cy="41.5" r="1.7" fill="#FFFFFF" opacity="0.9"/>`;

  const smile = isHappy
    ? `<path d="M44 52q6 5 12 0" stroke="${happyColor}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`
    : isThink
      ? `<path d="M45 53h10" stroke="#94A3B8" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
      : `<path d="M45.5 52.5q4.5 3.4 9 0" stroke="#94A3B8" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.85"/>`;

  const bodyPart = withArm ? `
    <g class="minto-wave">
      <rect x="11" y="64" width="11" height="20" rx="5.5" fill="url(#${uid}b)" stroke="#CBD5E1" stroke-width="1.2"/>
      <circle cx="16.5" cy="64" r="5" fill="var(--accent)"/>
    </g>
    <rect x="78" y="66" width="10" height="18" rx="5" fill="url(#${uid}b)" stroke="#CBD5E1" stroke-width="1.2"/>
    <rect x="30" y="68" width="40" height="22" rx="11" fill="url(#${uid}b)" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect x="42" y="75" width="16" height="8" rx="4" fill="#0F172A"/>
    <circle cx="50" cy="79" r="2.6" fill="${dotColor}"/>` : '';

  return `<svg viewBox="${withArm ? '0 0 100 96' : '6 2 88 74'}" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="100%" stop-color="#E2E8F0"/>
      </linearGradient>
      <linearGradient id="${uid}v" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#09090B"/>
        <stop offset="100%" stop-color="#1E293B"/>
      </linearGradient>
    </defs>
    <g class="minto-float">
      <line x1="50" y1="12" x2="50" y2="21" stroke="#64748B" stroke-width="3.2" stroke-linecap="round"/>
      <circle class="minto-antenna-dot" cx="50" cy="10" r="5" fill="${dotColor}"/>
      <circle cx="48.5" cy="8.5" r="1.5" fill="#FFFFFF" opacity="0.8"/>
      <rect x="13" y="34" width="10" height="20" rx="5" fill="var(--accent)"/>
      <rect x="77" y="34" width="10" height="20" rx="5" fill="var(--accent2)"/>
      <rect x="20" y="20" width="60" height="46" rx="18" fill="url(#${uid}b)" stroke="#CBD5E1" stroke-width="2"/>
      <rect x="28" y="28" width="44" height="30" rx="11" fill="url(#${uid}v)"/>
      <path d="M33 32h18" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.16"/>
      ${eyes}
      ${smile}
      ${bodyPart}
    </g>
  </svg>`;
}

function renderMintoMascots(mood = mintoMood) {
  mintoMood = mood;
  document.querySelectorAll('[data-minto-slot]').forEach(el => {
    const slot = el.dataset.mintoSlot;
    el.classList.remove('state-idle', 'state-thinking', 'state-happy', 'state-alert');
    el.classList.add('state-' + mood);
    el.innerHTML = mintoSvg(mood, slot === 'hero');
  });
}

/* ---------- Per-User Scoped Defaults & State ---------- */
const defaultPrefs = () => ({
  preset: 'aurora', density: 'comfortable', font: 'sans', radius: 'medium',
  color: '#3B5BDB', color2: '#0EA5E9', color3: '#10B981', vibe: 'chill',
  tagline: '', avEmoji: '', aiKey: '', widgets: { ...DEFAULT_WIDGETS },
  gmeta: {}, moods: {}, catBudgets: {},
  presets: [
    { desc: 'Chai & snacks', amt: 40, cat: 'Food' },
    { desc: 'Auto / Metro', amt: 60, cat: 'Travel' },
    { desc: 'Lunch', amt: 200, cat: 'Food' }
  ],
  reminders: [] // Strictly empty until user adds reminders
});

// Strictly empty by default — no pre-populated child profiles or pending approvals
const defaultFamily = () => ({
  pinHash: null,
  pinSalt: null,
  role: 'parent',
  children: [],
  approvals: []
});

const defaultAiHistory = () => [{
  role: 'bot',
  ts: new Date().toISOString(),
  text: "Hi! I’m **Minto**, your RiSplit assistant. I can check who owes you, track spending patterns, split bills on the spot, log expenses in plain English or Hinglish (like `log chai 40`), or talk through budget decisions.\n\nWhat’s on your mind today?"
}];

let token = store.get('risplit.token') || store.get('hisaab.token');
let gid = null;
let me = null, groups = [], mode = 'login', editing = null, curView = 'dash';
let state = { members: [], entries: [], solo: false, createdBy: null };
let rows = [], period = 'month', lastOverview = null, cachedFriends = [];
let histFilter = 'all', actFilter = 'all', expModalGroup = null, partTarget = null, confirmResolver = null, toastTimer = null;
let newTrEmoji = '🏠', editTrEmoji = '🏠', vibeIdx = 0;
let pinMode = 'verify', pinCallback = null, pinFails = 0, pinLockedUntil = 0;
let mintoBusy = false;
let mintoCtx = { lastTopic: null, lastCat: null, lastFriend: null, pendingLog: null, lastPeriod: 'month' };

let prefs = Object.assign(defaultPrefs(), store.json('risplit.anon.prefs', {}));
prefs.widgets = Object.assign({}, DEFAULT_WIDGETS, prefs.widgets || {});
let family = defaultFamily();
let aiHistory = defaultAiHistory();

const uKey = name => me ? `risplit.v4.${name}.${me.id}` : `risplit.anon.${name}`;
const savePrefs = () => {
  if (me) store.set(uKey('prefs'), JSON.stringify(prefs));
  else store.set('risplit.anon.prefs', JSON.stringify({ preset: prefs.preset, density: prefs.density, font: prefs.font, radius: prefs.radius, color: prefs.color, color2: prefs.color2, color3: prefs.color3 }));
};
const saveFamily = () => { if (me) store.set(uKey('family'), JSON.stringify(family)); };
const saveAi = () => { if (me) store.set(uKey('ai'), JSON.stringify(aiHistory.slice(-40))); };
const getBudgetPaise = () => me ? Math.max(0, Math.round(Number(store.get(uKey('budget')) || 0) * 100)) : 0;

function todayIsoDay() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function syncChildPeriods() {
  const day = todayIsoDay(), month = day.slice(0, 7);
  let dirty = false;
  for (const c of family.children) {
    if (c.lastDay && c.lastDay !== day) { c.spentToday = 0; dirty = true; }
    if (c.lastMonth && c.lastMonth !== month) { c.spentMonth = 0; dirty = true; }
    if (c.lastDay !== day || c.lastMonth !== month) {
      c.lastDay = day;
      c.lastMonth = month;
      dirty = true;
    }
  }
  if (dirty) saveFamily();
}

function loadUserLocalData() {
  if (!me) {
    prefs = Object.assign(defaultPrefs(), store.json('risplit.anon.prefs', {}));
    prefs.widgets = Object.assign({}, DEFAULT_WIDGETS, prefs.widgets || {});
    family = defaultFamily();
    aiHistory = defaultAiHistory();
    gid = null;
    return;
  }
  const savedP = store.json(uKey('prefs'), {});
  prefs = Object.assign(defaultPrefs(), savedP);
  prefs.widgets = Object.assign({}, DEFAULT_WIDGETS, savedP.widgets || {});
  if (!Array.isArray(prefs.presets)) prefs.presets = [];
  if (!Array.isArray(prefs.reminders)) prefs.reminders = [];
  if (!prefs.gmeta || typeof prefs.gmeta !== 'object') prefs.gmeta = {};
  if (!prefs.moods || typeof prefs.moods !== 'object') prefs.moods = {};
  if (!prefs.catBudgets || typeof prefs.catBudgets !== 'object') prefs.catBudgets = {};
  prefs.color = safeHex(prefs.color, '#3B5BDB');
  prefs.color2 = safeHex(prefs.color2, '#0EA5E9');
  prefs.color3 = safeHex(prefs.color3, '#10B981');

  const savedF = store.json(uKey('family'), null);
  family = savedF && Array.isArray(savedF.children) && Array.isArray(savedF.approvals)
    ? { pinHash: savedF.pinHash || null, pinSalt: savedF.pinSalt || null, role: savedF.role === 'child' ? 'child' : 'parent', children: savedF.children, approvals: savedF.approvals }
    : defaultFamily();
  syncChildPeriods();

  const savedAi = store.json(uKey('ai'), null);
  aiHistory = Array.isArray(savedAi) && savedAi.length ? savedAi : defaultAiHistory();
  gid = store.get(uKey('gid'));
}

/* ---------- Web Crypto PIN Hashing ---------- */
async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function randomSalt() {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return [...arr].map(b => b.toString(16).padStart(2, '0')).join('');
}

const name = id => (state.members.find(x => x.id === id) || { name: 'Someone' }).name;
const gEmoji = g => prefs.gmeta[g.id] || (g.type === 'individual' ? '🧾' : '👥');

/* ---------- Utilities ---------- */
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}
function openModal(id) {
  $(id).hidden = false;
  document.body.style.overflow = 'hidden';
  updateAllCounters();
}
function closeModal(id) {
  $(id).hidden = true;
  if (id === 'exp-modal') editing = null;
  if (id === 'confirm-modal' && confirmResolver) { const r = confirmResolver; confirmResolver = null; r(false); }
  if (!document.querySelector('.modal-bg:not([hidden])')) document.body.style.overflow = '';
}
function openNotif(s) {
  const pop = $('notif-pop'), btn = $('btn-notif');
  if (!pop || !btn) return;
  pop.hidden = !s;
  btn.setAttribute('aria-expanded', String(!!s));
  if (s) renderNotifications();
}
function openAiDock(s) {
  const dock = $('ai-dock'), bg = $('ai-dock-bg'), fab = $('fab-ai');
  if (!dock || !bg) return;
  if (s) {
    openDrawer(false);
    openNotif(false);
  }
  bg.hidden = !s;
  dock.hidden = !s;
  if (fab) fab.setAttribute('aria-expanded', String(!!s));
  if (s) {
    renderAi();
    const inp = $('ai-dock-input');
    if (inp) setTimeout(() => inp.focus(), 60);
  }
}
function openDrawer(s) {
  if (s) {
    openNotif(false);
    const dock = $('ai-dock'), bg = $('ai-dock-bg');
    if (dock && !dock.hidden) { dock.hidden = true; if (bg) bg.hidden = true; $('fab-ai').setAttribute('aria-expanded', 'false'); }
  }
  $('drawer-bg').hidden = !s;
  $('drawer').hidden = !s;
  $('drawer-widgets-wrap').hidden = !me;
}
function askConfirm(title, msg, okLabel = 'Delete') {
  $('cf-title').textContent = title;
  $('cf-msg').textContent = msg;
  $('cf-ok').textContent = okLabel;
  openModal('confirm-modal');
  return new Promise(r => confirmResolver = r);
}
async function copyText(txt, okMsg = 'Copied to clipboard') {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(txt);
    } else {
      const ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast(okMsg);
  } catch { toast('Could not copy automatically.'); }
}

function openPinModal(modeType, cb, title, sub) {
  pinMode = modeType; // 'setup' | 'verify' | 'change'
  pinCallback = cb || null;
  $('pin-title').textContent = title || (modeType === 'setup' ? 'Create Parent PIN' : 'Enter Parent PIN');
  $('pin-sub').textContent = sub || (modeType === 'setup' ? 'Set a 4–6 digit PIN to lock parental controls on this device.' : 'Enter your Parent PIN to continue.');
  $('pin-lbl').textContent = modeType === 'setup' ? 'New PIN (4–6 digits)' : 'Current PIN';
  $('pin-confirm-wrap').hidden = modeType !== 'setup';
  $('pin-confirm').required = modeType === 'setup';
  $('pin-input').value = '';
  $('pin-confirm').value = '';
  $('pin-err').textContent = '';
  $('pin-submit').textContent = modeType === 'setup' ? 'Save PIN' : 'Confirm';
  openModal('pin-modal');
  setTimeout(() => $('pin-input').focus(), 40);
}
function requireParentPin(cb) {
  if (!family.pinHash) {
    openPinModal('setup', cb, 'Set a Parent PIN first', 'Choose a 4–6 digit PIN before switching to Child View.');
  } else {
    openPinModal('verify', cb, 'Unlock Parent Mode', 'Enter your Parent PIN to continue.');
  }
}

async function api(path, method, body) {
  const r = await fetch('/api' + path, {
    method: method || 'GET',
    headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
    body: body ? JSON.stringify(body) : undefined
  });
  let d = {};
  try { d = await r.json(); } catch {}
  if (r.status === 401 && token && path !== '/login') {
    resetSession();
    show(false);
    toast('Session expired. Please log in again.');
  }
  if (!r.ok) throw new Error(d.error || 'Request failed.');
  return d;
}
function setToken(t) {
  token = t;
  store.set('risplit.token', t);
  if (t) store.set('hisaab.token', null); // clean up legacy key
}
function resetSession() {
  setToken(null);
  me = null; groups = []; rows = []; lastOverview = null; cachedFriends = [];
  gid = null; editing = null; curView = 'dash';
  state = { members: [], entries: [], solo: false, createdBy: null };
  mintoCtx = { lastTopic: null, lastCat: null, lastFriend: null, pendingLog: null, lastPeriod: 'month' };
  loadUserLocalData();
  applyAppearance();
}
async function run(form, errId, fn) {
  const b = form.querySelector('button[type=submit]'), err = errId ? $(errId) : null;
  if (err) { err.textContent = ''; err.classList.remove('ok'); }
  if (b) b.disabled = true;
  try { await fn(); }
  catch (e) { if (err) err.textContent = e.message; else toast(e.message); }
  finally { if (b) b.disabled = false; }
}

/* ---------- Settlement Math (paise) ---------- */
function balances() {
  const n = {}; state.members.forEach(m => n[m.id] = 0);
  for (const e of state.entries) {
    if (e.type === 'expense') {
      n[e.paidBy] = (n[e.paidBy] || 0) + e.amount;
      e.split.forEach(id => n[id] = (n[id] || 0) - e.shares[id]);
    } else {
      n[e.from] = (n[e.from] || 0) + e.amount;
      n[e.to] = (n[e.to] || 0) - e.amount;
    }
  }
  return n;
}
function circles(list) {
  const n = list.length; if (n > 15 || n < 4) return [list];
  const sums = new Array(1 << n).fill(0), best = new Array(1 << n).fill(0);
  for (let m = 1; m < 1 << n; m++) {
    const low = 31 - Math.clz32(m & -m); sums[m] = sums[m & (m - 1)] + list[low].v;
    for (let i = 0; i < n; i++) if (m >> i & 1) best[m] = Math.max(best[m], best[m ^ (1 << i)]);
    if (!sums[m]) best[m]++;
  }
  const out = []; let m = (1 << n) - 1, cur = [];
  while (m) {
    const want = best[m] - (sums[m] ? 0 : 1);
    const i = list.findIndex((_, i) => m >> i & 1 && best[m ^ (1 << i)] === want);
    cur.push(list[i]); m ^= 1 << i; if (!sums[m]) { out.push(cur); cur = []; }
  }
  return out;
}
function plan(n) {
  const out = [];
  for (const cList of circles(Object.entries(n).filter(x => x[1]).map(([id, v]) => ({ id, v })))) {
    const cr = cList.filter(x => x.v > 0).map(x => ({ ...x })), db = cList.filter(x => x.v < 0).map(x => ({ id: x.id, v: -x.v }));
    while (cr.length && db.length) {
      cr.sort((a, b) => b.v - a.v); db.sort((a, b) => b.v - a.v);
      const x = Math.min(cr[0].v, db[0].v); out.push({ from: db[0].id, to: cr[0].id, amount: x });
      cr[0].v -= x; db[0].v -= x; if (!cr[0].v) cr.shift(); if (!db[0].v) db.shift();
    }
  }
  return out;
}
const settlements = () => plan(balances());
const upiLink = (to, amount) => {
  const m = state.members.find(x => x.id === to);
  if (!m || !m.upi || !UPI_RE.test(m.upi)) return null;
  return `upi://pay?pa=${encodeURIComponent(m.upi)}&pn=${encodeURIComponent(m.name)}&am=${(amount / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent('RiSplit settle up')}`;
};

/* ---------- Theme Engine ---------- */
function renderLivePalette() {
  const cs = getComputedStyle(document.documentElement);
  const val = name => (cs.getPropertyValue(name) || '').trim().toUpperCase();
  const chips = [
    { lbl: 'Primary', hex: val('--accent') || safeHex(prefs.color) },
    { lbl: 'Accent',  hex: val('--accent2') || safeHex(prefs.color2) },
    { lbl: 'Pop',     hex: val('--accent3') || safeHex(prefs.color3) },
    { lbl: 'Base',    hex: val('--bg') || '#F5F6FA' },
    { lbl: 'Ink',     hex: val('--ink') || '#0F172A' }
  ];
  const html = chips.map(c => `<button type="button" class="palette-chip" data-copy-hex="${esc(c.hex)}" title="Copy ${esc(c.lbl)} (${esc(c.hex)})"><span class="pc-bar" style="background:${esc(c.hex)}"></span><span>${esc(c.lbl)}</span><small>${esc(c.hex)}</small></button>`).join('');
  document.querySelectorAll('[data-palette-live]').forEach(el => el.innerHTML = html);
}
function applyAppearance(rerenderCharts = false) {
  const r = document.documentElement;
  const presetObj = PRESETS.find(p => p.id === prefs.preset) || PRESETS[0];
  const preset = presetObj.id;
  r.dataset.preset = preset;
  r.dataset.density = prefs.density === 'compact' ? 'compact' : 'comfortable';
  r.dataset.font = ['sans', 'editorial', 'rounded'].includes(prefs.font) ? prefs.font : 'sans';
  r.dataset.radius = ['sharp', 'medium', 'round'].includes(prefs.radius) ? prefs.radius : 'medium';

  const useDarkAcc = r.dataset.theme === 'dark' && presetObj.darkA1 && safeHex(prefs.color).toLowerCase() === presetObj.a1.toLowerCase();
  r.style.setProperty('--accent', useDarkAcc ? presetObj.darkA1 : safeHex(prefs.color, '#3B5BDB'));
  r.style.setProperty('--accent2', useDarkAcc ? (presetObj.darkA2 || presetObj.darkA1) : safeHex(prefs.color2, '#0EA5E9'));
  r.style.setProperty('--accent3', useDarkAcc ? (presetObj.darkA3 || safeHex(prefs.color3, '#10B981')) : safeHex(prefs.color3, '#10B981'));

  $('vibe-sel').value = ['chill', 'genz', 'finance', 'mom'].includes(prefs.vibe) ? prefs.vibe : 'chill';
  document.querySelectorAll('[data-set-density]').forEach(b => b.classList.toggle('on', b.dataset.setDensity === r.dataset.density));
  document.querySelectorAll('[data-set-font]').forEach(b => b.classList.toggle('on', b.dataset.setFont === r.dataset.font));
  document.querySelectorAll('[data-set-radius]').forEach(b => b.classList.toggle('on', b.dataset.setRadius === r.dataset.radius));
  document.querySelectorAll('.p-card, .landing-swatch-pill').forEach(b => b.classList.toggle('on', b.dataset.preset === r.dataset.preset));
  document.querySelectorAll('.swatch-dot-btn').forEach(b => b.classList.toggle('on', b.dataset.color.toLowerCase() === safeHex(prefs.color).toLowerCase()));
  document.querySelectorAll('input[data-c1]').forEach(i => i.value = safeHex(prefs.color));
  document.querySelectorAll('input[data-c2]').forEach(i => i.value = safeHex(prefs.color2));
  document.querySelectorAll('input[data-c3]').forEach(i => i.value = safeHex(prefs.color3, '#10B981'));
  renderLivePalette();
  renderMintoMascots();
  if (me) {
    $('nav-av').innerHTML = av(me.name, '', true);
    $('s-av-preview').innerHTML = av(me.name, 'av-lg', true);
    if (rerenderCharts) {
      if (rows.length || lastOverview) { renderMine(); if (lastOverview) renderOverview(lastOverview); }
      if (gid) { renderMembers(); renderResults(); }
    }
  }
}
function setTheme(t) {
  const clean = t === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = clean;
  $('theme').innerHTML = clean === 'dark' ? SUN_ICO : MOON_ICO;
  document.querySelectorAll('[data-set-theme]').forEach(b => b.classList.toggle('on', b.dataset.setTheme === clean));
  applyAppearance(true);
}
function renderTrackerEmojiPickers() {
  $('g-new-emoji').innerHTML = TRACKER_EMOJIS.map(e => `<button type="button" class="emoji-btn${newTrEmoji === e ? ' on' : ''}" data-new-em="${esc(e)}">${esc(e)}</button>`).join('');
  $('g-edit-emoji').innerHTML = TRACKER_EMOJIS.map(e => `<button type="button" class="emoji-btn${editTrEmoji === e ? ' on' : ''}" data-edit-em="${esc(e)}">${esc(e)}</button>`).join('');
}
function renderThemeControls() {
  const pHtml = PRESETS.map(p => `<button type="button" class="p-card${prefs.preset === p.id ? ' on' : ''}" data-preset="${esc(p.id)}"><div class="p-swatch">${p.sw.map(c => `<i style="background:${safeHex(c)}"></i>`).join('')}</div><strong>${esc(p.label)}</strong></button>`).join('');
  document.querySelectorAll('[data-preset-host]').forEach(h => h.innerHTML = pHtml);
  const lp = $('landing-presets');
  if (lp) {
    lp.innerHTML = PRESETS.slice(0, 6).map(p => `<button type="button" class="landing-swatch-pill${prefs.preset === p.id ? ' on' : ''}" data-preset="${esc(p.id)}"><i style="background:${safeHex(p.a1)}"></i><span>${esc(p.label)}</span></button>`).join('');
  }
  const c1 = safeHex(prefs.color, '#4F46E5'), c2 = safeHex(prefs.color2, '#0EA5E9'), c3 = safeHex(prefs.color3, '#10B981');
  const sHtml = SWATCHES.map(c => `<button type="button" class="swatch-dot-btn${c1.toLowerCase() === c.toLowerCase() ? ' on' : ''}" style="background:${c}" data-color="${c}" aria-label="Accent ${c}"><svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg></button>`).join('') +
    `<div class="color-trio"><label class="color-pill"><span>Primary</span><input type="color" data-c1 value="${c1}" aria-label="Primary accent"></label><label class="color-pill"><span>Accent</span><input type="color" data-c2 value="${c2}" aria-label="Secondary accent"></label><label class="color-pill"><span>Pop</span><input type="color" data-c3 value="${c3}" aria-label="Highlight accent"></label></div>`;
  document.querySelectorAll('[data-swatch-host]').forEach(h => h.innerHTML = sHtml);
  document.querySelectorAll('[data-widget-host]').forEach(h => h.innerHTML = WIDGET_DEFS.map(([k, l]) => `<label class="toggle-item"><input type="checkbox" data-widget="${k}"${prefs.widgets[k] ? ' checked' : ''}><span>${esc(l)}</span></label>`).join(''));
  $('av-emoji-picks').innerHTML = AV_EMOJIS.map(e => `<button type="button" class="emoji-btn${prefs.avEmoji === e ? ' on' : ''}" data-av-emoji="${esc(e)}" aria-label="${e || 'Initial letter'}">${esc(e || 'A')}</button>`).join('');
  renderTrackerEmojiPickers();
  renderLivePalette();
}

/* ---------- Smart Insights Strip ---------- */
function buildVibes() {
  const from = PERIODS.month[1](), mList = rows.filter(r => new Date(r.ts) >= from);
  const mShare = mList.reduce((t, r) => t + Number(r.share), 0);
  const big = mList.length ? mList.reduce((a, b) => Number(b.share) > Number(a.share) ? b : a) : null;
  const maxB = getBudgetPaise();
  const owed = cachedFriends.filter(f => f.net > 0).sort((a, b) => b.net - a.net)[0];
  const owe = cachedFriends.filter(f => f.net < 0).sort((a, b) => a.net - b.net)[0];
  const apN = family.approvals.length;

  const banks = {
    chill: [
      big ? `Largest expense this month: "${big.descr}" (${fmt(Number(big.share))}).` : 'No expenses recorded this month yet — start with quick log above or tell Minto.',
      owed ? `${owed.name} owes you ${fmt(owed.net)}. You can send a UPI reminder from Trackers.` : 'All incoming balances are clear right now.',
      owe ? `You owe ${owe.name} ${fmt(-owe.net)} across shared trackers.` : 'You have zero pending dues across trackers.',
      maxB ? `You’ve used ${Math.round(mShare / maxB * 100)}% of your ${fmt(maxB)} monthly budget.` : 'Set a monthly budget in Settings so Minto can monitor your pace.'
    ],
    genz: [
      big ? `Biggest drop this month: ${fmt(Number(big.share))} on "${big.descr}" — hope it was worth the hype.` : 'Clean slate so far! Main character budget discipline.',
      owed ? `${owed.name} still owes you ${fmt(owed.net)}. Friendly nudge time!` : 'Nobody owes you cash rn — peaceful wallet energy.',
      owe ? `Heads up: you owe ${owe.name} ${fmt(-owe.net)}. Clear it & keep the karma spotless.` : 'Zero debts. Certified financially responsible friend.',
      maxB ? (mShare > maxB ? `Over budget by ${fmt(mShare - maxB)} — homemade chai era starts now.` : `${Math.round(mShare / maxB * 100)}% of budget used, ${fmt(maxB - mShare)} breathing room left.`) : 'Add a monthly budget in Settings so I can hype or roast your pace.'
    ],
    finance: [
      big ? `Top MTD outflow: ${fmt(Number(big.share))} (${big.cat}). Verify if recurring.` : 'No MTD expenses logged yet.',
      owed ? `Receivable: ${fmt(owed.net)} pending from ${owed.name}. Recover via UPI.` : 'Net receivables at ₹0. Clean liquidity.',
      `Current MTD burn: ${fmt(mShare)} across ${mList.length} item${mList.length === 1 ? '' : 's'}.`,
      maxB ? `Budget utilization: ${Math.round(mShare / maxB * 100)}%. ${mShare > maxB ? 'Rebalance discretionary spend.' : 'Within target allocation.'}` : 'Define a monthly cap in Settings to track variance.'
    ],
    mom: [
      big ? `${fmt(Number(big.share))} on "${big.descr}"? Double-check if that was really needed.` : 'Good — no unnecessary spending yet.',
      owed ? `Ask ${owed.name} for your ${fmt(owed.net)} politely before it gets forgotten.` : 'Good, nobody is holding onto your money.',
      maxB && mShare > maxB ? `Over budget by ${fmt(mShare - maxB)}. Pause outside food for a few days!` : 'Keep tracking daily expenses — small leaks add up fast.',
      apN ? `${apN} pending child request${apN > 1 ? 's' : ''} waiting in Family & Kids.` : 'All clear on the family front.'
    ]
  };
  return banks[prefs.vibe] || banks.chill;
}
function refreshVibes() {
  const list = buildVibes();
  const txt = list[vibeIdx % list.length];
  $('vibe-quote').textContent = txt;
  $('rail-quote').textContent = txt;
}

/* ---------- Minto Conversational AI Engine ---------- */
const AI_PROMPTS = [
  'Who owes me?',
  'How much did I spend this month?',
  'Budget check',
  'Split 1450 by 4',
  'Save tips',
  'log coffee 120'
];

// XSS-safe markdown-lite renderer (escapes FIRST, then formats)
function renderMintoMd(raw) {
  const escaped = esc(raw);
  const inline = s => s
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

  const lines = escaped.split('\n');
  let html = '', listTag = null;
  const closeList = () => { if (listTag) { html += `</${listTag}>`; listTag = null; } };
  for (const line of lines) {
    const bullet = line.match(/^\s*[•\-*]\s+(.*)$/);
    const ordered = line.match(/^\s*\d+\.\s+(.*)$/);
    const quote = line.match(/^\s*&gt;\s?(.*)$/);
    if (bullet) {
      if (listTag !== 'ul') { closeList(); html += '<ul>'; listTag = 'ul'; }
      html += `<li>${inline(bullet[1])}</li>`;
    } else if (ordered) {
      if (listTag !== 'ol') { closeList(); html += '<ol>'; listTag = 'ol'; }
      html += `<li>${inline(ordered[1])}</li>`;
    } else {
      closeList();
      if (quote) html += `<blockquote>${inline(quote[1])}</blockquote>`;
      else if (line.trim() !== '') html += `<p>${inline(line)}</p>`;
    }
  }
  closeList();
  return html || '<p></p>';
}

function renderAi(showTyping = false) {
  const buildHtml = () => {
    const msgs = aiHistory.map((m, idx) => {
      const isMe = m.role === 'me';
      const time = m.ts ? tstr(m.ts) : '';
      const botAv = isMe ? '' : `<span class="minto-bot sz-xs" style="margin-bottom:18px">${mintoSvg(m.mood || 'idle', false)}</span>`;
      const copyBtn = isMe ? '' : `<button type="button" class="msg-copy" data-copy-msg="${idx}" title="Copy message">Copy</button>`;
      return `<div class="msg-row ${isMe ? 'me' : 'bot'}">
        ${botAv}
        <div class="msg-bubble-wrap">
          <div class="msg ${isMe ? 'me' : 'bot'}">${isMe ? esc(m.text) : renderMintoMd(m.text)}</div>
          <div class="msg-meta">${isMe ? 'You' : 'Minto'}${time ? ' · ' + esc(time) : ''}${copyBtn}</div>
        </div>
      </div>`;
    }).join('');
    const typing = showTyping ? `<div class="msg-row bot">
      <span class="minto-bot sz-xs state-thinking" style="margin-bottom:4px">${mintoSvg('thinking', false)}</span>
      <div class="msg-bubble-wrap"><div class="msg bot"><span class="typing-dots" aria-label="Minto is thinking"><i></i><i></i><i></i></span></div></div>
    </div>` : '';
    return msgs + typing;
  };
  const html = buildHtml();
  ['ai-log-rail', 'ai-log-main'].forEach(id => {
    const el = $(id);
    el.innerHTML = html;
    el.scrollTop = el.scrollHeight;
  });
  const cHtml = AI_PROMPTS.map(p => `<button type="button" class="ai-chip" data-ai-q="${esc(p)}">${esc(p)}</button>`).join('');
  $('ai-chips-rail').innerHTML = cHtml;
  $('ai-chips-main').innerHTML = cHtml;
}

function guessCategory(text) {
  const s = text.toLowerCase();
  if (/chai|tea|coffee|cafe|food|lunch|dinner|breakfast|snack|pizza|burger|biryani|zomato|swiggy|restaurant|maggi|momo|dosa/.test(s)) return 'Food';
  if (/milk|veg|fruit|grocery|groceries|dmart|blinkit|zepto|instamart|ration|bread|egg/.test(s)) return 'Groceries';
  if (/cab|auto|metro|uber|ola|rapido|bus|train|flight|petrol|diesel|fuel|parking|toll|travel/.test(s)) return 'Travel';
  if (/rent|deposit|pg|hostel|maintenance|flat/.test(s)) return 'Rent';
  if (/wifi|broadband|electricity|bill|recharge|phone|mobile|gas|water|internet/.test(s)) return 'Bills';
  if (/med|doctor|pharmacy|hospital|health|gym|test|tablet/.test(s)) return 'Health';
  if (/movie|netflix|spotify|concert|game|party|club|fun|outing|bowling/.test(s)) return 'Fun';
  if (/shirt|shoes|clothes|amazon|flipkart|myntra|shopping|watch|bag|gift|book|phone/.test(s)) return 'Shopping';
  return 'Other';
}

function safeEvalArithmetic(expr) {
  // Strictly allow digits, spaces, decimal, + - * / ( )
  const clean = expr.replace(/[^0-9+\-*/().\s]/g, '').trim();
  if (!clean || clean.length > 60 || !/[0-9]/.test(clean) || !/[+\-*/]/.test(clean)) return null;
  if (/(\*\*|\/\/)/.test(clean)) return null;
  try {
    // Recursive-descent style safe parser (no eval/Function!)
    const tokens = clean.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
    if (!tokens || tokens.join('') !== clean.replace(/\s+/g, '')) return null;
    let i = 0;
    const parseExpr = () => {
      let left = parseTerm();
      while (tokens[i] === '+' || tokens[i] === '-') {
        const op = tokens[i++]; const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };
    const parseTerm = () => {
      let left = parseFactor();
      while (tokens[i] === '*' || tokens[i] === '/') {
        const op = tokens[i++]; const right = parseFactor();
        if (op === '/' && right === 0) throw new Error('div0');
        left = op === '*' ? left * right : left / right;
      }
      return left;
    };
    const parseFactor = () => {
      if (tokens[i] === '(') { i++; const v = parseExpr(); if (tokens[i++] !== ')') throw new Error('paren'); return v; }
      if (tokens[i] === '-') { i++; return -parseFactor(); }
      const num = parseFloat(tokens[i++]);
      if (!Number.isFinite(num)) throw new Error('num');
      return num;
    };
    const res = parseExpr();
    return i === tokens.length && Number.isFinite(res) ? res : null;
  } catch { return null; }
}

function toneWrap(base, variants = {}) {
  return variants[prefs.vibe] || base;
}

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function getMonthSlices() {
  const now = new Date();
  const thisStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const weekStart = Date.now() - 7 * 864e5;
  const thisList = rows.filter(r => new Date(r.ts).getTime() >= thisStart);
  const prevList = rows.filter(r => { const t = new Date(r.ts).getTime(); return t >= prevStart && t < thisStart; });
  const weekList = rows.filter(r => new Date(r.ts).getTime() >= weekStart);
  const catTotals = list => {
    const m = {};
    list.forEach(r => m[r.cat] = (m[r.cat] || 0) + Number(r.share));
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  };
  return {
    now, thisList, prevList, weekList,
    thisShare: thisList.reduce((s, r) => s + Number(r.share), 0),
    thisPaid: thisList.reduce((s, r) => s + Number(r.paid), 0),
    prevShare: prevList.reduce((s, r) => s + Number(r.share), 0),
    weekShare: weekList.reduce((s, r) => s + Number(r.share), 0),
    thisCats: catTotals(thisList),
    prevCats: catTotals(prevList),
    allCats: catTotals(rows),
    maxB: getBudgetPaise()
  };
}

async function logExpenseViaMinto(desc, rupees) {
  if (!groups.length) {
    return { mood: 'alert', text: `I’d love to log **${desc}** for ${fmtNum(rupees)}, but you haven’t created a tracker yet. Head to **Trackers → + New tracker** first, and then tell me again!` };
  }
  if (!Number.isFinite(rupees) || rupees <= 0 || rupees > MAX_RUPEES) {
    return { mood: 'alert', text: `Hmm, that amount looks off. Give me a value between ₹1 and ₹1,00,00,000 and I’ll log it right away.` };
  }
  const cleanDesc = collapseSpaces(desc).slice(0, 80);
  if (!cleanDesc) return { mood: 'idle', text: `What should I label this ${fmtNum(rupees)} expense?` };
  const amtPaise = Math.round(rupees * 100);
  const tg = gid || String(groups[0].id);
  const d = await api('/groups/' + tg);
  const split = d.group.type === 'individual' ? [Number(me.id)] : d.members.map(m => m.id);
  const cat = guessCategory(cleanDesc);
  await api('/groups/' + tg + '/expenses', 'POST', {
    desc: cleanDesc, cat, amount: amtPaise, paidBy: Number(me.id), split, mode: 'equal', values: {}
  });
  if (String(tg) === gid) await loadGroup(); else await loadStats();
  mintoCtx.lastTopic = 'expense';
  mintoCtx.lastCat = cat;
  mintoCtx.pendingLog = null;
  const splitNote = d.group.type === 'individual' ? 'personal tracker' : `split equally among ${split.length}`;
  return {
    mood: 'happy',
    text: pick([
      `All set! I logged **${cleanDesc}** for **${fmt(amtPaise)}** under *${cat}* in **${d.group.name}** (${splitNote}).`,
      `Done — **${cleanDesc}** (**${fmt(amtPaise)}**) is saved in **${d.group.name}** under *${cat}* (${splitNote}). Need to log anything else?`
    ])
  };
}

async function tryNaturalExpenseLog(raw) {
  const logPatterns = [
    /^(?:log|add|record|note|spent|paid)\s+(?:rs\.?|₹)?\s*(\d+(?:\.\d{1,2})?)\s+(?:for|on|at)\s+(.+)$/i,
    /^(?:log|add|record|note|spent|paid|bought)\s+(.+?)\s+(?:for|of|at|—|-)?\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d{1,2})?)\s*(?:rs|rupees|inr)?$/i,
    /^i\s+(?:just\s+)?(?:spent|paid|bought)\s+(?:rs\.?|₹)?\s*(\d+(?:\.\d{1,2})?)\s+(?:for|on|at)\s+(.+)$/i,
    /^i\s+(?:just\s+)?(?:spent|paid|bought)\s+(.+?)\s+(?:for|at)?\s*(?:rs\.?|₹)\s*(\d+(?:\.\d{1,2})?)$/i,
    /^(.+?)\s+(?:rs\.?|₹)?\s*(\d+(?:\.\d{1,2})?)\s+(?:add|log)\s*(?:kar\s*do|krdo|please)?$/i
  ];
  for (let i = 0; i < logPatterns.length; i++) {
    const m = raw.match(logPatterns[i]);
    if (m) {
      const isAmtFirst = (i === 0 || i === 2);
      const amt = parseFloat(isAmtFirst ? m[1] : m[2]);
      const desc = (isAmtFirst ? m[2] : m[1]).replace(/\b(yesterday|today|just now|please|pls|bhai|yaar)\b/gi, '').trim();
      if (desc && Number.isFinite(amt) && amt > 0) return await logExpenseViaMinto(desc, amt);
    }
  }
  const missingAmtLog = raw.match(/^(?:log|add|record)\s+([a-zA-Z\s]{2,40})$/i);
  if (missingAmtLog && !/^(expense|tracker|child|friend|member)$/i.test(missingAmtLog[1].trim())) {
    mintoCtx.pendingLog = missingAmtLog[1].trim();
    return { mood: 'idle', text: `Got it — how much was **${mintoCtx.pendingLog}**? Just reply with the amount (e.g. \`180\`) and I’ll log it right away.` };
  }
  return null;
}

function buildReminderDraft(friend, style = 'polite') {
  const amt = fmt(friend.net);
  if (style === 'funny') {
    return `Here’s a lighthearted nudge you can send **${friend.name}**:\n\n> Hey ${friend.name}! Friendly reminder that RiSplit says you owe me ${amt}. No rush — just saving my wallet from dramatic sighs. Whenever you’re free, UPI works!`;
  }
  return `Here’s a polite message you can copy for **${friend.name}**:\n\n> Hey ${friend.name}, hope you're doing well! Just a quick reminder for our shared expenses — your pending share comes to ${amt}. Feel free to send it over UPI whenever convenient. Thanks!`;
}

async function localMintoReply(q) {
  const raw = q.trim();
  const t = raw.toLowerCase();
  const firstName = me ? me.name.trim().split(/\s+/)[0] : 'there';
  const s = getMonthSlices();

  // 0. If Minto previously asked for an amount on a pending expense
  if (mintoCtx.pendingLog) {
    if (/^(cancel|never\s?mind|no|nah|stop|leave it)$/i.test(t)) {
      mintoCtx.pendingLog = null;
      return { mood: 'idle', text: 'No worries, cancelled that! What else can I help with?' };
    }
    const amtOnly = t.match(/^(?:it(?:'s| was)|rs\.?|₹|\s)*(\d+(?:\.\d{1,2})?)\s*(?:rs|rupees|inr|only)?$/i);
    if (amtOnly) {
      return await logExpenseViaMinto(mintoCtx.pendingLog, parseFloat(amtOnly[1]));
    }
    mintoCtx.pendingLog = null; // user moved on to a different topic
  }

  // 1. Follow-up: reminder message drafting
  if (/(draft|write|send|copy).*(remind|message|nudge|text|whatsapp)|make it (funny|casual|polite|short)/i.test(t) && (mintoCtx.lastTopic === 'balances' || mintoCtx.lastFriend || cachedFriends.some(f => f.net > 0))) {
    const mentioned = cachedFriends.find(f => t.includes(f.name.toLowerCase()));
    const target = mentioned || mintoCtx.lastFriend || cachedFriends.filter(f => f.net > 0).sort((a, b) => b.net - a.net)[0];
    if (!target || target.net <= 0) {
      return { mood: 'idle', text: `Good news — nobody currently owes you anything, so there’s nothing to remind anyone about!` };
    }
    mintoCtx.lastFriend = target;
    mintoCtx.lastTopic = 'balances';
    const style = /funny|joke|casual|chill|roast/.test(t) ? 'funny' : 'polite';
    return { mood: 'happy', text: buildReminderDraft(target, style) };
  }

  // 2. Natural-language expense logging (English + Hinglish)
  const logged = await tryNaturalExpenseLog(raw);
  if (logged) return logged;

  // 3. Built-in Bill Splitter & Percentage/Arithmetic Calculator
  const splitM = t.match(/(?:split|divide)\s+(?:rs\.?|₹)?\s*(\d+(?:\.\d{1,2})?)\s+(?:between|among|by|in)\s+(\d+)(?:.*?(?:tip|tax|gst)\s*(?:of)?\s*(\d+(?:\.\d+)?)\s*%?)?/i);
  if (splitM) {
    const base = parseFloat(splitM[1]), people = parseInt(splitM[2], 10), tipPct = splitM[3] ? parseFloat(splitM[3]) : 0;
    if (people < 1 || people > 500 || base <= 0) return { mood: 'alert', text: 'Give me a positive amount and a valid group size (1–500 people).' };
    const total = base * (1 + tipPct / 100);
    const each = total / people;
    return {
      mood: 'happy',
      text: `Sure! Splitting **${fmt(Math.round(base * 100))}**${tipPct ? ` + ${tipPct}% (${fmt(Math.round((total - base) * 100))}) = **${fmt(Math.round(total * 100))}**` : ''} among **${people} people** comes to:\n\n• **${fmt(Math.round(each * 100))} per person**` + (tipPct ? '' : `\n\nWant to log this in a tracker? Just say \`log dinner ${Math.round(base)}\`.`)
    };
  }
  const pctM = t.match(/(\d+(?:\.\d+)?)\s*%\s*of\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)/i);
  if (pctM) {
    const p = parseFloat(pctM[1]), base = parseFloat(pctM[2]);
    return { mood: 'happy', text: `**${p}%** of **${fmt(Math.round(base * 100))}** is **${fmt(Math.round(base * p))}**.` };
  }
  if (/^(?:what(?:'s| is)|calculate|calc)?\s*[0-9+\-*/().\s]{3,50}[?]?$/i.test(t)) {
    const val = safeEvalArithmetic(t);
    if (val !== null) {
      return { mood: 'happy', text: `That comes to **${Number(val.toFixed(2)).toLocaleString('en-IN')}**.` };
    }
  }

  // 4. Warm conversational greetings, small talk & identity
  if (/^(hi+|hello+|hey+|hlo|yo|namaste|sup|good\s*(morning|afternoon|evening)|kya\s*haal)/i.test(t) && t.length < 40) {
    const h = new Date().getHours();
    const greet = h < 12 ? 'Good morning' : h < 17 ? 'Hey' : 'Good evening';
    return {
      mood: 'happy',
      text: pick([
        `${greet}, ${firstName}! Good to see you. How’s your day going — anything you’d like to check or log?`,
        `Hey ${firstName}! I’m right here. Want a quick glance at this month’s spending, or should we crunch some numbers?`,
        `${greet}! Everything looks tidy on my end. Tell me what you need — whether it’s splitting a bill or checking who owes you.`
      ])
    };
  }
  if (/how are you|how's it going|what's up|kaise ho|kaisa hai/i.test(t)) {
    return { mood: 'happy', text: `Running smooth and caffeinated on clean math, ${firstName}! Ready whenever you are — how are your expenses looking this week?` };
  }
  if (/who are you|what is your name|what are you|introduce yourself/i.test(t)) {
    return { mood: 'happy', text: `I’m **Minto**, your miniature robot sidekick inside RiSplit! I keep an eye on your trackers, balances, budgets, and family limits — and I can log expenses or answer quick math questions right in chat.` };
  }
  if (/what can you do|help me|features|commands/i.test(t)) {
    return {
      mood: 'idle',
      text: `You can talk to me pretty naturally! Here are a few things I’m great at:\n• **Balances:** "Who owes me?" or "Draft a reminder for..."\n• **Spending insights:** "How much did I spend on food?" or "Compare with last month"\n• **Quick logging:** "log chai 40" or "I spent 450 on dinner"\n• **Budget checks:** "Can I afford 2000 headphones?" or "Budget check"\n• **Instant math:** "Split 1450 by 4 with 10% tip"\n• **Family hub:** "How are my family limits looking?"`
    };
  }
  if (/^(thanks?|thank you|thx|ty|shukriya|awesome|nice|great|cool|perfect|got it|ok|okay|sounds good)[!. ]*$/i.test(t)) {
    return {
      mood: 'happy',
      text: pick([
        `Anytime, ${firstName}! Let me know whenever you need me.`,
        `Happy to help! Just ping me if anything else comes up.`,
        `Glad that helped! Have a great one.`
      ])
    };
  }
  if (/^(bye|goodbye|see you|good\s*night|gn|ttyl)[!. ]*$/i.test(t)) {
    return { mood: 'happy', text: `Catch you later, ${firstName}! Your numbers will be right here whenever you’re back.` };
  }
  if (/joke|funny|laugh|bored/i.test(t)) {
    return {
      mood: 'happy',
      text: pick([
        `My wallet is like an onion — opening it makes me cry. At least RiSplit tells us *which* layer did the damage!`,
        `I asked my budget for some space… now I have zero savings and too much freedom.`,
        `Why did the coffee file a police report? It got mugged — twice a day if you’re buying café lattes.`
      ])
    };
  }
  if (/broke|stress|worried|anxiety|scared|too much spent|overspent|sad/i.test(t)) {
    return {
      mood: 'idle',
      text: `Hey, take a breath — tracking it is already the hardest part, and you’re doing that right now. ${s.thisCats[0] ? `If you want one easy win, your top category this month is **${s.thisCats[0][0]}** (${fmt(s.thisCats[0][1])}). Even trimming that by 15% frees up about **${fmt(Math.round(s.thisCats[0][1] * 0.15))}**.` : `Start small: log your essentials for a week and you’ll immediately see where money slips away.`}\n\nWant me to suggest a simple 7-day reset plan?`
    };
  }

  // 5. Affordability / Purchase Decision ("can I afford 2500 shoes?", "should I buy...")
  const affordM = t.match(/(?:can i afford|should i buy|is it okay to buy|worth buying).{0,30}?(?:rs\.?|₹)?\s*(\d+(?:\.\d{1,2})?)/i);
  if (affordM) {
    const pricePaise = Math.round(parseFloat(affordM[1]) * 100);
    if (!s.maxB) {
      return {
        mood: 'idle',
        text: `Good question! You’ve spent **${fmt(s.thisShare)}** this month so far, and that purchase would add **${fmt(pricePaise)}** (bringing you to **${fmt(s.thisShare + pricePaise)}**).\n\nSince you haven’t set a monthly budget in **Settings** yet, try the **48-hour rule**: if you still genuinely want it in two days and your bills + savings are covered, go for it!`
      };
    }
    const left = s.maxB - s.thisShare;
    if (pricePaise <= left * 0.5) {
      return { mood: 'happy', text: `Comfortably yes, budgeting-wise! You have **${fmt(left)}** left in this month’s budget, so **${fmt(pricePaise)}** still leaves **${fmt(left - pricePaise)}** cushioned for the rest of the month.` };
    }
    if (pricePaise <= left) {
      return { mood: 'alert', text: `Technically it fits — you have **${fmt(left)}** left, and after **${fmt(pricePaise)}** you’d have **${fmt(left - pricePaise)}** remaining. Just make sure no big bills (like rent or utilities) are still due this month!` };
    }
    return { mood: 'alert', text: `I’d probably hold off for now. That’s **${fmt(pricePaise)}**, which would push you **${fmt(pricePaise - Math.max(0, left))}** over your monthly budget. Waiting until next month’s reset keeps things stress-free.` };
  }

  // 6. Balances & Debts ("who owes me", "mera kitna baaki")
  if (/owe|debt|settle|balance|baaki|udhaar|pending|who pays/i.test(t)) {
    mintoCtx.lastTopic = 'balances';
    const oweMe = cachedFriends.filter(f => f.net > 0).sort((a, b) => b.net - a.net);
    const iOwe = cachedFriends.filter(f => f.net < 0).sort((a, b) => a.net - b.net);
    if (!oweMe.length && !iOwe.length) {
      return { mood: 'happy', text: `You’re completely square! Nobody owes you anything, and you owe **₹0** across all your trackers.` };
    }
    mintoCtx.lastFriend = oweMe[0] || iOwe[0];
    let msg = '';
    if (oweMe.length) msg += `**People who owe you:**\n${oweMe.map(f => `• ${f.name}: **+${fmt(f.net)}**`).join('\n')}\n\n`;
    if (iOwe.length) msg += `**You owe:**\n${iOwe.map(f => `• ${f.name}: **${fmt(-f.net)}**`).join('\n')}\n\n`;
    msg += oweMe.length
      ? `Want me to draft a polite or funny reminder message for **${oweMe[0].name}**?`
      : `You can mark payments done anytime under **Trackers → Settle up**.`;
    return { mood: oweMe.length ? 'happy' : 'idle', text: msg };
  }

  // 7. Specific Category Queries (supports follow-ups like "and last month?")
  const catNames = Object.keys(CAT_META);
  const foundCat = catNames.find(c => t.includes(c.toLowerCase()));
  const askPrev = /last month|previous month|pichle mahine|compared|vs last|compare/.test(t);
  if (foundCat || (askPrev && mintoCtx.lastCat)) {
    const targetCat = foundCat || mintoCtx.lastCat;
    mintoCtx.lastCat = targetCat;
    mintoCtx.lastTopic = 'category';
    const thisV = (s.thisCats.find(x => x[0] === targetCat) || [0, 0])[1];
    const prevV = (s.prevCats.find(x => x[0] === targetCat) || [0, 0])[1];
    if (askPrev) {
      const diff = thisV - prevV;
      return {
        mood: diff > 0 ? 'alert' : 'happy',
        text: `For **${targetCat}**:\n• This month: **${fmt(thisV)}**\n• Last month: **${fmt(prevV)}**\n\n${prevV === 0 ? `No ${targetCat.toLowerCase()} expenses were logged last month to compare.` : diff === 0 ? `You’re right at the same level as last month.` : diff > 0 ? `That’s **${fmt(diff)} more** than last month so far.` : `Nice — you’re **${fmt(-diff)} lower** than last month!`}`
      };
    }
    const pct = s.thisShare ? Math.round(thisV / s.thisShare * 100) : 0;
    return {
      mood: 'idle',
      text: thisV
        ? `You’ve spent **${fmt(thisV)}** on **${targetCat}** this month — that’s **${pct}%** of your total monthly share${prevV ? ` (last month was ${fmt(prevV)})` : ''}.`
        : `You haven’t logged any **${targetCat}** expenses this month yet${prevV ? ` (last month you spent ${fmt(prevV)})` : ''}.`
    };
  }

  // 8. Compare month vs last month / 7-day / biggest / recent
  if (askPrev) {
    mintoCtx.lastTopic = 'summary';
    const diff = s.thisShare - s.prevShare;
    return {
      mood: diff > 0 ? 'alert' : 'happy',
      text: `**This month vs Last month:**\n• This month: **${fmt(s.thisShare)}** (${s.thisList.length} items)\n• Last month: **${fmt(s.prevShare)}** (${s.prevList.length} items)\n\n${s.prevShare === 0 ? 'Once you have a full month of history, I can show exact percentage shifts.' : diff > 0 ? `You’re up **${fmt(diff)}** compared to last month.` : `You’re down **${fmt(-diff)}** — solid control!`}`
    };
  }
  if (/biggest|largest|highest|most expensive/.test(t)) {
    const pool = s.thisList.length ? s.thisList : rows;
    if (!pool.length) return { mood: 'idle', text: `You don’t have any expenses logged yet! Once you add a few, I’ll spot your biggest ones.` };
    const big = pool.reduce((a, b) => Number(b.share) > Number(a.share) ? b : a);
    return { mood: 'idle', text: `Your biggest expense ${s.thisList.length ? 'this month' : 'so far'} is **${big.descr}** at **${fmt(Number(big.share))}** (${big.cat}, ${dstr(big.ts)}).` };
  }
  if (/recent|latest|last few|history/.test(t)) {
    const rec = [...rows].sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 5);
    if (!rec.length) return { mood: 'idle', text: `No expenses recorded yet — try saying \`log snacks 80\` to add your first one!` };
    return { mood: 'idle', text: `Here are your latest expenses:\n${rec.map(r => `• **${r.descr}** — ${fmt(Number(r.share))} (*${r.cat}*, ${dstr(r.ts)})`).join('\n')}` };
  }
  if (/week|7 day|seven day/.test(t)) {
    return { mood: 'idle', text: `Over the last **7 days**, your share is **${fmt(s.weekShare)}** across **${s.weekList.length}** expense${s.weekList.length === 1 ? '' : 's'} (~${fmt(Math.round(s.weekShare / 7))}/day).` };
  }

  // 9. Budget check
  if (/budget|pace|limit|left|over|remaining/.test(t) && !/child|kid|family/.test(t)) {
    mintoCtx.lastTopic = 'budget';
    if (!s.maxB) {
      return { mood: 'idle', text: `You haven’t set a monthly budget yet. So far this month you’ve spent **${fmt(s.thisShare)}**. Head to **Settings → Monthly Budget** to set a target and I’ll track your daily pace!` };
    }
    const daysInM = new Date(s.now.getFullYear(), s.now.getMonth() + 1, 0).getDate();
    const day = Math.max(1, s.now.getDate());
    const pace = Math.round(s.thisShare / day * daysInM);
    const pct = Math.round(s.thisShare / s.maxB * 100);
    return {
      mood: pace > s.maxB ? 'alert' : 'happy',
      text: `Here’s your budget snapshot:\n• Budget: **${fmt(s.maxB)}**\n• Used: **${fmt(s.thisShare)}** (${pct}%)\n• Remaining: **${s.thisShare > s.maxB ? '−' + fmt(s.thisShare - s.maxB) : fmt(s.maxB - s.thisShare)}**\n• Projected month-end: **${fmt(pace)}**\n\n${pace > s.maxB ? `At this pace you could overshoot by **${fmt(pace - s.maxB)}**. Trimming small daily spends helps fastest.` : `You’re tracking comfortably **${fmt(s.maxB - pace)}** under budget. Nice rhythm!`}`
    };
  }

  // 10. Roast / vibe review
  if (/roast|judge|rate my spend|vibe check/.test(t)) {
    const big = s.thisList.length ? s.thisList.reduce((a, b) => Number(b.share) > Number(a.share) ? b : a) : null;
    if (!s.thisList.length) return { mood: 'happy', text: `Honestly? I can’t even roast you yet — ₹0 spent this month is suspiciously disciplined.` };
    return {
      mood: 'happy',
      text: `Alright ${firstName}, gentle roast incoming:\n• Monthly damage: **${fmt(s.thisShare)}** across ${s.thisList.length} buys\n• Biggest plot twist: **${big.descr}** for **${fmt(Number(big.share))}**\n• Top obsession: **${s.thisCats[0][0]}** (${fmt(s.thisCats[0][1])})\n\nStill fixable though — want a practical tip to save 15% next month?`
    };
  }

  // 11. Savings & financial wisdom
  if (/save|saving|tip|cut|50\/30\/20|sip|invest|emergency|advice|reset plan/.test(t)) {
    if (/50\/30\/20/.test(t)) {
      return { mood: 'idle', text: `The **50/30/20 rule** is super easy to start:\n• **50% Needs:** Rent, groceries, bills, travel to work/college\n• **30% Wants:** Dining out, shopping, entertainment\n• **20% Savings:** Emergency fund, FD, or index SIPs\n\nWant to apply it? Tell me your monthly income and I’ll calculate your exact buckets!` };
    }
    if (/emergency/.test(t)) {
      return { mood: 'idle', text: `A solid **emergency fund** usually covers **3–6 months** of essential expenses (rent, groceries, bills, transport). Keep it somewhere liquid and boring — like a high-interest savings account or liquid fund — so it’s there instantly when life surprises you.` };
    }
    if (/sip|invest/.test(t)) {
      return { mood: 'idle', text: `For long-term goals (5+ years), consistent monthly **SIPs** in broad low-cost index funds beat trying to time the market. Just make sure you have your emergency fund first and clear any high-interest debt before investing.` };
    }
    const c = s.thisCats[0];
    return {
      mood: 'happy',
      text: `Here’s a simple plan tailored to your data:\n• ${c ? `Cut **${c[0]}** by 15% — that alone saves roughly **${fmt(Math.round(c[1] * 0.15))}/month**.` : 'Log a week of spending first so I can spot your biggest lever.'}\n• Set a 24–48 hour pause before non-essential purchases above ₹500.\n• Settle group balances weekly so your bank balance matches what’s *actually* yours.\n• Automate savings right on payday instead of waiting for leftovers.`
    };
  }

  // 12. Family & Kids
  if (/kid|child|parent|family|allowance|approv/.test(t)) {
    if (!family.children.length) {
      return { mood: 'idle', text: `Your **Family & Kids** hub is completely clean — you haven’t added any child profiles yet. Open the **Family & Kids** tab whenever you want to set monthly allowances, daily caps, or category blocks.` };
    }
    const ap = family.approvals.length;
    return {
      mood: ap ? 'alert' : 'happy',
      text: `Here’s your **Family** status (${family.children.length} profile${family.children.length === 1 ? '' : 's'}):\n${family.children.map(c => `• ${c.emoji} **${c.name}**: ₹${c.spentMonth.toLocaleString('en-IN')} / ₹${c.allowance.toLocaleString('en-IN')} (${Math.round(c.spentMonth / Math.max(1, c.allowance) * 100)}%)`).join('\n')}\n\nPending approvals: **${ap}**${ap ? ' — open **Family & Kids** to review them.' : ' (all clear!)'}`
    };
  }

  // 13. General spending summary
  if (/spend|spent|summary|total|month|break|where|cat|overview|report/.test(t)) {
    mintoCtx.lastTopic = 'summary';
    if (!s.thisList.length) {
      return { mood: 'idle', text: `You haven’t logged any expenses this month yet! Say something like \`log lunch 220\` and I’ll start building your breakdown.` };
    }
    return {
      mood: 'idle',
      text: `Here’s your **this month** breakdown:\n• Your share: **${fmt(s.thisShare)}** (${s.thisList.length} expenses)\n• Total you paid: **${fmt(s.thisPaid)}**\n• Top categories:\n${s.thisCats.slice(0, 4).map(([k, v]) => `  • **${k}:** ${fmt(v)} (${Math.round(v / Math.max(1, s.thisShare) * 100)}%)`).join('\n')}\n\nWant to compare this with last month or look at one category closely?`
    };
  }

  // 14. Follow-up awareness ("more", "why", "explain")
  if (/^(more|tell me more|continue|explain|why\??|details)$/i.test(t)) {
    if (mintoCtx.lastTopic === 'balances') return { mood: 'idle', text: `Whenever you settle in **Trackers → Settle up**, RiSplit automatically minimizes the number of transfers so fewer payments are needed overall. You can also tap **Pay UPI** directly if someone has saved their UPI ID.` };
    if (mintoCtx.lastTopic === 'summary' && s.thisCats[0]) return { mood: 'idle', text: `Your biggest driver is **${s.thisCats[0][0]}** (${fmt(s.thisCats[0][1])}). Keeping an eye on just the top 1–2 categories usually creates 80% of the savings without feeling restrictive.` };
  }

  // 15. Graceful natural fallback (conversational, NOT a robotic menu dump!)
  return {
    mood: 'idle',
    text: toneWrap(
      `I hear you! I’m working offline right now (no Gemini key connected), so I’m best with your RiSplit data, expense logging, quick math, and everyday money questions. Right now you’re at **${fmt(s.thisShare)}** this month across **${s.thisList.length}** items — want to dig into your categories, check who owes you, or log something new?`,
      {
        genz: `Gotcha! I’m in offline mode rn (no Gemini key added), so I’m sharpest with your live numbers, bill splits, quick logs, and money advice. You’re at **${fmt(s.thisShare)}** this month — wanna check who owes you or log a spend?`,
        finance: `Understood. Without an external Gemini key I focus on your live ledger, variance checks, splits, and planning math. MTD share stands at **${fmt(s.thisShare)}**. Would you like a category breakdown or budget check?`
      }
    )
  };
}

async function askAi(q) {
  const text = String(q || '').trim().slice(0, 500);
  if (!text || mintoBusy) return;
  mintoBusy = true;
  aiHistory.push({ role: 'me', text, ts: new Date().toISOString() });
  renderMintoMascots('thinking');
  renderAi(true);

  let replyObj = { mood: 'idle', text: '' };
  try {
    // Handle direct expense logging locally even when a Gemini key is configured
    const directLog = mintoCtx.pendingLog ? null : await tryNaturalExpenseLog(text);
    if (directLog) {
      replyObj = directLog;
    } else if (prefs.aiKey && prefs.aiKey.startsWith('AIza')) {
      const s = getMonthSlices();
      const sysCtx = `You are Minto, a warm, natural, sharp, ChatGPT-like personal finance and expense-splitting assistant inside RiSplit (an Indian Rupee ₹ app). Be concise, conversational, and genuinely helpful — never robotic. Use short paragraphs or crisp bullets.
Tone preference: ${prefs.vibe}.
User: ${me ? me.name : 'User'}.
Live snapshot: MTD share ${fmt(s.thisShare)} (${s.thisList.length} expenses), paid ${fmt(s.thisPaid)}, last month ${fmt(s.prevShare)}, budget ${s.maxB ? fmt(s.maxB) : 'not set'}.
Top categories this month: ${s.thisCats.slice(0, 5).map(([k, v]) => `${k} ${fmt(v)}`).join(', ') || 'none yet'}.
Friends net balances: ${cachedFriends.map(f => `${f.name}: ${f.net >= 0 ? 'owes user ' + fmt(f.net) : 'user owes ' + fmt(-f.net)}`).join('; ') || 'none'}.
Family profiles (${family.children.length}): ${family.children.map(c => `${c.name} ₹${c.spentMonth}/₹${c.allowance}`).join(', ') || 'none set up'}. Pending approvals: ${family.approvals.length}.`;

      const turns = aiHistory.slice(-12).map(m => ({
        role: m.role === 'me' ? 'user' : 'model',
        parts: [{ text: m.text }]
      }));
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(prefs.aiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: sysCtx }] },
          contents: turns
        })
      });
      const d = r.ok ? await r.json() : null;
      const gText = d?.candidates?.[0]?.content?.parts?.[0]?.text;
      replyObj = gText ? { mood: 'happy', text: gText.trim() } : await localMintoReply(text);
    } else {
      await new Promise(res => setTimeout(res, 320 + Math.floor(Math.random() * 180)));
      replyObj = await localMintoReply(text);
    }
  } catch {
    replyObj = await localMintoReply(text);
  } finally {
    aiHistory.push({ role: 'bot', text: replyObj.text, mood: replyObj.mood || 'idle', ts: new Date().toISOString() });
    saveAi();
    mintoBusy = false;
    renderMintoMascots(replyObj.mood || 'idle');
    renderAi(false);
    if (replyObj.mood === 'happy') setTimeout(() => { if (!mintoBusy) renderMintoMascots('idle'); }, 2200);
  }
}

/* ---------- Family / Parental Controls ---------- */
function renderFamily() {
  syncChildPeriods();
  const isChild = family.role === 'child';
  const showModeSwitch = family.children.length > 0 || isChild;
  $('sb-mode-switch').hidden = !showModeSwitch;
  $('sb-role-lbl').textContent = isChild ? 'Child View' : 'Parent Mode';
  $('btn-role-fam').textContent = isChild ? 'Mode: Child' : 'Mode: Parent';
  $('btn-role-fam').hidden = !showModeSwitch;
  $('child-mode-banner').hidden = !isChild;
  $('btn-add-child').hidden = isChild;
  $('btn-change-pin').hidden = isChild || !family.children.length && !family.pinHash;
  $('btn-change-pin').textContent = family.pinHash ? 'Change PIN' : 'Set Parent PIN';

  const apCount = family.approvals.length;
  $('approval-count').textContent = apCount;
  $('sb-fcount').textContent = apCount;
  $('sb-fcount').hidden = !apCount;

  if (!family.children.length) {
    $('child-cards').innerHTML = `<div class="card empty-state">
      <span class="empty-ico">🛡️</span>
      <strong>No family profiles yet</strong>
      <p>Add a child profile whenever you want to track allowances, set daily caps, or block spending categories.</p>
      ${!isChild ? '<button type="button" class="btn-primary btn-sm" id="btn-add-child-empty">+ Add child profile</button>' : ''}
    </div>`;
    $('family-panels').hidden = true;
    return;
  }

  $('family-panels').hidden = false;
  $('child-cards').innerHTML = `<div class="child-cards">${family.children.map(c => {
    const allow = Math.max(1, Number(c.allowance) || 1);
    const pct = Math.min(100, Math.round((Number(c.spentMonth) || 0) / allow * 100));
    const over = c.spentMonth > c.allowance || c.spentToday > c.dailyLimit;
    return `<div class="child-card${over ? ' alert' : ''}">
      <div class="child-head">
        <div class="child-id"><span style="font-size:1.55rem;flex:none">${esc(c.emoji)}</span><div><strong>${esc(c.name)}</strong><div class="card-sub">Age ${esc(c.age)} · Daily cap ₹${Number(c.dailyLimit).toLocaleString('en-IN')}</div></div></div>
        <span class="badge ${over ? 'neg' : pct >= 80 ? 'warn' : 'pos'}">${over ? 'Limit hit' : pct + '%'}</span>
      </div>
      <div>
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:0.8rem;margin-bottom:4px;flex-wrap:wrap"><span>Spent <b>₹${Number(c.spentMonth).toLocaleString('en-IN')}</b> / ₹${Number(c.allowance).toLocaleString('en-IN')}</span><span class="muted">Today: ₹${Number(c.spentToday).toLocaleString('en-IN')}</span></div>
        <div class="meter"><i class="${over ? 'over' : pct >= 80 ? 'warn' : ''}" style="width:${pct}%"></i></div>
      </div>
      <div>
        <small class="muted" style="display:block;font-weight:600;margin-bottom:5px">Category access (tap to toggle):</small>
        <div class="cat-toggles">${['Food', 'Groceries', 'Travel', 'Shopping', 'Fun', 'Bills'].map(cat => {
          const blk = (c.blocked || []).includes(cat);
          return `<button type="button" class="cat-tog${blk ? ' blocked' : ''}" data-tog-cat="${esc(c.id)}:${cat}">${blk ? '✕ ' : '✓ '}${cat}</button>`;
        }).join('')}</div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:9px">
        <div style="display:flex;gap:5px;flex-wrap:wrap">
          <button type="button" class="btn-soft btn-xs" data-bonus="${esc(c.id)}">+₹200</button>
          <button type="button" class="btn-ghost btn-xs" data-share-child="${esc(c.id)}">Copy report</button>
        </div>
        ${!isChild ? `<button type="button" class="hist-act del" data-del-child="${esc(c.id)}">Remove</button>` : ''}
      </div>
    </div>`;
  }).join('')}</div>`;

  $('approval-list').innerHTML = apCount ? family.approvals.map(a => {
    const ch = family.children.find(x => x.id === a.childId);
    return `<div class="approval-item"><div><strong>${ch ? esc(ch.emoji) + ' ' + esc(ch.name) : 'Child'}: ${esc(a.desc)} (₹${Number(a.amt).toLocaleString('en-IN')})</strong><div class="card-sub">${esc(a.cat)} · ${esc(a.reason)}</div></div>
      <div style="display:flex;gap:5px;flex:none">${!isChild ? `<button type="button" class="btn-primary btn-xs" data-ap-yes="${esc(a.id)}">Approve</button><button type="button" class="btn-danger btn-xs" data-ap-no="${esc(a.id)}">Decline</button>` : '<span class="badge warn">Waiting</span>'}</div></div>`;
  }).join('') : '<div class="empty-state compact"><strong>All clear</strong><p>No blocked or over-limit requests right now.</p></div>';

  $('ce-child').innerHTML = family.children.map(c => `<option value="${esc(c.id)}">${esc(c.emoji)} ${esc(c.name)}</option>`).join('');
  const latest = family.children.flatMap(c => (c.history || []).map(h => ({ ...h, cname: c.name, emoji: c.emoji }))).sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 5);
  $('child-recent').innerHTML = latest.length
    ? `<small class="muted" style="font-weight:700;display:block;margin-bottom:4px">Recent transactions</small>` + latest.map(h => `<div class="hist-item" style="padding:6px 0"><div class="hist-left"><span style="flex:none">${esc(h.emoji)}</span><div class="hist-text"><div class="hist-title" style="font-size:0.81rem">${esc(h.desc)}</div><div class="hist-sub">${esc(h.cname)} · ${esc(h.cat)}</div></div></div><div class="hist-amt" style="font-size:0.82rem">₹${Number(h.amt).toLocaleString('en-IN')}</div></div>`).join('')
    : '';
}

/* ---------- Views & Trackers ---------- */
function show(app) {
  $('auth-view').hidden = app;
  $('app-view').hidden = !app;
  $('sidebar').classList.toggle('active', app);
  $('app-shell').classList.toggle('app-active', app);
  $('bnav').hidden = !app;
  $('top-add-btn').hidden = !app;
  $('vibe-sel').hidden = !app;
  $('notif-wrap').hidden = !app;
  $('fab-ai').hidden = !app || curView === 'ai';
  if (!app) { openAiDock(false); openNotif(false); renderMintoMascots(); updateAllCounters(); return; }
  renderMintoMascots();
  const h = new Date().getHours(), first = me.name.trim().split(/\s+/)[0];
  $('who').textContent = me.name;
  $('sb-sub').textContent = me.upi || me.email || 'Account';
  $('h-me').textContent = `Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}, ${first}`;
  $('h-tagline').textContent = prefs.tagline || 'Your workspace for shared expenses, settlements, and Minto AI.';
  $('s-name').value = me.name;
  $('s-upi').value = me.upi || '';
  $('s-tagline').value = prefs.tagline || '';
  $('s-ai-key').value = prefs.aiKey || '';
  $('btn-clear-ai-key').hidden = !prefs.aiKey;
  $('s-budget').value = store.get(uKey('budget')) || '';
  renderPresetManager(); renderReminders(); renderCatBudgets(); applyAppearance(); renderAi(); renderFamily(); renderNotifications(); updateAllCounters(); showView(curView);
}
function showView(v) {
  curView = v;
  for (const x of ['dash', 'manage', 'friends', 'activity', 'ai', 'family', 'settings']) $(x).hidden = x !== v;
  document.querySelectorAll('#sidebar .side-btn[data-view], #bnav button[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  document.querySelectorAll('#sb-trackers .side-btn[data-gid]').forEach(b => b.classList.toggle('on', v === 'manage' && b.dataset.gid === gid));
  if (me) $('fab-ai').hidden = v === 'ai';
  if (v === 'ai') { openAiDock(false); renderAi(); }
  if (v === 'family') renderFamily();
  if (v === 'settings') { renderReminders(); renderCatBudgets(); }
  if (v === 'dash' && me) renderMine();
}
function renderPresetManager() {
  $('s-preset-list').innerHTML = prefs.presets.map((p, i) => `<span class="preset-chip"><span class="pc-label">${esc(p.desc)}</span><small class="muted">₹${Number(p.amt).toLocaleString('en-IN')}</small><button type="button" class="hist-act del" data-del-preset="${i}" aria-label="Remove preset">✕</button></span>`).join('') || '<span class="card-sub">No presets yet — add frequent purchases for one-tap logging.</span>';
}

/* ---------- Recurring Bill Reminders, Category Budgets & Notifications ---------- */
function dueInDays(day) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dClamped = Math.max(1, Math.min(31, Number(day) || 1));
  const daysThis = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  let target = new Date(now.getFullYear(), now.getMonth(), Math.min(dClamped, daysThis));
  if (target < today) {
    const daysNext = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
    target = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(dClamped, daysNext));
  }
  return Math.round((target - today) / 864e5);
}
function renderReminders() {
  const host = $('s-rem-list');
  if (!host) return;
  if (!prefs.reminders.length) {
    host.innerHTML = '<p class="card-sub">No recurring bills yet. Add monthly rent, Wi-Fi, or subscriptions for due-date countdowns & alerts.</p>';
    return;
  }
  const sorted = prefs.reminders.map((r, i) => ({ ...r, idx: i, inDays: dueInDays(r.day) })).sort((a, b) => a.inDays - b.inDays);
  host.innerHTML = sorted.map(r => {
    const dueTxt = r.inDays === 0 ? 'Due today' : r.inDays === 1 ? 'Tomorrow' : `In ${r.inDays}d`;
    const cls = r.inDays <= 2 ? 'neg' : r.inDays <= 5 ? 'warn' : '';
    return `<div class="rem-item">
      <div><strong>${esc(r.desc)}</strong><small>Day ${Number(r.day)} · ${esc(r.cat || 'Bills')} · ₹${Number(r.amt).toLocaleString('en-IN')}</small></div>
      <div class="btn-row">
        <span class="badge ${cls}">${dueTxt}</span>
        <button type="button" class="btn-primary btn-xs" data-log-rem="${r.idx}">Log</button>
        <button type="button" class="hist-act del" data-del-rem="${r.idx}" title="Remove reminder" aria-label="Remove reminder">✕</button>
      </div>
    </div>`;
  }).join('');
}
function renderCatBudgets() {
  const host = $('s-cat-budgets');
  if (!host) return;
  host.innerHTML = Object.entries(CAT_META).map(([cat, m]) => {
    const v = Number(prefs.catBudgets[cat] || 0);
    return `<label class="cat-b-row"><span>${m.e} ${esc(cat)}</span><input type="number" min="0" max="10000000" step="100" placeholder="No cap" data-cat-budget="${esc(cat)}" value="${v > 0 ? v : ''}" aria-label="${esc(cat)} monthly budget"></label>`;
  }).join('');
}
function renderNotifications() {
  const listEl = $('notif-list'), dot = $('notif-dot');
  if (!listEl || !dot) return;
  const items = [];
  let urgent = false;

  // 1. Recurring bills due within 5 days
  prefs.reminders.forEach((r, i) => {
    const d = dueInDays(r.day);
    if (d <= 5) {
      if (d <= 2) urgent = true;
      items.push({
        title: `${r.desc} (${fmtNum(r.amt)})`,
        sub: d === 0 ? 'Due today — tap Log to record' : d === 1 ? 'Due tomorrow' : `Due in ${d} days (Day ${r.day})`,
        act: `<button type="button" class="btn-primary btn-xs" data-log-rem="${i}">Log</button>`
      });
    }
  });

  // 2. Monthly overall budget & per-category budgets
  const s = getMonthSlices();
  if (s.maxB && s.thisShare >= s.maxB * 0.8) {
    const pct = Math.round(s.thisShare / s.maxB * 100);
    if (pct >= 90) urgent = true;
    items.push({
      title: pct >= 100 ? `Monthly budget exceeded (${pct}%)` : `Monthly budget at ${pct}%`,
      sub: `${fmt(s.thisShare)} spent of ${fmt(s.maxB)} target`,
      act: `<button type="button" class="btn-ghost btn-xs" data-view="settings">Adjust</button>`
    });
  }
  Object.entries(prefs.catBudgets || {}).forEach(([cat, capRupees]) => {
    const capP = Math.round(Number(capRupees) * 100);
    if (capP <= 0) return;
    const spentP = (s.thisCats.find(x => x[0] === cat) || [0, 0])[1];
    if (spentP >= capP * 0.85) {
      const pct = Math.round(spentP / capP * 100);
      if (pct >= 100) urgent = true;
      items.push({
        title: `${cat} cap ${pct >= 100 ? 'exceeded' : 'near limit'} (${pct}%)`,
        sub: `${fmt(spentP)} / ${fmt(capP)} this month`,
        act: `<button type="button" class="btn-ghost btn-xs" data-view="dash">View</button>`
      });
    }
  });

  // 3. Pending family approvals
  if (family.approvals.length) {
    urgent = true;
    items.push({
      title: `${family.approvals.length} pending family request${family.approvals.length > 1 ? 's' : ''}`,
      sub: 'Waiting for parent approval',
      act: `<button type="button" class="btn-soft btn-xs" data-view="family">Review</button>`
    });
  }

  // 4. Receivables reminder
  const topOwed = cachedFriends.filter(f => f.net > 0).sort((a, b) => b.net - a.net)[0];
  if (topOwed) {
    items.push({
      title: `${topOwed.name} owes you ${fmt(topOwed.net)}`,
      sub: 'Send a one-tap reminder from Friends',
      act: `<button type="button" class="btn-ghost btn-xs" data-view="friends">Nudge</button>`
    });
  }

  dot.hidden = !urgent;
  listEl.innerHTML = items.length
    ? items.map(it => `<div class="notif-item"><div class="min-w-0"><strong>${esc(it.title)}</strong><small>${esc(it.sub)}</small></div><div style="flex:none">${it.act}</div></div>`).join('')
    : '<div class="empty-state compact"><strong>All caught up</strong><p>Budget alerts, recurring bills, and receivables appear here.</p></div>';
}

/* ---------- Command Palette (Ctrl+K / Cmd+K) ---------- */
let cmdFiltered = [], cmdIdx = 0;
function buildCommands() {
  const isMono = prefs.preset === 'mono';
  const isDark = document.documentElement.dataset.theme === 'dark';
  const cmds = [
    { label: 'Add expense', sub: 'Log a new bill or split', kbd: 'N', run: () => openExpenseModal(null) },
    { label: 'Ask Minto AI', sub: 'Slide open AI assistant dock', kbd: 'M', run: () => openAiDock(true) },
    { label: 'New tracker', sub: 'Create a Team or Solo tracker', run: () => openModal('tracker-modal') },
    { label: isMono ? 'Switch back to Indigo Frost' : 'Switch to Monochrome palette', sub: 'Crisp high-contrast ink palette', run: () => {
      const target = PRESETS.find(p => p.id === (isMono ? 'aurora' : 'mono'));
      if (target) { prefs.preset = target.id; prefs.color = target.a1; prefs.color2 = target.a2; prefs.color3 = target.a3; savePrefs(); applyAppearance(true); toast(`${target.label} palette active`); }
    } },
    { label: `Switch to ${isDark ? 'Light' : 'Dark'} mode`, sub: 'Toggle appearance', run: () => { const nxt = isDark ? 'light' : 'dark'; store.set('risplit.theme', nxt); setTheme(nxt); } },
    { label: 'Open Color Palette Studio', sub: '12 palettes & custom swatches', run: () => openDrawer(true) },
    { label: 'Add recurring bill reminder', sub: 'Rent, Wi-Fi, subscriptions', run: () => openModal('rem-modal') },
    { label: 'Print / Save PDF report', sub: 'Executive print-ready summary', run: () => window.print() },
    { label: 'Export CSV', sub: 'Download expenses spreadsheet', run: () => { downloadCsv('risplit.csv', ['Date', 'Tracker', 'Description', 'Category', 'Your Share', 'You Paid'], rows.map(r => [dstr(r.ts), r.grp, r.descr, r.cat, r.share / 100, r.paid / 100])); toast('CSV exported'); } },
    { label: 'Go to Dashboard', sub: 'Overview & analytics', run: () => showView('dash') },
    { label: 'Go to Trackers', sub: 'Group settlements & history', run: () => showView('manage') },
    { label: 'Go to Friends', sub: 'Combined balances & nudges', run: () => showView('friends') },
    { label: 'Go to Activity', sub: 'Unified timeline', run: () => showView('activity') },
    { label: 'Go to Minto AI (Full screen)', sub: 'Expanded AI workspace', run: () => showView('ai') },
    { label: 'Go to Family & Kids', sub: 'Allowances & parental PIN', run: () => showView('family') },
    { label: 'Go to Settings & Studio', sub: 'Budgets, palettes & bills', run: () => showView('settings') }
  ];
  groups.forEach(g => {
    cmds.push({
      label: `Tracker: ${gEmoji(g)} ${g.name}`,
      sub: g.type === 'individual' ? 'Solo tracker' : 'Team tracker',
      run: async () => { editing = null; gid = String(g.id); if (me) store.set(uKey('gid'), gid); showView('manage'); renderGroups(); await loadGroup(); }
    });
  });
  return cmds;
}
function renderCmdList(q = '') {
  const s = String(q || '').trim().toLowerCase();
  const all = buildCommands();
  cmdFiltered = s ? all.filter(c => `${c.label} ${c.sub}`.toLowerCase().includes(s)) : all;
  if (cmdIdx >= cmdFiltered.length) cmdIdx = 0;
  $('cmd-list').innerHTML = cmdFiltered.length
    ? cmdFiltered.map((c, i) => `<button type="button" class="cmd-item${i === cmdIdx ? ' on' : ''}" data-cmd-i="${i}" role="option" aria-selected="${i === cmdIdx}"><span>${esc(c.label)} <small>· ${esc(c.sub)}</small></span>${c.kbd ? `<span class="kbd">${esc(c.kbd)}</span>` : ''}</button>`).join('')
    : '<div class="empty-state compact"><strong>No matching command</strong><p>Try "Monochrome", "Add expense", or a tracker name.</p></div>';
}
function openCmdPalette() {
  if (!me) return;
  openNotif(false);
  cmdIdx = 0;
  $('cmd-input').value = '';
  renderCmdList('');
  openModal('cmd-modal');
  setTimeout(() => $('cmd-input').focus(), 40);
}
function execCmd(i) {
  const c = cmdFiltered[i];
  closeModal('cmd-modal');
  if (c && c.run) c.run();
}

function renderGroups() {
  const has = groups.length > 0;
  $('tracker-bar').hidden = !has;
  $('tracker-empty').hidden = has;
  $('group-body').hidden = !has || !gid;
  $('btn-export-tracker').hidden = !has || !gid;
  if (!has || !gid) $('btn-tracker-settings').hidden = true;
  $('sb-tcount').textContent = groups.length;
  $('g-pills').innerHTML = groups.map(g => `<button type="button" class="t-pill${String(g.id) === gid ? ' on' : ''}" data-gid="${esc(g.id)}"><span>${esc(gEmoji(g))}</span><span>${esc(g.name)}</span><span class="t-kind">${g.type === 'individual' ? 'Solo' : 'Team'}</span></button>`).join('');
  $('sb-trackers').innerHTML = groups.map(g => `<button type="button" class="side-btn sub${String(g.id) === gid && curView === 'manage' ? ' on' : ''}" data-gid="${esc(g.id)}" data-jump-manage><span>${esc(gEmoji(g))} ${esc(g.name)}</span></button>`).join('') || '<span class="card-sub" style="padding:2px 8px">No trackers yet</span>';
  $('q-grp').innerHTML = has ? groups.map(g => `<option value="${esc(g.id)}"${String(g.id) === gid ? ' selected' : ''}>${esc(gEmoji(g))} ${esc(g.name)}</option>`).join('') : '<option value="">None</option>';
  $('act-grp').innerHTML = '<option value="all">All trackers</option>' + groups.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('');
}
function renderMembers() {
  $('member-count').textContent = state.members.length;
  $('members').innerHTML = state.members.map(m => `<li class="chip">${av(m.name, 'av-sm', String(m.id) === String(me.id))}<span class="chip-name">${esc(m.name)}</span></li>`).join('');
}
function renderHistory() {
  const myId = me ? String(me.id) : '';
  const q = ($('hist-q').value || '').trim().toLowerCase(), cf = $('hist-cat').value || 'all';
  const list = [...state.entries].reverse().filter(e =>
    (histFilter === 'all' || e.type === histFilter) &&
    (cf === 'all' || e.cat === cf) &&
    (!q || (e.type === 'expense' ? `${e.desc} ${e.cat} ${name(e.paidBy)}` : `payment ${name(e.from)} ${name(e.to)}`).toLowerCase().includes(q))
  );
  $('history').innerHTML = list.length ? list.map(e => {
    const mood = prefs.moods[e.id] ? `<span class="badge accent">${esc(prefs.moods[e.id])}</span>` : '';
    if (e.type === 'expense') {
      const canModify = e.paidBy === myId || state.createdBy === myId;
      const acts = canModify ? `<div class="hist-acts"><button type="button" class="hist-act" data-edit="${esc(e.id)}">Edit</button><button type="button" class="hist-act del" data-del="${esc(e.id)}">Del</button></div>` : '';
      const hasSplit = !state.solo && Array.isArray(e.split) && e.split.length > 0;
      const splitHtml = hasSplit
        ? `<div class="exp-split-detail" hidden>${e.split.map(id => `<span>${esc(name(id))}: <b>${fmt(Number((e.shares || {})[id] || 0))}</b></span>`).join('')}</div>`
        : '';
      return `<li class="hist-item${hasSplit ? ' expandable' : ''}"${hasSplit ? ` data-toggle-split="${esc(e.id)}"` : ''}><div class="hist-left">${catBadge(e.cat)}<div class="hist-text"><div class="hist-title">${esc(e.desc)}</div><div class="hist-sub"><span>${esc(e.cat)} · ${state.solo ? '' : `${esc(name(e.paidBy))} · ÷${e.split.length} · `}${esc(e.date)}</span>${mood}</div></div></div><div class="hist-right"><div class="hist-amt">${fmt(e.amount)}</div>${acts}</div>${splitHtml}</li>`;
    }
    const canUndo = e.from === myId || e.to === myId;
    const undo = canUndo ? `<div class="hist-acts"><button type="button" class="hist-act del" data-del="${esc(e.id)}">Undo</button></div>` : '';
    return `<li class="hist-item"><div class="hist-left">${payBadge()}<div class="hist-text"><div class="hist-title">Payment</div><div class="hist-sub">${esc(name(e.from))} → ${esc(name(e.to))} · ${esc(e.date)}</div></div></div><div class="hist-right"><div class="hist-amt settle">${fmt(e.amount)}</div>${undo}</div></li>`;
  }).join('') : '<li class="empty-state compact"><strong>No matching entries</strong></li>';
}
function renderResults() {
  const s = settlements();
  $('settle-sub').textContent = s.length ? `${s.length} payment${s.length === 1 ? ' clears' : 's clear'} all balances.` : 'Everyone is settled up.';
  $('settle').innerHTML = s.length ? s.map((p, i) => {
    const link = upiLink(p.to, p.amount);
    return `<div class="pay-item"><div class="pay-who">${av(name(p.from), 'av-sm')}<span>${esc(name(p.from))} → ${esc(name(p.to))}</span></div><div class="pay-amt">${fmt(p.amount)}</div><div class="pay-acts">${link ? `<a class="btn btn-gold btn-xs" href="${esc(link)}">Pay UPI</a>` : ''}<button type="button" class="btn-outline-light btn-xs" data-paid="${i}">Mark paid</button><button type="button" class="btn-outline-light btn-xs" data-part="${i}">Part pay</button></div></div>`;
  }).join('') : '';
  $('tools').innerHTML = s.length ? '<button type="button" class="btn-gold btn-xs" data-share>Share on WhatsApp</button><button type="button" class="btn-outline-light btn-xs" data-copy>Copy summary</button>' : '';
  const n = balances(), exps = state.entries.filter(e => e.type === 'expense'), total = exps.reduce((t, e) => t + e.amount, 0), mine = n[String(me.id)] || 0;
  $('stats').innerHTML = state.solo
    ? `<div class="stat-box"><span>Total spent</span><strong>${fmt(total)}</strong></div><div class="stat-box"><span>Expenses</span><strong>${exps.length}</strong></div><div class="stat-box"><span>Average</span><strong>${fmt(exps.length ? Math.round(total / exps.length) : 0)}</strong></div><div class="stat-box"><span>Mode</span><strong>Solo</strong></div>`
    : `<div class="stat-box"><span>Group spend</span><strong>${fmt(total)}</strong></div><div class="stat-box"><span>Your balance</span><strong class="${mine > 0 ? 'pos' : mine < 0 ? 'neg' : ''}">${mine >= 0 ? '+' : '−'}${fmt(Math.abs(mine))}</strong></div><div class="stat-box"><span>Payments left</span><strong>${s.length}</strong></div><div class="stat-box"><span>Avg expense</span><strong>${fmt(exps.length ? Math.round(total / exps.length) : 0)}</strong></div>`;
  const maxAbs = Math.max(1, ...state.members.map(m => Math.abs(n[m.id] || 0)));
  $('balances').innerHTML = state.members.map(m => {
    const v = n[m.id] || 0;
    return `<div class="bal-row">${av(m.name)}<div class="min-w-0"><div class="bal-name">${esc(m.name)}</div>${v ? `<div class="bal-bar"><i class="${v > 0 ? 'pos' : 'neg'}" style="width:${Math.round(Math.abs(v) / maxAbs * 100)}%"></i></div>` : ''}</div>${v > 0 ? `<span class="badge pos">+${fmt(v)}</span>` : v < 0 ? `<span class="badge neg">−${fmt(-v)}</span>` : '<span class="badge">Settled</span>'}</div>`;
  }).join('');
  const cmap = {}; exps.forEach(e => cmap[e.cat] = (cmap[e.cat] || 0) + e.amount);
  const cl = Object.entries(cmap).sort((a, b) => b[1] - a[1]);
  const pal = getChartColors();
  $('t-cats').innerHTML = cl.length ? `<div class="rank-list">${cl.map(([c, v], i) => `<div><div class="rank-top"><strong>${esc(c)}</strong><span>${fmt(v)}</span></div><div class="track"><i style="width:${v / cl[0][1] * 100}%;background:${pal[i % pal.length]}"></i></div></div>`).join('')}</div>` : '<span class="card-sub">No expenses yet.</span>';
  renderHistory();
}

/* ---------- Expense Modal (with GST/Tax & Tip Calculator) ---------- */
function renderExpenseForm(ms, isSolo, prefill = null) {
  const f = $('exp-form');
  $('exp-modal-title').textContent = editing ? 'Edit expense' : 'Add expense';
  const gSel = !editing && groups.length > 1
    ? `<div class="field"><label for="e-grp">Tracker</label><select id="e-grp">${groups.map(g => `<option value="${esc(g.id)}"${String(g.id) === String(expModalGroup) ? ' selected' : ''}>${esc(gEmoji(g))} ${esc(g.name)}</option>`).join('')}</select></div>`
    : '';
  if (!isSolo && ms.length < 2) {
    f.innerHTML = gSel + '<div class="empty-state compact"><strong>Add a member first</strong><p>Invite a friend by email in this tracker to split shared expenses.</p></div>';
    return;
  }
  const cats = Object.keys(CAT_META).map(c => `<option>${c}</option>`).join('');
  f.innerHTML = `${gSel}
    <div class="field"><label for="e-desc"><span>Description</span><span class="char-cnt" data-cnt="e-desc">0/80</span></label><input id="e-desc" type="text" maxlength="80" placeholder="e.g. Dinner, Cab, Groceries" required></div>
    <div class="field-row three">
      <div><label for="e-amt">₹ Amount</label><input id="e-amt" type="number" min="0.01" max="10000000" step="0.01" required></div>
      <div><label for="e-cat">Category</label><select id="e-cat">${cats}</select></div>
      <div><label for="e-mood">Mood</label><select id="e-mood"><option value="">None</option><option value="Worth it">Worth it</option><option value="Essential">Essential</option><option value="Impulse">Impulse</option><option value="Treat">Treat</option><option value="Regret">Regret</option></select></div>
    </div>
    <div class="calc-box">
      <button type="button" class="calc-toggle" id="btn-calc-toggle" aria-expanded="false"><span>Tax / GST &amp; Tip calculator</span><small class="muted">Optional ▾</small></button>
      <div class="calc-fields" id="calc-fields" hidden>
        <div><label for="calc-sub">Subtotal ₹</label><input id="calc-sub" type="number" min="0" max="10000000" step="0.01" placeholder="0"></div>
        <div><label for="calc-tax">Tax / GST %</label><input id="calc-tax" type="number" min="0" max="100" step="0.5" placeholder="5"></div>
        <div><label for="calc-tip">Tip ₹</label><input id="calc-tip" type="number" min="0" max="10000000" step="1" placeholder="0"></div>
      </div>
    </div>
    <div class="field"${isSolo ? ' hidden' : ''}><label for="e-paid">Paid by</label><select id="e-paid">${ms.map(m => `<option value="${esc(m.id)}"${String(m.id) === String(me.id) ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div>
    <div class="field"${isSolo ? ' hidden' : ''}><label>Split between</label><div class="checks">${ms.map(m => `<label><input type="checkbox" name="split" value="${esc(m.id)}" checked><span>${esc(m.name)}</span></label>`).join('')}</div></div>
    <div class="field"${isSolo ? ' hidden' : ''}><label for="e-mode">Split method</label><select id="e-mode"><option value="equal">Equally</option><option value="exact">Exact ₹</option><option value="percent">Percent %</option><option value="shares">Shares</option></select><div class="vals" id="e-vals"></div><div class="split-hint" id="e-hint" hidden></div></div>
    <p class="err" id="e-err" role="alert"></p>
    <div class="modal-acts"><button type="button" class="btn-ghost" data-close="exp-modal">Cancel</button><button type="submit" class="btn-primary">${editing ? 'Save changes' : 'Add expense'}</button></div>`;
  f._members = ms; f._solo = isSolo;
  if (editing) {
    $('e-desc').value = editing.desc; $('e-cat').value = editing.cat; $('e-amt').value = editing.amount / 100; $('e-paid').value = editing.paidBy;
    $('e-mood').value = prefs.moods[editing.id] || '';
    f.querySelectorAll('input[name=split]').forEach(x => x.checked = editing.split.includes(x.value));
    const v = editing.split.map(id => Number(editing.shares[id] || 0));
    $('e-mode').value = !v.length || Math.max(...v) - Math.min(...v) <= 1 ? 'equal' : 'exact';
    renderValues(Object.fromEntries(editing.split.map(id => [id, Number(editing.shares[id] || 0) / 100])));
  } else if (prefill) {
    if (prefill.desc) $('e-desc').value = prefill.desc;
    if (prefill.amt) $('e-amt').value = prefill.amt;
    if (prefill.cat) $('e-cat').value = prefill.cat;
    if (prefill.mood) $('e-mood').value = prefill.mood;
  }
  updateCounter('e-desc');
}
function renderValues(preset) {
  const f = $('exp-form'), box = $('e-vals'), sm = $('e-mode');
  if (!box || !sm) return;
  const old = preset || {};
  if (!preset) box.querySelectorAll('input').forEach(x => old[x.dataset.id] = x.value);
  const ms = f._members || state.members, mn = id => (ms.find(m => String(m.id) === String(id)) || { name: 'Someone' }).name;
  box.innerHTML = sm.value === 'equal' ? '' : [...f.querySelectorAll('input[name=split]:checked')].map(x => `<label><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(mn(x.value))}</span><input type="number" min="0.01" max="10000000" step="0.01" data-id="${esc(x.value)}" value="${esc(old[x.value] || (sm.value === 'shares' ? 1 : ''))}" required></label>`).join('');
  updateSplitHint();
}
function updateSplitHint() {
  const h = $('e-hint'), f = $('exp-form');
  if (!h || f._solo) return;
  const sm = $('e-mode').value, ck = [...f.querySelectorAll('input[name=split]:checked')], amt = Math.round((parseFloat($('e-amt').value) || 0) * 100);
  if (!ck.length) { h.hidden = false; h.className = 'split-hint bad'; h.textContent = 'Pick at least one person.'; return; }
  if (sm === 'equal') { h.hidden = !(amt > 0); h.className = 'split-hint ok'; h.textContent = `~${fmt(Math.round(amt / ck.length))} each`; return; }
  const sumV = [...$('e-vals').querySelectorAll('input')].reduce((a, x) => a + (parseFloat(x.value) || 0), 0);
  h.hidden = false;
  if (sm === 'exact') { const d = amt - Math.round(sumV * 100); h.className = 'split-hint ' + (d === 0 && amt > 0 ? 'ok' : 'bad'); h.textContent = d === 0 ? 'Matches total ✓' : d > 0 ? `${fmt(d)} remaining` : `${fmt(-d)} over`; }
  else if (sm === 'percent') { const d = Math.round((100 - sumV) * 100) / 100; h.className = 'split-hint ' + (d === 0 ? 'ok' : 'bad'); h.textContent = d === 0 ? '100% ✓' : `${Math.abs(d)}% ${d > 0 ? 'remaining' : 'over'}`; }
  else { h.className = 'split-hint'; h.textContent = sumV > 0 && amt > 0 ? `${fmt(Math.round(amt / sumV))} per share` : 'Enter share weights.'; }
}
async function openExpenseModal(editEntry = null, prefill = null) {
  if (!groups.length) { openModal('tracker-modal'); return; }
  editing = editEntry;
  expModalGroup = (!editEntry && prefill && prefill.grp && groups.some(g => String(g.id) === String(prefill.grp)))
    ? String(prefill.grp)
    : (gid || String(groups[0].id));
  const d = state.members.length && expModalGroup === gid ? null : await api('/groups/' + expModalGroup);
  renderExpenseForm(d ? d.members.map(m => ({ id: String(m.id), name: m.name, upi: m.upi || '' })) : state.members, d ? d.group.type === 'individual' : state.solo, prefill);
  openModal('exp-modal');
}

/* ---------- Dashboard ---------- */
const sum = (l, k = 'share') => l.reduce((t, r) => t + Number(r[k]), 0);
const groupBy = (l, k) => { const o = {}; l.forEach(r => o[r[k]] = (o[r[k]] || 0) + Number(r.share)); return Object.entries(o).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); };
const PERIODS = {
  day: ['Today', () => new Date().setHours(0, 0, 0, 0)],
  week: ['This week', () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.setDate(d.getDate() - (d.getDay() + 6) % 7); }],
  month: ['This month', () => new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()],
  q: ['90 days', () => Date.now() - 90 * 864e5],
  year: ['1 year', () => Date.now() - 365 * 864e5]
};

function renderMine() {
  const hasGroups = groups.length > 0;
  $('quick-form').hidden = !prefs.widgets.quick || !hasGroups;
  $('vibe-banner').hidden = !prefs.widgets.vibe || !hasGroups;
  $('strip-row').hidden = !hasGroups;
  $('top-bento').hidden = !hasGroups;

  if (!hasGroups) {
    $('mine').innerHTML = `<div class="card empty-state">
      <span class="empty-ico">✨</span>
      <strong>Welcome to RiSplit</strong>
      <p>Create your first team or solo tracker to log expenses, calculate minimum settlements, and unlock Minto insights.</p>
      <button type="button" class="btn-primary btn-sm" id="btn-new-tracker-dash">+ Create first tracker</button>
    </div>`;
    refreshVibes();
    return;
  }

  $('periods').innerHTML = Object.entries(PERIODS).map(([k, v]) => `<button type="button" class="pill${k === period ? ' on' : ''}" data-period="${k}">${v[0]}</button>`).join('');
  const from = PERIODS[period][1](), list = rows.filter(r => new Date(r.ts) >= from);
  const share = sum(list), paid = sum(list, 'paid'), days = Math.max(1, Math.ceil((Date.now() - from) / 864e5)), avg = Math.round(share / days);
  const prevFrom = from - (Date.now() - from);
  const prevList = rows.filter(r => { const t = new Date(r.ts).getTime(); return t < from && t >= prevFrom; });
  const prev = sum(prevList);
  const ch = period !== 'year' && prev ? Math.round((share - prev) / prev * 100) : null;
  const cats = groupBy(list, 'cat'), grps = groupBy(list, 'grp');
  const prevCatMap = Object.fromEntries(groupBy(prevList, 'cat'));
  const big = list.length ? list.reduce((a, b) => Number(b.share) > Number(a.share) ? b : a) : null;
  const now = new Date(), daysInM = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const mShare = sum(rows.filter(r => new Date(r.ts) >= PERIODS.month[1]()));
  const pace = Math.round(mShare / Math.max(1, now.getDate()) * daysInM);
  $('pace-info').innerHTML = mShare ? `Projected month-end: <strong>${fmt(pace)}</strong>` : '';

  $('hero-slot').innerHTML = `<div class="hero-card"><div class="hero-top"><span>Your share · ${PERIODS[period][0].toLowerCase()}</span>${ch === null ? '' : `<span class="hero-delta">${ch > 0 ? '↑' : '↓'} ${Math.abs(ch)}%</span>`}</div><div class="hero-amt">${fmt(share)}</div><div class="hero-sub"><span>Paid <b>${fmt(paid)}</b></span><span>Avg/day <b>${fmt(avg)}</b></span><span>${list.length} item${list.length === 1 ? '' : 's'}</span></div></div>`;

  if (!lastOverview) {
    $('owed-tile').innerHTML = `<div class="stat-tile is-pos" data-view="friends"><div class="stat-tile-top"><span>You are owed</span><span class="tile-ico">↙</span></div><div class="stat-tile-val">₹0</div><div class="card-sub">View friends →</div></div>`;
    $('owe-tile').innerHTML = `<div class="stat-tile is-neg" data-view="friends"><div class="stat-tile-top"><span>You owe</span><span class="tile-ico">↗</span></div><div class="stat-tile-val">₹0</div><div class="card-sub">Settle up →</div></div>`;
  }

  const maxB = getBudgetPaise();
  $('budget-slot').innerHTML = !maxB
    ? `<div class="stat-tile is-warn" data-view="settings"><div class="stat-tile-top"><span>Monthly budget</span><span class="tile-ico">◎</span></div><div class="stat-tile-val" style="font-size:1.12rem">Set target</div><div class="card-sub">${mShare ? 'Pace est: ' + fmt(pace) : 'Track monthly pace'}</div></div>`
    : `<div class="stat-tile is-warn" data-view="settings"><div class="stat-tile-top"><span>Budget ${mShare > maxB ? 'over' : 'left'}</span><span class="badge ${mShare > maxB ? 'neg' : 'pos'}">${Math.round(mShare / maxB * 100)}%</span></div><div class="stat-tile-val">${mShare > maxB ? '−' + fmt(mShare - maxB) : fmt(maxB - mShare)}</div><div class="meter"><i class="${mShare > maxB ? 'over' : mShare / maxB > 0.8 ? 'warn' : ''}" style="width:${Math.min(100, Math.round(mShare / maxB * 100))}%"></i></div></div>`;

  // Precompute weekday & solo/shared analytics for KPIs and charts
  const soloNames = new Set(groups.filter(g => g.type === 'individual').map(g => g.name));
  const soloShare = sum(list.filter(r => soloNames.has(r.grp)));
  const sharedShare = Math.max(0, share - soloShare);
  const sharedPct = share ? Math.round(sharedShare / share * 100) : 0;
  const byD = [0, 0, 0, 0, 0, 0, 0];
  list.forEach(r => byD[new Date(r.ts).getDay()] += Number(r.share));
  const topD = share ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][byD.indexOf(Math.max(...byD))] : '—';

  let h = '';
  if (prefs.widgets.kpis && list.length) {
    const topCatPct = cats[0] && share ? Math.round(cats[0][1] / share * 100) : 0;
    h += `<div class="kpi-strip">
      <div class="kpi c1"><span>Avg / expense</span><b>${fmt(Math.round(share / list.length))}</b></div>
      <div class="kpi c2"><span>Daily burn</span><b>${fmt(avg)}</b></div>
      <div class="kpi c3"><span>Top category</span><b>${cats[0] ? `${esc(cats[0][0])} <small class="muted">${topCatPct}%</small>` : '—'}</b></div>
      <div class="kpi c4"><span>Largest spend</span><b>${big ? fmt(Number(big.share)) : '—'}</b></div>
      <div class="kpi c5"><span>Shared mix</span><b>${sharedPct}% <small class="muted">team</small></b></div>
      <div class="kpi c6"><span>Peak day</span><b>${topD}</b></div>
    </div>`;
  }

  const charts = [];
  const pal = getChartColors();
  if (prefs.widgets.trend && share) {
    const b = [], d = new Date(from); d.setHours(0, 0, 0, 0); if (period === 'year') d.setDate(1);
    const end = period === 'day' ? new Date(from).setHours(23, 59, 59, 999) : Date.now();
    while (d <= end) {
      const st = new Date(d);
      if (period === 'day') d.setHours(d.getHours() + 1);
      else if (period === 'year') d.setMonth(d.getMonth() + 1);
      else d.setDate(d.getDate() + (period === 'q' ? 7 : 1));
      b.push({ st, v: sum(list.filter(r => new Date(r.ts) >= st && new Date(r.ts) < d)) });
    }
    const realMax = Math.max(0, ...b.map(x => x.v));
    const max = Math.max(1, realMax);
    const lb = x => period === 'day' ? x.st.toLocaleTimeString('en-IN', { hour: 'numeric' }) : x.st.toLocaleDateString('en-IN', period === 'year' ? { month: 'short' } : { day: 'numeric', month: 'short' });
    charts.push(`<div class="card"><div class="card-head"><h2>Spending trend</h2><span class="badge accent">Peak ${fmt(realMax)}</span></div><div><div class="bar-chart">${b.map(x => `<div class="bar-col"><i class="${x.v ? '' : 'zero'}" style="height:${x.v ? Math.max(4, x.v / max * 100) : 2}%"></i><span class="bar-tip">${lb(x)} · ${fmt(x.v)}</span></div>`).join('')}</div><div class="chart-axis"><span>${lb(b[0])}</span><span>${lb(b[b.length - 1])}</span></div></div></div>`);
  }
  if (prefs.widgets.donut && share) {
    let at = 0; const st = cats.map((x, i) => { const f = at; at = Math.min(100, at + x[1] / share * 100); return `${pal[i % pal.length]} ${f}% ${at}%`; });
    charts.push(`<div class="card"><div class="card-head"><h2>Where it went</h2><span class="card-sub">${cats.length} categories</span></div><div class="donut-wrap"><div class="donut" style="background:conic-gradient(${st.join(',')})"><div class="donut-hole"><b>${fmtCompact(share)}</b><small>Share</small></div></div><div class="legend">${cats.slice(0, 6).map((x, i) => {
      const capR = period === 'month' ? Number((prefs.catBudgets || {})[x[0]] || 0) : 0;
      const capP = capR > 0 ? Math.round(capR * 100) : 0;
      const capTag = capP && x[1] > capP ? ` <span class="badge neg" title="Over ₹${capR} monthly cap">Over</span>` : '';
      return `<div class="leg-row"><span class="leg-dot" style="background:${pal[i % pal.length]}"></span><span>${esc(x[0])}${capTag}</span><span class="leg-val">${fmt(x[1])}<small>${Math.round(x[1] / share * 100)}%</small></span></div>`;
    }).join('')}</div></div></div>`);
  }
  if (prefs.widgets.cashflow && share) {
    const netFlow = paid - share;
    const maxCF = Math.max(1, paid, share);
    const soloPct = 100 - sharedPct;
    charts.push(`<div class="card"><div class="card-head"><h2>Cashflow &amp; split mix</h2><span class="badge ${netFlow >= 0 ? 'pos' : 'neg'}">${netFlow >= 0 ? 'Net +' + fmtCompact(netFlow) : 'Net −' + fmtCompact(-netFlow)}</span></div>
      <div class="cf-metrics">
        <div>
          <div class="rank-top"><span>Out of pocket (Paid)</span><strong>${fmt(paid)}</strong></div>
          <div class="track"><i style="width:${Math.round(paid / maxCF * 100)}%;background:${pal[0]}"></i></div>
        </div>
        <div>
          <div class="rank-top"><span>Your actual share</span><strong>${fmt(share)}</strong></div>
          <div class="track"><i style="width:${Math.round(share / maxCF * 100)}%;background:${pal[1 % pal.length]}"></i></div>
        </div>
        <div class="cf-split-wrap">
          <div class="rank-top"><span>Shared (${sharedPct}%) vs Solo (${soloPct}%)</span><span class="muted">${list.length} txns</span></div>
          <div class="stacked-bar"><i style="width:${sharedPct}%;background:${pal[0]}"></i><i style="width:${soloPct}%;background:${pal[2 % pal.length]}"></i></div>
          <div class="cf-foot"><span>Shared <b>${fmtCompact(sharedShare)}</b></span><span>Solo <b>${fmtCompact(soloShare)}</b></span></div>
        </div>
      </div>
    </div>`);
  }
  if (prefs.widgets.months && rows.length) {
    const ml = [5, 4, 3, 2, 1, 0].map(k => {
      const f = new Date(now.getFullYear(), now.getMonth() - k, 1), t = new Date(now.getFullYear(), now.getMonth() - k + 1, 1);
      return { l: f.toLocaleDateString('en-IN', { month: 'short' }), v: sum(rows.filter(r => new Date(r.ts) >= f && new Date(r.ts) < t)), now: k === 0 };
    });
    const mm = Math.max(1, ...ml.map(x => x.v));
    const avg6 = Math.round(ml.reduce((a, x) => a + x.v, 0) / Math.max(1, ml.filter(x => x.v > 0).length));
    charts.push(`<div class="card"><div class="card-head"><h2>6-month trend</h2><span class="card-sub">Avg ${fmtCompact(avg6)}/mo</span></div><div class="month-cols">${ml.map(x => `<div class="m-col${x.now ? ' now' : ''}"><span class="m-val">${x.v ? fmtCompact(x.v) : '—'}</span><div class="m-bar-wrap"><div class="m-bar${x.v ? '' : ' zero'}" style="height:${x.v ? Math.max(8, x.v / mm * 100) : 2}%"></div></div><span class="m-lbl">${x.l}</span></div>`).join('')}</div></div>`);
  }
  if (prefs.widgets.weekday && share) {
    const order = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
    const maxD = Math.max(1, ...byD);
    const wkndPct = Math.round((byD[0] + byD[6]) / share * 100);
    charts.push(`<div class="card"><div class="card-head"><h2>Weekday cadence</h2><span class="badge accent">${wkndPct}% weekend</span></div>
      <div class="wk-cols">${order.map(([di, lbl]) => {
        const v = byD[di], isPeak = v > 0 && v === Math.max(...byD);
        return `<div class="wk-col${isPeak ? ' peak' : ''}"><span class="m-val">${v ? fmtCompact(v) : '—'}</span><div class="m-bar-wrap"><div class="m-bar${v ? '' : ' zero'}" style="height:${v ? Math.max(8, v / maxD * 100) : 2}%"></div></div><span class="m-lbl">${lbl}</span></div>`;
      }).join('')}</div>
    </div>`);
  }
  if (prefs.widgets.catPace && cats.length) {
    charts.push(`<div class="card"><div class="card-head"><h2>Category pace &amp; caps</h2><span class="card-sub">vs prior period</span></div>
      <div class="pace-list">${cats.slice(0, 5).map(([cat, val], i) => {
        const prevV = prevCatMap[cat] || 0;
        const delta = prevV ? Math.round((val - prevV) / prevV * 100) : null;
        const capR = period === 'month' ? Number((prefs.catBudgets || {})[cat] || 0) : 0;
        const capP = capR > 0 ? Math.round(capR * 100) : 0;
        const pct = capP ? Math.min(100, Math.round(val / capP * 100)) : Math.round(val / Math.max(1, share) * 100);
        const barCls = capP ? (val > capP ? 'over' : val >= capP * 0.8 ? 'warn' : '') : '';
        const absD = delta !== null ? Math.abs(delta) : 0;
        const deltaTxt = absD > 999 ? '999%+' : `${absD}%`;
        const tag = capP
          ? `<span class="badge ${val > capP ? 'neg' : val >= capP * 0.8 ? 'warn' : 'pos'}">${Math.round(val / capP * 100)}% cap</span>`
          : delta !== null
            ? `<span class="badge ${delta > 15 ? 'neg' : delta < -10 ? 'pos' : ''}">${delta > 0 ? '↑' : '↓'}${deltaTxt}</span>`
            : `<span class="badge">${pct}%</span>`;
        return `<div class="pace-row">
          <div class="rank-top"><strong>${(CAT_META[cat] || CAT_META.Other).e} ${esc(cat)}</strong><span class="pace-right"><b>${fmt(val)}</b>${tag}</span></div>
          <div class="meter"><i class="${barCls}" style="width:${pct}%;${barCls ? '' : `background:${pal[i % pal.length]}`}"></i></div>
        </div>`;
      }).join('')}</div>
    </div>`);
  }
  if (charts.length) h += `<div class="dash-main${charts.length === 1 ? ' single' : charts.length === 2 ? ' two' : ''}">${charts.join('')}</div>`;

  let ut = '';
  if (prefs.widgets.rank && grps.length) {
    ut += `<div class="card"><div class="card-head"><h2>By tracker</h2><span class="card-sub">${grps.length} active</span></div><div class="rank-list">${grps.map((x, i) => `<div><div class="rank-top"><strong>${esc(x[0])}</strong><span>${fmt(x[1])}</span></div><div class="track"><i style="width:${x[1] / grps[0][1] * 100}%;background:${pal[i % pal.length]}"></i></div></div>`).join('')}</div></div>`;
  }
  if (prefs.widgets.bills && prefs.reminders.length) {
    const upcoming = prefs.reminders.map((r, i) => ({ ...r, idx: i, inDays: dueInDays(r.day) })).sort((a, b) => a.inDays - b.inDays).slice(0, 4);
    ut += `<div class="card"><div class="card-head"><h2>Upcoming bills</h2><button type="button" class="link" data-view="settings">Manage →</button></div><div>${upcoming.map(r => {
      const dueTxt = r.inDays === 0 ? 'Today' : r.inDays === 1 ? 'Tomorrow' : `In ${r.inDays}d`;
      const cls = r.inDays <= 2 ? 'neg' : r.inDays <= 5 ? 'warn' : '';
      return `<div class="rem-item"><div><strong>${esc(r.desc)}</strong><small>₹${Number(r.amt).toLocaleString('en-IN')} · Day ${Number(r.day)}</small></div><div class="btn-row"><span class="badge ${cls}">${dueTxt}</span><button type="button" class="btn-primary btn-xs" data-log-rem="${r.idx}">Log</button></div></div>`;
    }).join('')}</div></div>`;
  }
  if (prefs.widgets.presets) {
    ut += `<div class="card"><div class="card-head"><h2>Quick presets</h2><button type="button" class="btn-soft btn-xs" data-add-preset>+ New</button></div><div class="preset-grid">${prefs.presets.map((p, i) => `<button type="button" class="preset-chip" data-use-preset="${i}"><span class="pc-label">${esc(p.desc)}</span><small class="muted">₹${Number(p.amt).toLocaleString('en-IN')}</small></button>`).join('') || '<span class="card-sub">Save frequent items for one-tap logging.</span>'}</div></div>`;
  }
  if (prefs.widgets.moods) {
    const mc = {}; Object.values(prefs.moods).forEach(m => mc[m] = (mc[m] || 0) + 1);
    const ml = Object.entries(mc).sort((a, b) => b[1] - a[1]);
    if (ml.length) {
      ut += `<div class="card"><div class="card-head"><h2>Spending moods</h2></div><div class="preset-grid">${ml.map(([m, c]) => `<span class="badge accent">${esc(m)} · ${c}</span>`).join('')}</div></div>`;
    }
  }
  if (prefs.widgets.familyPulse && family.children.length) {
    ut += `<div class="card"><div class="card-head"><h2>Family pulse</h2><button type="button" class="link" data-view="family">Manage →</button></div><div style="display:grid;gap:6px">${family.children.map(c => `<div class="rem-item" style="margin:0"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.emoji)} <strong>${esc(c.name)}</strong></span><span class="badge ${c.spentMonth > c.allowance ? 'neg' : 'pos'}">₹${Number(c.spentMonth).toLocaleString('en-IN')} / ₹${Number(c.allowance).toLocaleString('en-IN')}</span></div>`).join('')}</div></div>`;
  }
  if (ut) h += `<div class="util-grid">${ut}</div>`;

  const rec = [...list].sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 8);
  if (prefs.widgets.latest && rec.length) {
    h += `<div class="card"><div class="card-head"><h2>Latest expenses</h2><button type="button" class="link" data-view="activity">See all →</button></div><ul class="latest-grid">${rec.map(r => `<li class="hist-item"><div class="hist-left">${catBadge(r.cat)}<div class="hist-text"><div class="hist-title">${esc(r.descr)}</div><div class="hist-sub">${esc(r.grp)} · ${dstr(r.ts)}</div></div></div><div class="hist-amt">${fmt(Number(r.share))}</div></li>`).join('')}</ul></div>`;
  } else if (!list.length) {
    h += `<div class="card empty-state compact"><strong>No expenses for ${PERIODS[period][0].toLowerCase()}</strong><p>Use quick log above or add an expense to see charts and breakdowns here.</p><button type="button" class="btn-primary btn-sm" data-open-exp>+ Add expense</button></div>`;
  }
  $('mine').innerHTML = h;
  refreshVibes();
  renderNotifications();
}

function renderActivity() {
  if (!lastOverview) return;
  const o = lastOverview;
  const who = (g, id) => (o.members.find(m => m.gid === g && m.id === id) || { name: 'Someone' }).name;
  const tr = id => (o.groups.find(g => g.id === id) || { name: 'Tracker' }).name;
  const q = ($('act-q').value || '').trim().toLowerCase(), gf = $('act-grp').value || 'all';
  const all = [
    ...o.expenses.map(e => ({ ...e, amount: Number(e.amount), kind: 'expense', title: e.descr, sub: who(e.gid, e.paidBy) + ' paid', tName: tr(e.gid), cat: e.cat || 'Other' })),
    ...o.settlements.map(s => ({ ...s, amount: Number(s.amount), kind: 'settle', title: 'Payment', sub: who(s.gid, s.from) + ' → ' + who(s.gid, s.to), tName: tr(s.gid) }))
  ].sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 120)
    .filter(x => (gf === 'all' || String(x.gid) === gf) && (actFilter === 'all' || x.kind === actFilter) && (!q || `${x.title} ${x.sub} ${x.tName}`.toLowerCase().includes(q)));
  let ld = '', out = '';
  for (const x of all) {
    const dk = dayKey(x.ts);
    if (dk !== ld) { ld = dk; out += `<div class="day-label">${esc(dk)}</div>`; }
    out += `<div class="hist-item"><div class="hist-left">${x.kind === 'settle' ? payBadge() : catBadge(x.cat)}<div class="hist-text"><div class="hist-title">${esc(x.title)}</div><div class="hist-sub"><span class="badge">${esc(x.tName)}</span><span>${esc(x.sub)}</span></div></div></div><div class="hist-amt${x.kind === 'settle' ? ' settle' : ''}">${fmt(x.amount)}</div></div>`;
  }
  $('timeline').innerHTML = out || '<div class="empty-state compact"><strong>No matching activity</strong><p>Expenses and payments across your trackers will appear here.</p></div>';
}

function renderOverview(o) {
  lastOverview = o;
  const my = String(me.id), friends = {};
  let owed = 0, owe = 0;
  for (const g of o.groups) {
    const n = {}, people = o.members.filter(m => m.gid === g.id);
    people.forEach(m => n[m.id] = 0);
    const ids = new Set();
    o.expenses.filter(e => e.gid === g.id).forEach(e => { n[e.paidBy] = (n[e.paidBy] || 0) + Number(e.amount); ids.add(e.id); });
    o.splits.filter(s => ids.has(s.eid)).forEach(s => { n[s.uid] = (n[s.uid] || 0) - Number(s.share); });
    o.settlements.filter(s => s.gid === g.id).forEach(s => { n[s.from] = (n[s.from] || 0) + Number(s.amount); n[s.to] = (n[s.to] || 0) - Number(s.amount); });
    if ((n[my] || 0) > 0) owed += n[my]; else owe -= (n[my] || 0);
    people.filter(m => String(m.id) !== my).forEach(m => {
      const f = friends[m.id] = friends[m.id] || { name: m.name, groups: [], net: 0 };
      if (!f.groups.includes(g.name)) f.groups.push(g.name);
    });
    for (const p of plan(n)) {
      if (p.to === my && friends[p.from]) friends[p.from].net += p.amount;
      if (p.from === my && friends[p.to]) friends[p.to].net -= p.amount;
    }
  }
  $('owed-tile').innerHTML = `<div class="stat-tile is-pos" data-view="friends"><div class="stat-tile-top"><span>You are owed</span><span class="tile-ico">↙</span></div><div class="stat-tile-val">${fmt(owed)}</div><div class="card-sub">View friends →</div></div>`;
  $('owe-tile').innerHTML = `<div class="stat-tile is-neg" data-view="friends"><div class="stat-tile-top"><span>You owe</span><span class="tile-ico">↗</span></div><div class="stat-tile-val">${fmt(owe)}</div><div class="card-sub">Settle up →</div></div>`;
  cachedFriends = Object.values(friends).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  $('friends-summary').textContent = `${cachedFriends.length} friend${cachedFriends.length === 1 ? '' : 's'}`;
  $('friend-list').innerHTML = cachedFriends.length
    ? `<div class="friends-grid">${cachedFriends.map((f, i) => `<div class="friend-card">
        <div class="friend-top">
          <div class="friend-info">${av(f.name, 'av-lg')}<div><strong>${esc(f.name)}</strong><div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px">${f.groups.map(gn => `<span class="badge">${esc(gn)}</span>`).join('')}</div></div></div>
          ${f.net > 0 ? `<span class="badge pos">+${fmt(f.net)}</span>` : f.net < 0 ? `<span class="badge neg">−${fmt(-f.net)}</span>` : '<span class="badge">Settled</span>'}
        </div>
        ${f.net > 0
          ? `<div class="friend-foot"><span class="card-sub">Owes you</span><div class="btn-row"><button type="button" class="btn-ghost btn-xs" data-nudge-copy="${i}">Copy nudge</button><button type="button" class="btn-soft btn-xs" data-nudge-wa="${i}">WhatsApp</button></div></div>`
          : f.net < 0
            ? `<div class="friend-foot"><span class="card-sub">Pending to pay</span><button type="button" class="btn-ghost btn-xs" data-view="manage">Settle up →</button></div>`
            : ''}
      </div>`).join('')}</div>`
    : '<div class="card empty-state"><span class="empty-ico">👥</span><strong>No friends yet</strong><p>Add friends by email inside a team tracker to see combined balances here.</p></div>';
  renderActivity();
  refreshVibes();
  renderNotifications();
}

async function loadStats() {
  const [r, o] = await Promise.all([api('/stats'), api('/overview')]);
  rows = r;
  renderMine();
  renderOverview(o);
}
async function loadGroup() {
  const d = await api('/groups/' + gid);
  state.members = d.members.map(m => ({ id: String(m.id), name: m.name, upi: m.upi || '' }));
  state.entries = [
    ...d.expenses.map(e => ({ id: 'e' + e.id, rid: e.id, shares: e.shares, type: 'expense', desc: e.desc, cat: e.cat, amount: Number(e.amount), paidBy: String(e.paidBy), split: e.split.map(String), ts: e.ts, date: dstr(e.ts) })),
    ...d.settlements.map(s => ({ id: 's' + s.id, rid: s.id, type: 'settle', from: String(s.from), to: String(s.to), amount: Number(s.amount), ts: s.ts, date: dstr(s.ts) }))
  ].sort((a, b) => (new Date(a.ts) - new Date(b.ts)) || (a.rid - b.rid));
  state.solo = d.group.type === 'individual';
  state.createdBy = String(d.group.createdBy);
  $('btn-tracker-settings').hidden = state.createdBy !== String(me.id);
  $('g-rename').value = d.group.name;
  editTrEmoji = gEmoji(d.group);
  renderTrackerEmojiPickers();
  $('settle-card').hidden = state.solo;
  $('bal-card').hidden = state.solo;
  $('people-card').hidden = state.solo;
  $('group-body').hidden = false;
  renderMembers();
  renderResults();
  await loadStats();
}
async function loadGroups() {
  groups = await api('/groups');
  if (!groups.some(g => String(g.id) === gid)) gid = groups[0] ? String(groups[0].id) : null;
  if (me) store.set(uKey('gid'), gid);
  renderGroups();
  if (gid) await loadGroup(); else await loadStats();
}
async function boot() {
  try {
    const flash = sessionStorage.getItem('risplit.flash');
    if (flash) { sessionStorage.removeItem('risplit.flash'); toast(flash); }
  } catch {}
  if (location.hash.startsWith('#reset=')) {
    show(false);
    $('auth-form').hidden = $('auth-foot').hidden = $('auth-tabs').hidden = true;
    $('h-auth').textContent = 'Reset password';
    $('auth-sub').textContent = 'Choose a new password for your RiSplit account.';
    $('reset-form').hidden = false;
    return;
  }
  if (!token) { loadUserLocalData(); applyAppearance(); return show(false); }
  try { me = await api('/me'); } catch { resetSession(); return show(false); }
  loadUserLocalData();
  show(true);
  try { await loadGroups(); } catch (e) { toast(e.message); }
}

/* ---------- Auth Events ---------- */
let step = 1, resendTimer = null;
function setStep(n) {
  step = n;
  const code = n === 2;
  $('auth-err').textContent = '';
  $('forgot-form').hidden = true;
  document.querySelectorAll('#auth-form > .field').forEach(x => x.hidden = code || (x.hasAttribute('data-reg') && mode === 'login'));
  $('auth-tabs').hidden = $('auth-foot').hidden = code || mode === 'register';
  if (!code) $('auth-tabs').hidden = false;
  $('a-pw').autocomplete = mode === 'register' ? 'new-password' : 'current-password';
  $('auth-sub').textContent = mode === 'login'
    ? 'Sign in to manage shared bills, settlements, and chat with Minto.'
    : code ? 'Check your inbox for the 6-digit verification code.' : 'Create a free account to split expenses with friends.';
  $('code-step').hidden = $('code-acts').hidden = !code;
  $('auth-btn').textContent = mode === 'login' ? 'Log in' : code ? 'Verify & create account' : 'Send verification code';
  if (code) {
    $('code-to').textContent = `We sent a 6-digit code to ${$('a-email').value.trim().toLowerCase()}. It expires in 10 minutes.`;
    setTimeout(() => $('a-code').focus(), 40);
  }
}
$('auth-tabs').addEventListener('click', ev => {
  const t = ev.target.closest('button[data-mode]');
  if (!t) return;
  mode = t.dataset.mode;
  $('h-auth').textContent = mode === 'login' ? 'Welcome back' : 'Create your account';
  document.querySelectorAll('#auth-tabs button').forEach(x => x.classList.toggle('on', x === t));
  setStep(1);
});
$('back').addEventListener('click', () => setStep(1));
$('resend').addEventListener('click', async () => {
  const btn = $('resend');
  btn.disabled = true;
  try {
    const email = $('a-email').value.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw new Error('Enter a valid email first.');
    await api('/register/code', 'POST', { email });
    toast('Verification code resent');
    let sec = 30;
    btn.textContent = `Resend (${sec}s)`;
    clearInterval(resendTimer);
    resendTimer = setInterval(() => {
      sec--;
      if (sec <= 0) { clearInterval(resendTimer); btn.textContent = 'Resend code'; btn.disabled = false; }
      else btn.textContent = `Resend (${sec}s)`;
    }, 1000);
  } catch (e) {
    $('auth-err').textContent = e.message;
    btn.disabled = false;
  }
});
$('auth-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'auth-err', async () => {
    const email = $('a-email').value.trim().toLowerCase();
    const pw = $('a-pw').value;
    if (!email || email.length > 120 || !EMAIL_RE.test(email)) throw new Error('Enter a valid email address.');
    if (pw.length < 8 || pw.length > 72) throw new Error('Password must be 8–72 characters.');

    if (mode === 'register' && step === 1) {
      checkName($('a-name').value, NAME_RE, 'Full name', 50);
      const upi = $('a-upi').value.trim();
      if (upi && (upi.length > 80 || !UPI_RE.test(upi))) throw new Error('UPI ID should look like name@bank.');
      await api('/register/code', 'POST', { email });
      setStep(2);
      return;
    }
    const b = { email, password: pw };
    if (mode === 'register') {
      b.name = checkName($('a-name').value, NAME_RE, 'Full name', 50);
      b.upi = $('a-upi').value.trim();
      b.code = $('a-code').value.trim();
      if (!/^\d{6}$/.test(b.code)) throw new Error('Enter the 6-digit verification code.');
    }
    const d = await api(mode === 'login' ? '/login' : '/register', 'POST', b);
    setToken(d.token);
    await boot();
  });
});
$('forgot').addEventListener('click', () => $('forgot-form').hidden = !$('forgot-form').hidden);
$('forgot-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'f-err', async () => {
    const d = await api('/forgot', 'POST', { email: $('f-email').value.trim().toLowerCase() });
    $('f-err').classList.add('ok');
    $('f-err').textContent = d.message || 'If an account exists for that email, a reset link has been sent.';
  });
});
$('reset-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'r-err', async () => {
    const pw = $('r-pw').value;
    if (pw.length < 8 || pw.length > 72) throw new Error('Password must be 8–72 characters.');
    await api('/reset', 'POST', { token: location.hash.slice(7), password: pw });
    setToken(null);
    try { sessionStorage.setItem('risplit.flash', 'Password updated. Please log in with your new password.'); } catch {}
    location.hash = '';
    location.reload();
  });
});

/* ---------- Navigation & Controls ---------- */
$('brand-home').addEventListener('click', () => me && showView('dash'));
$('brand-mob').addEventListener('click', () => me && showView('dash'));
$('btn-drawer').addEventListener('click', () => openDrawer($('drawer').hidden));
$('drawer-close').addEventListener('click', () => openDrawer(false));
$('drawer-bg').addEventListener('click', () => openDrawer(false));
$('fab-ai').addEventListener('click', () => openAiDock($('ai-dock').hidden));
$('ai-dock-close').addEventListener('click', () => openAiDock(false));
$('ai-dock-bg').addEventListener('click', () => openAiDock(false));
$('ai-dock-expand').addEventListener('click', () => { openAiDock(false); showView('ai'); });
$('btn-cmd').addEventListener('click', openCmdPalette);
$('cmd-input').addEventListener('input', ev => { cmdIdx = 0; renderCmdList(ev.target.value); });
$('cmd-input').addEventListener('keydown', ev => {
  if (!cmdFiltered.length) return;
  if (ev.key === 'ArrowDown') { ev.preventDefault(); cmdIdx = (cmdIdx + 1) % cmdFiltered.length; renderCmdList($('cmd-input').value); }
  else if (ev.key === 'ArrowUp') { ev.preventDefault(); cmdIdx = (cmdIdx - 1 + cmdFiltered.length) % cmdFiltered.length; renderCmdList($('cmd-input').value); }
  else if (ev.key === 'Enter') { ev.preventDefault(); execCmd(cmdIdx); }
});
$('btn-notif').addEventListener('click', () => openNotif($('notif-pop').hidden));
$('notif-add-rem').addEventListener('click', () => { openNotif(false); openModal('rem-modal'); });
$('settings-add-rem').addEventListener('click', () => openModal('rem-modal'));
$('btn-print-report').addEventListener('click', () => window.print());
$('logout').addEventListener('click', () => { resetSession(); show(false); toast('Logged out'); });
$('vibe-sel').addEventListener('change', ev => { prefs.vibe = ev.target.value; savePrefs(); refreshVibes(); });
$('btn-next-vibe').addEventListener('click', () => { vibeIdx++; refreshVibes(); });
$('rail-next-vibe').addEventListener('click', () => { vibeIdx++; refreshVibes(); });
$('sb-new-t').addEventListener('click', () => openModal('tracker-modal'));
$('btn-copy-invite').addEventListener('click', () => {
  const g = groups.find(x => String(x.id) === gid);
  const gName = g ? `"${g.name}"` : 'my RiSplit tracker';
  copyText(`Join me on RiSplit so I can add you to ${gName}: ${location.origin}`, 'Invite link copied');
});
$('btn-save-ai').addEventListener('click', () => {
  const k = $('s-ai-key').value.trim();
  if (k && !k.startsWith('AIza')) { toast('Gemini API keys normally start with "AIza".'); return; }
  prefs.aiKey = k; savePrefs();
  $('btn-clear-ai-key').hidden = !k;
  toast(k ? 'Gemini key saved on this device' : 'Key cleared — using offline Minto');
});
$('btn-clear-ai-key').addEventListener('click', () => {
  prefs.aiKey = ''; savePrefs(); $('s-ai-key').value = ''; $('btn-clear-ai-key').hidden = true;
  toast('Saved key removed');
});
$('ai-clear-btn').addEventListener('click', () => {
  mintoCtx = { lastTopic: null, lastCat: null, lastFriend: null, pendingLog: null, lastPeriod: 'month' };
  aiHistory = [{ role: 'bot', mood: 'happy', ts: new Date().toISOString(), text: 'Fresh chat! What would you like to talk about or track?' }];
  saveAi(); renderAi();
});
$('minto-hero-bot').addEventListener('click', () => {
  renderMintoMascots('happy');
  toast('Minto says hi! Try asking "Who owes me?" or "Split 900 by 3".');
  setTimeout(() => { if (!mintoBusy) renderMintoMascots('idle'); }, 1800);
});

// Topbar search: route questions smoothly to Minto Side Dock, or text to Activity
$('global-q').addEventListener('input', ev => {
  $('topbar-search').classList.toggle('has-val', !!ev.target.value.trim());
});
$('global-q').addEventListener('keydown', ev => {
  if (ev.key !== 'Enter') return;
  const val = ev.target.value.trim();
  if (!val) return;
  if (val.includes('?') || /^(who|roast|log|budget|save|kid|parent|check|split|how|can i|should|hi|hey|hello|minto)/i.test(val)) {
    if (curView !== 'ai') openAiDock(true);
    askAi(val); ev.target.value = ''; $('topbar-search').classList.remove('has-val');
  } else {
    showView('activity'); $('act-q').value = val; renderActivity();
  }
});

// Minto forms
document.querySelectorAll('form[data-ai-form]').forEach(f => f.addEventListener('submit', ev => {
  ev.preventDefault();
  const inp = f.querySelector('input'), q = inp.value.trim();
  if (!q || mintoBusy) return;
  inp.value = '';
  askAi(q);
}));

/* ---------- Family & PIN Events ---------- */
$('btn-toggle-role').addEventListener('click', () => {
  if (family.role === 'parent') {
    if (!family.pinHash) {
      openPinModal('setup', () => {
        family.role = 'child'; saveFamily(); renderFamily(); toast('PIN saved & switched to Child View');
      }, 'Create a Parent PIN', 'Set a 4–6 digit PIN to protect controls before switching to Child View.');
    } else {
      family.role = 'child'; saveFamily(); renderFamily(); toast('Switched to Child View');
    }
  } else {
    requireParentPin(() => { family.role = 'parent'; saveFamily(); renderFamily(); toast('Parent Mode unlocked'); });
  }
});
$('btn-role-fam').addEventListener('click', () => $('btn-toggle-role').click());
$('btn-unlock-parent').addEventListener('click', () => requireParentPin(() => { family.role = 'parent'; saveFamily(); renderFamily(); toast('Parent Mode unlocked'); }));
$('btn-change-pin').addEventListener('click', () => {
  if (!family.pinHash) {
    openPinModal('setup', () => { renderFamily(); toast('Parent PIN saved'); });
  } else {
    openPinModal('verify', () => {
      openPinModal('setup', () => { renderFamily(); toast('Parent PIN updated'); }, 'Set new Parent PIN', 'Choose a new 4–6 digit PIN.');
    }, 'Verify current PIN', 'Enter your existing PIN to change it.');
  }
});
$('pin-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const err = $('pin-err'); err.textContent = '';
  if (Date.now() < pinLockedUntil) {
    err.textContent = `Too many wrong attempts. Wait ${Math.ceil((pinLockedUntil - Date.now()) / 1000)}s.`;
    return;
  }
  const p = $('pin-input').value.trim();
  if (!/^\d{4,6}$/.test(p)) { err.textContent = 'PIN must be 4–6 digits.'; return; }

  if (pinMode === 'setup') {
    if ($('pin-confirm').value.trim() !== p) { err.textContent = 'PINs do not match.'; return; }
    const salt = randomSalt();
    family.pinSalt = salt;
    family.pinHash = await hashPin(p, salt);
    saveFamily();
    closeModal('pin-modal');
    if (pinCallback) { const cb = pinCallback; pinCallback = null; cb(); }
    return;
  }
  const h = await hashPin(p, family.pinSalt || '');
  if (h === family.pinHash) {
    pinFails = 0;
    closeModal('pin-modal');
    if (pinCallback) { const cb = pinCallback; pinCallback = null; cb(); }
  } else {
    pinFails++;
    if (pinFails >= 5) {
      pinLockedUntil = Date.now() + 30_000;
      pinFails = 0;
      err.textContent = 'Too many wrong attempts. Locked for 30 seconds.';
    } else {
      err.textContent = `Wrong PIN (${5 - pinFails} tries left).`;
    }
  }
});

$('btn-add-child').addEventListener('click', () => { $('ch-err').textContent = ''; openModal('child-modal'); });
$('child-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'ch-err', async () => {
    const nm = checkName($('ch-name').value, CHILD_NAME_RE, 'Child name', 40);
    const age = Number($('ch-age').value);
    if (!Number.isInteger(age) || age < 3 || age > 25) throw new Error('Age must be between 3 and 25.');
    const allow = checkAmount($('ch-allow').value, 100, 500000, 'Monthly allowance');
    const daily = checkAmount($('ch-daily').value, 10, allow, 'Daily cap');
    const ap = checkAmount($('ch-ap').value, 10, allow, 'Approval limit');
    const day = todayIsoDay();
    family.children.push({
      id: 'c' + Date.now(), name: nm, age,
      emoji: ['🧒', '👧', '👦', '🎒'][family.children.length % 4],
      allowance: Math.round(allow), dailyLimit: Math.round(daily), approveOver: Math.round(ap),
      blocked: [], spentMonth: 0, spentToday: 0, lastDay: day, lastMonth: day.slice(0, 7), history: []
    });
    saveFamily(); ev.target.reset(); closeModal('child-modal');
    renderFamily(); if (me) renderMine();
    toast(`${nm} added to Family`);
  });
});
$('child-exp-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'ce-err', async () => {
    syncChildPeriods();
    const c = family.children.find(x => x.id === $('ce-child').value);
    if (!c) throw new Error('Add a child profile first.');
    const desc = checkLabel($('ce-desc').value, 1, 80, 'Description');
    const amt = Math.round(checkAmount($('ce-amt').value, 1, 500000, 'Amount'));
    const cat = $('ce-cat').value;
    const reasons = [];
    if ((c.blocked || []).includes(cat)) reasons.push(`Blocked category (${cat})`);
    if (amt > c.approveOver) reasons.push(`Over ₹${c.approveOver.toLocaleString('en-IN')} threshold`);
    if (c.spentToday + amt > c.dailyLimit) reasons.push(`Exceeds ₹${c.dailyLimit.toLocaleString('en-IN')} daily cap`);
    if (c.spentMonth + amt > c.allowance) reasons.push(`Exceeds ₹${c.allowance.toLocaleString('en-IN')} monthly allowance`);
    if (reasons.length) {
      family.approvals.unshift({ id: 'ap' + Date.now(), childId: c.id, desc, cat, amt, reason: reasons.join(' · '), ts: new Date().toISOString() });
      saveFamily(); ev.target.reset(); updateCounter('ce-desc'); renderFamily(); renderNotifications();
      toast('Flagged — sent to Pending Approvals');
    } else {
      c.spentMonth += amt; c.spentToday += amt;
      c.history = c.history || [];
      c.history.unshift({ desc, cat, amt, ts: new Date().toISOString(), status: 'ok' });
      saveFamily(); ev.target.reset(); updateCounter('ce-desc'); renderFamily(); if (me) renderMine();
      toast(`Logged ₹${amt.toLocaleString('en-IN')} for ${c.name}`);
    }
  });
});

/* ---------- Expense / Group / Settings Forms ---------- */
$('quick-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, null, async () => {
    const tg = $('q-grp').value;
    if (!tg) throw new Error('Create a tracker first.');
    const desc = checkLabel($('q-desc').value, 1, 80, 'Description');
    const rupees = checkAmount($('q-amt').value, 0.01, MAX_RUPEES, 'Amount');
    const amount = Math.round(rupees * 100);
    const d = await api('/groups/' + tg);
    const split = d.group.type === 'individual' ? [Number(me.id)] : d.members.map(m => m.id);
    const res = await api('/groups/' + tg + '/expenses', 'POST', { desc, cat: $('q-cat').value, amount, paidBy: Number(me.id), split, mode: 'equal', values: {} });
    if ($('q-mood').value && res.id) { prefs.moods['e' + res.id] = $('q-mood').value; savePrefs(); }
    $('q-desc').value = ''; $('q-amt').value = ''; $('q-mood').value = '';
    if (String(tg) === gid) await loadGroup(); else await loadStats();
    toast('Expense logged');
  });
});
$('q-more').addEventListener('click', () => openExpenseModal(null, {
  grp: $('q-grp').value, desc: $('q-desc').value, amt: $('q-amt').value, cat: $('q-cat').value, mood: $('q-mood').value
}));
$('g-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'g-modal-err', async () => {
    const nm = checkLabel($('g-name').value, 2, 60, 'Tracker name');
    const type = ev.target.querySelector('input[name="g-type"]:checked').value;
    const d = await api('/groups', 'POST', { name: nm, type });
    prefs.gmeta[d.id] = newTrEmoji; savePrefs(); gid = String(d.id);
    ev.target.reset(); closeModal('tracker-modal'); showView('manage'); await loadGroups();
    toast('Tracker created');
  });
});
$('rename-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'rn-err', async () => {
    const nm = checkLabel($('g-rename').value, 2, 60, 'Tracker name');
    await api('/groups/' + gid, 'PATCH', { name: nm });
    prefs.gmeta[gid] = editTrEmoji; savePrefs(); closeModal('tset-modal'); await loadGroups();
    toast('Tracker updated');
  });
});
$('g-delete').addEventListener('click', async () => {
  if (!(await askConfirm('Delete tracker?', 'This permanently removes all expenses and balances for everyone.'))) return;
  try {
    await api('/groups/' + gid, 'DELETE');
    closeModal('tset-modal'); gid = null; await loadGroups(); toast('Tracker deleted');
  } catch (e) { toast(e.message); }
});
$('member-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'm-err', async () => {
    const email = $('m-email').value.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw new Error('Enter a valid email address.');
    await api('/groups/' + gid + '/members', 'POST', { email });
    ev.target.reset(); await loadGroup(); toast('Member added');
  });
});
$('exp-form').addEventListener('click', ev => {
  const tog = ev.target.closest('#btn-calc-toggle');
  if (!tog) return;
  const fields = $('calc-fields');
  if (!fields) return;
  const showF = fields.hidden;
  fields.hidden = !showF;
  tog.setAttribute('aria-expanded', String(showF));
  if (showF && $('e-amt') && $('e-amt').value && !$('calc-sub').value) {
    $('calc-sub').value = $('e-amt').value;
  }
});
$('exp-form').addEventListener('change', async ev => {
  if (ev.target.id === 'e-grp') {
    const kept = {
      desc: $('e-desc') ? $('e-desc').value : '',
      amt: $('e-amt') ? $('e-amt').value : '',
      cat: $('e-cat') ? $('e-cat').value : '',
      mood: $('e-mood') ? $('e-mood').value : ''
    };
    expModalGroup = ev.target.value;
    try {
      const d = await api('/groups/' + expModalGroup);
      renderExpenseForm(d.members.map(m => ({ id: String(m.id), name: m.name, upi: m.upi || '' })), d.group.type === 'individual', kept);
    } catch (e) { toast(e.message); }
    return;
  }
  if (ev.target.name === 'split' || ev.target.id === 'e-mode') renderValues();
});
$('exp-form').addEventListener('input', ev => {
  if (['calc-sub', 'calc-tax', 'calc-tip'].includes(ev.target.id)) {
    const sub = Math.max(0, parseFloat($('calc-sub').value) || 0);
    const tax = Math.max(0, Math.min(100, parseFloat($('calc-tax').value) || 0));
    const tip = Math.max(0, parseFloat($('calc-tip').value) || 0);
    const total = sub * (1 + tax / 100) + tip;
    if (total > 0 && $('e-amt')) {
      $('e-amt').value = (Math.round(total * 100) / 100).toFixed(2);
      updateSplitHint();
    }
    return;
  }
  if (ev.target.id === 'e-amt' || ev.target.closest('#e-vals')) updateSplitHint();
});
$('exp-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'e-err', async () => {
    const f = ev.target, isSolo = !!f._solo;
    const desc = checkLabel($('e-desc').value, 1, 80, 'Description');
    const amount = Math.round(checkAmount($('e-amt').value, 0.01, MAX_RUPEES, 'Amount') * 100);
    const split = isSolo ? [Number(me.id)] : [...f.querySelectorAll('input[name=split]:checked')].map(x => Number(x.value));
    if (!split.length) throw new Error('Select at least one person.');
    const values = Object.fromEntries([...$('e-vals').querySelectorAll('input')].map(x => [x.dataset.id, Number(x.value)]));
    const tg = editing ? gid : (expModalGroup || gid);
    const res = await api(editing ? '/expenses/' + editing.rid : '/groups/' + tg + '/expenses', editing ? 'PUT' : 'POST', {
      desc, cat: $('e-cat').value, amount, paidBy: isSolo ? Number(me.id) : Number($('e-paid').value),
      split, mode: isSolo ? 'equal' : $('e-mode').value, values
    });
    const key = editing ? editing.id : (res.id ? 'e' + res.id : null);
    if (key) {
      if ($('e-mood').value) prefs.moods[key] = $('e-mood').value;
      else delete prefs.moods[key];
      savePrefs();
    }
    editing = null; closeModal('exp-modal');
    if (gid !== String(tg)) { gid = String(tg); renderGroups(); }
    await loadGroup();
    toast('Saved');
  });
});
$('part-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'part-err', async () => {
    if (!partTarget) return;
    const maxR = partTarget.amount / 100;
    const a = Math.round(checkAmount($('part-amt').value, 0.01, maxR, 'Payment') * 100);
    await api('/groups/' + gid + '/settlements', 'POST', { from: Number(partTarget.from), to: Number(partTarget.to), amount: a });
    partTarget = null; closeModal('part-modal'); await loadGroup(); toast('Payment recorded');
  });
});
$('part-half').addEventListener('click', () => partTarget && ($('part-amt').value = (Math.round(partTarget.amount / 2) / 100).toFixed(2)));
$('part-full').addEventListener('click', () => partTarget && ($('part-amt').value = (partTarget.amount / 100).toFixed(2)));

$('preset-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'pr-err', async () => {
    const desc = checkLabel($('pr-desc').value, 2, 40, 'Label');
    const amt = Math.round(checkAmount($('pr-amt').value, 1, MAX_RUPEES, 'Amount'));
    if (prefs.presets.length >= 20) throw new Error('You can save up to 20 quick presets.');
    prefs.presets.push({ desc, amt, cat: $('pr-cat').value });
    savePrefs(); ev.target.reset(); closeModal('preset-modal'); renderPresetManager(); renderMine();
    toast('Preset saved');
  });
});
$('rem-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'rm-err', async () => {
    const desc = checkLabel($('rm-desc').value, 2, 40, 'Bill name');
    const amt = Math.round(checkAmount($('rm-amt').value, 1, MAX_RUPEES, 'Amount'));
    const day = parseInt($('rm-day').value, 10);
    if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error('Day must be 1–31.');
    if (prefs.reminders.length >= 20) throw new Error('You can save up to 20 reminders.');
    prefs.reminders.push({ desc, amt, day, cat: $('rm-cat').value });
    savePrefs(); ev.target.reset(); closeModal('rem-modal'); renderReminders(); renderNotifications(); if (me) renderMine();
    toast('Bill reminder added');
  });
});
$('me-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 's-err', async () => {
    const nm = checkName($('s-name').value, NAME_RE, 'Full name', 50);
    const upi = $('s-upi').value.trim();
    if (upi && (upi.length > 80 || !UPI_RE.test(upi))) throw new Error('UPI ID should look like name@bank.');
    const tagline = $('s-tagline').value.trim().slice(0, 80);
    const bRaw = $('s-budget').value.trim();
    if (bRaw) checkAmount(bRaw, 0, MAX_RUPEES, 'Monthly budget');
    await api('/me', 'PATCH', { name: nm, upi });
    prefs.tagline = tagline; savePrefs();
    store.set(uKey('budget'), bRaw || null);
    me = await api('/me');
    show(true); renderMine();
    $('s-err').classList.add('ok'); $('s-err').textContent = 'Profile saved.';
    toast('Profile updated');
  });
});
$('pw-form').addEventListener('submit', ev => {
  ev.preventDefault();
  run(ev.target, 'p-err', async () => {
    const pw = $('p-new').value;
    if (pw.length < 8 || pw.length > 72) throw new Error('New password must be 8–72 characters.');
    const d = await api('/password', 'POST', { current: $('p-old').value, password: pw });
    setToken(d.token); ev.target.reset();
    $('p-err').classList.add('ok'); $('p-err').textContent = 'Password updated. Other sessions signed out.';
    toast('Password updated');
  });
});
$('hist-q').addEventListener('input', renderHistory);
$('hist-cat').addEventListener('change', renderHistory);
$('act-q').addEventListener('input', renderActivity);
$('act-grp').addEventListener('change', renderActivity);

/* ---------- CSV Export Helper (Formula-Injection Safe) ---------- */
function downloadCsv(filename, header, dataRows) {
  const csv = '\ufeff' + [header, ...dataRows].map(r => r.map(csvCell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Delegated Listeners ---------- */
document.addEventListener('input', ev => {
  if (ev.target.id) updateCounter(ev.target.id);
  if (ev.target.matches('input[data-c1]')) { prefs.color = safeHex(ev.target.value); savePrefs(); applyAppearance(true); }
  if (ev.target.matches('input[data-c2]')) { prefs.color2 = safeHex(ev.target.value); savePrefs(); applyAppearance(true); }
  if (ev.target.matches('input[data-c3]')) { prefs.color3 = safeHex(ev.target.value); savePrefs(); applyAppearance(true); }
});
document.addEventListener('change', ev => {
  if (ev.target.matches('input[data-widget]')) {
    const k = ev.target.dataset.widget;
    prefs.widgets[k] = ev.target.checked;
    savePrefs();
    document.querySelectorAll(`input[data-widget="${k}"]`).forEach(i => i.checked = ev.target.checked);
    if (me) renderMine();
  }
  if (ev.target.matches('input[data-cat-budget]')) {
    const cat = ev.target.dataset.catBudget;
    const raw = ev.target.value.trim();
    const num = Math.max(0, Math.min(MAX_RUPEES, Math.round(Number(raw) || 0)));
    if (num > 0) prefs.catBudgets[cat] = num;
    else delete prefs.catBudgets[cat];
    savePrefs();
    if (me) { renderMine(); renderNotifications(); }
    toast(num > 0 ? `${cat} cap set to ₹${num.toLocaleString('en-IN')}` : `${cat} cap cleared`);
  }
});
document.addEventListener('click', async ev => {
  if ($('notif-pop') && !$('notif-pop').hidden && !ev.target.closest('#notif-wrap')) openNotif(false);
  if (ev.target.classList && ev.target.classList.contains('modal-bg')) { closeModal(ev.target.id); return; }
  const tile = ev.target.closest('.stat-tile[data-view]');
  if (tile) { showView(tile.dataset.view); return; }
  const splitRow = ev.target.closest('.hist-item[data-toggle-split]');
  if (splitRow && !ev.target.closest('button')) {
    const det = splitRow.querySelector('.exp-split-detail');
    if (det) det.hidden = !det.hidden;
    return;
  }
  const t = ev.target.closest('button');
  if (!t) return;
  try {
    if (t.dataset.close) closeModal(t.dataset.close);
    else if (t.id === 'cf-cancel') { if (confirmResolver) { const r = confirmResolver; confirmResolver = null; r(false); } closeModal('confirm-modal'); }
    else if (t.id === 'cf-ok') { if (confirmResolver) { const r = confirmResolver; confirmResolver = null; r(true); } closeModal('confirm-modal'); }
    else if (t.dataset.eye) { const i = $(t.dataset.eye), s = i.type === 'password'; i.type = s ? 'text' : 'password'; t.innerHTML = s ? EYE_OFF_ICO : EYE_ICO; }
    else if ('openAi' in t.dataset) openAiDock(true);
    else if (t.dataset.cmdI !== undefined) execCmd(+t.dataset.cmdI);
    else if (t.dataset.view) { openNotif(false); showView(t.dataset.view); }
    else if (t.dataset.aiQ) askAi(t.dataset.aiQ);
    else if (t.dataset.copyMsg !== undefined) { const m = aiHistory[+t.dataset.copyMsg]; if (m) await copyText(m.text, 'Reply copied'); }
    else if (t.dataset.copyHex) await copyText(t.dataset.copyHex, `Copied ${t.dataset.copyHex}`);
    else if ('openDrawer' in t.dataset) openDrawer(true);
    else if ('resetPalette' in t.dataset) {
      const p = PRESETS.find(x => x.id === prefs.preset) || PRESETS[0];
      prefs.preset = p.id; prefs.color = p.a1; prefs.color2 = p.a2; prefs.color3 = p.a3;
      savePrefs(); applyAppearance(true); toast(`Reset to ${p.label}`);
    }
    else if (t.dataset.preset) { const p = PRESETS.find(x => x.id === t.dataset.preset); if (p) { prefs.preset = p.id; prefs.color = p.a1; prefs.color2 = p.a2; prefs.color3 = p.a3; savePrefs(); applyAppearance(true); } }
    else if (t.dataset.color) { prefs.color = safeHex(t.dataset.color); savePrefs(); applyAppearance(true); }
    else if (t.dataset.setTheme) { store.set('risplit.theme', t.dataset.setTheme); setTheme(t.dataset.setTheme); }
    else if (t.dataset.setDensity) { prefs.density = t.dataset.setDensity; savePrefs(); applyAppearance(); }
    else if (t.dataset.setFont) { prefs.font = t.dataset.setFont; savePrefs(); applyAppearance(); }
    else if (t.dataset.setRadius) { prefs.radius = t.dataset.setRadius; savePrefs(); applyAppearance(); }
    else if (t.dataset.avEmoji !== undefined) { prefs.avEmoji = t.dataset.avEmoji; savePrefs(); renderThemeControls(); applyAppearance(); }
    else if (t.dataset.newEm) { newTrEmoji = t.dataset.newEm; renderTrackerEmojiPickers(); }
    else if (t.dataset.editEm) { editTrEmoji = t.dataset.editEm; renderTrackerEmojiPickers(); }
    else if (t.dataset.gid) { editing = null; gid = t.dataset.gid; if (me) store.set(uKey('gid'), gid); if ('jumpManage' in t.dataset) showView('manage'); renderGroups(); await loadGroup(); }
    else if (t.dataset.hf) { histFilter = t.dataset.hf; document.querySelectorAll('#hist-filter button').forEach(b => b.classList.toggle('on', b === t)); renderHistory(); }
    else if (t.dataset.af) { actFilter = t.dataset.af; document.querySelectorAll('#act-filter button').forEach(b => b.classList.toggle('on', b === t)); renderActivity(); }
    else if (t.dataset.period) { period = t.dataset.period; renderMine(); }
    else if (['btn-new-tracker', 'btn-new-tracker-empty', 'btn-new-tracker-dash'].includes(t.id)) openModal('tracker-modal');
    else if (t.id === 'btn-add-child-empty') { $('ch-err').textContent = ''; openModal('child-modal'); }
    else if (t.id === 'btn-tracker-settings') openModal('tset-modal');
    else if ('openExp' in t.dataset) await openExpenseModal(null);
    else if ('addPreset' in t.dataset) openModal('preset-modal');
    else if (t.dataset.usePreset !== undefined) { const p = prefs.presets[+t.dataset.usePreset]; if (p) await openExpenseModal(null, p); }
    else if (t.dataset.delPreset !== undefined) { prefs.presets.splice(+t.dataset.delPreset, 1); savePrefs(); renderPresetManager(); renderMine(); }
    else if (t.dataset.logRem !== undefined) { openNotif(false); const r = prefs.reminders[+t.dataset.logRem]; if (r) await openExpenseModal(null, r); }
    else if (t.dataset.delRem !== undefined) { prefs.reminders.splice(+t.dataset.delRem, 1); savePrefs(); renderReminders(); renderNotifications(); if (me) renderMine(); }
    else if (t.dataset.nudgeCopy !== undefined) {
      const f = cachedFriends[+t.dataset.nudgeCopy];
      if (f && f.net > 0) await copyText(`Hi ${f.name}! Quick reminder from RiSplit — your pending share across our shared trackers is ${fmt(f.net)}.${me && me.upi ? ` You can UPI me at ${me.upi}.` : ''} Thanks!`, `Nudge copied for ${f.name}`);
    }
    else if (t.dataset.nudgeWa !== undefined) {
      const f = cachedFriends[+t.dataset.nudgeWa];
      if (f && f.net > 0) {
        const msg = `Hi ${f.name}! Quick reminder from RiSplit — your pending share across our shared trackers is ${fmt(f.net)}.${me && me.upi ? ` You can UPI me at ${me.upi}.` : ''} Thanks!`;
        window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener,noreferrer');
      }
    }
    else if (t.dataset.edit) { const e = state.entries.find(x => x.id === t.dataset.edit); if (e) await openExpenseModal(e); }
    else if (t.dataset.part !== undefined) {
      const p = settlements()[+t.dataset.part]; if (!p) return;
      partTarget = p;
      $('part-desc').textContent = `${name(p.from)} → ${name(p.to)} (${fmt(p.amount)})`;
      $('part-amt').max = (p.amount / 100).toFixed(2);
      $('part-amt').value = (p.amount / 100).toFixed(2);
      $('part-err').textContent = '';
      openModal('part-modal');
    }
    else if (t.dataset.paid !== undefined) { const p = settlements()[+t.dataset.paid]; if (!p) return; await api('/groups/' + gid + '/settlements', 'POST', { from: Number(p.from), to: Number(p.to), amount: p.amount }); await loadGroup(); toast('Marked as paid'); }
    else if (t.dataset.del) { const e = state.entries.find(x => x.id === t.dataset.del); if (!e || !(await askConfirm('Remove entry?', 'Balances will recalculate immediately.'))) return; await api('/' + (e.type === 'expense' ? 'expenses' : 'settlements') + '/' + e.rid, 'DELETE'); await loadGroup(); toast('Removed'); }
    else if ('csv' in t.dataset) {
      downloadCsv('risplit.csv', ['Date', 'Tracker', 'Description', 'Category', 'Your Share', 'You Paid'], rows.map(r => [dstr(r.ts), r.grp, r.descr, r.cat, r.share / 100, r.paid / 100]));
      toast('CSV exported');
    }
    else if (t.id === 'btn-export-tracker') {
      const g = groups.find(x => String(x.id) === gid);
      downloadCsv(`risplit-${(g ? g.name : 'tracker').replace(/\W+/g, '-')}.csv`, ['Date', 'Type', 'Description', 'Category', 'From', 'To', 'Amount'],
        state.entries.map(e => e.type === 'expense' ? [e.date, 'Expense', e.desc, e.cat, name(e.paidBy), '', e.amount / 100] : [e.date, 'Payment', '', '', name(e.from), name(e.to), e.amount / 100]));
      toast('Tracker CSV exported');
    }
    else if ('share' in t.dataset) window.open('https://wa.me/?text=' + encodeURIComponent('RiSplit settlements:\n' + settlements().map(p => `${name(p.from)} pays ${name(p.to)} ${fmt(p.amount)}`).join('\n')), '_blank', 'noopener,noreferrer');
    else if ('copy' in t.dataset) await copyText('RiSplit settlements:\n' + settlements().map(p => `${name(p.from)} pays ${name(p.to)} ${fmt(p.amount)}`).join('\n'), 'Summary copied');
    // Family actions (all write ops guarded by Parent PIN when in Child Mode!)
    else if (t.dataset.togCat) {
      if (family.role === 'child') return requireParentPin(() => { family.role = 'parent'; saveFamily(); renderFamily(); toast('Parent Mode unlocked — tap category to toggle.'); });
      const [cid, cat] = t.dataset.togCat.split(':'), c = family.children.find(x => x.id === cid);
      if (c) { c.blocked = (c.blocked || []).includes(cat) ? c.blocked.filter(x => x !== cat) : [...(c.blocked || []), cat]; saveFamily(); renderFamily(); toast(`${cat} ${c.blocked.includes(cat) ? 'blocked' : 'allowed'} for ${c.name}`); }
    } else if (t.dataset.bonus) {
      if (family.role === 'child') return requireParentPin(() => { family.role = 'parent'; saveFamily(); renderFamily(); toast('Parent Mode unlocked'); });
      const c = family.children.find(x => x.id === t.dataset.bonus);
      if (c) { c.allowance = Math.min(500000, c.allowance + 200); saveFamily(); renderFamily(); if (me) renderMine(); toast(`+₹200 allowance added for ${c.name}`); }
    } else if (t.dataset.delChild) {
      if (family.role === 'child') return requireParentPin(() => { family.role = 'parent'; saveFamily(); renderFamily(); });
      if (await askConfirm('Remove child profile?', 'This removes the local profile and its approval alerts.')) {
        family.children = family.children.filter(x => x.id !== t.dataset.delChild);
        family.approvals = family.approvals.filter(a => a.childId !== t.dataset.delChild);
        saveFamily(); renderFamily(); renderNotifications(); if (me) renderMine();
      }
    } else if (t.dataset.shareChild) {
      const c = family.children.find(x => x.id === t.dataset.shareChild);
      if (c) {
        const pct = Math.round(c.spentMonth / Math.max(1, c.allowance) * 100);
        await copyText(`${c.name} — RiSplit Family Report: ₹${c.spentMonth} / ₹${c.allowance} (${pct}%). Blocked: ${(c.blocked || []).join(', ') || 'None'}.`, 'Child report copied');
      }
    } else if (t.dataset.apYes) {
      if (family.role === 'child') return requireParentPin(() => { family.role = 'parent'; saveFamily(); renderFamily(); });
      const a = family.approvals.find(x => x.id === t.dataset.apYes), c = a && family.children.find(x => x.id === a.childId);
      if (c) { c.spentMonth += a.amt; c.spentToday += a.amt; c.history = c.history || []; c.history.unshift({ desc: a.desc, cat: a.cat, amt: a.amt, ts: a.ts, status: 'ok' }); }
      family.approvals = family.approvals.filter(x => x.id !== t.dataset.apYes);
      saveFamily(); renderFamily(); renderNotifications(); if (me) renderMine(); toast('Approved');
    } else if (t.dataset.apNo) {
      if (family.role === 'child') return requireParentPin(() => { family.role = 'parent'; saveFamily(); renderFamily(); });
      family.approvals = family.approvals.filter(x => x.id !== t.dataset.apNo);
      saveFamily(); renderFamily(); renderNotifications(); toast('Declined');
    }
  } catch (e) { toast(e.message); }
});

document.addEventListener('keydown', ev => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
    if (me) { ev.preventDefault(); openCmdPalette(); }
    return;
  }
  if (ev.key === 'Escape') {
    openDrawer(false);
    openAiDock(false);
    openNotif(false);
    const o = [...document.querySelectorAll('.modal-bg:not([hidden])')].pop();
    if (o) closeModal(o.id);
    return;
  }
  if (!me || ev.target.matches('input,select,textarea')) return;
  if (ev.key.toLowerCase() === 'n') { ev.preventDefault(); openExpenseModal(null); }
  else if (ev.key.toLowerCase() === 'm' && curView !== 'ai') { ev.preventDefault(); openAiDock($('ai-dock').hidden); }
  else if (ev.key === '/' && $('global-q').offsetParent !== null) { ev.preventDefault(); $('global-q').focus(); }
});
$('theme').addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  store.set('risplit.theme', t);
  setTheme(t);
});

/* ---------- Init ---------- */
const cOpts = Object.keys(CAT_META).map(c => `<option>${c}</option>`).join('');
['q-cat', 'pr-cat', 'rm-cat', 'ce-cat'].forEach(id => $(id).innerHTML = cOpts);
$('hist-cat').innerHTML = '<option value="all">All categories</option>' + cOpts;
document.querySelectorAll('.pw-eye').forEach(b => b.innerHTML = EYE_ICO);
renderThemeControls();
applyAppearance();
renderMintoMascots('idle');
setTheme(store.get('risplit.theme') || store.get('hisaab.theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
boot();
