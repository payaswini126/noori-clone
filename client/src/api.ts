import { syncFetch } from './wsync';
export type Verdict = 'BLOCKED' | 'ALLOWED' | 'SAFE_SEARCH';
export interface Category { id: string; name: string; emoji: string; color: string; enabled: boolean; domains: number; sample: string[] }
export interface Rule { id: number; type: 'block' | 'allow'; domain: string }
export interface Schedule { id: number; name: string; days: number[]; start: string; end: string; categories: string[]; enabled: boolean }
export interface Device { id: number; name: string; platform: string; dnsId: string; protected: boolean; lastSeen: string | null }
export interface Settings { accountability: boolean; partnerName: string; partnerEmail: string; safeSearch: boolean; timeZone: string }
export interface Req { id: number; summary: string; reason: string; status: 'pending' | 'approved' | 'denied'; createdAt: string; decidedAt: string | null }
export interface State { categories: Category[]; rules: Rule[]; schedules: Schedule[]; devices: Device[]; settings: Settings; requests: Req[] }
export interface Stats {
  total: number; blocked: number; safeSearch: number; blockRate: number; devices: number; pending: number;
  hours: { hour: number; total: number; blocked: number }[];
  byCategory: { id: string; name: string; n: number }[];
  topBlocked: { domain: string; n: number }[];
}
export interface Query { id: number; at: string; domain: string; verdict: Verdict; category: string | null; reason: string; device: string | null }
export interface Decision { domain: string; verdict: Verdict; category: string | null; reason: string; device: { id: number; name: string } | null; at: string }
export type Change =
  | { kind: 'category'; id: string; enabled: boolean }
  | { kind: 'rule.add'; type: 'block' | 'allow'; domain: string }
  | { kind: 'rule.remove'; id: number }
  | { kind: 'schedule.toggle'; id: number; enabled: boolean }
  | { kind: 'schedule.remove'; id: number }
  | { kind: 'device.protect'; id: number; protected: boolean }
  | { kind: 'safeSearch'; enabled: boolean };

async function call<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await syncFetch(`/api${path}`, {
    ...init,
    headers: init?.json !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  state: () => call<State>('/state'),
  stats: () => call<Stats>('/stats'),
  queries: (limit = 30) => call<Query[]>(`/queries?limit=${limit}`),
  resolve: (domain: string, deviceId?: number, at?: string) => call<Decision>('/resolve', { method: 'POST', json: { domain, deviceId, at } }),
  change: (change: Change, reason?: string) =>
    call<{ applied: true } | { applied: false; requestId: number; summary: string }>('/changes', { method: 'POST', json: { change, reason } }),
  decide: (id: number, approve: boolean) => call<{ ok: true }>(`/requests/${id}/${approve ? 'approve' : 'deny'}`, { method: 'POST' }),
  addDevice: (name: string, platform: string) => call<Device>('/devices', { method: 'POST', json: { name, platform } }),
  addSchedule: (s: Omit<Schedule, 'id' | 'enabled'>) => call<{ id: number }>('/schedules', { method: 'POST', json: s }),
  settings: (s: Partial<Settings>) => call<Settings>('/settings', { method: 'PATCH', json: s }),
  reset: () => call<{ ok: true }>('/reset', { method: 'POST' }),
};
