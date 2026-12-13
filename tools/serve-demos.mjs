// Local preview of the demos with live reload:  node tools/serve-demos.mjs [port]   (default http://127.0.0.1:4890/)
//   node tools/serve-demos.mjs [port] --static <dir>   serve a finished build as it is (no rebuild, no reload): the deploy's gates use this
// It builds demos-dist/, serves it, rebuilds when a file under examples/ or packages/sdk/src changes and tells open
// pages to reload. The headers are the ones the edge sends in production (see docs/demos.md), so a CSP problem shows here.
import http from 'node:http';
import { watch, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { gzipSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const si = process.argv.indexOf('--static');
const STATIC = si > 0;
const dist = STATIC ? resolve(process.argv[si + 1]) : join(root, 'demos-dist'); // resolve: an absolute --static path stays as given
const port = Number(/^\d+$/.test(process.argv[2] ?? '') ? process.argv[2] : 4890);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const cspFor = (path) => { try { const c = JSON.parse(readFileSync(join(dist, 'csp.json'), 'utf8')); const hit = Object.keys(c.routes).find((r) => path.startsWith(r)); return hit ? c.routes[hit] : c.default; } catch { return "default-src 'self'"; } };
const clients = new Set();
let building = false, again = false;
function rebuild() {
  if (building) { again = true; return; }
  building = true;
  execFile(process.execPath, [join(root, 'tools/build-demos.mjs'), ...(process.env.DEMOS_WITH ? ['--with', process.env.DEMOS_WITH] : [])], { cwd: root }, (err, so, se) => {
    building = false; process.stdout.write(so); if (err) process.stderr.write(se || String(err));
    else for (const c of clients) c.write('data: reload\n\n');
    if (again) { again = false; rebuild(); }
  });
}
let t; const changed = (_e, f) => { if (f && /node_modules|demos-dist|\.demos-tmp|parse\.js$/.test(String(f))) return; clearTimeout(t); t = setTimeout(rebuild, 150); };
if (!STATIC) { for (const d of ['examples', 'packages/sdk/src', 'packages/mcp/src']) watch(join(root, d), { recursive: true }, changed); rebuild(); }
const RELOAD = '<script type="module" src="/__reload.js"></script>';
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__events') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); res.write('retry: 1000\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return; }
  if (url.pathname === '/__reload.js') { res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' }); return res.end("new EventSource('/__events').onmessage = () => location.reload();"); }
  let p = normalize(join(dist, decodeURIComponent(url.pathname)));
  if (!p.startsWith(dist)) { res.writeHead(403); return res.end(); }
  if (existsSync(p) && statSync(p).isDirectory()) { if (!url.pathname.endsWith('/')) { res.writeHead(301, { location: url.pathname + '/' + url.search }); return res.end(); } p = join(p, 'index.html'); }
  if (!existsSync(p)) { const nf = join(dist, '404.html'); res.writeHead(404, { 'content-type': TYPES['.html'] }); return res.end(existsSync(nf) ? readFileSync(nf) : 'Not found'); }
  let body = readFileSync(p); const type = TYPES[extname(p)] ?? 'application/octet-stream';
  if (type.startsWith('text/html') && !STATIC) body = Buffer.from(body.toString('utf8').replace('</body>', RELOAD + '</body>'));
  // text is compressed as the production edge does (Caddy encode), so load timings here match the real site
  const zip = /^(text\/|application\/(json|manifest)|image\/svg)/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  if (zip) body = gzipSync(body);
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': cspFor(url.pathname), 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', ...(zip ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}) });
  res.end(body);
}).listen(port, '127.0.0.1', () => console.log(`demos: http://127.0.0.1:${port}/  (${STATIC ? 'static: ' + dist : 'live reload on'})`));
