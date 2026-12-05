// Verifies every file referenced by skin.json exists (skin override or default).
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve('www/assets');
const rd = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const files = [`${root}/default/skin.json`, `${root}/skin/skin.json`];
const has = (rel) => fs.existsSync(`${root}/skin/${rel}`) || fs.existsSync(`${root}/default/${rel}`);
let bad = 0;
const walk = (o, p) => { if (typeof o === 'string') { if (!o.includes('{') && /\.(png|jpg|webp|mp3|ogg|wav|m4a|ttf|woff2?)$/.test(o) && !has(o)) { console.log('MISSING', p, o); bad++; } } else if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => walk(v, p + '/' + k)); };
files.forEach((f) => walk(rd(f), path.basename(path.dirname(f))));
console.log(bad ? `${bad} missing` : 'assets OK'); process.exit(bad ? 1 : 0);
