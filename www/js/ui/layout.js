// Responsive layout. The painted scenes are 1080x1920; the stage is as wide as the viewport (phones) or capped on
// tablets / desktop. All sizes derive from `u` = 1% of stage width. Artwork positions come from skin.json (fractions of the art).
import { sceneConfig } from '../core/assets.js';

const ART_RATIO = 1920 / 1080;

function safeInsets() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const r = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  probe.remove();
  return r;
}

export function computeLayout(vw, vh, nOpp) {
  const scene = sceneConfig(nOpp);
  const safe = safeInsets();
  const Ws = Math.round(Math.min(vw, Math.max(vh / 1.6, 300), 640));
  const u = Ws / 100;
  const artH = Ws * ART_RATIO;
  const tt0 = scene.tableTop * artH;
  const bottomPad = Math.max(safe.b, u * 1.2) + u * 0.4;
  const gap = u * 1.0;

  const make = (s) => {
    const cw = Ws * 0.195 * s, ch = cw * 1.4;
    const pcw = Ws * 0.15 * s, pch = pcw * 1.4;
    return {
      cw, ch, pcw, pch,
      handH: ch + u * 5 * s,
      actH: u * 11.5 * s,
      statusH: u * 5.2 * s,
      pilesH: pch + u * 5.4 * s
    };
  };
  const meldMinFor = (sc) => u * 22 * (0.7 + 0.3 * sc);
  let s = 1, m = make(1);
  const needAt = (mm, sc = s) => mm.handH + mm.actH + mm.statusH + mm.pilesH + meldMinFor(sc) + gap * 4 + bottomPad;
  const maxShift = scene.maxShift * artH;
  let T = vh - tt0;
  let shift = Math.max(0, needAt(m) - T);
  while (shift > maxShift && s > 0.7) { s -= 0.03; m = make(s); shift = Math.max(0, needAt(m, s) - T); }
  shift = Math.min(shift, maxShift);
  const tableTop = tt0 - shift;

  const handBottom = vh - bottomPad;
  const handTop = handBottom - m.handH;
  const actTop = handTop - gap * 0.6 - m.actH;
  const pilesTop = actTop - gap * 0.8 - m.pilesH;
  const statusTop = pilesTop - m.statusH - gap * 0.3;
  let meldTop = tableTop + u * 0.5;
  let meldBottom = statusTop - gap * 0.5;
  const meldMin = meldMinFor(s);
  if (meldBottom - meldTop < meldMin) meldTop = meldBottom - meldMin;
  return {
    Ws, u, vw, vh, artH, shift, artTop: -shift, tableTop, safe, scale: s, scene,
    hudTop: Math.max(safe.t, u * 1.5) + u * 0.5,
    hand: { top: handTop, h: m.handH, cw: m.cw, ch: m.ch },
    act: { top: actTop, h: m.actH },
    piles: { top: pilesTop, h: m.pilesH, cw: m.pcw, ch: m.pch },
    status: { top: statusTop, h: m.statusH },
    meld: { top: meldTop, h: meldBottom - meldTop, cw: Ws * 0.115 }
  };
}

export function applyLayout(stage, L) {
  const st = stage.style;
  st.setProperty('--sw', L.Ws + 'px');
  st.setProperty('--u', L.u + 'px');
  st.setProperty('--vh', L.vh + 'px');
  st.setProperty('--artH', L.artH + 'px');
  st.setProperty('--artTop', L.artTop + 'px');
  st.setProperty('--hudTop', L.hudTop + 'px');
  st.setProperty('--cw', L.hand.cw + 'px');
  st.setProperty('--ch', L.hand.ch + 'px');
  st.setProperty('--handTop', L.hand.top + 'px');
  st.setProperty('--handH', L.hand.h + 'px');
  st.setProperty('--actTop', L.act.top + 'px');
  st.setProperty('--actH', L.act.h + 'px');
  st.setProperty('--pilesTop', L.piles.top + 'px');
  st.setProperty('--pilesH', L.piles.h + 'px');
  st.setProperty('--pcw', L.piles.cw + 'px');
  st.setProperty('--pch', L.piles.ch + 'px');
  st.setProperty('--statusTop', L.status.top + 'px');
  st.setProperty('--statusH', L.status.h + 'px');
  st.setProperty('--meldTop', L.meld.top + 'px');
  st.setProperty('--meldH', L.meld.h + 'px');
  st.setProperty('--safeT', L.safe.t + 'px');
  st.setProperty('--safeB', L.safe.b + 'px');
}
