import { useCallback, useEffect, useRef, useState } from 'react';
import { Hero } from './Hero';
import { Magnetic, reducedMotion } from './motion';

const STEPS = [
  { k: '01', t: 'A device asks for a website', d: 'Every app and browser looks up a domain name first. With Noorly set as the private DNS, that question comes to us, not to your ISP.', demo: ['iPhone → instagram.com ?', 'query 0.4 ms'] },
  { k: '02', t: 'Noorly checks your rules', d: 'Your blocklist, your allowlist, the categories you switched on and any schedule running right now (for example Deep work, 9:30 to 1).', demo: ['Social media · schedule "Deep work"', 'match 0.1 ms'] },
  { k: '03', t: 'A wall, not a speed bump', d: 'Blocked domains get a dead-end answer in every app, every browser, even incognito. There is no extension to disable.', demo: ['→ 0.0.0.0 BLOCKED', 'feed never loads'] },
];

const FEATURES = [
  { e: '🧱', t: 'Category filters', d: 'Adult, gambling, dating, social, video, gaming, news and shopping, each one switch away.', c: 'var(--coral)' },
  { e: '⏰', t: 'Schedules', d: 'Block social media during deep work and gaming after 11 pm, even across midnight.', c: 'var(--gold)' },
  { e: '🤝', t: 'Accountability partner', d: 'Turning protection down creates a request. Your partner approves or denies it.', c: 'var(--lilac)' },
  { e: '🔎', t: 'SafeSearch forced', d: 'Google, Bing, DuckDuckGo and YouTube are rewritten to their restricted modes.', c: 'var(--mint)' },
  { e: '📲', t: 'Every device', d: 'iPhone, Android, Windows, Mac or the whole home router, each with its own DNS ID.', c: 'var(--sky)' },
  { e: '📈', t: 'Live resolver log', d: 'See what was asked, what got blocked, and why, hour by hour.', c: 'var(--pink)' },
];

const PLANS = [
  { n: 'Free', m: 0, y: 0, f: ['1 device', 'Adult and gambling filters', 'SafeSearch'], c: 'var(--cream-2)' },
  { n: 'Focus', m: 4.99, y: 3.99, f: ['5 devices', 'All 8 categories', 'Schedules', 'Accountability partner'], c: 'var(--gold)', hot: true },
  { n: 'Family', m: 8.99, y: 6.99, f: ['20 devices', 'Router setup', 'Per-device pause', 'Weekly email report'], c: 'var(--lilac)' },
];

export function Landing({ go }: { go: (path: string) => void }) {
  const [counts, setCounts] = useState({ blocked: 0, passed: 0 });
  const onCount = useCallback((blocked: number, passed: number) => setCounts({ blocked, passed }), []);
  const [yearly, setYearly] = useState(true);
  const [step, setStep] = useState(0);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setStep(Number((e.target as HTMLElement).dataset.i)); }), { threshold: 0.6 });
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  // parallax stickers
  const stickers = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reducedMotion()) return;
    const on = () => { if (stickers.current) stickers.current.style.transform = `translateY(${window.scrollY * -0.18}px)`; };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <main id="main">
      <section className="hero" aria-labelledby="hero-title">
        <Hero onCount={onCount} />
        <div className="hud hud-tl mono">NOORLY DNS · RESOLVER 03 · BLR<br />12.97°N 77.59°E · 2026 EDITION · CLONE No.01</div>
        <div className="hud hud-tr mono" aria-live="polite">
          <span>FILTERED <b>{String(counts.blocked).padStart(3, '0')}</b></span>
          <span>PASSED <b>{String(counts.passed).padStart(3, '0')}</b></span>
        </div>
        <div className="hero-copy">
          <p className="eyebrow mono" data-reveal>Website blocker for every device</p>
          <h1 id="hero-title" className="display" data-reveal>Block the scroll,<br />not your <em>life.</em></h1>
          <p className="lede" data-reveal>Noorly filters adult content, social feeds and other distractions at the DNS level on iPhone, Android, Windows and Mac. It works in every app and every browser, and a trusted partner has to approve any unlock.</p>
          <div className="cta-row" data-reveal>
            <Magnetic className="btn-gold" href="/app" onClick={() => go('/app')}>Open the live demo →</Magnetic>
            <a className="btn btn-ghost" href="#how">How it works</a>
          </div>
        </div>
        <div className="hud hud-bl mono">DIRECTIONS: 1. DRAG THE LANTERN 2. FLICK A CHIP INTO THE SHIELD 3. SCROLL TO SPEED UP TIME</div>
        <a className="scroll-cue mono" href="#how"><span className="cue-line" aria-hidden="true" />Scroll to continue</a>
        <div className="stickers" ref={stickers} aria-hidden="true">
          <span className="sticker s1">DNS-level ✦</span>
          <span className="sticker s2">every app 📲</span>
          <span className="sticker s3">partner unlocks 🤝</span>
        </div>
      </section>

      <div className="marquee-wrap" aria-hidden="true"><div className="marquee">
        <div className="marquee-track">
          {Array.from({ length: 2 }).map((_, i) => (
            <span key={i}>iPhone ✦ Android ✦ Windows ✦ macOS ✦ Home router ✦ Every browser ✦ Every app ✦ Incognito too ✦ SafeSearch ✦ Schedules ✦&nbsp;</span>
          ))}
        </div>
      </div></div>

      <section id="how" className="story">
        <div className="story-head">
          <p className="eyebrow mono" data-reveal>Chapter 01 · How it works</p>
          <h2 className="display-2" data-reveal="wipe">Extensions are a <em>speed bump.</em><br />DNS is a wall.</h2>
        </div>
        <div className="story-grid">
          <div className="story-steps">
            {STEPS.map((s, i) => (
              <div key={s.k} className={`step ${step === i ? 'on' : ''}`} data-i={i} ref={(el) => { stepRefs.current[i] = el; }} data-reveal>
                <span className="step-k mono">{s.k}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </div>
            ))}
          </div>
          <div className="story-sticky" aria-hidden="true">
            <div className="terminal">
              <div className="term-bar"><i /><i /><i /><span className="mono">noorly-resolver.log</span></div>
              {STEPS.map((s, i) => (
                <div key={s.k} className={`term-line mono ${i <= step ? 'show' : ''}`}>
                  <span className="t-k">[{s.k}]</span> {s.demo[0]} <span className="t-dim">· {s.demo[1]}</span>
                </div>
              ))}
              <div className={`verdict-stamp ${step === 2 ? 'show' : ''}`}>BLOCKED</div>
            </div>
          </div>
        </div>
      </section>

      <section className="features" aria-labelledby="feat-title">
        <p className="eyebrow mono" data-reveal>Chapter 02 · What you get</p>
        <h2 id="feat-title" className="display-2" data-reveal="wipe">Boundaries you <em>can't</em> just switch off.</h2>
        <div className="bento">
          {FEATURES.map((f, i) => (
            <article key={f.t} className={`tile tile-${i}`} style={{ background: f.c }} data-reveal>
              <span className="tile-e" aria-hidden="true">{f.e}</span>
              <h3>{f.t}</h3>
              <p>{f.d}</p>
              {i === 5 && (
                <ul className="tile-log mono" aria-hidden="true">
                  <li><b className="tl-b">BLOCKED</b> instagram.com · Deep work</li>
                  <li><b className="tl-a">ALLOWED</b> khanacademy.org · allowlist</li>
                  <li><b className="tl-s">SAFE</b> google.com · SafeSearch</li>
                </ul>
              )}
              <span className="tile-more mono" aria-hidden="true">see it in the demo →</span>
            </article>
          ))}
        </div>
      </section>

      <section className="partner" aria-labelledby="partner-title">
        <div className="partner-copy">
          <p className="eyebrow mono" data-reveal>Chapter 03 · Accountability</p>
          <h2 id="partner-title" className="display-2" data-reveal="wipe">Weak moment?<br />Your <em>partner</em> decides.</h2>
          <p className="lede dark" data-reveal>Turning on more protection happens instantly. Turning it down (an allowlist entry, a paused schedule, a filter switched off) waits for the person you trust. Tap Approve on the phone to see it.</p>
          <Magnetic className="btn-ink" href="/app/partner" onClick={() => go('/app/partner')}>Try the partner flow →</Magnetic>
        </div>
        <PhoneDemo />
      </section>

      <section className="pricing" aria-labelledby="price-title">
        <p className="eyebrow mono" data-reveal>Chapter 04 · Plans</p>
        <h2 id="price-title" className="display-2" data-reveal="wipe">Start free. <em>Stay</em> focused.</h2>
        <div className="pill-toggle" role="group" aria-label="Billing period" data-reveal>
          <span className="pill-ind" style={{ transform: `translateX(${yearly ? 100 : 0}%)` }} aria-hidden="true" />
          <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button>
          <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly −20%</button>
        </div>
        <div className="plans">
          {PLANS.map((p) => (
            <article key={p.n} className={`plan ${p.hot ? 'hot' : ''}`} style={{ background: p.c }} data-reveal>
              {p.hot && <span className="plan-badge mono">most picked</span>}
              <h3>{p.n}</h3>
              <p className="price"><b>${(yearly ? p.y : p.m).toFixed(2)}</b><span>/month</span></p>
              <ul>{p.f.map((x) => <li key={x}>✓ {x}</li>)}</ul>
              <button type="button" className="btn btn-ink small" onClick={() => go('/app')}>{p.m ? 'Start 7-day trial' : 'Get started'}</button>
            </article>
          ))}
        </div>
        <p className="fine">Demo prices for this clone only. Nothing is charged.</p>
      </section>

      <section className="final" data-reveal>
        <h2 className="display">Make the internet <em>quieter.</em></h2>
        <Magnetic className="btn-gold" href="/app" onClick={() => go('/app')}>Open the dashboard →</Magnetic>
      </section>
    </main>
  );
}

function PhoneDemo() {
  const [state, setState] = useState<'pending' | 'approved' | 'denied'>('pending');
  return (
    <div className="phone" data-reveal>
      <div className="phone-notch" aria-hidden="true" />
      <p className="phone-time mono">21:47 · Partner view</p>
      <div className="bubble">
        <p className="mono b-k">UNLOCK REQUEST</p>
        <p className="b-t">Riya wants to <b>allow reddit.com</b></p>
        <p className="b-r">“Need r/learnprogramming for a bug I'm stuck on.”</p>
        {state === 'pending' ? (
          <div className="b-actions">
            <button type="button" className="btn small btn-mint" onClick={() => setState('approved')}>Approve</button>
            <button type="button" className="btn small btn-coral" onClick={() => setState('denied')}>Deny</button>
          </div>
        ) : (
          <p className={`b-done ${state}`} role="status">{state === 'approved' ? '✓ Approved, reddit.com opens in a few seconds' : '✕ Denied, the wall stays up'}
            <button type="button" className="linkish" onClick={() => setState('pending')}>replay</button></p>
        )}
      </div>
      <div className="bubble ghost"><p className="mono b-k">WEEKLY</p><p className="b-t">412 distractions filtered this week 🎉</p></div>
    </div>
  );
}
