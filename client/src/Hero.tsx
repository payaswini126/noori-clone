import { useEffect, useRef } from 'react';
import { reducedMotion } from './motion';

type Chip = { x: number; y: number; vx: number; vy: number; label: string; good: boolean; color: string; w: number; life: number; grabbed?: boolean };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string };

const BAD = [
  ['📱 endless-feed', '#A99BF0'], ['🎰 bet-now', '#FFC94D'], ['🎬 autoplay-next', '#6FA8F5'], ['🔞 adult', '#F26B5B'],
  ['🎮 one-more-match', '#DFFF3A'], ['🛍️ flash-sale', '#FFC9A8'], ['📰 doomscroll', '#BDEFD5'], ['💘 swipe-right', '#F7A8D8'],
] as const;
const GOOD = [['📚 wikipedia.org', '#BDEFD5'], ['💻 github.com', '#BDEFD5'], ['🎓 khanacademy.org', '#BDEFD5'], ['✉️ mail', '#BDEFD5']] as const;

/**
 * Interactive masthead: a lantern ("noor" = light) whose shield filters a stream of distractions.
 * Drag the lantern, push chips with the cursor, flick a chip into the shield, scroll to speed up time.
 */
export function Hero({ onCount }: { onCount: (blocked: number, passed: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const still = reducedMotion();
    let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now();
    let blocked = 0, passed = 0, speed = 1, lastScroll = window.scrollY, pulse = 0;
    const orb = { x: 0, y: 0, r: 46, shield: 150, dragging: false };
    // the headline/copy box: chips are nudged out of it so the text stays readable
    const keepOut = { x0: 0, y0: 0, x1: 0, y1: 0, mobile: false };
    const pointer = { x: -999, y: -999, down: false, chip: null as Chip | null, px: 0, py: 0 };
    const chips: Chip[] = [], sparks: Spark[] = [];
    ctx.font = '600 15px "JetBrains Mono", monospace';

    const size = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const mobile = W < 700;
      const copy = cv.parentElement?.querySelector('.hero-copy');
      if (copy) {
        const c = copy.getBoundingClientRect();
        const kids = Array.from(copy.children).map((k) => k.getBoundingClientRect());
        const right = Math.max(...kids.map((k) => k.right), c.left);
        Object.assign(keepOut, { x0: c.left - r.left - 20, y0: c.top - r.top - 10, x1: right - r.left + 24, y1: c.bottom - r.top + 16, mobile });
      }
      orb.x = mobile ? W * 0.5 : W * 0.72;
      orb.y = mobile ? Math.min(H - 110, keepOut.y1 + (H - keepOut.y1) / 2) : H * 0.52;
      orb.shield = Math.max(95, Math.min(165, W * 0.14));
    };

    const spawn = (anywhere = false) => {
      const good = Math.random() < 0.22;
      const [label, color] = good ? GOOD[Math.floor(Math.random() * GOOD.length)] : BAD[Math.floor(Math.random() * BAD.length)];
      ctx.font = '600 14px "JetBrains Mono", monospace';
      const w = ctx.measureText(label).width + 30;
      const edge = Math.floor(Math.random() * 4);
      const minX = keepOut.mobile ? 0 : keepOut.x1;
      let x = edge === 0 ? (keepOut.mobile ? -w : W + w) : edge === 1 ? W + w : minX + Math.random() * (W - minX);
      let y = edge < 2 ? (keepOut.mobile ? keepOut.y1 + Math.random() * (H - keepOut.y1) : Math.random() * H) : edge === 2 ? (keepOut.mobile ? H + 30 : -30) : H + 30;
      if (anywhere) {
        // keep the initial chips away from the lantern so the first frame reads clearly
        let tries = 0;
        do { x = Math.random() * W; y = Math.random() * H; tries++; } while (tries < 60 && (Math.hypot(x - orb.x, y - orb.y) < orb.shield + 60 || (x + w / 2 > keepOut.x0 && x - w / 2 < keepOut.x1 && y > keepOut.y0 - 20 && y < keepOut.y1 + 20)));
      }
      const a = Math.atan2(orb.y - y, orb.x - x), s = 0.35 + Math.random() * 0.45;
      chips.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, label, good, color, w, life: 1 });
    };

    const burst = (x: number, y: number, color: string, n = 14) => {
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3.2; sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color }); }
    };

    const roundRect = (x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, W, H);
      // starfield grid
      ctx.fillStyle = 'rgba(255,248,236,0.12)';
      for (let gx = 20; gx < W; gx += 44) for (let gy = 20; gy < H; gy += 44) ctx.fillRect(gx, gy, 1.5, 1.5);
      // orbit rings
      const breathe = still ? 0 : Math.sin(t / 900) * 4;
      ctx.save(); ctx.translate(orb.x, orb.y);
      ctx.strokeStyle = 'rgba(169,155,240,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([10, 9]); ctx.lineDashOffset = still ? 0 : -t / 40;
      ctx.beginPath(); ctx.arc(0, 0, orb.shield + breathe, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = `rgba(255,201,77,${0.25 + pulse * 0.6})`; ctx.lineWidth = 2 + pulse * 6;
      ctx.beginPath(); ctx.arc(0, 0, orb.shield * 0.62, 0, Math.PI * 2); ctx.stroke();
      // glow
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, orb.r * 3.2);
      g.addColorStop(0, 'rgba(255,214,110,0.95)'); g.addColorStop(0.35, 'rgba(255,201,77,0.45)'); g.addColorStop(1, 'rgba(255,201,77,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, orb.r * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFC94D'; ctx.beginPath(); ctx.arc(0, 0, orb.r, 0, Math.PI * 2); ctx.fill();
      // face: eyes follow the pointer
      const la = Math.atan2(pointer.y - orb.y, pointer.x - orb.x), lk = pointer.x < -900 ? 0 : 4;
      ctx.fillStyle = '#15123A';
      for (const ex of [-14, 14]) { ctx.beginPath(); ctx.arc(ex + Math.cos(la) * lk, -6 + Math.sin(la) * lk, 5.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = '#15123A'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 8, 11, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.restore();

      for (const c of chips) {
        ctx.globalAlpha = Math.max(0, c.life);
        ctx.fillStyle = c.color; roundRect(c.x - c.w / 2, c.y - 17, c.w, 34, 17); ctx.fill();
        ctx.strokeStyle = '#15123A'; ctx.lineWidth = c.grabbed ? 3 : 1.5; ctx.stroke();
        ctx.fillStyle = '#15123A'; ctx.font = '600 14px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(c.label, c.x, c.y + 1);
      }
      ctx.globalAlpha = 1;
      for (const s of sparks) { ctx.globalAlpha = Math.max(0, s.life); ctx.fillStyle = s.color; ctx.fillRect(s.x - 2.5, s.y - 2.5, 5, 5); }
      ctx.globalAlpha = 1;
    };

    const step = (dt: number) => {
      const k = dt / 16.67 * speed;
      speed += (1 - speed) * 0.04;
      pulse *= 0.93;
      if (chips.length < (W < 700 ? 9 : 16) && Math.random() < 0.05 * speed) spawn();
      for (let i = chips.length - 1; i >= 0; i--) {
        const c = chips[i];
        if (c.grabbed) continue;
        // gentle pull toward the lantern
        const dx = orb.x - c.x, dy = orb.y - c.y, d = Math.hypot(dx, dy) || 1;
        c.vx += (dx / d) * 0.012 * k; c.vy += (dy / d) * 0.012 * k;
        // cursor repels
        const px = c.x - pointer.x, py = c.y - pointer.y, pd = Math.hypot(px, py);
        if (pd < 120 && !orb.dragging) { c.vx += (px / pd) * 0.5; c.vy += (py / pd) * 0.5; }
        // stay out of the copy box: push right on desktop, down on mobile
        if (c.x + c.w / 2 > keepOut.x0 && c.x - c.w / 2 < keepOut.x1 && c.y > keepOut.y0 && c.y < keepOut.y1) {
          if (keepOut.mobile) { c.vy += 0.6; c.vx *= 0.96; } else { c.vx += 0.6; c.vy *= 0.96; }
        }
        const sp = Math.hypot(c.vx, c.vy), max = 6;
        if (sp > max) { c.vx = (c.vx / sp) * max; c.vy = (c.vy / sp) * max; }
        c.vx *= 0.992; c.vy *= 0.992;
        c.x += c.vx * k; c.y += c.vy * k;
        if (c.life < 1) c.life -= 0.06 * k;
        if (c.life <= 0 || c.x < -400 || c.x > W + 400 || c.y < -300 || c.y > H + 300) { chips.splice(i, 1); continue; }
        if (c.life === 1) {
          if (!c.good && d < orb.shield) { c.life = 0.99; c.vx *= -1.6; c.vy *= -1.6; burst(c.x, c.y, c.color); blocked++; onCount(blocked, passed); }
          else if (c.good && d < orb.r + 10) { c.life = 0.99; pulse = 1; burst(orb.x, orb.y, '#BDEFD5', 10); passed++; onCount(blocked, passed); }
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.x += s.vx * k; s.y += s.vy * k; s.vy += 0.04 * k; s.life -= 0.025 * k; if (s.life <= 0) sparks.splice(i, 1); }
    };

    const loop = (t: number) => {
      const dt = Math.min(48, t - last); last = t;
      const sc = window.scrollY; speed = Math.min(5, speed + Math.abs(sc - lastScroll) * 0.02); lastScroll = sc;
      step(dt); draw(t);
      raf = requestAnimationFrame(loop);
    };

    const local = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const down = (e: PointerEvent) => {
      const p = local(e);
      pointer.down = true; pointer.px = p.x; pointer.py = p.y;
      if (Math.hypot(p.x - orb.x, p.y - orb.y) < orb.r + 18) { orb.dragging = true; cv.setPointerCapture(e.pointerId); return; }
      const hit = chips.find((c) => c.life === 1 && Math.abs(p.x - c.x) < c.w / 2 && Math.abs(p.y - c.y) < 18);
      if (hit) { hit.grabbed = true; pointer.chip = hit; cv.setPointerCapture(e.pointerId); }
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      if (orb.dragging) { orb.x = Math.max(orb.r, Math.min(W - orb.r, p.x)); orb.y = Math.max(orb.r, Math.min(H - orb.r, p.y)); }
      if (pointer.chip) { pointer.chip.vx = p.x - pointer.x; pointer.chip.vy = p.y - pointer.y; pointer.chip.x = p.x; pointer.chip.y = p.y; }
      pointer.x = p.x; pointer.y = p.y;
      if (still) draw(0);
    };
    const up = () => {
      orb.dragging = false;
      if (pointer.chip) { pointer.chip.grabbed = false; pointer.chip.vx *= 1.4; pointer.chip.vy *= 1.4; pointer.chip = null; }
      pointer.down = false;
    };
    const leave = () => { if (!pointer.down) { pointer.x = -999; pointer.y = -999; } };

    size();
    for (let i = 0; i < (W < 700 ? 6 : 11); i++) spawn(true);
    if (still) draw(0); else raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => { size(); if (still) draw(0); });
    ro.observe(cv);
    cv.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    cv.addEventListener('pointerleave', leave);
    document.fonts?.ready.then(() => still && draw(0));
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      cv.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up); cv.removeEventListener('pointerleave', leave);
    };
  }, [onCount]);

  return <canvas ref={ref} className="hero-canvas" aria-label="Interactive scene: a glowing lantern deflects distracting websites while useful ones pass through. Drag the lantern or flick a chip." role="img" />;
}
