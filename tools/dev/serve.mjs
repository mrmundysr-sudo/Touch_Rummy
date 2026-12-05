// Tiny helper for tests/screenshots: serves a directory to a Playwright page from a virtual origin (no sockets).
import fs from 'node:fs';
import path from 'node:path';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.ttf': 'font/ttf', '.gif': 'image/gif', '.md': 'text/plain' };
export const ORIGIN = 'http://touchrummy.test';
export async function mount(context, root) {
  await context.route(ORIGIN + '/**', async (route) => {
    const u = new URL(route.request().url());
    let p = path.join(root, decodeURIComponent(u.pathname));
    if (p.endsWith(path.sep) || (fs.existsSync(p) && fs.statSync(p).isDirectory())) p = path.join(p, 'index.html');
    if (!p.startsWith(root) || !fs.existsSync(p)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, contentType: MIME[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(p) });
  });
}
