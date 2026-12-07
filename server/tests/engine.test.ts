import { describe, expect, it } from 'vitest';
import { decide, loosens, normalizeDomain, scheduleActive, type Policy } from '../src/engine.js';

const policy: Policy = {
  categories: [
    { id: 'social', name: 'Social media', emoji: '', color: '', enabled: false },
    { id: 'gambling', name: 'Gambling', emoji: '', color: '', enabled: true },
  ],
  domainCategory: { 'instagram.com': 'social', 'reddit.com': 'social', 'stake.com': 'gambling' },
  rules: [{ id: 1, type: 'block', domain: '9gag.com' }, { id: 2, type: 'allow', domain: 'stake.com' }],
  schedules: [{ id: 1, name: 'Deep work', days: [1, 2, 3, 4, 5], start: '09:30', end: '13:00', categories: ['social'], enabled: true },
    { id: 2, name: 'Night', days: [0], start: '23:00', end: '06:00', categories: ['social'], enabled: true }],
  safeSearch: true,
};
// Monday 7 Dec 2026, 10:00 IST = 04:30 UTC
const monMorning = new Date('2026-12-07T04:30:00Z');
const monEvening = new Date('2026-12-07T13:30:00Z'); // 19:00 IST

describe('normalizeDomain', () => {
  it('strips scheme, www, path and port', () => expect(normalizeDomain('HTTPS://www.Reddit.com:443/r/x?y')).toBe('reddit.com'));
  it('rejects junk', () => { expect(normalizeDomain('hello')).toBe(''); expect(normalizeDomain('a b.com')).toBe(''); });
});

describe('decide', () => {
  it('blocklist wins and matches subdomains', () => expect(decide('m.9gag.com', policy, monEvening).verdict).toBe('BLOCKED'));
  it('allowlist overrides an enabled category', () => expect(decide('stake.com', policy, monEvening).verdict).toBe('ALLOWED'));
  it('schedule blocks a category inside its window only', () => {
    expect(decide('old.reddit.com', policy, monMorning)).toMatchObject({ verdict: 'BLOCKED', schedule: 'Deep work' });
    expect(decide('reddit.com', policy, monEvening).verdict).toBe('ALLOWED');
  });
  it('rewrites search engines when SafeSearch is on', () => expect(decide('google.com', policy, monEvening).verdict).toBe('SAFE_SEARCH'));
  it('allows everything on a paused device', () =>
    expect(decide('9gag.com', policy, monEvening, 'Asia/Kolkata', { id: 1, name: 'iPad', platform: 'iPadOS', dnsId: 'x', protected: false }).verdict).toBe('ALLOWED'));
});

describe('scheduleActive', () => {
  it('handles overnight windows into the next day', () => {
    const s = policy.schedules[1];
    expect(scheduleActive(s, { day: 0, minutes: 23 * 60 + 30 })).toBe(true); // Sun 23:30
    expect(scheduleActive(s, { day: 1, minutes: 120 })).toBe(true); // Mon 02:00 (carried over)
    expect(scheduleActive(s, { day: 1, minutes: 23 * 60 + 30 })).toBe(false); // Mon night not scheduled
  });
});

describe('loosens', () => {
  it('flags only changes that reduce protection', () => {
    expect(loosens({ kind: 'category', id: 'gambling', enabled: false }, policy)).toBe(true);
    expect(loosens({ kind: 'category', id: 'social', enabled: true }, policy)).toBe(false);
    expect(loosens({ kind: 'rule.add', type: 'block', domain: 'x.com' }, policy)).toBe(false);
    expect(loosens({ kind: 'rule.remove', id: 1 }, policy)).toBe(true);
    expect(loosens({ kind: 'rule.remove', id: 2 }, policy)).toBe(false);
  });
});
