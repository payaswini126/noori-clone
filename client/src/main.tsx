import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Dashboard, TABS, type Tab } from './Dashboard';
import { Landing } from './Landing';
import { useReveal, useScrolled, useSmoothScroll, withTransition } from './motion';
import './styles.css';

function parse(path: string): { page: 'home' | 'app'; tab: Tab } {
  const m = path.match(/^\/app\/?([a-z]*)/);
  if (!m) return { page: 'home', tab: 'overview' };
  const tab = (TABS.find((t) => t.id === m[1])?.id ?? 'overview') as Tab;
  return { page: 'app', tab };
}

function App() {
  const [route, setRoute] = useState(() => parse(location.pathname));
  const scrolled = useScrolled();
  useSmoothScroll();
  useReveal(route);

  const go = useCallback((path: string) => {
    if (path === location.pathname) return;
    history.pushState(null, '', path);
    const next = parse(path);
    withTransition(() => setRoute(next));
    const lenis = (window as unknown as { __lenis?: { scrollTo: (n: number, o?: object) => void } }).__lenis;
    if (lenis) lenis.scrollTo(0, { immediate: true }); else window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const pop = () => withTransition(() => setRoute(parse(location.pathname)));
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);

  useEffect(() => {
    document.title = route.page === 'home' ? 'Noorly · a calmer internet on every device (NoorI clone)' : `${TABS.find((t) => t.id === route.tab)?.label} · Noorly console`;
  }, [route]);

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className={`nav ${scrolled ? 'shrunk' : ''} ${route.page === 'app' ? 'on-light' : ''}`}>
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); go('/'); }} aria-label="Noorly home">
          <span className="brand-dot" aria-hidden="true" />Noorly<span className="brand-tag mono">clone</span>
        </a>
        <nav className="nav-links" aria-label="Main">
          <a href="/#how" onClick={(e) => { if (route.page === 'home') return; e.preventDefault(); go('/'); setTimeout(() => document.getElementById('how')?.scrollIntoView(), 80); }}>How it works</a>
          <a href="/app/filters" onClick={(e) => { e.preventDefault(); go('/app/filters'); }}>Filters</a>
          <a href="/app/partner" onClick={(e) => { e.preventDefault(); go('/app/partner'); }}>Partner</a>
        </nav>
        <a className="btn btn-gold small nav-cta" href="/app" onClick={(e) => { e.preventDefault(); go('/app'); }}>{route.page === 'app' ? 'Console' : 'Live demo'}</a>
      </header>

      {route.page === 'home' ? <Landing go={go} /> : <Dashboard tab={route.tab} go={go} />}

      <footer className="foot">
        <p><b>Noorly</b> is an educational clone inspired by <a href="https://noori.fun/" target="_blank" rel="noopener noreferrer">NoorI</a>, found on <a href="https://trustmrr.com/startup/noori" target="_blank" rel="noopener noreferrer">TrustMRR</a>. Not affiliated with or endorsed by NoorI. Original code and copy, demo data only.</p>
        <p className="mono">BUILT BY PAYASWINI N · 2026 · <a href="https://github.com/payaswini126/noori-clone" target="_blank" rel="noopener noreferrer">SOURCE</a></p>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
