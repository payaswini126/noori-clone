import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { decide, describeChange, loosens, type Change, type Device, type Policy, type Schedule } from './engine.js';
import { CATEGORIES, DEVICES, DOMAINS, NEUTRAL, RULES, SCHEDULES, TRAFFIC } from './seed.js';

export interface Settings { accountability: boolean; partnerName: string; partnerEmail: string; safeSearch: boolean; timeZone: string }

function defaultPath() {
  if (process.env.DB_PATH) return process.env.DB_PATH;
  // Vercel functions can only write to /tmp; locally keep the file next to the server.
  if (process.env.VERCEL) return '/tmp/noorly.db';
  return path.resolve(process.cwd(), 'data', 'noorly.db');
}

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;
  const file = defaultPath();
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new Database(file);
  db.pragma('journal_mode = WAL');
  migrate(db);
  const n = db.prepare('SELECT COUNT(*) AS n FROM categories').get() as { n: number };
  if (n.n === 0) seed(db);
  return db;
}

/** Drop everything and seed fresh demo data (used by "Reset demo" and tests). */
export function resetDemo(now = new Date()) {
  const d = getDb();
  d.exec('DELETE FROM categories; DELETE FROM domains; DELETE FROM rules; DELETE FROM schedules; DELETE FROM devices; DELETE FROM requests; DELETE FROM queries; DELETE FROM settings;');
  seed(d, now);
}

function migrate(d: Database.Database) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT, emoji TEXT, color TEXT, enabled INTEGER, sort INTEGER);
    CREATE TABLE IF NOT EXISTS domains (domain TEXT PRIMARY KEY, category TEXT);
    CREATE TABLE IF NOT EXISTS rules (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, domain TEXT, created_at TEXT);
    CREATE TABLE IF NOT EXISTS schedules (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, days TEXT, start TEXT, end TEXT, categories TEXT, enabled INTEGER);
    CREATE TABLE IF NOT EXISTS devices (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, platform TEXT, dns_id TEXT UNIQUE, protected INTEGER, last_seen TEXT);
    CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY AUTOINCREMENT, change TEXT, summary TEXT, reason TEXT, status TEXT, created_at TEXT, decided_at TEXT);
    CREATE TABLE IF NOT EXISTS queries (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, domain TEXT, device_id INTEGER, verdict TEXT, category TEXT, reason TEXT);
    CREATE INDEX IF NOT EXISTS queries_at ON queries(at);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
  `);
}

function mulberry32(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function seed(d: Database.Database, now = new Date()) {
  const tx = d.transaction(() => {
    const ic = d.prepare('INSERT INTO categories VALUES (?,?,?,?,?,?)');
    CATEGORIES.forEach((c, i) => ic.run(c.id, c.name, c.emoji, c.color, c.enabled ? 1 : 0, i));
    const idm = d.prepare('INSERT OR REPLACE INTO domains VALUES (?,?)');
    for (const [cat, list] of Object.entries(DOMAINS)) list.forEach((x) => idm.run(x, cat));
    const ir = d.prepare('INSERT INTO rules (type, domain, created_at) VALUES (?,?,?)');
    RULES.forEach((r) => ir.run(r.type, r.domain, now.toISOString()));
    const is = d.prepare('INSERT INTO schedules (name, days, start, end, categories, enabled) VALUES (?,?,?,?,?,?)');
    SCHEDULES.forEach((s) => is.run(s.name, JSON.stringify(s.days), s.start, s.end, JSON.stringify(s.categories), s.enabled ? 1 : 0));
    const idv = d.prepare('INSERT INTO devices (name, platform, dns_id, protected, last_seen) VALUES (?,?,?,?,?)');
    DEVICES.forEach((x, i) => idv.run(x.name, x.platform, x.dnsId, 1, new Date(now.getTime() - i * 7 * 60000).toISOString()));
    const st = d.prepare('INSERT INTO settings VALUES (?,?)');
    const settings: Settings = { accountability: true, partnerName: 'Aarav (brother)', partnerEmail: 'aarav@example.com', safeSearch: true, timeZone: 'Asia/Kolkata' };
    for (const [k, v] of Object.entries(settings)) st.run(k, JSON.stringify(v));
  });
  tx();

  // Requests: one pending, a little history.
  const policy = getPolicy();
  const ireq = d.prepare('INSERT INTO requests (change, summary, reason, status, created_at, decided_at) VALUES (?,?,?,?,?,?)');
  const mk = (c: Change, reason: string, status: string, agoMin: number) =>
    ireq.run(JSON.stringify(c), describeChange(c, policy), reason, status, new Date(now.getTime() - agoMin * 60000).toISOString(), status === 'pending' ? null : new Date(now.getTime() - (agoMin - 9) * 60000).toISOString());
  mk({ kind: 'rule.add', type: 'allow', domain: 'reddit.com' }, 'Need r/learnprogramming for a bug I am stuck on', 'pending', 12);
  mk({ kind: 'category', id: 'social', enabled: false }, 'Want to scroll for a bit', 'denied', 320);
  mk({ kind: 'schedule.toggle', id: 3, enabled: false }, 'Exam got moved, no longer needed', 'approved', 1500);

  // 24h of synthetic resolver traffic, decided by the real engine at each timestamp.
  const rnd = mulberry32(20261207);
  const total = TRAFFIC.reduce((s, [, w]) => s + w, 0);
  const devices = listDevices();
  const iq = d.prepare('INSERT INTO queries (at, domain, device_id, verdict, category, reason) VALUES (?,?,?,?,?,?)');
  const tz = 'Asia/Kolkata';
  d.transaction(() => {
    for (let i = 0; i < 900; i++) {
      const at = new Date(now.getTime() - Math.floor(rnd() * 24 * 3600 * 1000));
      const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(at));
      if ((hour >= 1 && hour < 6) && rnd() < 0.8) continue; // quiet night
      let pick = rnd() * total, dom = TRAFFIC[0][0];
      for (const [x, w] of TRAFFIC) { pick -= w; if (pick <= 0) { dom = x; break; } }
      const dev = devices[Math.floor(rnd() * devices.length)];
      const r = decide(dom, policy, at, tz, dev);
      iq.run(at.toISOString(), r.domain, dev.id, r.verdict, r.category, r.reason);
    }
  })();
}

const bool = (v: unknown) => v === 1 || v === true;

export function getSettings(): Settings {
  const rows = getDb().prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const s: Record<string, unknown> = {};
  rows.forEach((r) => (s[r.key] = JSON.parse(r.value)));
  return { accountability: true, partnerName: '', partnerEmail: '', safeSearch: true, timeZone: 'Asia/Kolkata', ...s } as Settings;
}

export function updateSettings(p: Partial<Settings>) {
  const st = getDb().prepare('INSERT OR REPLACE INTO settings VALUES (?,?)');
  for (const [k, v] of Object.entries(p)) if (v !== undefined) st.run(k, JSON.stringify(v));
}

export function listSchedules(): Schedule[] {
  return (getDb().prepare('SELECT * FROM schedules ORDER BY id').all() as any[]).map((s) => ({
    id: s.id, name: s.name, days: JSON.parse(s.days), start: s.start, end: s.end, categories: JSON.parse(s.categories), enabled: bool(s.enabled),
  }));
}

export function listDevices(): (Device & { lastSeen: string })[] {
  return (getDb().prepare('SELECT * FROM devices ORDER BY id').all() as any[]).map((x) => ({
    id: x.id, name: x.name, platform: x.platform, dnsId: x.dns_id, protected: bool(x.protected), lastSeen: x.last_seen,
  }));
}

export function getPolicy(): Policy {
  const d = getDb();
  const categories = (d.prepare('SELECT * FROM categories ORDER BY sort').all() as any[]).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, color: c.color, enabled: bool(c.enabled) }));
  const domainCategory: Record<string, string> = {};
  (d.prepare('SELECT * FROM domains').all() as any[]).forEach((r) => (domainCategory[r.domain] = r.category));
  const rules = d.prepare('SELECT id, type, domain FROM rules ORDER BY id').all() as Policy['rules'];
  return { categories, domainCategory, rules, schedules: listSchedules(), safeSearch: getSettings().safeSearch };
}

export function applyChange(c: Change) {
  const d = getDb();
  switch (c.kind) {
    case 'category': d.prepare('UPDATE categories SET enabled=? WHERE id=?').run(c.enabled ? 1 : 0, c.id); break;
    case 'rule.add': {
      d.prepare('DELETE FROM rules WHERE domain=?').run(c.domain);
      d.prepare('INSERT INTO rules (type, domain, created_at) VALUES (?,?,?)').run(c.type, c.domain, new Date().toISOString());
      break;
    }
    case 'rule.remove': d.prepare('DELETE FROM rules WHERE id=?').run(c.id); break;
    case 'schedule.toggle': d.prepare('UPDATE schedules SET enabled=? WHERE id=?').run(c.enabled ? 1 : 0, c.id); break;
    case 'schedule.remove': d.prepare('DELETE FROM schedules WHERE id=?').run(c.id); break;
    case 'device.protect': d.prepare('UPDATE devices SET protected=? WHERE id=?').run(c.protected ? 1 : 0, c.id); break;
    case 'safeSearch': updateSettings({ safeSearch: c.enabled }); break;
  }
}

export type SubmitResult = { applied: true } | { applied: false; requestId: number; summary: string };

/** Tightening applies at once; loosening becomes a request for the accountability partner. */
export function submitChange(c: Change, reason = ''): SubmitResult {
  const policy = getPolicy();
  if (getSettings().accountability && loosens(c, policy)) {
    const summary = describeChange(c, policy, listDevices());
    const r = getDb().prepare('INSERT INTO requests (change, summary, reason, status, created_at) VALUES (?,?,?,?,?)').run(JSON.stringify(c), summary, reason, 'pending', new Date().toISOString());
    return { applied: false, requestId: Number(r.lastInsertRowid), summary };
  }
  applyChange(c);
  return { applied: true };
}

export function listRequests() {
  return (getDb().prepare('SELECT * FROM requests ORDER BY CASE status WHEN \'pending\' THEN 0 ELSE 1 END, created_at DESC').all() as any[]).map((r) => ({
    id: r.id, change: JSON.parse(r.change) as Change, summary: r.summary, reason: r.reason, status: r.status as 'pending' | 'approved' | 'denied', createdAt: r.created_at, decidedAt: r.decided_at,
  }));
}

export function decideRequest(id: number, approve: boolean) {
  const d = getDb();
  const r = d.prepare('SELECT * FROM requests WHERE id=?').get(id) as any;
  if (!r) return { error: 'Request not found', status: 404 } as const;
  if (r.status !== 'pending') return { error: `Request already ${r.status}`, status: 409 } as const;
  if (approve) applyChange(JSON.parse(r.change));
  d.prepare('UPDATE requests SET status=?, decided_at=? WHERE id=?').run(approve ? 'approved' : 'denied', new Date().toISOString(), id);
  return { ok: true } as const;
}

export function addDevice(name: string, platform: string) {
  const id = Math.random().toString(36).slice(2, 8).padEnd(6, 'x');
  const r = getDb().prepare('INSERT INTO devices (name, platform, dns_id, protected, last_seen) VALUES (?,?,?,?,?)').run(name, platform, id, 1, null);
  return listDevices().find((x) => x.id === Number(r.lastInsertRowid))!;
}

export function addSchedule(s: Omit<Schedule, 'id'>) {
  const r = getDb().prepare('INSERT INTO schedules (name, days, start, end, categories, enabled) VALUES (?,?,?,?,?,?)').run(s.name, JSON.stringify(s.days), s.start, s.end, JSON.stringify(s.categories), s.enabled ? 1 : 0);
  return Number(r.lastInsertRowid);
}

export function resolve(domain: string, deviceId: number | undefined, at = new Date()) {
  const devices = listDevices();
  const dev = devices.find((x) => x.id === deviceId) ?? devices[0];
  const s = getSettings();
  const r = decide(domain, getPolicy(), at, s.timeZone, dev);
  if (r.reason !== 'Not a valid domain') {
    // The log is stamped with the real time even when the decision was simulated for another moment.
    const now = new Date().toISOString();
    const simulated = Math.abs(at.getTime() - Date.now()) > 60000;
    getDb().prepare('INSERT INTO queries (at, domain, device_id, verdict, category, reason) VALUES (?,?,?,?,?,?)').run(now, r.domain, dev?.id ?? null, r.verdict, r.category, simulated ? `${r.reason} (simulated time)` : r.reason);
    if (dev) getDb().prepare('UPDATE devices SET last_seen=? WHERE id=?').run(now, dev.id);
  }
  return { ...r, device: dev ? { id: dev.id, name: dev.name } : null, at: at.toISOString() };
}

export function recentQueries(limit = 40) {
  return getDb().prepare(`SELECT q.id, q.at, q.domain, q.verdict, q.category, q.reason, d.name AS device FROM queries q LEFT JOIN devices d ON d.id=q.device_id ORDER BY q.at DESC LIMIT ?`).all(limit);
}

export function stats(now = new Date()) {
  const d = getDb();
  const since = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  const rows = d.prepare('SELECT at, verdict, category, domain FROM queries WHERE at >= ? AND at <= ?').all(since, now.toISOString()) as { at: string; verdict: string; category: string | null; domain: string }[];
  const tz = getSettings().timeZone;
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' });
  const nowHour = Number(fmt.format(now));
  const hours = Array.from({ length: 24 }, (_, i) => ({ hour: (nowHour - 23 + i + 24) % 24, total: 0, blocked: 0 }));
  const byCat: Record<string, number> = {}, byDomain: Record<string, number> = {};
  let blocked = 0, safe = 0;
  for (const r of rows) {
    const diffH = Math.floor((now.getTime() - new Date(r.at).getTime()) / 3600000);
    const slot = hours[Math.min(23, Math.max(0, 23 - diffH))];
    slot.total++;
    if (r.verdict === 'BLOCKED') { slot.blocked++; blocked++; byCat[r.category ?? 'custom'] = (byCat[r.category ?? 'custom'] ?? 0) + 1; byDomain[r.domain] = (byDomain[r.domain] ?? 0) + 1; }
    if (r.verdict === 'SAFE_SEARCH') safe++;
  }
  const policy = getPolicy();
  const clock = new Date();
  return {
    total: rows.length, blocked, safeSearch: safe, blockRate: rows.length ? Math.round((blocked / rows.length) * 1000) / 10 : 0,
    hours,
    byCategory: Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n, name: policy.categories.find((c) => c.id === id)?.name ?? 'Custom blocklist' })),
    topBlocked: Object.entries(byDomain).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([domain, n]) => ({ domain, n })),
    devices: listDevices().length,
    pending: (d.prepare("SELECT COUNT(*) AS n FROM requests WHERE status='pending'").get() as { n: number }).n,
    generatedAt: clock.toISOString(),
  };
}
