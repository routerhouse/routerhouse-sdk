// One file with the check that reads a Solana order, and the orders it is held to, for pages that do not install the SDK.
//   node tools/solana-check-file.mjs [folder]   writes the vectors here and, with a folder, solana-check.mjs + vectors there
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const plain = (_, v) => (typeof v === 'bigint' ? String(v) : v);
export async function vectors() {
  const { fx, bytes, ask, BAD } = await import('../packages/sdk/test/solana-check-cases.mjs');
  const b64 = (u) => Buffer.from(u).toString('base64');
  const good = Object.keys(fx.orders).map((n) => ({ name: n, venues: fx.orders[n].routePlan.map((l) => l.venue), ask: ask(n), transaction: b64(bytes(fx.orders[n])) }));
  const bad = BAD.map((c) => ({ name: c.name, order: c.order, ask: c.ask, transaction: b64(c.tx), why: c.why.source }));
  return `${JSON.stringify({ note: 'Recorded orders of the live router, never signed (good), and the same orders changed (bad). Written by tools/solana-check-file.mjs: do not edit.', good, bad }, plain, 1)}\n`;
}
export async function file() {
  const { build } = await import('esbuild'); const src = readFileSync(new URL('packages/sdk/src/solana-check.ts', ROOT));
  const r = await build({ entryPoints: [fileURLToPath(new URL('packages/sdk/src/solana-check.ts', ROOT))], bundle: true, format: 'esm', target: 'es2020', platform: 'neutral', legalComments: 'none', charset: 'utf8', write: false });
  return `// Built from routerhouse-sdk packages/sdk/src/solana-check.ts (sha256 ${createHash('sha256').update(String(src).replace(/\r/g, '')).digest('hex')}) by tools/solana-check-file.mjs. Do not edit here.\n${r.outputFiles[0].text}`;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('tools/stand-in/solana-check-vectors.json', ROOT), await vectors());
  const to = process.argv[2]; if (to) { mkdirSync(to, { recursive: true }); writeFileSync(join(to, 'solana-check.mjs'), await file()); writeFileSync(join(to, 'solana-check-vectors.json'), await vectors()); console.log(`written to ${to}`); }
}
