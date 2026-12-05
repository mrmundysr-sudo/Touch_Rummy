import { h } from '../core/dom.js';

/** Lightweight canvas confetti burst inside `host` (any positioned element). */
export function burstConfetti(host, count = 80) {
  const cv = h('canvas.confetti');
  host.append(cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = (cv.width = host.clientWidth * dpr), hh = (cv.height = host.clientHeight * dpr);
  const ctx = cv.getContext('2d');
  const colors = ['#ffd21a', '#22c55e', '#8b5cf6', '#f43f8e', '#f97316', '#38bdf8', '#ffffff'];
  const parts = Array.from({ length: count }, () => ({
    x: w * (0.2 + Math.random() * 0.6), y: hh * 0.38, vx: (Math.random() - 0.5) * 16 * dpr, vy: (-6 - Math.random() * 12) * dpr,
    g: (0.32 + Math.random() * 0.18) * dpr, r: (4 + Math.random() * 7) * dpr, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[(Math.random() * colors.length) | 0], life: 0
  }));
  const t0 = performance.now();
  const frame = (now) => {
    const t = now - t0;
    ctx.clearRect(0, 0, w, hh);
    for (const p of parts) {
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.vx *= 0.995;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - t / 2600);
      ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r); ctx.restore();
    }
    if (t < 2600) requestAnimationFrame(frame); else cv.remove();
  };
  requestAnimationFrame(frame);
}
