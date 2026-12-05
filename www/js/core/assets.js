// Skin / artwork loader.
// Resolution order for EVERY asset:  assets/skin/<path>  ->  assets/default/<path>  ->  built-in fallback (procedural cards, no-image).
// So artwork can be replaced by dropping a same-named file into assets/skin/ (see assets/README.md) and nothing can break:
// a missing or corrupt override silently falls back to the shipped default.
import { proceduralFace, proceduralBack } from '../ui/cardart.js';
import { cardCode } from '../engine/cards.js';

const DEFAULT_ROOT = 'assets/default/';
const SKIN_ROOT = 'assets/skin/';

export const skin = { cfg: null, urls: {}, imgs: {}, cardFaces: new Map(), fourColor: false, ready: false };

async function fetchJSON(url) {
  try { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) return null; return await r.json(); } catch { return null; }
}
function deepMerge(a, b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b ?? a;
  const out = Array.isArray(a) ? [...a] : { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && !Array.isArray(v) && typeof a?.[k] === 'object' && !Array.isArray(a?.[k]) ? deepMerge(a[k], v) : v;
  return out;
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
/** Try the skin override first, then the shipped default. Returns {url, img} or null. */
async function resolveImage(path) {
  for (const root of [SKIN_ROOT, DEFAULT_ROOT]) {
    const url = root + path;
    const img = await loadImage(url);
    if (img && img.naturalWidth > 0) return { url, img };
  }
  return null;
}

export async function initSkin() {
  const base = (await fetchJSON(DEFAULT_ROOT + 'skin.json')) || {};
  const over = (await fetchJSON(SKIN_ROOT + 'skin.json')) || {};
  skin.cfg = deepMerge(base, over);
  const cfg = skin.cfg;
  // fonts (override falls back to default)
  for (const [family, key] of [['TRDisplay', 'display'], ['TRBody', 'body']]) {
    const p = cfg.fonts?.[key];
    if (!p) continue;
    for (const root of [SKIN_ROOT, DEFAULT_ROOT]) {
      try {
        const ff = new FontFace(family, `url(${root + p})`);
        await ff.load();
        document.fonts.add(ff);
        break;
      } catch { /* try next */ }
    }
  }
  // images
  const entries = Object.entries(cfg.images || {});
  await Promise.all(entries.map(async ([key, path]) => {
    const r = await resolveImage(path);
    if (r) { skin.urls[key] = r.url; skin.imgs[key] = r.img; }
  }));
  // card faces: procedural unless the skin supplies PNGs
  if (cfg.cards?.enabled) {
    await Promise.all(Array.from({ length: 52 }, (_, id) => id).map(async (id) => {
      const r = await resolveImage((cfg.cards.pattern || 'img/cards/{code}.png').replace('{code}', cardCode(id)));
      if (r) skin.cardFaces.set(id, r.url);
    }));
  }
  // theme variables
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(cfg.theme || {})) if (typeof v === 'string') root.setProperty('--' + k, v);
  (cfg.theme?.playerColors || []).forEach((c, i) => root.setProperty('--pc' + i, c));
  skin.ready = true;
  return skin;
}

export const imageUrl = (key) => skin.urls[key] || '';
export const cardFaceUrl = (id) => skin.cardFaces.get(id) || proceduralFace(id, skin.fourColor);
export const cardBackUrl = () => skin.urls.cardBack || proceduralBack();
export const setFourColor = (on) => { skin.fourColor = !!on; };
export const sceneConfig = (nOpp) => skin.cfg.scenes[String(nOpp)];
export const character = (id) => skin.cfg.characters?.[id] || { name: id };
export const audioPaths = () => skin.cfg.audio || {};
export const AUDIO_ROOTS = [SKIN_ROOT, DEFAULT_ROOT];
export const t = (key, fallback = '') => skin.cfg?.text?.[key] ?? fallback;
