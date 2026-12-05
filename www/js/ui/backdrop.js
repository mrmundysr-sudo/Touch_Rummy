import { h } from '../core/dom.js';
import { imageUrl, skin } from '../core/assets.js';

/** Full-bleed 'cover' image backdrop (title / win / loss). */
export function coverBackdrop(key) {
  return h('div.bg.cover', {}, h('img.art', { src: imageUrl(key), alt: '' }));
}

/**
 * Table scene: the painted 1080x1920 art sits at the top (optionally shifted up); if the screen is taller than the art,
 * the wood at the bottom is continued by mirrored strips so there is never a seam.
 */
export function sceneBackdrop(key, L) {
  const url = imageUrl(key);
  const img = h('img.art', { src: url, alt: '', style: { top: L.artTop + 'px', height: L.artH + 'px' } });
  const bg = h('div.bg', {}, img);
  const extH = Math.ceil(L.vh - (L.artTop + L.artH));
  if (extH > 1) {
    const src = skin.imgs[key];
    const cv = h('canvas.ext', { style: { top: Math.floor(L.artTop + L.artH - 1) + 'px', height: extH + 1 + 'px' } });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(L.Ws * dpr); cv.height = Math.round((extH + 1) * dpr);
    if (src) {
      const ctx = cv.getContext('2d');
      const k = L.Ws / src.naturalWidth;                 // natural px -> css px
      const stripNat = Math.min(140, src.naturalHeight * 0.08);
      const stripCss = stripNat * k;
      let y = 0, flip = true;
      while (y < extH + 1) {
        ctx.save();
        ctx.scale(dpr, dpr);
        if (flip) { ctx.translate(0, y + stripCss); ctx.scale(1, -1); ctx.drawImage(src, 0, src.naturalHeight - stripNat, src.naturalWidth, stripNat, 0, 0, L.Ws, stripCss); }
        else ctx.drawImage(src, 0, src.naturalHeight - stripNat, src.naturalWidth, stripNat, 0, y, L.Ws, stripCss);
        ctx.restore();
        y += stripCss; flip = !flip;
      }
      // darken gently towards the bottom for UI contrast
      const g = ctx.createLinearGradient(0, 0, 0, cv.height);
      g.addColorStop(0, 'rgba(20,8,0,0)'); g.addColorStop(1, 'rgba(20,8,0,.35)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);
    }
    bg.appendChild(cv);
  }
  // soft shade under the table zone so cards and buttons stay readable on busy wood grain
  bg.appendChild(h('div', { style: { position: 'absolute', left: 0, right: 0, bottom: 0, height: Math.max(0, L.vh - L.tableTop) + 'px', background: 'linear-gradient(180deg, rgba(20,8,0,0) 0%, rgba(20,8,0,.28) 60%, rgba(20,8,0,.42) 100%)', pointerEvents: 'none' } }));
  return bg;
}
