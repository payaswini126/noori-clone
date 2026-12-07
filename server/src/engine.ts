/**
 * Pure filtering engine: decides what a DNS resolver would answer for a domain
 * on a given device at a given moment. No I/O, so it is easy to unit-test.
 */
export type Verdict = 'BLOCKED' | 'ALLOWED' | 'SAFE_SEARCH';

export interface Category { id: string; name: string; emoji: string; color: string; enabled: boolean }
export interface CustomRule { id: number; type: 'block' | 'allow'; domain: string }
export interface Schedule { id: number; name: string; days: number[]; start: string; end: string; categories: string[]; enabled: boolean }
export interface Device { id: number; name: string; platform: string; dnsId: string; protected: boolean }

export interface Policy {
  categories: Category[];
  domainCategory: Record<string, string>; // root domain -> category id
  rules: CustomRule[];
  schedules: Schedule[];
  safeSearch: boolean;
}

export interface Decision { domain: string; verdict: Verdict; category: string | null; reason: string; schedule?: string }

export const SAFE_SEARCH_ENGINES = ['google.com', 'bing.com', 'duckduckgo.com', 'youtube.com'];

/** Lower-case, strip scheme, path, port and a leading "www.". Returns '' if not a plausible hostname. */
export function normalizeDomain(input: string): string {
  let d = String(input || '').trim().toLowerCase();
  d = d.replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].split(':')[0].replace(/\.$/, '');
  if (d.startsWith('www.')) d = d.slice(4);
  if (!/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d)) return '';
  return d;
}

/** True if `domain` equals `rule` or is a subdomain of it. */
export function matches(domain: string, rule: string): boolean {
  return domain === rule || domain.endsWith('.' + rule);
}

export function lookupCategory(domain: string, map: Record<string, string>): string | null {
  const parts = domain.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const cand = parts.slice(i).join('.');
    if (map[cand]) return map[cand];
  }
  return null;
}

/** Weekday (0=Sun) and minutes-after-midnight for an instant in an IANA zone. */
export function localClock(at: Date, timeZone: string): { day: number; minutes: number } {
  let tz = timeZone;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { tz = 'Asia/Kolkata'; }
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { day, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

export const toMinutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** Is the schedule active at this local clock? Handles windows that cross midnight (e.g. 22:00-06:00). */
export function scheduleActive(s: Schedule, clock: { day: number; minutes: number }): boolean {
  if (!s.enabled) return false;
  const start = toMinutes(s.start), end = toMinutes(s.end);
  if (start === end) return s.days.includes(clock.day); // all day
  if (start < end) return s.days.includes(clock.day) && clock.minutes >= start && clock.minutes < end;
  // overnight: active late on a scheduled day, or early on the day after a scheduled day
  if (clock.minutes >= start) return s.days.includes(clock.day);
  if (clock.minutes < end) return s.days.includes((clock.day + 6) % 7);
  return false;
}

export function decide(rawDomain: string, policy: Policy, at: Date, timeZone = 'Asia/Kolkata', device?: Device): Decision {
  const domain = normalizeDomain(rawDomain);
  if (!domain) return { domain: rawDomain, verdict: 'ALLOWED', category: null, reason: 'Not a valid domain' };
  const category = lookupCategory(domain, policy.domainCategory);

  if (device && !device.protected) return { domain, verdict: 'ALLOWED', category, reason: `Protection paused on ${device.name}` };

  const block = policy.rules.find((r) => r.type === 'block' && matches(domain, r.domain));
  if (block) return { domain, verdict: 'BLOCKED', category, reason: `On your blocklist (${block.domain})` };
  const allow = policy.rules.find((r) => r.type === 'allow' && matches(domain, r.domain));
  if (allow) return { domain, verdict: 'ALLOWED', category, reason: `On your allowlist (${allow.domain})` };

  if (category) {
    const cat = policy.categories.find((c) => c.id === category);
    if (cat?.enabled) return { domain, verdict: 'BLOCKED', category, reason: `${cat.name} filter is on` };
    const clock = localClock(at, timeZone);
    const active = policy.schedules.find((s) => s.categories.includes(category) && scheduleActive(s, clock));
    if (active) return { domain, verdict: 'BLOCKED', category, reason: `Schedule "${active.name}" is active`, schedule: active.name };
  }
  if (policy.safeSearch && SAFE_SEARCH_ENGINES.some((e) => matches(domain, e)))
    return { domain, verdict: 'SAFE_SEARCH', category, reason: 'Rewritten to the SafeSearch / Restricted endpoint' };
  return { domain, verdict: 'ALLOWED', category, reason: category ? 'Category not filtered right now' : 'Uncategorised domain' };
}

/** Changes that loosen protection need an accountability partner's approval. */
export type Change =
  | { kind: 'category'; id: string; enabled: boolean }
  | { kind: 'rule.add'; type: 'block' | 'allow'; domain: string }
  | { kind: 'rule.remove'; id: number }
  | { kind: 'schedule.toggle'; id: number; enabled: boolean }
  | { kind: 'schedule.remove'; id: number }
  | { kind: 'device.protect'; id: number; protected: boolean }
  | { kind: 'safeSearch'; enabled: boolean };

export function loosens(change: Change, policy: Policy): boolean {
  switch (change.kind) {
    case 'category': return !change.enabled && !!policy.categories.find((c) => c.id === change.id)?.enabled;
    case 'rule.add': return change.type === 'allow';
    case 'rule.remove': return policy.rules.find((r) => r.id === change.id)?.type === 'block';
    case 'schedule.toggle': return !change.enabled;
    case 'schedule.remove': return true;
    case 'device.protect': return !change.protected;
    case 'safeSearch': return !change.enabled;
  }
}

export function describeChange(change: Change, policy: Policy, devices: Device[] = []): string {
  switch (change.kind) {
    case 'category': return `${change.enabled ? 'Turn on' : 'Turn off'} the ${policy.categories.find((c) => c.id === change.id)?.name ?? change.id} filter`;
    case 'rule.add': return `${change.type === 'allow' ? 'Allow' : 'Block'} ${change.domain}`;
    case 'rule.remove': { const r = policy.rules.find((x) => x.id === change.id); return `Remove ${r?.domain ?? 'rule'} from the ${r?.type ?? ''}list`; }
    case 'schedule.toggle': return `${change.enabled ? 'Resume' : 'Pause'} schedule "${policy.schedules.find((s) => s.id === change.id)?.name ?? change.id}"`;
    case 'schedule.remove': return `Delete schedule "${policy.schedules.find((s) => s.id === change.id)?.name ?? change.id}"`;
    case 'device.protect': return `${change.protected ? 'Resume' : 'Pause'} protection on ${devices.find((d) => d.id === change.id)?.name ?? 'device'}`;
    case 'safeSearch': return `${change.enabled ? 'Enforce' : 'Stop enforcing'} SafeSearch`;
  }
}
