#!/usr/bin/env node
// Read-only: the live numbers every listing package quotes. Run it the day you submit and paste the output.
//   node integrations/facts/collect.mjs            human-readable
//   node integrations/facts/collect.mjs --json     machine-readable
// Reads: each chain's public RPC (contract code, vault() of both pool managers), the Gully Core API (pool counts),
// the RouterHouse API (chains, venues) and the RouterHouse listing API (routed volume). Sends nothing.
import { readFileSync } from 'node:fs';

export const book = JSON.parse(readFileSync(new URL('./gully-core.json', import.meta.url), 'utf8'));
const CORE_API = process.env.GULLY_CORE_API || 'https://app.gullycore.xyz';
const RH_API = process.env.ROUTERHOUSE_API || 'https://api.routerhouse.xyz';
const RH_LISTING = process.env.ROUTERHOUSE_LISTING || 'https://app.routerhouse.xyz/api/listing';

async function getJson(url, ms = 20000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}
export async function rpc(url, method, params) {
  const r = await fetch(url, {
    method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const j = await r.json();
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result;
}
const VAULT_SELECTOR = '0xfbfa77cf'; // vault()
const addr = (word) => '0x' + word.slice(-40);

/** On-chain facts of one chain: code size of the core contracts, and that both pool managers point at the vault. */
export async function chainFacts(chainId) {
  const c = book.chains[chainId];
  const out = { chainId: Number(chainId), name: c.name, contracts: {}, managersPointAtVault: null };
  for (const [k, a] of Object.entries({ ...book.core, universalRouter: c.universalRouter })) {
    const code = await rpc(c.rpc, 'eth_getCode', [a, 'latest']);
    out.contracts[k] = { address: a, codeBytes: (code.length - 2) / 2 };
  }
  const [v1, v2] = await Promise.all(['clPoolManager', 'binPoolManager'].map((k) =>
    rpc(c.rpc, 'eth_call', [{ to: book.core[k], data: VAULT_SELECTOR }, 'latest'])));
  out.managersPointAtVault = [v1, v2].every((w) => addr(w).toLowerCase() === book.core.vault.toLowerCase());
  return out;
}

/** Pools the Gully Core indexer knows on a chain (CL + Bin). */
export async function poolCount(chainId) {
  const j = await getJson(`${CORE_API}/v1/chains/${chainId}/pools`);
  return { total: j.data.total, toBlock: j.provenance?.toBlock ?? null, at: j.provenance?.generatedAt ?? null };
}

export async function collect() {
  const facts = { readAt: new Date().toISOString(), gullyCore: {}, routerhouse: {} };
  for (const id of Object.keys(book.chains)) {
    const row = {};
    try { Object.assign(row, await chainFacts(id)); } catch (e) { row.error = String(e.message); }
    try { row.pools = await poolCount(id); } catch (e) { row.pools = { error: String(e.message) }; }
    facts.gullyCore[id] = row;
  }
  try {
    const { chains } = await getJson(`${RH_API}/v1/chains`);
    facts.routerhouse.chains = chains.map((c) => ({ chainId: c.chainId, name: c.name, status: c.status, venues: c.venues, outsideVenues: c.outsideVenues, routerFeeBps: c.routerFeeBps }));
  } catch (e) { facts.routerhouse.chains = { error: String(e.message) }; }
  try {
    const v = await getJson(`${RH_LISTING}/v1/volume`);
    facts.routerhouse.routed = { usd24h: v.routed?.usd24h ?? null, fills24h: v.routed?.fills24h ?? null, days7: v.routed?.days7 ?? null };
  } catch (e) { facts.routerhouse.routed = { error: String(e.message) }; }
  return facts;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('facts/collect.mjs')) {
  const f = await collect();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(f, null, 2)); process.exit(0); }
  console.log(`Read ${f.readAt}\n\nGully Core (${book.lineage}; ${book.licence}; source ${book.sourceRepo})`);
  for (const [id, r] of Object.entries(f.gullyCore)) {
    if (r.error) { console.log(`  ${id}: could not read the chain (${r.error})`); continue; }
    const ok = Object.values(r.contracts).every((c) => c.codeBytes > 0);
    console.log(`  ${r.name} (${id}): contracts ${ok ? 'deployed' : 'MISSING CODE'}, managers point at the vault: ${r.managersPointAtVault}, pools: ${r.pools.error ? 'not read (' + r.pools.error + ')' : r.pools.total}`);
  }
  console.log('\nRouterHouse');
  if (Array.isArray(f.routerhouse.chains)) for (const c of f.routerhouse.chains) console.log(`  ${c.name}: ${c.status}, ${c.venues} venues (${c.outsideVenues} outside), router fee ${c.routerFeeBps} bps`);
  else console.log('  chains not read: ' + f.routerhouse.chains.error);
  const rt = f.routerhouse.routed;
  console.log(rt.error ? '  routed volume not read: ' + rt.error : `  routed 24 h: $${rt.usd24h} in ${rt.fills24h} fills; last 7 days: ${(rt.days7 || []).map((d) => `${d.day} $${d.usd}`).join(', ')}`);
}
