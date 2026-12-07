import Lenis from 'lenis';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

/** View-transition promises reject when a transition is skipped (e.g. the viewport resizes); that is harmless. */
const quiet = (t: unknown) => { const v = t as { ready?: Promise<unknown>; finished?: Promise<unknown>; updateCallbackDone?: Promise<unknown> } | undefined; v?.ready?.catch(() => {}); v?.finished?.catch(() => {}); v?.updateCallbackDone?.catch(() => {}); };

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Lenis smooth scroll for the whole page (off for reduced motion). */
export function useSmoothScroll() {
  useEffect(() => {
    if (reducedMotion()) return;
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    let raf = 0;
    const loop = (t: number) => { lenis.raf(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    (window as unknown as { __lenis?: Lenis }).__lenis = lenis;
    return () => { cancelAnimationFrame(raf); lenis.destroy(); };
  }, []);
}

/**
 * Marks every [data-reveal] element with data-shown when it scrolls into view (fade + rise + blur-in, or clip wipe).
 * A data attribute (not a class) so React re-renders never wipe it; clip-path wipes observe their parent,
 * because a fully clipped element never reports an intersection.
 */
export function useReveal(dep: unknown) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-shown])'));
    const show = (e: HTMLElement) => e.setAttribute('data-shown', '');
    if (reducedMotion() || !('IntersectionObserver' in window)) { els.forEach(show); return; }
    const targets = new Map<Element, HTMLElement[]>();
    els.forEach((e) => { const t = e.dataset.reveal === 'wipe' && e.parentElement ? e.parentElement : e; targets.set(t, [...(targets.get(t) ?? []), e]); });
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { targets.get(en.target)?.forEach(show); io.unobserve(en.target); }
    }), { threshold: 0.01, rootMargin: '0px 0px -8% 0px' });
    targets.forEach((_, t) => io.observe(t));
    return () => io.disconnect();
  }, [dep]);
}

/** Frosted nav that shrinks once the page is scrolled. */
export function useScrolled(px = 40) {
  const [s, set] = useState(false);
  useEffect(() => {
    const on = () => set(window.scrollY > px);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [px]);
  return s;
}

/** Run a DOM-changing update inside a View Transition when supported. */
export function withTransition(update: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (d.startViewTransition && !reducedMotion()) quiet(d.startViewTransition(() => flushSync(update)));
  else update();
}

export function CountUp({ value, decimals = 0, suffix = '' }: { value: number; decimals?: number; suffix?: string }) {
  const [v, setV] = useState(reducedMotion() ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (reducedMotion()) { setV(value); return; }
    const start = performance.now(), a = from.current, dur = 1100;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - p, 4);
      setV(a + (value - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</>;
}

/** Button that leans toward the cursor. */
export function Magnetic({ children, className = '', onClick, href }: { children: ReactNode; className?: string; onClick?: () => void; href?: string }) {
  const ref = useRef<HTMLAnchorElement & HTMLButtonElement>(null);
  const move = (e: React.PointerEvent) => {
    if (reducedMotion() || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    ref.current.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.22}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
  };
  const leave = () => { if (ref.current) ref.current.style.transform = ''; };
  const props = { ref, className: `btn magnetic ${className}`, onPointerMove: move, onPointerLeave: leave };
  if (href) return <a {...props} href={href} onClick={(e) => { if (onClick) { e.preventDefault(); onClick(); } }}>{children}</a>;
  return <button {...props} type="button" onClick={onClick}>{children}</button>;
}
