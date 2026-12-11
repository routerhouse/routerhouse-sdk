// Copies the RouterHouse SDK and widget into src/vendor/ once, from the hosted, version-pinned builds, and checks
// each file against its published hash. No npm package is needed (when @routerhouse/sdk is on npm you may install
// it instead and delete this script).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const FILES = [
  ['https://routerhouse.xyz/sdk/0.2.0/routerhouse-sdk.mjs', 'sha384-twq/ng49z+wa1fv2ioSj6nhWasN8F+NBjBmdljg0mLsm2044b27ocBzmT/6DiLje', 'src/vendor/routerhouse-sdk.mjs'],
  ['https://routerhouse.xyz/sdk/0.2.0/routerhouse-widget.js', 'sha384-XC9k2iC+xJaggBp0QeVnb+S/guyGOGrM7HAO3stk5ehXdgi0fR7+XSDJvRhWo6Qi', 'public/routerhouse-widget.js'],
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
