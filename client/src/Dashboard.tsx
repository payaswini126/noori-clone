import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, type Change, type Decision, type Query, type State, type Stats } from './api';
import { CountUp, useReveal, withTransition } from './motion';

export const TABS = [
  { id: 'overview', label: 'Overview', e: '✦' },
  { id: 'filters', label: 'Filters', e: '🧱' },
  { id: 'schedules', label: 'Schedules', e: '⏰' },
  { id: 'devices', label: 'Devices', e: '📲' },
  { id: 'partner', label: 'Partner', e: '🤝' },
  { id: 'resolver', label: 'Resolver', e: '🔎' },
] as const;
export type Tab = (typeof TABS)[number]['id'];

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PLATFORM_E: Record<string, string> = { iOS: '📱', iPadOS: '📲', Android: '🤖', Windows: '💻', macOS: '💻', Router: '📡' };
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const ago = (iso: string | null) => {
  if (!iso) return 'not seen yet';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

type Toast = { id: number; text: string; tone: 'ok' | 'wait' | 'err' };
type Ask = { change: Change; summary: string } | null;

export function Dashboard({ tab, go }: { tab: Tab; go: (p: string) => void }) {
  const [state, setState] = useState<State | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [ask, setAsk] = useState<Ask>(null);
  const [error, setError] = useState('');

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const refresh = useCallback(async () => {
    try { const [s, st] = await Promise.all([api.state(), api.stats()]); setState(s); setStats(st); setError(''); }
    catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useReveal(`${tab}-${!!state}`);

  /** Submit a change; if it loosens protection, ask for a reason first. */
  const submit = useCallback(async (change: Change, summary: string, reason?: string) => {
    const loosening = state?.settings.accountability && isLoosening(change, state);
    if (loosening && reason === undefined) { setAsk({ change, summary }); return; }
    try {
      const r = await api.change(change, reason);
      if (r.applied) toast(`Done: ${summary}`);
      else toast(`Sent to ${state?.settings.partnerName || 'your partner'} for approval`, 'wait');
      await refresh();
    } catch (e) { toast((e as Error).message, 'err'); }
  }, [state, refresh, toast]);

  const pending = state?.requests.filter((r) => r.status === 'pending').length ?? 0;

  return (
    <main id="main" className="dash">
      <aside className="dash-side" aria-label="Dashboard sections">
        <p className="mono side-k">CONSOLE · {state?.devices.length ?? '–'} DEVICES ONLINE</p>
        <nav className="tabs" role="tablist">
          {TABS.map((t) => (
            <a key={t.id} role="tab" aria-selected={tab === t.id} href={`/app/${t.id === 'overview' ? '' : t.id}`}
              className={`tab ${tab === t.id ? 'on' : ''}`}
              onClick={(e) => { e.preventDefault(); go(`/app/${t.id === 'overview' ? '' : t.id}`); }}>
              <span aria-hidden="true">{t.e}</span> {t.label}
              {t.id === 'partner' && pending > 0 && <span className="badge" aria-label={`${pending} pending`}>{pending}</span>}
            </a>
          ))}
        </nav>
        <div className="side-card">
          <p className="mono side-k">PROTECTION</p>
          <p className="side-big">{state ? `${state.categories.filter((c) => c.enabled).length}/8` : '–'}<span> filters on</span></p>
          <button type="button" className="linkish" onClick={async () => { await api.reset(); await refresh(); toast('Demo data reset'); }}>Reset demo data</button>
        </div>
      </aside>

      <section className="dash-main" style={{ viewTransitionName: 'dash-main' }}>
        {error && <p className="err-box" role="alert">Couldn't reach the API: {error}. <button className="linkish" type="button" onClick={refresh}>Retry</button></p>}
        {!state || !stats ? <Skeleton /> : (
          <>
            {tab === 'overview' && <Overview state={state} stats={stats} go={go} />}
            {tab === 'filters' && <Filters state={state} submit={submit} />}
            {tab === 'schedules' && <Schedules state={state} submit={submit} refresh={refresh} toast={toast} />}
            {tab === 'devices' && <Devices state={state} submit={submit} refresh={refresh} toast={toast} />}
            {tab === 'partner' && <Partner state={state} refresh={refresh} toast={toast} />}
            {tab === 'resolver' && <Resolver state={state} onLogged={refresh} />}
          </>
        )}
      </section>

      {ask && <ReasonDialog ask={ask} partner={state?.settings.partnerName || 'your partner'} onClose={() => setAsk(null)}
        onSend={(reason) => { const a = ask; setAsk(null); submit(a.change, a.summary, reason); }} />}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.tone === 'wait' ? '⏳ ' : t.tone === 'err' ? '⚠️ ' : '✓ '}{t.text}</div>)}
      </div>
    </main>
  );
}

function isLoosening(c: Change, s: State) {
  switch (c.kind) {
    case 'category': return !c.enabled && !!s.categories.find((x) => x.id === c.id)?.enabled;
    case 'rule.add': return c.type === 'allow';
    case 'rule.remove': return s.rules.find((r) => r.id === c.id)?.type === 'block';
    case 'schedule.toggle': return !c.enabled;
    case 'schedule.remove': return true;
    case 'device.protect': return !c.protected;
    case 'safeSearch': return !c.enabled;
  }
}

function Skeleton() {
  return <div className="skeleton" aria-busy="true" aria-label="Loading">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="sk" />)}</div>;
}

function Head({ k, title, sub }: { k: string; title: React.ReactNode; sub?: string }) {
  return (
    <header className="dash-head">
      <p className="eyebrow mono" data-reveal>{k}</p>
      <h1 className="display-3" data-reveal="wipe">{title}</h1>
      {sub && <p className="sub" data-reveal>{sub}</p>}
    </header>
  );
}

function Overview({ state, stats, go }: { state: State; stats: Stats; go: (p: string) => void }) {
  const max = Math.max(...stats.hours.map((h) => h.total), 1);
  const catMax = Math.max(...stats.byCategory.map((c) => c.n), 1);
  const color = (id: string) => state.categories.find((c) => c.id === id)?.color ?? '#F7A8D8';
  const [log, setLog] = useState<Query[]>([]);
  useEffect(() => { api.queries(8).then(setLog).catch(() => {}); }, [stats]);
  return (
    <>
      <Head k="OVERVIEW · LAST 24 HOURS" title={<>Your quiet <em>internet</em>, in numbers.</>} sub="Every DNS question your devices asked Noorly in the past day, and what it answered." />
      <div className="kpis">
        <div className="kpi" style={{ background: 'var(--lilac)' }} data-reveal><span className="kpi-e" aria-hidden="true">📡</span><p className="mono">QUERIES</p><b><CountUp value={stats.total} /></b></div>
        <div className="kpi" style={{ background: 'var(--coral)' }} data-reveal><span className="kpi-e" aria-hidden="true">🧱</span><p className="mono">BLOCKED</p><b><CountUp value={stats.blocked} /></b></div>
        <div className="kpi" style={{ background: 'var(--gold)' }} data-reveal><span className="kpi-e" aria-hidden="true">🎯</span><p className="mono">BLOCK RATE</p><b><CountUp value={stats.blockRate} decimals={1} suffix="%" /></b></div>
        <button type="button" className="kpi kpi-btn" style={{ background: 'var(--mint)' }} data-reveal onClick={() => go('/app/partner')}><span className="kpi-e" aria-hidden="true">🤝</span><p className="mono">WAITING FOR PARTNER</p><b><CountUp value={stats.pending} /></b></button>
      </div>

      <div className="grid-2">
        <article className="card chart-card" data-reveal>
          <div className="card-h"><h2>Queries by hour</h2><span className="legend mono"><i className="lg-a" /> allowed <i className="lg-b" /> blocked</span></div>
          <div className="bars" role="img" aria-label={`Hourly queries, peak ${max} per hour`}>
            {stats.hours.map((h, i) => (
              <div key={i} className="bar-col" title={`${String(h.hour).padStart(2, '0')}:00 · ${h.total} queries, ${h.blocked} blocked`}>
                <div className="bar" style={{ height: `${(h.total / max) * 100}%`, animationDelay: `${i * 25}ms` }}>
                  <div className="bar-b" style={{ height: `${h.total ? (h.blocked / h.total) * 100 : 0}%` }} />
                </div>
                {i % 4 === 0 && <span className="bar-l mono">{String(h.hour).padStart(2, '0')}</span>}
              </div>
            ))}
          </div>
        </article>
        <article className="card" data-reveal>
          <div className="card-h"><h2>Blocked by reason</h2></div>
          <ul className="hbars">
            {stats.byCategory.map((c) => (
              <li key={c.id}><span>{c.name}</span><div className="hbar"><i style={{ width: `${(c.n / catMax) * 100}%`, background: color(c.id) }} /></div><b>{c.n}</b></li>
            ))}
          </ul>
        </article>
      </div>

      <div className="grid-2">
        <article className="card" data-reveal>
          <div className="card-h"><h2>Most blocked</h2></div>
          <ol className="top">{stats.topBlocked.map((d, i) => <li key={d.domain}><span className="mono rank">{String(i + 1).padStart(2, '0')}</span><span className="dom">{d.domain}</span><b>{d.n}×</b></li>)}</ol>
        </article>
        <article className="card" data-reveal>
          <div className="card-h"><h2>Live log</h2><button type="button" className="linkish" onClick={() => go('/app/resolver')}>Open resolver →</button></div>
          <LogList rows={log} />
        </article>
      </div>
    </>
  );
}

function LogList({ rows }: { rows: Query[] }) {
  return (
    <ul className="log">
      {rows.map((q) => (
        <li key={q.id}>
          <span className={`chip-v ${q.verdict.toLowerCase()}`}>{q.verdict === 'SAFE_SEARCH' ? 'SAFE' : q.verdict}</span>
          <span className="dom">{q.domain}</span>
          <span className="mono meta">{q.device} · {fmtTime(q.at)}</span>
        </li>
      ))}
    </ul>
  );
}

type Submit = (c: Change, summary: string, reason?: string) => Promise<void>;

function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: () => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={onChange}><i /></button>;
}

function Filters({ state, submit }: { state: State; submit: Submit }) {
  const [domain, setDomain] = useState('');
  const [type, setType] = useState<'block' | 'allow'>('block');
  const add = (e: FormEvent) => { e.preventDefault(); if (!domain.trim()) return; submit({ kind: 'rule.add', type, domain }, `${type === 'block' ? 'Block' : 'Allow'} ${domain}`); setDomain(''); };
  return (
    <>
      <Head k="FILTERS · CATEGORIES & LISTS" title={<>Choose what <em>stays out.</em></>} sub="Switching a filter on is instant. Switching one off, or allowing a site, goes to your partner first." />
      <div className="cats">
        {state.categories.map((c) => (
          <article key={c.id} className={`cat ${c.enabled ? 'on' : ''}`} style={{ ['--c' as string]: c.color }} data-reveal>
            <div className="cat-top"><span className="cat-e" aria-hidden="true">{c.emoji}</span>
              <Switch on={c.enabled} label={`${c.name} filter`} onChange={() => submit({ kind: 'category', id: c.id, enabled: !c.enabled }, `${c.enabled ? 'Turn off' : 'Turn on'} ${c.name}`)} /></div>
            <h3>{c.name}</h3>
            <p className="mono cat-s">{c.enabled ? 'BLOCKING' : 'OFF'} · {c.domains} sample domains</p>
            <p className="cat-d">{c.sample.join(', ')}</p>
          </article>
        ))}
      </div>
      <div className="grid-2">
        <article className="card" data-reveal>
          <div className="card-h"><h2>Your lists</h2></div>
          <form className="rule-form" onSubmit={add}>
            <div className="seg" role="group" aria-label="List">
              <button type="button" aria-pressed={type === 'block'} onClick={() => setType('block')}>Blocklist</button>
              <button type="button" aria-pressed={type === 'allow'} onClick={() => setType('allow')}>Allowlist</button>
            </div>
            <label className="sr" htmlFor="rule-domain">Domain</label>
            <input id="rule-domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="e.g. instagram.com" autoComplete="off" />
            <button className="btn btn-ink small" type="submit">Add</button>
          </form>
          <ul className="rules">
            {state.rules.map((r) => (
              <li key={r.id} className={r.type}>
                <span className={`chip-v ${r.type === 'block' ? 'blocked' : 'allowed'}`}>{r.type === 'block' ? 'BLOCK' : 'ALLOW'}</span>
                <span className="dom">{r.domain}</span>
                <button type="button" className="x" aria-label={`Remove ${r.domain}`} onClick={() => submit({ kind: 'rule.remove', id: r.id }, `Remove ${r.domain}`)}>✕</button>
              </li>
            ))}
          </ul>
        </article>
        <article className="card safe" data-reveal>
          <div className="card-h"><h2>SafeSearch</h2><Switch on={state.settings.safeSearch} label="Enforce SafeSearch" onChange={() => submit({ kind: 'safeSearch', enabled: !state.settings.safeSearch }, `${state.settings.safeSearch ? 'Stop enforcing' : 'Enforce'} SafeSearch`)} /></div>
          <p>When on, Google, Bing, DuckDuckGo and YouTube are answered with their restricted-mode addresses, so explicit results and videos are hidden in every browser.</p>
          <p className="mono cat-s">{state.settings.safeSearch ? 'ENFORCED ON ALL DEVICES' : 'NOT ENFORCED'}</p>
        </article>
      </div>
    </>
  );
}

function DayDots({ days }: { days: number[] }) {
  return <div className="days" aria-label={days.map((d) => DAY_NAMES[d]).join(', ')}>{DAYS.map((d, i) => <span key={i} className={days.includes(i) ? 'on' : ''} aria-hidden="true">{d}</span>)}</div>;
}

function TimeBar({ start, end }: { start: string; end: string }) {
  const m = (s: string) => { const [h, mm] = s.split(':').map(Number); return h * 60 + mm; };
  const a = m(start) / 1440 * 100, b = m(end) / 1440 * 100;
  const segs = a < b ? [[a, b - a]] : [[a, 100 - a], [0, b]];
  return <div className="timebar" aria-hidden="true">{segs.map(([l, w], i) => <i key={i} style={{ left: `${l}%`, width: `${w}%` }} />)}<span className="tb-n mono" style={{ left: `${(() => { const n = new Date(); const ist = new Date(n.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })); return (ist.getHours() * 60 + ist.getMinutes()) / 14.4; })()}%` }} /></div>;
}

function Schedules({ state, submit, refresh, toast }: { state: State; submit: Submit; refresh: () => Promise<void>; toast: (t: string, tone?: Toast['tone']) => void }) {
  const [form, setForm] = useState({ name: '', start: '21:00', end: '23:00', days: [1, 2, 3, 4, 5] as number[], categories: ['social'] as string[] });
  const cat = (id: string) => state.categories.find((c) => c.id === id);
  const create = async (e: FormEvent) => {
    e.preventDefault();
    try { await api.addSchedule(form); toast(`Schedule "${form.name}" created`); setForm({ ...form, name: '' }); await refresh(); }
    catch (err) { toast((err as Error).message, 'err'); }
  };
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  return (
    <>
      <Head k="SCHEDULES · TIMES ARE IST" title={<>Boundaries on a <em>timer.</em></>} sub="A schedule blocks its categories inside its window, even when the filter itself is off. Overnight windows carry into the next morning." />
      <div className="scheds">
        {state.schedules.map((s, i) => (
          <article key={s.id} className={`sched ${s.enabled ? '' : 'paused'}`} style={{ background: ['var(--gold)', 'var(--lilac)', 'var(--mint)', 'var(--sky)', 'var(--pink)'][i % 5] }} data-reveal>
            <div className="sched-top">
              <h3>{s.name}</h3>
              <Switch on={s.enabled} label={`Schedule ${s.name}`} onChange={() => submit({ kind: 'schedule.toggle', id: s.id, enabled: !s.enabled }, `${s.enabled ? 'Pause' : 'Resume'} ${s.name}`)} />
            </div>
            <p className="sched-t mono">{s.start} → {s.end}</p>
            <TimeBar start={s.start} end={s.end} />
            <DayDots days={s.days} />
            <div className="sched-cats">{s.categories.map((c) => <span key={c} className="tagpill">{cat(c)?.emoji} {cat(c)?.name}</span>)}</div>
            <button type="button" className="linkish" onClick={() => submit({ kind: 'schedule.remove', id: s.id }, `Delete ${s.name}`)}>Delete</button>
          </article>
        ))}
      </div>
      <article className="card" data-reveal>
        <div className="card-h"><h2>New schedule</h2></div>
        <form className="sched-form" onSubmit={create}>
          <label>Name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Homework hour" /></label>
          <label>From<input type="time" required value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></label>
          <label>To<input type="time" required value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} /></label>
          <fieldset><legend>Days</legend><div className="chips">{DAYS.map((d, i) => <button type="button" key={i} aria-label={DAY_NAMES[i]} aria-pressed={form.days.includes(i)} className="dchip" onClick={() => setForm({ ...form, days: toggle(form.days, i) })}>{d}</button>)}</div></fieldset>
          <fieldset><legend>Block</legend><div className="chips">{state.categories.map((c) => <button type="button" key={c.id} aria-pressed={form.categories.includes(c.id)} className="cchip" onClick={() => setForm({ ...form, categories: toggle(form.categories, c.id) })}>{c.emoji} {c.name}</button>)}</div></fieldset>
          <button className="btn btn-ink" type="submit">Create schedule</button>
        </form>
      </article>
    </>
  );
}

function Devices({ state, submit, refresh, toast }: { state: State; submit: Submit; refresh: () => Promise<void>; toast: (t: string, tone?: Toast['tone']) => void }) {
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState('Android');
  const [open, setOpen] = useState<number | null>(null);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    try { const d = await api.addDevice(name, platform); toast(`${d.name} added. Follow the setup steps on its card.`); setName(''); setOpen(d.id); await refresh(); }
    catch (err) { toast((err as Error).message, 'err'); }
  };
  const steps = (p: string, id: string) => {
    const host = `${id}.dns.noorly.demo`;
    switch (p) {
      case 'iOS': case 'iPadOS': return [`Open the Noorly profile link on this ${p === 'iOS' ? 'iPhone' : 'iPad'}`, 'Settings → Profile Downloaded → Install', `Encrypted DNS now points to https://${host}/dns-query`];
      case 'Android': return ['Settings → Network & internet → Private DNS', 'Choose “Private DNS provider hostname”', `Enter ${host}`];
      case 'Windows': return ['Settings → Network → Hardware properties → DNS', 'Set DNS over HTTPS to “On (manual template)”', `Template: https://${host}/dns-query`];
      case 'macOS': return ['Download the Noorly configuration profile', 'System Settings → Privacy → Profiles → Install', `Resolver: https://${host}/dns-query`];
      default: return ['Open your router admin page', 'Find DNS settings for the LAN', `Set primary DNS to the Noorly IP for ${host}`];
    }
  };
  return (
    <>
      <Head k="DEVICES · ONE DNS ID EACH" title={<>Every screen, <em>covered.</em></>} sub="Each device gets its own DNS ID, so the log shows who asked for what. Pausing a device needs partner approval." />
      <div className="devices">
        {state.devices.map((d) => (
          <article key={d.id} className={`device ${d.protected ? '' : 'paused'}`} data-reveal>
            <div className="dev-top"><span className="dev-e" aria-hidden="true">{PLATFORM_E[d.platform] ?? '📲'}</span>
              <Switch on={d.protected} label={`Protection on ${d.name}`} onChange={() => submit({ kind: 'device.protect', id: d.id, protected: !d.protected }, `${d.protected ? 'Pause' : 'Resume'} ${d.name}`)} /></div>
            <h3>{d.name}</h3>
            <p className="mono dev-m">{d.platform.toUpperCase()} · {d.protected ? 'PROTECTED' : 'PAUSED'} · {ago(d.lastSeen)}</p>
            <code className="dns-id">{d.dnsId}.dns.noorly.demo</code>
            <button type="button" className="linkish" aria-expanded={open === d.id} onClick={() => withTransition(() => setOpen(open === d.id ? null : d.id))}>{open === d.id ? 'Hide setup' : 'Setup steps'}</button>
            {open === d.id && <ol className="setup">{steps(d.platform, d.dnsId).map((s) => <li key={s}>{s}</li>)}</ol>}
          </article>
        ))}
        <form className="device add" onSubmit={add} data-reveal>
          <span className="dev-e" aria-hidden="true">＋</span>
          <h3>Add a device</h3>
          <label className="sr" htmlFor="dev-name">Device name</label>
          <input id="dev-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Living-room TV" />
          <label className="sr" htmlFor="dev-plat">Platform</label>
          <select id="dev-plat" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            {['iOS', 'iPadOS', 'Android', 'Windows', 'macOS', 'Router'].map((p) => <option key={p}>{p}</option>)}
          </select>
          <button className="btn btn-ink small" type="submit">Create DNS ID</button>
        </form>
      </div>
    </>
  );
}

function Partner({ state, refresh, toast }: { state: State; refresh: () => Promise<void>; toast: (t: string, tone?: Toast['tone']) => void }) {
  const [name, setName] = useState(state.settings.partnerName);
  const [email, setEmail] = useState(state.settings.partnerEmail);
  const act = async (id: number, approve: boolean) => {
    try { await api.decide(id, approve); toast(approve ? 'Approved, the change is live' : 'Denied, nothing changed', approve ? 'ok' : 'wait'); await refresh(); }
    catch (e) { toast((e as Error).message, 'err'); }
  };
  const save = async (e: FormEvent) => { e.preventDefault(); await api.settings({ partnerName: name, partnerEmail: email }); toast('Partner details saved'); await refresh(); };
  const pending = state.requests.filter((r) => r.status === 'pending');
  const history = state.requests.filter((r) => r.status !== 'pending');
  return (
    <>
      <Head k="ACCOUNTABILITY · PARTNER VIEW" title={<>Unlocks need a <em>yes.</em></>} sub={`In the real product ${state.settings.partnerName || 'your partner'} gets each request by email. In this demo you can play both sides.`} />
      <div className="grid-2 partner-grid">
        <div>
          <h2 className="list-h">Waiting <span className="badge">{pending.length}</span></h2>
          {pending.length === 0 && <p className="empty card">Nothing waiting. Try turning off a filter on the Filters tab.</p>}
          {pending.map((r) => (
            <article key={r.id} className="req card" data-reveal>
              <p className="mono req-k">REQUEST #{r.id} · {ago(r.createdAt)}</p>
              <h3>{r.summary}</h3>
              {r.reason && <p className="req-r">“{r.reason}”</p>}
              <div className="b-actions">
                <button type="button" className="btn small btn-mint" onClick={() => act(r.id, true)}>Approve</button>
                <button type="button" className="btn small btn-coral" onClick={() => act(r.id, false)}>Deny</button>
              </div>
            </article>
          ))}
          <h2 className="list-h">History</h2>
          <ul className="hist">{history.map((r) => <li key={r.id}><span className={`chip-v ${r.status === 'approved' ? 'allowed' : 'blocked'}`}>{r.status.toUpperCase()}</span><span>{r.summary}</span><span className="mono meta">{ago(r.decidedAt)}</span></li>)}</ul>
        </div>
        <form className="card partner-form" onSubmit={save} data-reveal>
          <div className="card-h"><h2>Your partner</h2></div>
          <p className="mono cat-s">ACCOUNTABILITY {state.settings.accountability ? 'ON' : 'OFF'}</p>
          <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <button className="btn btn-ink small" type="submit">Save</button>
          <p className="fine">Only the partner can switch accountability off, so it can't be undone in a weak moment.</p>
        </form>
      </div>
    </>
  );
}

const QUICK = ['instagram.com', 'reddit.com', 'youtube.com', 'bet365.com', 'wikipedia.org', 'roblox.com', 'google.com', 'm.9gag.com'];

function Resolver({ state, onLogged }: { state: State; onLogged: () => Promise<void> }) {
  const [domain, setDomain] = useState('instagram.com');
  const [device, setDevice] = useState(state.devices[0]?.id ?? 0);
  const [when, setWhen] = useState<'now' | 'work' | 'night'>('now');
  const [res, setRes] = useState<Decision | null>(null);
  const [err, setErr] = useState('');
  const [log, setLog] = useState<Query[]>([]);
  const loadLog = useCallback(() => api.queries(14).then(setLog).catch(() => {}), []);
  useEffect(() => { loadLog(); }, [loadLog]);
  const atFor = useMemo(() => {
    // next Monday 10:30 IST (inside "Deep work") or tonight 23:30 IST (inside "Wind-down")
    if (when === 'now') return undefined;
    const d = new Date();
    if (when === 'work') { const day = d.getUTCDay(); const add = (8 - day) % 7 || 7; d.setUTCDate(d.getUTCDate() + add); d.setUTCHours(5, 0, 0, 0); }
    else { d.setUTCHours(18, 0, 0, 0); }
    return d.toISOString();
  }, [when]);
  const run = async (dom = domain) => {
    setErr('');
    try { const r = await api.resolve(dom, device, atFor); withTransition(() => setRes(r)); loadLog(); onLogged(); }
    catch (e) { setErr((e as Error).message); }
  };
  return (
    <>
      <Head k="RESOLVER · ASK LIKE A DEVICE" title={<>Would it <em>load?</em></>} sub="Type any domain and pick a device and a moment. The real filtering engine answers and the query lands in the log." />
      <div className="grid-2">
        <article className="card resolver" data-reveal>
          <form onSubmit={(e) => { e.preventDefault(); run(); }} className="res-form">
            <label>Domain<input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="instagram.com" autoComplete="off" /></label>
            <label>Device<select value={device} onChange={(e) => setDevice(Number(e.target.value))}>{state.devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
            <fieldset><legend>When</legend>
              <div className="seg" role="group">
                <button type="button" aria-pressed={when === 'now'} onClick={() => setWhen('now')}>Now</button>
                <button type="button" aria-pressed={when === 'work'} onClick={() => setWhen('work')}>Mon 10:30</button>
                <button type="button" aria-pressed={when === 'night'} onClick={() => setWhen('night')}>23:30</button>
              </div>
            </fieldset>
            <button className="btn btn-gold" type="submit">Resolve</button>
          </form>
          <div className="quick">{QUICK.map((q) => <button key={q} type="button" className="tagpill" onClick={() => { setDomain(q); run(q); }}>{q}</button>)}</div>
          {err && <p className="err-box" role="alert">{err}</p>}
        </article>
        <article className={`card verdict ${res ? res.verdict.toLowerCase() : 'idle'}`} aria-live="polite" style={{ viewTransitionName: 'verdict' }} data-reveal>
          {!res ? <p className="v-idle">Pick a domain and press Resolve.</p> : (
            <>
              <p className="mono v-k">{res.device?.name} · {fmtTime(res.at)} IST</p>
              <p className="v-dom">{res.domain}</p>
              <p className="v-stamp">{res.verdict === 'SAFE_SEARCH' ? 'SAFESEARCH' : res.verdict}</p>
              <p className="v-r">{res.reason}</p>
              {res.category && <p className="mono v-c">CATEGORY · {state.categories.find((c) => c.id === res.category)?.name ?? res.category}</p>}
            </>
          )}
        </article>
      </div>
      <article className="card" data-reveal>
        <div className="card-h"><h2>Recent queries</h2></div>
        <LogList rows={log} />
      </article>
    </>
  );
}

function ReasonDialog({ ask, partner, onClose, onSend }: { ask: NonNullable<Ask>; partner: string; onClose: () => void; onSend: (r: string) => void }) {
  const [reason, setReason] = useState('');
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-t" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); onSend(reason); }}>
        <p className="mono eyebrow">NEEDS APPROVAL</p>
        <h2 id="dlg-t">{ask.summary}?</h2>
        <p>This lowers your protection, so {partner} has to approve it. Tell them why.</p>
        <label className="sr" htmlFor="dlg-r">Reason</label>
        <textarea id="dlg-r" autoFocus rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="I need it for…" />
        <div className="b-actions">
          <button className="btn btn-ink small" type="submit">Send request</button>
          <button className="btn btn-ghost-dark small" type="button" onClick={onClose}>Never mind</button>
        </div>
      </form>
    </div>
  );
}
