import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { resetDemo } from '../src/db.js';

beforeEach(() => resetDemo());

describe('API', () => {
  it('serves health and seeded state', async () => {
    expect((await request(app).get('/api/health')).body.status).toBe('ok');
    const s = (await request(app).get('/api/state')).body;
    expect(s.categories.length).toBe(8);
    expect(s.devices.length).toBe(5);
    expect(s.requests.some((r: any) => r.status === 'pending')).toBe(true);
  });

  it('applies tightening changes at once', async () => {
    const r = await request(app).post('/api/changes').send({ change: { kind: 'category', id: 'social', enabled: true } });
    expect(r.body.applied).toBe(true);
    const v = await request(app).post('/api/resolve').send({ domain: 'instagram.com' });
    expect(v.body.verdict).toBe('BLOCKED');
  });

  it('routes loosening changes through the partner', async () => {
    const r = await request(app).post('/api/changes').send({ change: { kind: 'rule.add', type: 'allow', domain: 'bet365.com' }, reason: 'test' });
    expect(r.body.applied).toBe(false);
    expect((await request(app).post('/api/resolve').send({ domain: 'bet365.com' })).body.verdict).toBe('BLOCKED');
    await request(app).post(`/api/requests/${r.body.requestId}/approve`).expect(200);
    expect((await request(app).post('/api/resolve').send({ domain: 'bet365.com' })).body.verdict).toBe('ALLOWED');
    await request(app).post(`/api/requests/${r.body.requestId}/deny`).expect(409);
  });

  it('validates input', async () => {
    await request(app).post('/api/resolve').send({ domain: 'not a domain' }).expect(400);
    await request(app).post('/api/changes').send({ change: { kind: 'nope' } }).expect(400);
    await request(app).post('/api/schedules').send({ name: 'x', days: [], start: '9', end: '10', categories: [] }).expect(400);
    await request(app).patch('/api/settings').send({ accountability: false }).expect(403);
  });

  it('creates devices and schedules and reports stats', async () => {
    expect((await request(app).post('/api/devices').send({ name: 'Living room TV', platform: 'Router' })).status).toBe(201);
    expect((await request(app).post('/api/schedules').send({ name: 'Homework', days: [1, 3], start: '16:00', end: '18:00', categories: ['gaming'] })).status).toBe(201);
    const st = (await request(app).get('/api/stats')).body;
    expect(st.total).toBeGreaterThan(300);
    expect(st.hours).toHaveLength(24);
  });
});
