// Builds the WordPress plugin zip: puts the widget the plugin names (routerhouse.xyz/sdk/<version>/, checked against the
// hash in the plugin) into the plugin and writes a reproducible zip + SHA256SUMS into integrations/wordpress/dist/. Nothing is published.
//   npm run build && node integrations/wordpress/build.mjs
import { createHash } from 'node:crypto';
import { deflateRawSync, crc32 } from 'node:zlib';
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostedFiles, sri } from '../../tools/build-hosted.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, 'routerhouse-swap');
// The plugin names the version routerhouse.xyz serves (tools/hosted-pins.mjs). While this repo builds a newer one, the file
// comes from that address; the hash decides, so other bytes never get into the zip.
const php = readFileSync(join(plugin, 'routerhouse-swap.php'), 'utf8');
const url = /ROUTERHOUSE_SWAP_HOSTED_URL = '([^']+)'/.exec(php)[1];
const integrity = /ROUTERHOUSE_SWAP_INTEGRITY\s+= '([^']+)'/.exec(php)[1];
let bytes = (await hostedFiles()).find((f) => url.endsWith('/' + f.path))?.bytes;
if (!bytes) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  bytes = Buffer.from(await r.arrayBuffer());
}
if (sri(bytes) !== integrity) throw new Error(`${url}: the plugin says ${integrity}, the file is ${sri(bytes)}`);
mkdirSync(join(plugin, 'assets'), { recursive: true });
writeFileSync(join(plugin, 'assets/routerhouse-widget.js'), bytes);

const files = [];
const walk = (d) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
walk(plugin);
const version = /Version:\s+([\d.]+)/.exec(readFileSync(join(plugin, 'routerhouse-swap.php'), 'utf8'))[1];

// a minimal, reproducible zip writer (fixed timestamp, sorted names, LF line endings in text files)
const DOS_TIME = 0, DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 9;
const local = [], central = []; let offset = 0;
for (const p of files) {
  const name = Buffer.from('routerhouse-swap/' + relative(plugin, p).replace(/\\/g, '/'));
  let data = readFileSync(p); if (!/\.(png|jpg|gif|woff2?)$/.test(p)) data = Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n'));
  const comp = deflateRawSync(data, { level: 9 }); const crc = crc32(data);
  const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(DOS_TIME, 10); h.writeUInt16LE(DOS_DATE, 12);
  h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x0314, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(DOS_TIME, 12); c.writeUInt16LE(DOS_DATE, 14);
  c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE((0o100644 << 16) >>> 0, 38); c.writeUInt32LE(offset, 42);
  local.push(h, name, comp); central.push(c, name); offset += 30 + name.length + comp.length;
}
const cd = Buffer.concat(central); const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...local, cd, end]);
mkdirSync(join(here, 'dist'), { recursive: true });
const out = `routerhouse-swap-wordpress-${version}.zip`;
writeFileSync(join(here, 'dist', out), zip);
const sum = createHash('sha256').update(zip).digest('hex');
writeFileSync(join(here, 'dist/SHA256SUMS'), `${sum}  ${out}\n`);
console.log(`${sum}  ${out}  (${files.length} files, ${zip.length} B)`);
