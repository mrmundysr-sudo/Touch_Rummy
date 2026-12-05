// Renders the Touch Rummy logo, app icon + native splash source art using headless Chromium.
// Usage: node tools/make_brand.mjs   (needs `playwright` available, e.g. the one preinstalled in the dev container)
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mount, ORIGIN } from './dev/serve.mjs';
const require = createRequire(process.env.PLAYWRIGHT_DIR || '/opt/node-tools/node_modules/');
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'www/assets/default/img');
const brand = path.join(root, 'tools/brand');
fs.mkdirSync(brand, { recursive: true });

const FONT = `@font-face{font-family:Lilita;src:url(${ORIGIN}/www/assets/default/fonts/LilitaOne-Regular.ttf)}`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ deviceScaleFactor: 1 });
await mount(ctx, root);

async function render(name, html, w, h, dir = out, transparent = true) {
  const page = await ctx.newPage();
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(dir, name), omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
  console.log('wrote', path.relative(root, path.join(dir, name)));
}

// ---------- logo: fan of four queens + TOUCH / RUMMY ----------
const cardsMod = `${ORIGIN}/www/js/ui/cardart.js`;
const logoHtml = `<!doctype html><meta charset=utf-8><style>${FONT}
html,body{margin:0;background:transparent}
#c{position:relative;width:1200px;height:820px}
.card{position:absolute;width:300px;top:20px;filter:drop-shadow(0 10px 14px rgba(0,0,0,.45));transform-origin:50% 120%}
svg{position:absolute;left:0;top:0}
</style><div id=c></div>
<script type=module>
import {proceduralFace} from '${cardsMod}';
const c=document.getElementById('c');
const q=[12*1+0, 12+13, 12+26, 12+39]; // Q spades, hearts, diamonds, clubs
const rot=[-24,-8,8,24], left=[205,385,560,735], top=[70,26,26,70];
q.forEach((id,i)=>{const im=new Image(); im.src=proceduralFace(id,true); im.className='card'; im.style.left=left[i]+'px'; im.style.top=top[i]+'px'; im.style.transform='rotate('+rot[i]+'deg)'; c.appendChild(im);});
const NS='http://www.w3.org/2000/svg';
const svg=document.createElementNS(NS,'svg'); svg.setAttribute('width',1200); svg.setAttribute('height',820); svg.setAttribute('viewBox','-50 0 1200 820');
svg.innerHTML=\`
<defs>
 <linearGradient id=y x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="#fff27a"/><stop offset=.5 stop-color="#ffd21a"/><stop offset=1 stop-color="#ff9f0a"/></linearGradient>
 <linearGradient id=w x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="#ffffff"/><stop offset=.6 stop-color="#f1ece2"/><stop offset=1 stop-color="#cfc6b6"/></linearGradient>
 <filter id=sh x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx=0 dy=14 stdDeviation=8 flood-color="#1c0d03" flood-opacity=".6"/></filter>
</defs>
<g filter="url(#sh)" font-family="Lilita" text-anchor="middle" stroke-linejoin="round">
 <text x=550 y=560 font-size=270 letter-spacing=6 fill="#5b2f10" stroke="#5b2f10" stroke-width=46 paint-order="stroke">TOUCH</text>
 <text x=550 y=560 font-size=270 letter-spacing=6 fill="url(#y)" stroke="#8a4a14" stroke-width=10 paint-order="stroke">TOUCH</text>
 <text x=550 y=775 font-size=250 letter-spacing=8 fill="#5b2f10" stroke="#5b2f10" stroke-width=46 paint-order="stroke">RUMMY</text>
 <text x=550 y=775 font-size=250 letter-spacing=8 fill="url(#w)" stroke="#8a6a44" stroke-width=9 paint-order="stroke">RUMMY</text>
</g>
\`;
c.appendChild(svg);
</script>`;
await render('logo.png', logoHtml, 1200, 820);

// ---------- app icon: colour ring + R ----------
const ringSvg = (size, withBg) => `
<svg xmlns=http://www.w3.org/2000/svg width=${size} height=${size} viewBox="0 0 1024 1024">
 <defs><radialGradient id=bg cx=.5 cy=.38 r=.9><stop offset=0 stop-color="#3a2456"/><stop offset=1 stop-color="#120b1d"/></radialGradient>
  <linearGradient id=gloss x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="#fff" stop-opacity=".28"/><stop offset=1 stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
 ${withBg ? '<rect width=1024 height=1024 fill="url(#bg)"/>' : ''}
 <g transform="translate(512 512)">
  <circle r="372" fill="#000" opacity=".35" cy="14"/>
  <path d="M0 0 L0 -360 A360 360 0 0 1 360 0 Z" fill="#8b3fd1"/>
  <path d="M0 0 L360 0 A360 360 0 0 1 0 360 Z" fill="#ec3a95"/>
  <path d="M0 0 L0 360 A360 360 0 0 1 -360 0 Z" fill="#f77f1d"/>
  <path d="M0 0 L-360 0 A360 360 0 0 1 0 -360 Z" fill="#2bb24f"/>
  <circle r="360" fill="none" stroke="#0d0a12" stroke-width="14"/>
  <circle r="232" fill="#100c17" stroke="#0d0a12" stroke-width="14"/>
  <text y="108" text-anchor="middle" font-family="Lilita" font-size="330" fill="#fffaf0">R</text>
  <path d="M-330 -60 A340 340 0 0 1 60 -335" fill="none" stroke="url(#gloss)" stroke-width="26" stroke-linecap="round"/>
 </g></svg>`;
const wrap = (svg, bg) => `<!doctype html><meta charset=utf-8><style>${FONT}html,body{margin:0;background:${bg}}svg{display:block}</style>${svg}`;
await render('icon.png', wrap(ringSvg(1024, true), '#120b1d'), 1024, 1024, out, false);
await render('icon_fg.png', wrap(ringSvg(1024, false), 'transparent'), 1024, 1024, brand, true);
await render('splash_mark.png', wrap(ringSvg(1024, false), 'transparent'), 1024, 1024, brand, true);
// native splash (square, dark bg, centred ring + wordmark)
const splash = `<!doctype html><meta charset=utf-8><style>${FONT}html,body{margin:0;width:2732px;height:2732px;background:#1a1020}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:40px}
.t{font-family:Lilita;color:#ffd21a;font-size:170px;letter-spacing:8px;text-shadow:0 10px 0 #5b2f10}</style>
<div style="width:760px;height:760px">${ringSvg(760, false)}</div><div class=t>TOUCH RUMMY</div>`;
await render('splash_2732.png', splash, 2732, 2732, brand, false);
await browser.close();
