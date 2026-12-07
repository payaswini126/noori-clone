import express, { type NextFunction, type Request, type Response } from 'express';
import { normalizeDomain, type Change } from './engine.js';
import {
  addDevice, addSchedule, decideRequest, getDb, getPolicy, getSettings, listDevices, listRequests,
  recentQueries, resetDemo, resolve, stats, submitChange, updateSettings,
} from './db.js';
import { createSync, type SyncDb } from './wsync.js';

const bad = (res: Response, msg: string, status = 400) => res.status(status).json({ error: msg });
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Validate a client-sent change; returns null if malformed. */
function parseChange(b: any): Change | null {
  if (!b || typeof b !== 'object') return null;
  const policy = getPolicy();
  switch (b.kind) {
    case 'category': return policy.categories.some((c) => c.id === b.id) && typeof b.enabled === 'boolean' ? { kind: 'category', id: b.id, enabled: b.enabled } : null;
    case 'rule.add': { const domain = normalizeDomain(b.domain); return domain && (b.type === 'block' || b.type === 'allow') ? { kind: 'rule.add', type: b.type, domain } : null; }
    case 'rule.remove': return Number.isInteger(b.id) && policy.rules.some((r) => r.id === b.id) ? { kind: 'rule.remove', id: b.id } : null;
    case 'schedule.toggle': return Number.isInteger(b.id) && typeof b.enabled === 'boolean' && policy.schedules.some((s) => s.id === b.id) ? { kind: 'schedule.toggle', id: b.id, enabled: b.enabled } : null;
    case 'schedule.remove': return Number.isInteger(b.id) && policy.schedules.some((s) => s.id === b.id) ? { kind: 'schedule.remove', id: b.id } : null;
    case 'device.protect': return Number.isInteger(b.id) && typeof b.protected === 'boolean' && listDevices().some((d) => d.id === b.id) ? { kind: 'device.protect', id: b.id, protected: b.protected } : null;
    case 'safeSearch': return typeof b.enabled === 'boolean' ? { kind: 'safeSearch', enabled: b.enabled } : null;
    default: return null;
  }
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // The demo household is one shared dataset; wsync keeps each browser's copy consistent across
  // serverless instances (every instance has its own /tmp SQLite file; see wsync.ts).
  app.use(createSync({
    db: () => getDb() as unknown as SyncDb,
    wsOf: () => 'household',
    tables: ['categories', 'domains', 'rules', 'schedules', 'devices', 'requests', 'queries', 'settings'].map((name) => ({ name })),
  }).middleware);
  app.use(express.json({ limit: '50kb' }));
  app.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  app.use((_req, _res, next) => { getDb(); next(); }); // lazy init + seed (cold starts on Vercel)

  const api = express.Router();
  api.get('/health', (_req, res) => res.json({ status: 'ok', service: 'noorly-api' }));

  api.get('/state', (_req, res) => {
    const p = getPolicy();
    const counts: Record<string, number> = {};
    Object.values(p.domainCategory).forEach((c) => (counts[c] = (counts[c] ?? 0) + 1));
    res.json({
      categories: p.categories.map((c) => ({ ...c, domains: counts[c.id] ?? 0, sample: Object.entries(p.domainCategory).filter(([, v]) => v === c.id).slice(0, 4).map(([k]) => k) })),
      rules: p.rules, schedules: p.schedules, devices: listDevices(), settings: getSettings(), requests: listRequests(),
    });
  });

  api.get('/stats', (_req, res) => res.json(stats()));
  api.get('/queries', (req, res) => res.json(recentQueries(Math.min(200, Number(req.query.limit) || 40))));

  /** The resolver: what would a device get for this domain right now (or at ?at=ISO)? */
  api.post('/resolve', (req, res) => {
    const domain = String(req.body?.domain ?? '');
    if (!normalizeDomain(domain)) return bad(res, 'Enter a domain like instagram.com');
    const at = req.body?.at ? new Date(req.body.at) : new Date();
    if (Number.isNaN(at.getTime())) return bad(res, 'Invalid time');
    res.json(resolve(domain, req.body?.deviceId ? Number(req.body.deviceId) : undefined, at));
  });

  api.post('/changes', (req, res) => {
    const change = parseChange(req.body?.change);
    if (!change) return bad(res, 'Invalid change');
    const reason = String(req.body?.reason ?? '').slice(0, 200);
    res.json(submitChange(change, reason));
  });

  api.post('/requests/:id/:decision(approve|deny)', (req, res) => {
    const r = decideRequest(Number(req.params.id), req.params.decision === 'approve');
    if ('error' in r) return bad(res, r.error!, r.status);
    res.json(r);
  });

  api.post('/devices', (req, res) => {
    const name = String(req.body?.name ?? '').trim().slice(0, 40);
    const platform = String(req.body?.platform ?? '');
    if (!name) return bad(res, 'Give the device a name');
    if (!['iOS', 'iPadOS', 'Android', 'Windows', 'macOS', 'Router'].includes(platform)) return bad(res, 'Unknown platform');
    res.status(201).json(addDevice(name, platform));
  });

  api.post('/schedules', (req, res) => {
    const b = req.body ?? {};
    const name = String(b.name ?? '').trim().slice(0, 40);
    const days = Array.isArray(b.days) ? [...new Set(b.days.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))] as number[] : [];
    const cats = getPolicy().categories.map((c) => c.id);
    const categories = Array.isArray(b.categories) ? b.categories.filter((c: unknown) => cats.includes(String(c))) : [];
    if (!name) return bad(res, 'Name the schedule');
    if (!days.length) return bad(res, 'Pick at least one day');
    if (!HHMM.test(b.start) || !HHMM.test(b.end)) return bad(res, 'Times must be HH:MM');
    if (!categories.length) return bad(res, 'Pick at least one category');
    res.status(201).json({ id: addSchedule({ name, days, start: b.start, end: b.end, categories, enabled: true }) });
  });

  api.patch('/settings', (req, res) => {
    const b = req.body ?? {};
    const s = getSettings();
    // Turning accountability off is itself a loosening change, so it is not allowed from here while a partner is set.
    if (b.accountability === false && s.accountability) return bad(res, 'Your accountability partner has to remove themselves', 403);
    updateSettings({
      accountability: b.accountability === true ? true : undefined,
      partnerName: typeof b.partnerName === 'string' ? b.partnerName.slice(0, 40) : undefined,
      partnerEmail: typeof b.partnerEmail === 'string' ? b.partnerEmail.slice(0, 80) : undefined,
    });
    res.json(getSettings());
  });

  api.post('/reset', (_req, res) => { resetDemo(); res.json({ ok: true }); });
  api.use((_req, res) => bad(res, 'Not found', 404));

  app.use('/api', api);
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });
  return app;
}

// The Express app is default-exported (no listen()); api/index.ts (the Vercel Function) imports it.
const app = createApp();
export default app;
