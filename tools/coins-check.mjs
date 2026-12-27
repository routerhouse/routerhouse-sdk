// Every coin this repo names, read from the chain itself: the contract exists, and its own symbol and decimals are the
// ones we list. Covers the SDK's lists (DEFAULT_TOKENS, SOLANA_TOKENS) on every chain, and the coins written into the
// examples, templates and integrations people copy. Run in CI and before every publish (npm run check:coins).
// Why: 0.1.0 to 0.4.5 listed as WHYPE on Kinetiq Elysium another wrapper of HYPE, symbol WETH (found 2026-12-27).
// Exit 1 = a coin is wrong, 2 = a chain could not be read (never counted as right).
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const railhaus = (id) => `https://rpc.railhaus.xyz/gullychain/evm/${id}`;
export const RPC = {
  1: [railhaus(1), 'https://ethereum-rpc.publicnode.com'], 8453: [railhaus(8453), 'https://mainnet.base.org'], 56: [railhaus(56), 'https://bsc-dataseed.bnbchain.org'],
  4663: [railhaus(4663), 'https://rpc.mainnet.chain.robinhood.com'], 99901: [railhaus(99901), 'https://rpc.elysium.kinetiq.xyz'], 6714: [railhaus(6714), 'https://rpc.anubispace.org'],
  solana: ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'],
};
const NATIVE = /^0x0{40}$/;
/** How a contract writes its symbol when it is not the name people use. Only for a contract checked by hand. */
export const WRITTEN_AS = {};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function rpc(chain, method, params, fetchFn = fetch) {
  let last;
  for (let i = 0; i < 6; i++) {
    const url = RPC[chain]?.[i % RPC[chain].length]; if (!url) throw new Error(`no chain address known for ${chain}`);
    try {
      const r = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(15000) });
      const j = await r.json();
      if (j.error) { if (/revert/i.test(j.error.message ?? '')) return '0x'; throw new Error(j.error.message); }
      if (!r.ok || !('result' in j)) throw new Error(`HTTP ${r.status}`);
      return j.result;
    } catch (e) { last = e; await sleep(400 * (i + 1)); }
  }
  throw new Error(`${chain} could not be read: ${last?.message}`);
}
/** An ABI string, or the bytes32 some old coins answer. */
export function abiText(hex) {
  const b = Buffer.from((hex ?? '0x').slice(2), 'hex'); if (!b.length) return '';
  if (b.length >= 64) { const n = Number(BigInt('0x' + b.subarray(32, 64).toString('hex'))); return b.subarray(64, 64 + n).toString('utf8'); }
  return b.toString('utf8').replace(/\0+$/, '');
}
export async function readEvm(chain, address, fetchFn) {
  const code = await rpc(chain, 'eth_getCode', [address, 'latest'], fetchFn);
  if (!code || code === '0x') return null;
  const ask = (data) => rpc(chain, 'eth_call', [{ to: address, data }, 'latest'], fetchFn);
  const [s, n, d] = [await ask('0x95d89b41'), await ask('0x06fdde03'), await ask('0x313ce567')];
  return { symbol: abiText(s), name: abiText(n), decimals: d === '0x' ? null : Number(BigInt(d)) };
}

// ---- Solana: decimals from the mint, the symbol from the coin's metadata (Token-2022 inside the mint, else Metaplex)
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const from58 = (s) => { let n = 0n; for (const c of s) n = n * 58n + BigInt(B58.indexOf(c)); return Buffer.from(n.toString(16).padStart(64, '0'), 'hex'); };
const to58 = (b) => { let n = BigInt('0x' + b.toString('hex')), s = ''; while (n) { s = B58[Number(n % 58n)] + s; n /= 58n; } for (const x of b) { if (x) break; s = '1' + s; } return s; };
const P = 2n ** 255n - 19n;
const pow = (b, e) => { let r = 1n; b %= P; while (e) { if (e & 1n) r = (r * b) % P; b = (b * b) % P; e >>= 1n; } return r; };
const D = (P - (121665n * pow(121666n, P - 2n)) % P) % P;
/** Is this a point of ed25519? A program address never is. */
const onCurve = (buf) => {
  const y = BigInt('0x' + Buffer.from(buf).reverse().toString('hex')) & ((1n << 255n) - 1n); if (y >= P) return false;
  const x2 = ((y * y - 1n + P) * pow(D * y * y + 1n, P - 2n)) % P;
  return x2 === 0n || pow(x2, (P - 1n) / 2n) === 1n;
};
const METAPLEX = 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s';
export function metadataAddress(mint) {
  for (let bump = 255; bump >= 0; bump--) {
    const h = createHash('sha256').update(Buffer.concat([Buffer.from('metadata'), from58(METAPLEX), from58(mint), Buffer.from([bump]), from58(METAPLEX), Buffer.from('ProgramDerivedAddress')])).digest();
    if (!onCurve(h)) return to58(h);
  }
  throw new Error('no metadata address');
}
export async function readSolana(mint, fetchFn) {
  const acc = (await rpc('solana', 'getAccountInfo', [mint, { encoding: 'jsonParsed' }], fetchFn))?.value;
  const info = acc?.data?.parsed?.type === 'mint' ? acc.data.parsed.info : null; if (!info) return null;
  const own = (info.extensions ?? []).find((x) => x.extension === 'tokenMetadata')?.state;
  if (own?.symbol) return { symbol: own.symbol, name: own.name, decimals: info.decimals };
  const m = (await rpc('solana', 'getAccountInfo', [metadataAddress(mint), { encoding: 'base64' }], fetchFn))?.value;
  if (!m) return { symbol: '', name: '', decimals: info.decimals };
  const b = Buffer.from(m.data[0], 'base64'); let at = 65; // key 1, update authority 32, mint 32
  const next = () => { const n = b.readUInt32LE(at); const s = b.subarray(at + 4, at + 4 + n).toString('utf8').replace(/\0+$/, ''); at += 4 + n; return s; };
  const name = next(); return { symbol: next(), name, decimals: info.decimals };
}

/** null = the same coin; else what differs. */
export function differs(want, got) {
  if (!got) return 'no such contract on this chain';
  const sym = WRITTEN_AS[want.address.toLowerCase()] ?? want.symbol;
  if (got.symbol !== sym) return `the chain calls it ${JSON.stringify(got.symbol)} (${got.name})`;
  if (got.decimals !== want.decimals) return `the chain says ${got.decimals} decimals, we say ${want.decimals}`;
  return null;
}
/** Coins written as text in a file, in the three ways our examples write them. The chain is not named there. */
export function coinsIn(text) {
  const out = []; const add = (address, symbol, decimals) => { if (!NATIVE.test(address)) out.push({ address, symbol, decimals: Number(decimals) }); };
  for (const m of text.matchAll(/address: ?["'](0x[0-9a-fA-F]{40})["'], ?symbol: ?["']([^"']+)["'], ?decimals: ?(\d+)/g)) add(m[1], m[2], m[3]);
  for (const m of text.matchAll(/["']?(\w+)["']?: ?[[(]["'](0x[0-9a-fA-F]{40})["'], ?(\d+)[\])]/g)) add(m[2], m[1], m[3]);
  for (const m of text.matchAll(/buy: ?["'](0x[0-9a-fA-F]{40})["'][^\n}]*symbol: ?["']([^"']+)["'], ?decimals: ?(\d+)/g)) add(m[1], m[2], m[3]);
  return out;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { DEFAULT_TOKENS, SOLANA_TOKENS, FALLBACK_CHAINS } = await import('../packages/sdk/dist/index.js');
  let bad = 0, unread = 0, read = 0; const cache = new Map();
  const get = (chain, a) => { const k = `${chain}:${chain === 'solana' ? a : a.toLowerCase()}`; if (!cache.has(k)) cache.set(k, chain === 'solana' ? readSolana(a) : readEvm(chain, a)); return cache.get(k); };
  const line = (ok, t) => console.log(`${ok ? 'ok  ' : 'BAD '} ${t}`);
  const lists = [...Object.entries(DEFAULT_TOKENS).map(([c, l]) => [Number(c), l]), ['solana', SOLANA_TOKENS.map((t) => ({ ...t, address: t.mint }))]];
  for (const [chain, list] of lists) for (const t of list) {
    if (NATIVE.test(t.address)) {
      const c = FALLBACK_CHAINS.find((x) => x.chainId === chain); const ok = c?.nativeToken === t.symbol; read++; if (!ok) { bad++; line(false, `${chain} native coin: we say ${t.symbol}, the chain list ${c?.nativeToken}`); } continue;
    }
    try { const got = await get(chain, t.address); const why = differs(t, got); read++; if (why) bad++; line(!why, `${chain} ${t.symbol} ${t.address} ${why ?? `(${got.name}, ${got.decimals})`}`); } catch (e) { unread++; line(false, `${chain} ${t.symbol} ${t.address} ${e.message}`); }
  }
  const files = execFileSync('git', ['ls-files', 'examples', 'integrations', 'packages', 'docs', 'clients', 'README.md'], { encoding: 'utf8' }).split('\n').filter((f) => /\.(m?js|tsx?|py|go|php|html|md)$/.test(f) && !/(^|\/)tests?\/|\.test\.|test_|_test\.|\/recorded|sdk\/src\/tokens\.ts/.test(f));
  const seen = new Map();
  for (const f of files) for (const c of coinsIn(readFileSync(new URL('../' + f, import.meta.url), 'utf8'))) { const k = `${c.address.toLowerCase()} ${c.symbol} ${c.decimals}`; if (!seen.has(k)) seen.set(k, { ...c, files: [] }); if (!seen.get(k).files.includes(f)) seen.get(k).files.push(f); }
  for (const c of seen.values()) {
    let hit = null, err = null; const why = [];
    for (const chain of Object.keys(RPC).filter((x) => x !== 'solana').map(Number)) { try { const got = await get(chain, c.address); if (!got) continue; const w = differs(c, got); if (!w) { hit = chain; break; } why.push(`${chain}: ${w}`); } catch (e) { err = e; } }
    if (hit !== null) read++; else if (err) unread++; else bad++;
    line(hit !== null, `${c.symbol} ${c.address} in ${c.files.length} file(s)${hit !== null ? ` = chain ${hit}` : ` ${why.join('; ') || err?.message || 'on none of our chains'}: ${c.files.join(', ')}`}`);
  }
  console.log(`coins: ${read} read, ${bad} wrong, ${unread} not readable`);
  process.exit(bad ? 1 : unread ? 2 : 0);
}
