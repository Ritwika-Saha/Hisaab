#!/usr/bin/env node
/**
 * Reusable CLI seed script for populating any RiSplit instance (local or Render)
 * with realistic trackers and multi-category expenses.
 *
 * Usage:
 *   APP_URL=http://localhost:3000 SEED_EMAIL=you@example.com SEED_PASSWORD=yourpass node backend/seed.js
 */
'use strict';

const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
const EMAIL = process.env.SEED_EMAIL;
const PASSWORD = process.env.SEED_PASSWORD;

if (!EMAIL || !PASSWORD) {
  console.error('Usage: APP_URL=http://localhost:3000 SEED_EMAIL=you@example.com SEED_PASSWORD=yourpass node backend/seed.js');
  process.exit(1);
}

async function api(path, method = 'GET', body, token) {
  const res = await fetch(`${APP_URL}/api${path}`, {
    method,
    headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: `Bearer ${token}` } : {}),
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} failed (${res.status}): ${data.error || 'Unknown error'}`);
  return data;
}

(async () => {
  console.log(`Connecting to ${APP_URL} as ${EMAIL}...`);
  const { token } = await api('/login', 'POST', { email: EMAIL, password: PASSWORD });
  const me = await api('/me', 'GET', null, token);
  const uid = Number(me.id);

  const trackers = [
    { key: 'solo', name: 'Personal Monthly', type: 'individual' },
    { key: 'trip', name: 'Goa Trip', type: 'team' },
    { key: 'flat', name: 'Flat 302', type: 'team' },
    { key: 'office', name: 'Office Lunches', type: 'team' }
  ];

  const existing = await api('/groups', 'GET', null, token);
  const ids = {};
  for (const t of trackers) {
    const found = existing.find(g => g.name.toLowerCase() === t.name.toLowerCase());
    if (found) {
      ids[t.key] = found.id;
      console.log(`Using existing tracker: ${t.name} (#${found.id})`);
    } else {
      const created = await api('/groups', 'POST', { name: t.name, type: t.type }, token);
      ids[t.key] = created.id;
      console.log(`Created tracker: ${t.name} (#${created.id})`);
    }
  }

  const samples = [
    ['solo', 'Weekly Groceries', 'Groceries', 185000],
    ['solo', 'Specialty Coffee & Croissant', 'Food', 48000],
    ['solo', 'Metro & Cab Commute', 'Travel', 62000],
    ['solo', 'Running Shoes', 'Shopping', 385000],
    ['solo', 'Health Checkup & Vitamins', 'Health', 145000],
    ['solo', 'IMAX Movie & Popcorn', 'Fun', 118000],
    ['solo', 'Skincare & Pharmacy', 'Health', 129000],
    ['solo', 'Weekend Brunch', 'Food', 135000],
    ['trip', 'Beach Shack Dinner', 'Food', 480000],
    ['trip', 'Scooter Rental & Fuel', 'Travel', 220000],
    ['trip', 'Sunset Boat Cruise', 'Fun', 360000],
    ['trip', 'Airport Cab Split', 'Travel', 180000],
    ['flat', 'Monthly Flat Rent', 'Rent', 2700000],
    ['flat', 'JioFiber Broadband', 'Bills', 149700],
    ['flat', 'Electricity & Water Bill', 'Bills', 345000],
    ['flat', 'Zepto Weekly Groceries', 'Groceries', 249000],
    ['flat', 'Housekeeping Supplies', 'Other', 135000],
    ['office', 'Sushi Team Lunch', 'Food', 210000],
    ['office', 'Biryani Friday Lunch', 'Food', 165000],
    ['office', 'Artisan Cold Brews', 'Food', 75000]
  ];

  for (const [key, desc, cat, amount] of samples) {
    await api(`/groups/${ids[key]}/expenses`, 'POST', {
      desc, cat, amount, paidBy: uid, split: [uid], mode: 'equal', values: {}
    }, token);
  }
  console.log(`Seeded ${samples.length} expenses across ${trackers.length} trackers successfully.`);
})().catch(err => {
  console.error(err.message);
  process.exit(1);
});
