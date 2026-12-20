#!/usr/bin/env node
// Proof by SIMULATION (nothing is signed, nothing is sent): a Solana order built the way the demos build it pays the
// RouterHouse Squad exactly the fees the quote states.
//
//   node examples/demos/prove-solana-fee.mjs [--api https://api.routerhouse.xyz] [--rpc <Solana RPC>] [--taker <wallet>]
//
// It asks /v1/order for SOL -> DEEP with the demo fee (10 bps to the Squad), once with the fee taken from the input
// (SOL, paid as lamports to the Squad wallet) and once from the output (DEEP, paid to the Squad's DEEP account), then
// asks a Solana RPC to simulate the unsigned transaction and compares the Squad's balances before and after.
// The taker is any wallet that holds enough SOL; it never signs (sigVerify is off in a simulation).
import { readFileSync } from 'node:fs';
const cfg = JSON.parse(readFileSync(new URL('../demo-kit/fees.json', import.meta.url), 'utf8'));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const API = arg('api', 'https://api.routerhouse.xyz').replace(/\/$/, '');
const RPC = arg('rpc', 'https://api.mainnet-beta.solana.com');
const TAKER = arg('taker', '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9');
const AMOUNT = arg('amount', '10000000'); // 0.01 SOL
const SOL = 'So11111111111111111111111111111111111111112';
const DEEP = 'DpyVL7crxmDAgKuCZ6heGVkPzGAWyx7fkRDRrASadeep';
const SQUAD = cfg.solana.wallet;
const SQUAD_DEEP = cfg.solana.tokenAccounts[DEEP];

const rpc = async (method, params) => {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(`${method}: ${JSON.stringify(j.error)}`); return j.result;
};
const tokenAmount = (b64) => Buffer.from(b64, 'base64').readBigUInt64LE(64);
const read = (acc) => ({ lamports: BigInt(acc.lamports), token: acc.data[0] && Buffer.from(acc.data[0], 'base64').length >= 165 ? tokenAmount(acc.data[0]) : null });

async function prove(mode) {
  const feeAccount = mode === 'inputMint' ? SQUAD : SQUAD_DEEP;
  const q = new URLSearchParams({ chainId: 'solana', inputMint: SOL, outputMint: DEEP, amount: AMOUNT, slippageBps: '100', userPublicKey: TAKER, taker: TAKER, platformFeeBps: String(cfg.bps), platformFeeMode: mode, feeAccount });
  const res = await fetch(`${API}/v1/order?${q}`).catch(() => null) ?? await fetch(`${API}/order?${q}`);
  let o = await res.json();
  if (res.status === 404) o = await (await fetch(`${API}/order?${q}`)).json(); // the Solana router itself has no /v1 prefix
  if (!o.transaction) throw new Error(`no transaction: ${JSON.stringify(o).slice(0, 300)}`);
  const addrs = SQUAD_DEEP ? [SQUAD, SQUAD_DEEP] : [SQUAD];
  const before = (await rpc('getMultipleAccounts', [addrs, { encoding: 'base64', commitment: 'processed' }])).value.map(read);
  const sim = await rpc('simulateTransaction', [o.transaction, { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'processed', accounts: { encoding: 'base64', addresses: addrs } }]);
  if (sim.value.err) throw new Error(`simulation failed: ${JSON.stringify(sim.value.err)} ${(sim.value.logs ?? []).slice(-4).join(' | ')}`);
  const after = sim.value.accounts.map(read);
  const dLamports = after[0].lamports - before[0].lamports;
  const dDeep = SQUAD_DEEP ? after[1].token - before[1].token : 0n;
  const pf = o.platformFee, gf = o.gullyFee;
  const want = { lamports: 0n, deep: 0n };
  for (const f of [pf, gf]) if (f && f.status !== 'none' && f.status !== 'no_fee_account' && f.status !== 'not_configured') { if (f.paidAs === 'lamports') want.lamports += BigInt(f.amount); else if (f.mint === DEEP) want.deep += BigInt(f.amount); }
  const ok = dLamports === want.lamports && dDeep === want.deep && BigInt(pf.amount) > 0n && pf.feeBps === cfg.bps;
  return { mode, feeAccount, inAmount: o.inAmount, outAmount: o.outAmount, route: (o.routePlan ?? []).map((l) => l.venue ?? l.swapInfo?.label).join(' > '),
    quoted: { platformFee: pf, routerFee: gf }, squadDelta: { lamports: dLamports.toString(), deep: dDeep.toString() }, expected: { lamports: want.lamports.toString(), deep: want.deep.toString() },
    unitsConsumed: sim.value.unitsConsumed, exact: ok };
}

const out = { at: new Date().toISOString(), api: API, taker: TAKER, squad: SQUAD, squadDeepAccount: SQUAD_DEEP, demoFeeBps: cfg.bps, note: 'simulateTransaction only: sigVerify off, nothing signed or sent', cases: [] };
// No DEEP token account for the Squad yet (demo-kit/fees.json): only the SOL-input case can be proved.
for (const mode of SQUAD_DEEP ? ['inputMint', 'outputMint'] : ['inputMint']) out.cases.push(await prove(mode));
console.log(JSON.stringify(out, null, 2));
process.exit(out.cases.every((c) => c.exact) ? 0 : 1);
