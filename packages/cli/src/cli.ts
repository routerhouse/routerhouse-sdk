#!/usr/bin/env node
// routerhouse (alias rh): the RouterHouse command line. Reads only: it never signs or sends and never holds a private
// key. `order --dry-run` prints the transaction for you to sign in your wallet (to sign from a terminal, use
// `gullycore router swap` from @gullycore/cli).
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RouterHouse, RouterHouseError, SignedOrders, type Quote, resolveSolanaToken, SOLANA_TOKENS, resolveToken, tokensFor, chainName, parseUnits, formatUnits, bps, FALLBACK_CHAINS, DEFAULT_BASE_URL, type Address, type Hex, type ChainIdentity, type LaunchpadChain, type LaunchpadInterval } from '@routerhouse/sdk';
import { styleFor, header, hint, accent, muted, welcome, brandBlock, SITE, DOCS, type Style } from './brand.js';
import { configPath, readSettings, writeSettings, removeSettingsFile, resolveKey, envKey, scrub, type Settings } from './config.js';

export const VERSION: string = (() => {
  try { return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version as string; } catch { return '0.0.0'; }
})();

/** The venue-kind words, as `gullycore router venues` writes them (@gullycore/cli, commands/router.ts). */
export const KIND_WORDS: Readonly<Record<string, string>> = {
  'gullycore-cl': 'Gully Core pools (price range)',
  'gullycore-bin': 'Gully Core pools (bins)',
  v2: 'constant-product pools',
  v3: 'price-range pools',
  slipstream: 'price-range pools',
  algebra: 'price-range pools',
};

/** Extra short names; every chain also answers to its id, its full name and the first word of its name (from /v1/chains). */
const EXTRA_ALIASES: Record<string, number> = { bsc: 56, kinetiq: 99901 };

const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Short names for a chain list: "base", "bnb", "robinhood", "elysium", "anubis", plus full names and ids. */
export function aliasesFor(chains: readonly ChainIdentity[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of chains) {
    const words = c.name.toLowerCase().split(/\s+/);
    const short = words[0] === 'kinetiq' && words[1] ? words[1] : words[0];
    out[short] ??= c.chainId;
    out[slug(c.name)] ??= c.chainId;
    out[String(c.chainId)] = c.chainId;
  }
  for (const [k, v] of Object.entries(EXTRA_ALIASES)) if (chains.some((c) => c.chainId === v)) out[k] ??= v;
  return out;
}

const usage = () => `Usage: routerhouse <command> [options]   (short name: rh)

  chains                                       chains served, venues, router fee
  venues  --chain base                         venues on a chain and how each is reached
  quote   --chain base --in ETH --out USDC --amount 0.01 [--slippage auto|<bps>] [--venues A,B] [--exclude A,B]
          --chain solana --in SOL --out DEEP --amount 0.01  (Solana: base58 mints; --venues takes names, e.g. DeepSwap;
          an order that loses 15 % or more needs --accept-impact <percent>)
  order   --chain base --in ETH --out USDC --amount 0.01 --taker 0x... --dry-run [--recipient 0x...]
  status  --chain base --tx 0x...
  init    [--chain base] [--base-url <url>]    save a default chain (and API URL) for this computer
  keys    status | set | remove | check        your Railhaus key (set reads it from stdin; never printed)
  doctor                                       check Node, the API, your key and your settings
  stocks  list --chain robinhood                tokenised stocks with the issuer's rules; says if stock orders are open
  stocks  quote --chain robinhood --token NVDA [--side buy|sell] [--usd 100]
  launchpad coverage                           what the launchpad data API reads on each chain
  launchpad token   --chain base --token 0x... token page: price, market cap, liquidity, 24h volume (USD)
  launchpad trades  --chain base --token 0x... [--limit 20] [--before <next>]
  launchpad candles --chain base --token 0x... [--interval 15m] [--limit 100]
  venue check --chain elysium --address 0x...  NOT OPEN YET: venue checks (open with the venue registry)
  mcp     [--http [--port 3333]]               the RouterHouse MCP server for AI agents, on this computer (stdio)
  orders  status <lim_...|dca_...>             NOT OPEN YET: a signed limit order or DCA schedule (status, fills, cancel tx)
  orders  list --chain <name> --maker 0x... [--dca]   NOT OPEN YET: your key's signed orders for a maker
  orders  typed-data --chain <name>            NOT OPEN YET: what a wallet signs for a limit order

  Chains: every chain the API serves (routerhouse chains), by short name, full name or id.
  Tokens: a symbol (${FALLBACK_CHAINS.map((c) => `${c.name}: ${tokensFor(c.chainId).map((t) => t.symbol).join('/')}`).join('; ')}),
          the chain's native coin by its symbol or "native", or an address with --in-decimals / --out-decimals. --raw takes --amount in the smallest unit.
  Options: --json, --no-color, --api-key <key> (or ROUTERHOUSE_API_KEY / RAILHAUS_KEY), --base-url <url>
  Exit codes: 0 ok, 1 error, 2 usage, 75 try again later (or not open yet).
  Site: ${SITE}
  Docs: ${DOCS}
  routerhouse never signs or sends. Fees and the fill router: https://docs.routerhouse.xyz/fees/`;

const BOOL_FLAGS = new Set(['json', 'help', 'version', 'dry-run', 'raw', 'no-color', 'http']);

export function parseArgs(argv: string[]): { cmd: string; pos: string[]; f: Record<string, string | true> } {
  const f: Record<string, string | true> = {};
  const pos: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') { f.help = true; continue; }
    if (a === '-v') { f.version = true; continue; }
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const k = a.slice(2);
    const n = argv[i + 1];
    if (BOOL_FLAGS.has(k) || n === undefined || n.startsWith('--')) f[k] = true;
    else { f[k] = n; i++; }
  }
  const [cmd = 'help', ...rest] = pos;
  return { cmd, pos: rest, f };
}

class Usage extends Error {}

/** First steps under the welcome screen (bare `routerhouse`). */
const firstSteps = (st: Style) => [
  'Start here:',
  `  ${accent(st, 'routerhouse quote --chain base --in ETH --out USDC --amount 0.01')}`,
  `  ${accent(st, 'routerhouse chains')}            ${muted(st, 'every chain the API serves')}`,
  `  ${accent(st, 'routerhouse doctor')}            ${muted(st, 'check Node, the API, your key')}`,
  `  ${accent(st, 'routerhouse --help')}            ${muted(st, 'all commands')}`,
].join('\n');

/** The fair-price line and the pre-sign safety lines, plain words, as the API gives them. */
export function fairSafetyLines(q: { fairPrice?: Quote['fairPrice']; safety?: Quote['safety']; tradable?: boolean; tradableReason?: string | null }): Array<{ text: string; strong?: boolean }> {
  const l: Array<{ text: string; strong?: boolean }> = [];
  if (q.fairPrice) {
    const tags: Record<string, string> = { ok: 'fair price: ok', warn: 'fair price: WARNING', refuse: 'fair price: REFUSED', none: 'fair price: no reference' };
    const tag = tags[q.fairPrice.verdict] ?? `fair price: ${q.fairPrice.verdict}`;
    l.push({ text: `${tag}. ${q.fairPrice.text}`, strong: q.fairPrice.verdict === 'warn' || q.fairPrice.verdict === 'refuse' });
  }
  if (q.safety) {
    l.push({ text: `checks: ${q.safety.summaryText}`, strong: q.safety.summary === 'risk' });
    for (const r of q.safety.risks ?? []) l.push({ text: `  ${r.level === 'risk' ? 'RISK' : r.level === 'caution' ? 'caution' : 'note'}: ${r.text}`, strong: r.level === 'risk' });
  }
  if (q.tradable === false) l.push({ text: `not tradable: ${q.tradableReason ?? 'no transaction is built for this route'}`, strong: true });
  return l;
}
const s = (v: string | true | undefined, name: string): string => { if (typeof v !== 'string' || !v) throw new Usage(`--${name} is required`); return v; };

/** Resolves --chain against the chain list (the live list from the API; the built-in list when it cannot be reached). */
export function chainOf(v: string | true | undefined, chains: readonly ChainIdentity[] = FALLBACK_CHAINS): number {
  const x = s(v, 'chain').toLowerCase().trim();
  const id = aliasesFor(chains)[x] ?? aliasesFor(chains)[slug(x)];
  if (id === undefined) throw new Usage(`unknown chain "${x}" (served: ${chains.map((c) => `${c.name} ${c.chainId}`).join(', ')})`);
  return id;
}
const chainKeyIn = (chains: readonly ChainIdentity[]) => (id: number) => Object.entries(aliasesFor(chains)).find(([k, v]) => v === id && !/^\d+$/.test(k))?.[0] ?? String(id);

function token(chainId: number, v: string | true | undefined, dec: string | true | undefined, name: string, chains: readonly ChainIdentity[]): { address: Address; symbol: string; decimals: number } {
  const x = s(v, name);
  const t = resolveToken(chainId, x, chains);
  if (t) return t;
  if (/^0x[0-9a-fA-F]{40}$/.test(x)) {
    if (typeof dec !== 'string') throw new Usage(`unknown token ${x}: add --${name}-decimals <n> (or use --raw)`);
    return { address: x as Address, symbol: x.slice(0, 8) + '…', decimals: Number(dec) };
  }
  throw new Usage(`unknown token "${x}" on ${chainName(chainId, chains)}: use its 0x address with --${name}-decimals <n>`);
}

export interface RunEnv {
  out?: (s: string) => void;
  client?: RouterHouse;
  env?: Record<string, string | undefined>;
  isTTY?: boolean;
  /** Reads the key for `keys set` (defaults to stdin). */
  readSecret?: () => Promise<string>;
  /** fetch for the client when none is given (tests). */
  fetch?: typeof fetch;
  nodeVersion?: string;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

/** run() answers this for `mcp`: the server keeps running, so the caller must not exit. */
export const MCP_RUNNING = -1;

/** Runs one command and returns the exit code. run(argv, out, client) (0.1 form) still works. */
export async function run(argv: string[], outOrEnv?: ((s: string) => void) | RunEnv, legacyClient?: RouterHouse): Promise<number> {
  const re: RunEnv = typeof outOrEnv === 'function' ? { out: outOrEnv, client: legacyClient } : (outOrEnv ?? {});
  const out = re.out ?? ((x: string) => process.stdout.write(x + '\n'));
  const env = re.env ?? process.env;
  const { cmd, pos, f } = parseArgs(argv);
  const json = f.json === true;
  const st: Style = styleFor({ json, noColor: f['no-color'] === true, isTTY: re.isTTY ?? (typeof process !== 'undefined' && !!process.stdout.isTTY), env });
  const next = (x: string) => { if (!json) out(hint(st, x)); };

  // --version: the bare version on a pipe and with NO_COLOR (scripts read it); on a colour terminal the mark, name and links come first
  if (f.version || cmd === 'version') {
    if (json) { out(JSON.stringify({ version: VERSION })); return 0; }
    const b = brandBlock(st, VERSION);
    out(b ? `${b}\n\n${VERSION}` : VERSION);
    return 0;
  }
  if (cmd === 'help' || f.help) {
    if (json) { out(JSON.stringify({ version: VERSION, docs: DOCS })); return 0; }
    // bare `routerhouse`: the welcome screen and the first steps; `--help` / `help`: the compact command list
    if (argv.length === 0) { out(`${welcome(st, VERSION, env)}\n\n${firstSteps(st)}`); return 0; }
    out(`${brandBlock(st, VERSION) || `${header(st)} ${muted(st, `v${VERSION}`)}`}\n\n${usage()}`);
    return 0;
  }

  const cfgPath = configPath(env);
  let settings: Settings;
  try { settings = readSettings(cfgPath); } catch (e) { out(`error: ${(e as Error).message}`); return 1; }
  const { key, source } = resolveKey(typeof f['api-key'] === 'string' ? f['api-key'] : undefined, env, settings);
  const baseUrl = typeof f['base-url'] === 'string' ? f['base-url'] : env.ROUTERHOUSE_BASE_URL ?? settings.baseUrl;
  if (f.chain === undefined && settings.chain && cmd !== 'init') f.chain = settings.chain;
  let rh: RouterHouse;
  try { rh = re.client ?? new RouterHouse({ apiKey: key, baseUrl, fetch: re.fetch }); } catch (e) { out(`error: ${scrub((e as Error).message, key)}`); return 1; }
  if (cmd === 'mcp') {
    // The RouterHouse MCP server (stdio by default; --http for a local HTTP endpoint). stdout belongs to the protocol:
    // nothing else is printed. Never signs.
    const { runMcpCli } = await import('@routerhouse/mcp');
    await runMcpCli(argv.slice(argv.indexOf('mcp') + 1), { ...env, ROUTERHOUSE_API_KEY: key, ROUTERHOUSE_BASE_URL: baseUrl });
    return MCP_RUNNING;
  }
  const head = () => { if (!json && st.color) out(header(st)); };
  let chainsMemo: readonly ChainIdentity[] | null = null;
  // EVM chains for name lookups (Solana is chain "solana", handled on its own)
  const evmOnly = (c: readonly { chainId: number | string; name: string; family: string; nativeToken: string }[]): ChainIdentity[] => c.filter((x): x is ChainIdentity => typeof x.chainId === 'number');
  const chainList = async (): Promise<readonly ChainIdentity[]> => (chainsMemo ??= evmOnly(await rh.getChains()));
  const chainOfLive = async (v: string | true | undefined) => { s(v, 'chain'); return chainOf(v, await chainList()); };
  const chainKey = (id: number) => chainKeyIn(chainsMemo ?? FALLBACK_CHAINS)(id);

  try {
    if (cmd === 'chains') {
      const c = await rh.chains();
      chainsMemo = evmOnly(c);
      if (json) return out(JSON.stringify(c, null, 2)), 0;
      head();
      for (const x of c) out(`${x.name.padEnd(16)} ${String(x.chainId).padEnd(6)} ${String(x.status ?? '-').padEnd(11)} venues ${String(x.venues ?? '-').padEnd(3)} router fee ${bps(x.routerFeeBps)} (0 on Gully Core pools)${x.ordersPaused ? '  orders paused, quotes on' : x.ordersOpen === false ? '  quotes only' : ''}`);
      out(muted(st, 'Fees and the fill router: https://docs.routerhouse.xyz/fees/'));
      next('routerhouse venues --chain <name>');
      return 0;
    }
    const isSolana = typeof f.chain === 'string' && f.chain.toLowerCase().trim() === 'solana';
    if (cmd === 'venues' && isSolana) {
      const v = await rh.venues('solana');
      if (json) return out(JSON.stringify(v, null, 2)), 0;
      head();
      for (const x of v.venues) out(`${x.name.padEnd(24)} ${(x.type ?? x.kind).padEnd(32)} program ${x.contract}${x.enabled ? '' : muted(st, '  (off)')}`);
      out(`router fee ${v.routerFee?.collecting ? bps(v.routerFee.bps) : 'not collected'} (0 on Gully Core pools)`);
      next('routerhouse quote --chain solana --in SOL --out DEEP --amount 0.01');
      return 0;
    }
    if ((cmd === 'quote' || cmd === 'order') && isSolana) {
      const tok = (v: string | true | undefined, dec: string | true | undefined, name: string) => {
        const x = s(v, name);
        const t = resolveSolanaToken(x);
        if (t) return t;
        if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x) && typeof dec === 'string' && /^\d+$/.test(dec)) return { mint: x, symbol: x.slice(0, 4) + '..', decimals: Number(dec) };
        throw new Usage(`unknown token "${x}" on Solana (known: ${SOLANA_TOKENS.map((t) => t.symbol).join(', ')}): use its base58 mint with --${name}-decimals <n>`);
      };
      const tin = tok(f.in, f['in-decimals'], 'in');
      const tout = tok(f.out, f['out-decimals'], 'out');
      const amount = f.raw ? s(f.amount, 'amount') : parseUnits(s(f.amount, 'amount'), tin.decimals).toString();
      const slip = typeof f.slippage === 'string' ? (f.slippage === 'auto' ? 'auto' : Number(f.slippage)) : undefined;
      const base = { chainId: 'solana' as const, inputMint: tin.mint, outputMint: tout.mint, amount, slippageBps: slip as number | 'auto' | undefined,
        dexes: typeof f.venues === 'string' ? f.venues.split(',') : undefined, excludeDexes: typeof f.exclude === 'string' ? f.exclude.split(',') : undefined };
      if (cmd === 'order' && f['dry-run'] !== true) { out('error: routerhouse never signs. Use --dry-run to print the transaction, then sign it in your wallet.'); return 2; }
      const yes = typeof f['accept-impact'] === 'string' ? Math.round(Number(f['accept-impact']) * 100) : 0;
      if (!(yes >= 0 && yes <= 10000)) throw new Usage('--accept-impact is a percentage, 0 to 100');
      const ask = (n: number) => { out(`error: this trade moves the price by ${(n / 100).toFixed(2)} %, and you lose about that much. Trade a smaller amount, or accept it with --accept-impact ${Math.min(100, Math.ceil(n / 100) + 1)}`); return 1; };
      let q;
      try { q = cmd === 'quote' ? await rh.quote(base) : await rh.order({ ...base, taker: s(f.taker, 'taker'), ...(yes ? { acceptPriceImpactBps: yes } : {}) }); }
      catch (e) { if (e instanceof RouterHouseError && e.code === 'PRICE_IMPACT_CONFIRM') return ask(Number(e.details?.priceImpactBps)); throw e; }
      const impact = q.priceImpactBps ?? null;
      if (cmd === 'order' && impact !== null && impact >= 1500 && impact > yes) return ask(impact);
      if (json) return out(JSON.stringify(q, null, 2)), 0;
      head();
      out(`${formatUnits(q.inAmount, tin.decimals)} ${tin.symbol} -> about ${accent(st, `${formatUnits(q.outAmount, tout.decimals)} ${tout.symbol}`, true)} on Solana`);
      out(`at least ${formatUnits(q.otherAmountThreshold, tout.decimals)} ${tout.symbol} (price protection ${bps(q.slippageBps)})`);
      if (impact !== null) out(`price impact ${bps(impact)}${impact >= 1500 ? ': you lose about that much' : ''}`);
      const g = q.gullyFee;
      out(`router fee ${!g || g.status === 'none' ? 'none (Gully Core pools)' : g.status === 'charged' ? `${bps(g.feeBps)} (${g.amount} ${g.paidAs === 'lamports' ? 'lamports' : 'in the token'})` : g.status === 'not_configured' ? 'not collected' : 'skipped'}`);
      out(`route: ${q.routePlan.map((r) => r.venue ?? r.swapInfo?.label ?? '?').join(' + ')}`);
      if ('transaction' in q && q.transaction) out(`transaction (unsigned base64, sign in your Solana wallet):\n  ${q.transaction}`);
      for (const n of q.notes ?? []) out(muted(st, n));
      if (cmd === 'quote') next(`routerhouse order --chain solana --in ${f.in} --out ${f.out} --amount ${f.amount} --taker <your wallet> --dry-run`);
      else next('sign it in your Solana wallet and send it');
      return 0;
    }
    if (cmd === 'venues') {
      const id = await chainOfLive(f.chain);
      const v = await rh.venues(id);
      if (json) return out(JSON.stringify(v, null, 2)), 0;
      head();
      for (const x of v.venues) out(`${x.name.padEnd(24)} ${(KIND_WORDS[x.kind] ?? x.kind).padEnd(32)} ${x.via === 'gully-core-pools' ? 'no router fee' : 'router fee ' + bps(x.routerFeeBps)}${x.enabled ? '' : muted(st, '  (off)')}`);
      next(`routerhouse quote --chain ${chainKey(id)} --in <token> --out <token> --amount <n>`);
      return 0;
    }
    if (cmd === 'quote' || cmd === 'order') {
      const chainId = await chainOfLive(f.chain);
      const chains = await chainList();
      const tin = token(chainId, f.in, f['in-decimals'], 'in', chains);
      const tout = token(chainId, f.out, f['out-decimals'], 'out', chains);
      const amount = f.raw ? s(f.amount, 'amount') : parseUnits(s(f.amount, 'amount'), tin.decimals).toString();
      const slip = typeof f.slippage === 'string' ? (f.slippage === 'auto' ? 'auto' : Number(f.slippage)) : undefined;
      const base = { chainId, inputToken: tin.address, outputToken: tout.address, amount, slippageBps: slip as number | 'auto' | undefined,
        venues: typeof f.venues === 'string' ? f.venues.split(',') : undefined, excludeVenues: typeof f.exclude === 'string' ? f.exclude.split(',') : undefined };
      if (cmd === 'order' && f['dry-run'] !== true) { out('error: routerhouse never signs. Use --dry-run to print the transaction, then sign it in your wallet (or use `gullycore router swap`).'); return 2; }
      const q = cmd === 'quote' ? await rh.quote(base) : await rh.order({ ...base, taker: s(f.taker, 'taker') as Address, recipient: typeof f.recipient === 'string' ? (f.recipient as Address) : undefined });
      if (json) return out(JSON.stringify(q, null, 2)), 0;
      head();
      out(`${formatUnits(q.inAmount, tin.decimals)} ${tin.symbol} -> about ${accent(st, `${formatUnits(q.outAmount, tout.decimals)} ${tout.symbol}`, true)} on ${chainName(chainId, chainsMemo ?? undefined)}`);
      out(`at least ${formatUnits(q.minOutAmount, tout.decimals)} ${tout.symbol} (price protection ${bps(q.slippageBps)}${q.slippageMode === 'auto' ? ', auto' : ''})`);
      out(`router fee ${q.routerFee.bps === 0 ? 'none (Gully Core pools)' : bps(q.routerFee.bps)}; price impact ${bps(q.priceImpactBps)}`);
      for (const l of fairSafetyLines(q)) out(l.strong ? accent(st, l.text, true) : l.text);
      out('venues compared:');
      for (const v of q.venues) out(`  ${v.chosen ? accent(st, '>') : ' '} ${v.name.padEnd(36)} ${formatUnits(v.outAmount, tout.decimals).padStart(18)}  ${v.chosen ? 'route' : v.vsChosenBps === null ? '' : (v.vsChosenBps / 100).toFixed(2) + '%'}`);
      if ('transaction' in q) {
        const o = q as import('@routerhouse/sdk').Order;
        if (o.approvals.length) { out('approve first (send from the taker, then run order again):'); for (const x of o.approvals) out(`  to ${x.transaction.to} data ${x.transaction.data}`); }
        if (o.transaction) out(`transaction (unsigned, sign in your wallet):\n  chain ${o.transaction.chainId}\n  to    ${o.transaction.to}\n  value ${o.transaction.value}\n  data  ${o.transaction.data}`);
      }
      for (const n of q.notes) out(muted(st, n));
      if (cmd === 'quote') next(`routerhouse order --chain ${chainKey(chainId)} --in ${f.in} --out ${f.out} --amount ${f.amount} --taker 0xYOUR_WALLET --dry-run`);
      else next(`sign it in your wallet, then: routerhouse status --chain ${chainKey(chainId)} --tx 0x...`);
      return 0;
    }
    if (cmd === 'status') {
      const t = await rh.status(s(f.tx, 'tx') as Hex, await chainOfLive(f.chain));
      if (json) return out(JSON.stringify(t, null, 2)), 0;
      out(`${t.status}${t.blockNumber ? ` in block ${t.blockNumber} (${t.confirmations} confirmations)` : ''}${t.via ? `, via ${t.via}` : ''}${t.explorerUrl ? `\n${t.explorerUrl}` : ''}`);
      return 0;
    }
    if (cmd === 'init') {
      const n: Settings = { ...settings };
      if (typeof f.chain === 'string') n.chain = chainKey(await chainOfLive(f.chain));
      if (typeof f['base-url'] === 'string') {
        if (!/^https:\/\//.test(f['base-url']) && !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(f['base-url'])) throw new Usage('--base-url must be https (or http on localhost)');
        n.baseUrl = f['base-url'];
      }
      writeSettings(cfgPath, n);
      if (json) return out(JSON.stringify({ settingsFile: cfgPath, chain: n.chain ?? null, baseUrl: n.baseUrl ?? DEFAULT_BASE_URL, key: n.apiKey ? 'saved' : source ? source : 'not set' })), 0;
      out(welcome(st, VERSION, env) + '\n');
      out(`settings saved: ${cfgPath}`);
      out(`default chain ${n.chain ?? 'none (pass --chain)'}; API ${n.baseUrl ?? DEFAULT_BASE_URL}; key ${n.apiKey ? 'saved' : source ? `from ${source}` : 'not set (a small per-IP limit applies)'}`);
      next(n.apiKey || source ? 'routerhouse doctor' : 'routerhouse keys set < key.txt   (a Railhaus key from https://app.railhaus.xyz/dashboard/keys)');
      return 0;
    }
    if (cmd === 'keys') {
      const sub = pos[0] ?? 'status';
      if (sub === 'status') {
        if (json) return out(JSON.stringify({ set: !!key, source, settingsFile: cfgPath })), 0;
        out(key ? `key set (from ${source === 'flag' ? '--api-key' : source === 'settings' ? cfgPath : source})` : 'no key: a small per-IP limit applies');
        if (!key) next('routerhouse keys set < key.txt   (reads the key from stdin, never printed)');
        return 0;
      }
      if (sub === 'set') {
        if (typeof f['api-key'] === 'string') throw new Usage('do not pass the key on the command line (it stays in shell history); pipe it: routerhouse keys set < key.txt');
        const raw = (await (re.readSecret ?? readStdin)()).trim();
        if (!raw) throw new Usage('no key on stdin');
        if (!/^[A-Za-z0-9_.-]{16,200}$/.test(raw)) throw new Usage('that does not look like a Railhaus key (letters, digits, _ . - only)');
        writeSettings(cfgPath, { ...settings, apiKey: raw });
        if (json) return out(JSON.stringify({ saved: true, settingsFile: cfgPath })), 0;
        out(`key saved to ${cfgPath} (owner-only file)`);
        next('routerhouse keys check');
        return 0;
      }
      if (sub === 'remove') {
        const { apiKey: had, ...rest } = settings;
        if (Object.keys(rest).length) writeSettings(cfgPath, rest); else removeSettingsFile(cfgPath);
        if (json) return out(JSON.stringify({ removed: !!had })), 0;
        out(had ? 'key removed from the settings file' : 'no key in the settings file');
        if (envKey(env)) out(muted(st, 'a key is still set in your environment'));
        return 0;
      }
      if (sub === 'check') {
        await rh.chains();
        const rl = rh.lastRateLimit;
        if (json) return out(JSON.stringify({ key: key ? 'accepted' : 'none', source, tier: rl.tier, limit: rl.limit, remaining: rl.remaining })), 0;
        out(`${key ? 'key accepted' : 'no key'}; tier ${rl.tier ?? 'unknown'}; limit ${rl.limit ?? 'unknown'}, remaining ${rl.remaining ?? 'unknown'}`);
        return 0;
      }
      throw new Usage(`unknown keys command "${sub}" (status, set, remove, check)`);
    }
    if (cmd === 'doctor') {
      const checks: { name: string; ok: boolean; detail: string }[] = [];
      const nv = re.nodeVersion ?? process.versions.node;
      checks.push({ name: 'node', ok: Number(nv.split('.')[0]) >= 18, detail: `v${nv} (needs 18 or newer)` });
      checks.push({ name: 'settings', ok: true, detail: Object.keys(settings).length ? cfgPath : 'none (optional: routerhouse init)' });
      checks.push({ name: 'key', ok: true, detail: key ? `set (from ${source === 'settings' ? 'settings file' : source})` : 'not set: a small per-IP limit applies' });
      const t0 = Date.now();
      try {
        const c = await rh.chains();
        checks.push({ name: 'api', ok: true, detail: `${rh.baseUrl} answered in ${Date.now() - t0} ms, ${c.length} chains` });
        if (key) checks.push({ name: 'key accepted', ok: true, detail: `tier ${rh.lastRateLimit.tier ?? 'unknown'}` });
      } catch (e) {
        const msg = scrub(e instanceof RouterHouseError ? `${e.code}: ${e.message}` : (e as Error).message, key);
        const keyRefused = e instanceof RouterHouseError && (e.code === 'INVALID_KEY' || e.status === 401 || e.status === 403);
        checks.push({ name: keyRefused ? 'key accepted' : 'api', ok: false, detail: `${rh.baseUrl}: ${msg}` });
      }
      const ok = checks.every((c) => c.ok);
      if (json) return out(JSON.stringify({ ok, version: VERSION, checks })), ok ? 0 : 1;
      out(welcome(st, VERSION, env) + '\n');
      for (const c of checks) out(`${c.ok ? accent(st, 'ok ') : 'NO '} ${c.name.padEnd(13)} ${c.detail}`);
      out(ok ? 'all good' : 'something needs a look (see NO above)');
      if (ok) next('routerhouse quote --chain base --in ETH --out USDC --amount 0.01');
      return ok ? 0 : 1;
    }
    if (cmd === 'launchpad') {
      const sub = pos[0] ?? 'coverage';
      if (sub === 'coverage') {
        const c = await rh.launchpadCoverage();
        if (json) return out(JSON.stringify(c, null, 2)), 0;
        head();
        for (const ch of c.chains ?? []) {
          const label = String((ch as { name?: unknown }).name ?? (ch as { chainId?: unknown }).chainId ?? '?');
          const rest = Object.entries(ch).filter(([k]) => k !== 'name' && k !== 'chainId').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join('; ');
          out(`${label.padEnd(18)} ${muted(st, rest.slice(0, 160))}`);
        }
        if (c.intervals?.length) out(`candle sizes: ${c.intervals.join(', ')}`);
        for (const n of c.notes ?? []) out(muted(st, n));
        return 0;
      }
      if (sub !== 'token' && sub !== 'trades' && sub !== 'candles') throw new Usage(`unknown launchpad command "${sub}" (coverage, token, trades, candles)`);
      const chain: LaunchpadChain = typeof f.chain === 'string' && f.chain.toLowerCase().trim() === 'solana' ? 'solana' : ((await chainOfLive(f.chain)) as LaunchpadChain);
      const chainArg = typeof f.chain === 'string' ? f.chain : String(chain);
      const token = s(f.token, 'token');
      const num = (k: string) => (typeof f[k] === 'string' ? Number(f[k]) : undefined);
      const usd = (v: unknown) => {
        const n = typeof v === 'number' ? v : typeof v === 'object' && v ? Number((v as { usd?: unknown }).usd) : NaN;
        return Number.isFinite(n) ? `$${n.toLocaleString('en-US', { maximumFractionDigits: n < 1 ? 8 : 2 })}` : 'not read';
      };
      if (sub === 'token') {
        const t = await rh.launchpadToken(chain, token);
        if (json) return out(JSON.stringify(t, null, 2)), 0;
        head();
        out(`${accent(st, t.symbol ?? token, true)}${t.name ? ` ${t.name}` : ''}`);
        out(`price ${usd(t.price)}  market cap ${usd(t.marketCap)}  liquidity ${usd(t.liquidity)}  24h volume ${usd(t.volume24h)}${t.change24hPct == null ? '' : `  24h ${t.change24hPct.toFixed(2)}%`}`);
        for (const n of t.notes ?? []) out(muted(st, n));
        next(`routerhouse launchpad trades --chain ${chainArg} --token ${token}`);
        return 0;
      }
      if (sub === 'trades') {
        const r = await rh.launchpadTrades(chain, token, { limit: num('limit'), before: typeof f.before === 'string' ? f.before : undefined });
        if (json) return out(JSON.stringify(r, null, 2)), 0;
        head();
        for (const x of r.trades ?? []) out(`${new Date(x.time ?? 0).toISOString().slice(0, 19).replace('T', ' ')}  ${(x.side ?? '').padEnd(4)} ${(x.usd == null ? 'not priced' : '$' + x.usd.toFixed(2)).padStart(12)}  ${muted(st, x.tx ?? '')}`);
        if (!(r.trades ?? []).length) out('no trades read for this token');
        if (r.next) next(`routerhouse launchpad trades --chain ${chainArg} --token ${token} --before ${r.next}`);
        return 0;
      }
      const r = await rh.launchpadCandles(chain, token, { interval: typeof f.interval === 'string' ? (f.interval as LaunchpadInterval) : undefined, limit: num('limit') });
      if (json) return out(JSON.stringify(r, null, 2)), 0;
      head();
      out(`${(r.candles ?? []).length} ${r.interval ?? ''} candles in USD (source: ${r.source ?? 'n/a'})`);
      for (const c of (r.candles ?? []).slice(-10)) {
        const t0 = Number(c[0]);
        out(`${new Date(t0 < 1e12 ? t0 * 1000 : t0).toISOString().slice(0, 16).replace('T', ' ')}  o ${c[1] ?? '-'}  h ${c[2] ?? '-'}  l ${c[3] ?? '-'}  c ${c[4] ?? '-'}`);
      }
      for (const n of r.notes ?? []) out(muted(st, n));
      return 0;
    }
    if (cmd === 'stocks') {
      const sub = pos[0] ?? 'list';
      const id = await chainOfLive(f.chain);
      const list = await rh.stocks(id);
      if (sub === 'list') {
        if (json) return out(JSON.stringify(list, null, 2)), 0;
        head();
        for (const x of list.stocks) out(`${x.symbol.padEnd(8)} ${x.issuer.padEnd(12)} ${x.address}${x.quoted ? '' : muted(st, `  (not quoted: ${x.excludedReason ?? 'n/a'})`)}`);
        if (list.tradableReason) out(muted(st, list.tradableReason));
        next(`routerhouse stocks quote --chain ${chainKey(id)} --token ${list.stocks[0]?.symbol ?? '<symbol>'} --usd 100`);
        return 0;
      }
      if (sub === 'quote') {
        const t = s(f.token, 'token');
        const hit = list.stocks.find((x) => x.address.toLowerCase() === t.toLowerCase() || x.symbol.toLowerCase() === t.toLowerCase() || x.ticker.toLowerCase() === t.toLowerCase());
        if (!hit) throw new Usage(`no stock "${t}" on ${chainName(id, chainsMemo ?? undefined)} (routerhouse stocks list --chain ${chainKey(id)})`);
        const side = typeof f.side === 'string' ? f.side : 'buy';
        if (side !== 'buy' && side !== 'sell') throw new Usage('--side is buy or sell');
        const usd = typeof f.usd === 'string' ? Number(f.usd) : 100;
        if (!(usd > 0)) throw new Usage('--usd must be a dollar amount above 0');
        const q = await rh.stockQuote({ chainId: id, token: hit.address, side, amountUsd: usd });
        if (json) return out(JSON.stringify(q, null, 2)), 0;
        head();
        out(`${side} $${usd} of ${hit.symbol} on ${chainName(id, chainsMemo ?? undefined)}: ${q.effectiveUsd === null ? 'no price' : accent(st, `$${q.effectiveUsd.toFixed(2)} per share-token`, true)} (router fee included)`);
        out(`reference: ${(q.reference.label ?? q.reference.basis).replace(/\.$/, '')}${q.deviationBps === null ? '' : `; ${(Math.abs(q.deviationBps) / 100).toFixed(2)}% ${q.deviationBps > 0 ? 'worse' : 'better'} for you`}; market ${q.market.state}`);
        out(`fair price: ${q.fairPrice.verdict}. ${q.fairPrice.text}`);
        out('venues compared:');
        for (const v of q.venues) out(`  ${v.best ? accent(st, '>') : ' '} ${v.name.padEnd(28)} ${v.effectiveUsd === null ? '-' : '$' + v.effectiveUsd.toFixed(2)}`);
        for (const line of q.wrapper?.lines ?? []) out(muted(st, `issuer: ${line}`));
        out(q.tradable ? 'stock orders are open on this chain: build one with routerhouse order (your own wallet signs)' : `no stock order right now: ${q.tradableReason}`);
        return 0;
      }
      throw new Usage(`unknown stocks command "${sub}" (list, quote)`);
    }
    if (cmd === 'orders') {
      // Signed limit orders and DCA are NOT OPEN YET: every call ends in NOT_OPEN_YET (printed as "not open yet").
      const so = new SignedOrders({ apiKey: key, baseUrl, fetch: re.fetch });
      const sub = pos[0] ?? 'help';
      let body: any;
      if (sub === 'status') {
        const id = s(pos[1], 'order id');
        body = id.startsWith('dca_') ? await so.getDca(id) : await so.getLimit(id);
      } else if (sub === 'list') {
        const id = await chainOfLive(f.chain);
        const maker = s(f.maker, 'maker') as Address;
        body = f.dca === true ? await so.listDca(id, maker) : await so.listLimit(id, maker);
      } else if (sub === 'typed-data') {
        body = await so.typedDataInfo(await chainOfLive(f.chain));
      } else throw new Usage('usage: routerhouse orders status <id> | list --chain <name> --maker 0x... [--dca] | typed-data --chain <name>');
      if (json) return out(JSON.stringify(body, null, 2)), 0;
      head();
      if (sub === 'status' && body.items) {
        out(`DCA ${body.id}: ${accent(st, body.status, true)}, ${body.filled} of ${body.slices} slices filled, every ${body.interval} s`);
        for (const it of body.items) out(`  slice ${it.order.dcaIndex}: ${it.status}${it.fill ? ' ' + it.fill.transactionHash : ''}`);
      } else if (sub === 'status') {
        out(`limit ${body.id}: ${accent(st, body.status, true)}${body.reason ? ' (' + body.reason + ')' : ''}; sell ${body.order.amountIn} of ${body.order.tokenIn} for at least ${body.order.minOut} of ${body.order.tokenOut}, until ${new Date(Number(body.order.deadline) * 1000).toISOString()}`);
        if (body.fill) out(`filled: ${body.fill.transactionHash}`);
      } else out(JSON.stringify(body, null, 2));
      if (body?.cancel) out(muted(st, `cancel for good: send ${body.cancel.data} to ${body.cancel.to} from the maker's wallet`));
      return 0;
    }
    if (cmd === 'venue') {
      if (pos[0] !== 'check') throw new Usage('usage: routerhouse venue check --chain <name> --address 0x...');
      const id = await chainOfLive(f.chain);
      const addr = s(f.address, 'address');
      if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) throw new Usage('--address must be a 0x address');
      const body = { status: 'not_open', chainId: id, address: addr, message: 'Venue checks open with the RouterHouse venue registry. Until then the listing rules are at https://docs.routerhouse.xyz.' };
      out(json ? JSON.stringify(body) : body.message);
      return 75;
    }
    out(`error: unknown command "${cmd}"\n\n${usage()}`);
    return 2;
  } catch (e) {
    if (e instanceof Usage) { out(`error: ${e.message}`); return 2; }
    if (e instanceof RouterHouseError && e.code === 'NOT_OPEN_YET') { const m = scrub(e.message, key); out(json ? JSON.stringify({ error: { code: e.code, message: m, details: e.details } }) : `not open yet: ${m}`); return 1; }
    if (e instanceof RouterHouseError) { const m = scrub(e.message, key); out(json ? JSON.stringify({ error: { code: e.code, message: m, details: e.details } }) : `error ${e.code}: ${m}`); return e.retryable ? 75 : 1; }
    out(`error: ${scrub((e as Error).message, key)}`);
    return 1;
  }
}

/** True when this file is the program being run (directly, through a bin symlink, or an npm/npx shim). */
export function isMainModule(argv1: string | undefined, selfUrl: string): boolean {
  if (!argv1) return false;
  try { if (realpathSync(argv1) === realpathSync(fileURLToPath(selfUrl))) return true; } catch { /* fall through */ }
  return /(?:^|[\\/])(rh|routerhouse|cli\.js)$/.test(argv1);
}
if (typeof process !== 'undefined' && isMainModule(process.argv[1], import.meta.url)) run(process.argv.slice(2)).then((c) => { if (c !== MCP_RUNNING) process.exit(c); });
