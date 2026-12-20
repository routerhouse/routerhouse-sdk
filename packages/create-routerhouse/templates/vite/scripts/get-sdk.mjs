// Copies the RouterHouse SDK and widget into src/vendor/ once, from the hosted, version-pinned builds, and checks
// each file against its published hash. No npm package is needed (when @routerhouse/sdk is on npm you may install
// it instead and delete this script).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const FILES = [
  ['https://routerhouse.xyz/sdk/0.4.2/routerhouse-sdk.mjs', 'sha384-8b7Hw7KvJ8guE5vAs7onEUXzls1N28vM06SEqndu0Bx4KEeL2Yh5z7HdoyB+rZRY', 'src/vendor/routerhouse-sdk.mjs'],
  ['https://routerhouse.xyz/sdk/0.4.2/routerhouse-widget.js', 'sha384-HJu2sj0/mRvFvHoHeMo1HaxLBnODvtuNyrZUPyMfy0y40o8oIPxVfqkyO0GrXKQ9', 'public/routerhouse-widget.js'],
];
for (const [url, integrity, to] of FILES) {
  if (existsSync(to)) continue;
  const r = await fetch(url);
  if (!r.ok) { console.error(`${url}: HTTP ${r.status}`); process.exit(1); }
  const buf = Buffer.from(await r.arrayBuffer());
  const got = 'sha384-' + createHash('sha384').update(buf).digest('base64');
  if (got !== integrity) { console.error(`${url}: hash ${got} is not the pinned ${integrity}; refusing to use it`); process.exit(1); }
  mkdirSync(to.slice(0, to.lastIndexOf('/')), { recursive: true });
  writeFileSync(to, buf);
  console.log(`wrote ${to}`);
}
