// The Solana side of <routerhouse-swap>, loaded only when a box is on Solana. It never signs: it asks RouterHouse for an order,
// reads the transaction itself (@routerhouse/sdk/solana checkSolanaOrder), has it test-run, shows the review, and only then
// hands it to the wallet the visitor picked. No innerHTML with data from the network.
// Built without shortened property names: wallets are called by their real field names here.
import type { RouterHouse, SolanaOrder, SolanaQuote } from '@routerhouse/sdk';
import { parseUnits } from '@routerhouse/sdk';
import { executeSolanaOrder, checkSolanaOrder, solanaHeight, solanaStatus, solanaDecimals, tokenAccountOf, SOLANA_CHECKED_VENUES, type SolanaCheck } from '@routerhouse/sdk/solana';
import { routerHouseVenueMark } from '../marks.js';
import { SOL_CSS } from './css.js';
import { SOL, SOL_TOKENS, TOKEN_2022, amt, pc, short, isMint, solSiteFee, impactOf, simWords, errWords, saidNo, reviewMs, phoneLinks, IMPACT_ASK_BPS, type SolToken, type SolFee } from './logic.js';
import { unclear } from './unclear.js';
import { wallets, onWallets, connectWallet, watchWallet, walletIcon, type SolWallet } from './wallets.js';

import type { CoinFacts } from '../facts.js';

type Kid = Node | string | null;
/** What the element hands over (no name here may be one of the shortened private names in scripts/bundle.mjs). */
export interface SolHost {
  node: HTMLElement; api(): RouterHouse;
  h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, unknown>, ...kids: Kid[]): HTMLElementTagNameMap[K];
  icon(name: string, size?: number): SVGSVGElement;
  mark(url: string | null | undefined, size: number): HTMLElement;
  chainMark: string | null;
  chainButton(): HTMLElement;
  phoneMarks(): Promise<Record<string, string>>;
  maxFeeBps(): number;
  moreTokens(): SolToken[];
  /** The place of the coin card, and the one drawing for it (price, market cap, liquidity, 24 h chart). */
  coin: HTMLElement; coinCard(f: CoinFacts | null): void;
}
export interface SolPanel { card: HTMLElement; css: string; sheet: HTMLElement; changed(name: string): void; stop(): void }

class Said extends Error { constructor(m: string, readonly code: string) { super(m); } }
const EXPLORER = 'https://solscan.io/tx/';

export function mountSolana(c: SolHost): SolPanel {
  const { h, node } = c; const at = (n: string) => node.getAttribute(n);
  const known = new Map<string, SolToken>(); const learn = (t: SolToken) => { known.set(t.mint, { ...known.get(t.mint), ...t }); };
  /** Our own coins keep their name and their decimals, whatever a page or an API says. */
  const sure = (t: SolToken): SolToken => { const o = SOL_TOKENS.find((x) => x.mint === t.mint); return { ...t, ...o, decimals: solanaDecimals(t.mint, t.decimals) as number }; };
  let q: SolanaQuote | null = null; let feeOff = ''; let wal: SolWallet | null = null; let acc: string | null = null; let unwatch = () => {};
  let working = false; let quoteAc: AbortController | null = null; let wait: ReturnType<typeof setTimeout> | undefined; let stopped = false; let closeDlg: (() => void) | null = null; let agreed = 0; let blind = false;
  const card = h('div', { class: 'card', part: 'card', 'data-chain': 'solana' }); const sheet = h('div', { class: 'sheet', hidden: true, role: 'dialog', 'aria-modal': 'true' });
  const dlg = h('div', { class: 'dlg', hidden: true, role: 'dialog', 'aria-modal': 'true' });
  const box = h('div', { class: 'wallets', hidden: true }); const outEl = h('div', { class: 'out', 'aria-live': 'polite' }, '0.0');
  const facts = h('div', { class: 'facts' }); const venues = h('div', { class: 'venues', 'aria-label': 'Venues compared' }); const who = h('div', { class: 'who', hidden: true });
  const msg = h('div', { role: 'status' }); const feeRow = h('div', { class: 'fee', hidden: true });
  const go = h('button', { class: 'go', type: 'button', onclick: () => void press() });
  const tell = (t: string, cls = '') => { msg.className = cls; msg.textContent = t; };
  const event = (n: string, detail: unknown) => node.dispatchEvent(new CustomEvent('routerhouse:' + n, { detail, bubbles: true, composed: true }));

  // ---------- reads ----------
  const read = async (path: string, init: RequestInit = {}): Promise<Record<string, any> | null> => {
    const key = at('api-key');
    const r = await fetch(c.api().baseUrl.replace(/\/$/, '') + path, { ...init, headers: { accept: 'application/json', ...(key ? { 'x-api-key': key } : {}), ...(init.body ? { 'content-type': 'application/json' } : {}) } });
    return r.ok ? r.json() : null;
  };
  const picture = (u: unknown): string | null => { const s = String(u ?? ''); if (at('logos') === 'off') return null; return s.startsWith('/v1/') ? c.api().baseUrl.replace(/\/$/, '') + s : /^https:\/\//.test(s) ? s : null; };
  const markOf = (t: SolToken): string | null => (t.mint === SOL ? c.chainMark : picture(t.logo ?? `/v1/marks/solana/${t.mint}`));
  const asking = new Set<string>();
  const resolve = (mint: string) => {
    if (asking.has(mint)) return; asking.add(mint);
    read(`/v1/tokens/solana/${mint}`).catch(() => null).then((f) => {
      asking.delete(mint); if (stopped) return;
      if (!f || typeof f.decimals !== 'number') { tell('That token address was not found on Solana.', 'err'); return; }
      learn({ mint, symbol: f.symbol ?? short(mint), decimals: f.decimals, logo: f.logo, program: f.program }); draw(); ask();
    });
  };
  const list = (): SolToken[] => { const m = new Map<string, SolToken>(); for (const t of [...SOL_TOKENS, ...c.moreTokens(), ...known.values()]) m.set(t.mint, sure({ ...m.get(t.mint), ...t })); return [...m.values()]; };
  /** The coin of `sell` / `buy`. Null while its decimals are being read: no quote until they are known. */
  const side = (n: 'sell' | 'buy'): { t: SolToken; ready: boolean } => {
    const v = at(n); const l = list(); const hit = v && l.find((t) => t.mint === v || t.symbol.toLowerCase() === v.toLowerCase());
    if (hit) return { t: hit, ready: true };
    if (isMint(v)) { resolve(v); return { t: { mint: v, symbol: short(v), decimals: 0 }, ready: false }; }
    const other = at(n === 'sell' ? 'buy' : 'sell'); const sol = l.find((t) => t.mint === SOL) as SolToken; const usdc = l[1];
    return { t: n === 'sell' ? (other === 'SOL' || other === SOL ? usdc : sol) : other === 'USDC' || other === usdc.mint ? sol : usdc, ready: true };
  };
  const lock = () => { const v = at('lock'); return v === 'buy' || v === 'pair' ? v : null; };
  const fee = (): SolFee => {
    const s = side('sell').t.mint; const b = side('buy').t.mint; const r = at('fee-recipient-solana') ?? (isMint(at('fee-recipient')) ? at('fee-recipient') : null);
    const f = solSiteFee(at('fee-bps'), r, s, b, c.maxFeeBps());
    return f.state === 'ok' && feeOff === `${s}:${b}` ? { ...f, state: 'skipped', text: `Site fee not charged: this site has no open ${side('sell').t.symbol} account to receive it.` } : f;
  };
  const feeAccount = async (f: SolFee): Promise<string | undefined> => f.state !== 'ok' ? undefined : f.inSol ? f.to : tokenAccountOf(f.to as string, side('sell').t.mint, /2022/.test(String(side('sell').t.program)) ? TOKEN_2022 : undefined);
  const ask4 = async (raw: bigint) => { // the same words for the quote and the order, so the review matches what was shown
    const f = fee(); const to = await feeAccount(f);
    return { f, to, p: { inputMint: side('sell').t.mint, outputMint: side('buy').t.mint, amount: raw, dexes: [...SOLANA_CHECKED_VENUES], ...(to ? { platformFeeBps: f.bps, feeAccount: to, platformFeeMode: f.mode } : {}) } };
  };
  const rawIn = (): bigint | null => { const v = at('amount')?.trim().replace(',', '.'); const s = side('sell'); if (!v || !s.ready) return null; try { const r = parseUnits(v, s.t.decimals); return r > 0n && r < 1n << 64n ? r : null; } catch { return null; } };

  // ---------- quote ----------
  function ask() {
    clearTimeout(wait); quoteAc?.abort(); q = null; paintQuote();
    const raw = rawIn(); const s = side('sell'); const b = side('buy');
    if (raw === null || !b.ready || s.t.mint === b.t.mint) { if (s.t.mint === b.t.mint) tell('Choose two different coins.'); else if (msg.className === 'muted') tell(''); return; }
    wait = setTimeout(async () => {
      const ac = new AbortController(); quoteAc = ac; tell('Finding a route…', 'muted');
      try {
        const { p } = await ask4(raw);
        const r = await c.api().quote({ chainId: 'solana', ...p }, ac.signal); if (ac.signal.aborted) return;
        q = r; tell(''); paintQuote(); event('quote', r);
      } catch (e) {
        if (ac.signal.aborted) return;
        if (noFeeAccount(e)) { ask(); return; }
        tell(errWords(e), 'err');
      }
    }, 400);
  }
  /** The site's fee account is missing: the visitor's swap goes on without the site fee, said in the box and to the page. */
  const noFeeAccount = (e: unknown): boolean => {
    if ((e as { code?: string }).code !== 'INVALID_FEE_ACCOUNT' || fee().state !== 'ok') return false;
    feeOff = `${side('sell').t.mint}:${side('buy').t.mint}`; paintFee(); event('fee-skipped', { chainId: 'solana', reason: 'INVALID_FEE_ACCOUNT', mint: side('sell').t.mint }); return true;
  };
  /** An amount in its own coin. A fee can be paid in the coin in the middle of a route: with no known decimals the amount is not guessed, the coin is named. */
  const coinAmt = (x: { amount: bigint | string; mint: string }): string => { const t = list().find((y) => y.mint === x.mint); return t ? `${amt(x.amount, t.decimals)} ${t.symbol}` : `in the coin ${short(x.mint)}`; };
  const feeLine = (f: { amount: string; mint?: string; mode?: string }): string => coinAmt({ amount: f.amount, mint: f.mint ?? side(f.mode === 'outputMint' ? 'buy' : 'sell').t.mint });
  const route = (o: SolanaQuote) => [...new Set((o.routePlan ?? []).map((l) => String(l.venue ?? l.swapInfo?.label ?? '')).filter(Boolean))];
  const venueList = (o: SolanaQuote) => h('span', { class: 'vn' }, ...route(o).flatMap((n) => [c.mark(routerHouseVenueMark(n), 16), n]));
  function paintFee() { const f = fee(); feeRow.hidden = f.state === 'none'; feeRow.dataset.fee = f.state; feeRow.replaceChildren(h('span', {}, f.text)); }
  function paintQuote() {
    const b = side('buy').t; outEl.textContent = q ? amt(q.outAmount, b.decimals) : '0.0'; facts.replaceChildren(); venues.replaceChildren();
    if (q) {
      const row = (a: string, v: Node | string, cls = '') => h('div', {}, h('span', {}, a), h('span', { class: cls }, v)); const im = impactOf(q as never);
      facts.append(row('At least', `${amt(q.otherAmountThreshold, b.decimals)} ${b.symbol}`), row('Price impact', im.text, im.level), row('Price protection', pc(q.slippageBps)), row('Route', venueList(q)),
        row('Router fee', q.gullyFee && q.gullyFee.status === 'charged' ? `${pc(q.gullyFee.feeBps)} · ${feeLine(q.gullyFee)}` : 'none'));
      if (q.platformFee) facts.append(row('Site fee', `${pc(q.platformFee.feeBps)} · ${feeLine(q.platformFee)}`));
      const fp = q.fairPrice; const sf = q.safety; const say = (v: string) => (v === 'refuse' || v === 'risk' ? 'bad' : v === 'warn' || v === 'caution' ? 'warn' : 'ok');
      if (fp) facts.append(h('div', { class: 'check ' + say(fp.verdict), 'data-check': 'fair-price' }, fp.text));
      if (sf) { facts.append(h('div', { class: 'check ' + say(sf.summary), 'data-check': 'safety' }, h('strong', {}, 'Checks'), ' ', sf.summaryText)); for (const r of (sf.risks ?? []).slice(0, 3)) facts.append(h('div', { class: 'check ' + say(r.level), 'data-check': 'risk' }, r.text)); }
      const vs = (q.venues ?? []).filter((v) => v.outAmount).slice(0, 4) as Array<{ name: string; outAmount: string; chosen?: boolean; vsChosenBps?: number | null }>;
      if (vs.length) venues.append(h('div', { class: 'v head muted' }, h('span', {}, 'Venues compared'), h('span', {}, 'you get'), h('span', {})), ...vs.map((v) => h('div', { class: 'v' + (v.chosen ? ' on' : '') }, h('span', {}, c.mark(routerHouseVenueMark(v.name), 16), v.name), h('span', {}, amt(v.outAmount, b.decimals, 4)), h('span', { class: 'muted' }, v.chosen ? 'route' : v.vsChosenBps == null ? '' : `${(v.vsChosenBps / 100).toFixed(2)}%`))));
    }
    paintGo();
  }
  function paintGo() {
    const no = !!q && q.fairPrice?.verdict === 'refuse';
    go.textContent = working ? 'Working on it…' : !acc ? 'Connect a Solana wallet' : !q ? (rawIn() === null ? 'Enter an amount' : 'Waiting for a price') : no ? 'Not tradable' : 'Review swap';
    (go as HTMLButtonElement).disabled = working || (!!acc && (!q || no));
    who.hidden = !acc; if (acc && wal) who.replaceChildren(h('span', {}, walletIcon(wal) ? h('img', { src: walletIcon(wal), alt: '' }) : null, wal.name, h('span', { class: 'muted' }, short(acc))), h('button', { class: 'lk', type: 'button', onclick: () => void drop() }, 'Disconnect'));
  }

  // ---------- wallet ----------
  async function drop() { const w = wal; unwatch(); unwatch = () => {}; wal = null; acc = null; paintGo(); try { await (w?.features['standard:disconnect'] as { disconnect(): Promise<void> } | undefined)?.disconnect(); } catch { /* the box forgot it already */ } }
  function paintWallets() {
    if (box.hidden) return; const l = wallets(); box.replaceChildren(); if (!l.length) tell('No Solana wallet in this browser.'); else if (msg.textContent === 'No Solana wallet in this browser.') tell('');
    for (const w of l) box.append(h('button', { type: 'button', onclick: async () => {
      try {
        tell(`Say yes in ${w.name}…`, 'muted'); const a = await connectWallet(w); wal = w; acc = a.address; box.hidden = true; tell(''); unwatch();
        unwatch = watchWallet(w, (x) => { closeDlg?.(); acc = x?.address ?? null; if (!x) wal = null; paintGo(); }); paintGo(); event('connected', { chainId: 'solana', address: acc, wallet: w.name });
      } catch (e) { tell(errWords(e), 'err'); }
    } }, walletIcon(w) ? h('img', { src: walletIcon(w), alt: '' }) : null, w.name));
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (coarse || !l.length) { const g = h('div', { class: 'phone-g' }); const marks = c.phoneMarks(); for (const p of phoneLinks(location.href)) { const img = h('img', { alt: '' }); marks.then((m) => { img.src = m[p.id]; }, () => img.remove()); g.append(h('a', { class: 'pw', href: p.href, rel: 'noopener' }, img, p.name)); } box.append(h('div', { class: 'phone' }, h('strong', {}, 'Open this swap in a wallet app'), g)); }
  }
  const offWallets = onWallets(paintWallets);

  // ---------- the pages over the card ----------
  function page(title: string, ...kids: Kid[]) { const t = h('h2', { tabIndex: -1 }, title); dlg.setAttribute('aria-label', title); dlg.replaceChildren(t, ...kids.filter((x): x is Node | string => x !== null)); dlg.hidden = false; for (const k of Array.from(card.children)) if (k !== dlg) (k as HTMLElement).inert = true; card.style.setProperty('min-height', `${Math.min(dlg.scrollHeight, 720)}px`); t.focus({ preventScroll: true }); }
  function shut() { dlg.hidden = true; dlg.replaceChildren(); card.style.removeProperty('min-height'); for (const k of Array.from(card.children)) (k as HTMLElement).inert = false; go.focus({ preventScroll: true }); }
  /** A question over the card: resolves with the answer, false on Escape or the second button. */
  const question = (title: string, body: Kid[], yes: HTMLButtonElement, no: string) => new Promise<boolean>((done) => {
    const end = (v: boolean) => { closeDlg = null; dlg.onkeydown = null; done(v); }; closeDlg = () => end(false);
    yes.addEventListener('click', () => { if (!yes.disabled) end(true); }); dlg.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(false); } };
    page(title, ...body, h('div', { class: 'act' }, yes, h('button', { class: 'alt', type: 'button', onclick: () => end(false) }, no)));
  });
  const pair = (a: string, s: SolToken, z: string, b: SolToken) => h('div', { class: 'pair' }, h('div', {}, h('small', {}, 'You sell'), h('b', {}, c.mark(markOf(s), 20), a), h('small', {}, s.symbol)), c.icon('down', 20), h('div', {}, h('small', {}, 'You get at least'), h('b', {}, c.mark(markOf(b), 20), z), h('small', {}, b.symbol)));

  // ---------- the swap ----------
  async function press() {
    if (!acc) { if (!box.hidden) { box.hidden = true; return; } box.hidden = false; wallets(); setTimeout(paintWallets, 60); paintWallets(); (box.querySelector('button,a') as HTMLElement | null)?.focus(); return; }
    if (!q || working || !wal) return; const raw = rawIn(); if (raw === null) return;
    if (unclear.get(acc)) { working = true; paintGo(); await waitOut(acc, 'Your last swap may still be on its way'); working = false; paintGo(); return; } // also one from another box, or from before a redraw
    working = true; agreed = 0; paintGo(); let sent = ''; let unsure = false; blind = false;
    const s = side('sell').t; const b = side('buy').t; const wasOut = BigInt(q.outAmount); const wasLeast = BigInt(q.otherAmountThreshold); const me = acc;
    /** True when the person has agreed to this loss; asks when they have not. A no ends the swap. */
    const agree = async (o: { priceImpactBps?: number | null; minOutAmount?: string; otherAmountThreshold?: string }): Promise<boolean> => {
      const n = impactOf(o as never).bps; if (n === null ? blind || priced(o) : !(n >= IMPACT_ASK_BPS && n > agreed)) return true;
      if (!await askImpact(n, raw, s, b, o.minOutAmount ?? o.otherAmountThreshold)) throw new Said('back', 'BACK'); return false;
    };
    try {
      for (let again = true; again;) {
        again = false; tell('Building your swap…', 'muted'); const { f, to, p } = await ask4(raw); let handed = false; let last: number | null = null;
        try {
          // the wallet as the SDK sees it: from the moment it is opened, only a clear no means that nothing was sent
          const w = wal; const sign = w.features['solana:signAndSendTransaction']!;
          const through = { name: w.name, get accounts() { return w.accounts; }, features: { 'solana:signAndSendTransaction': { signAndSendTransaction: (...x: Parameters<typeof sign.signAndSendTransaction>) => { handed = true; unclear.set(me, last); return sign.signAndSendTransaction(...x); } } } };
          const api: RouterHouse = Object.create(c.api()); // the same client; an order whose test run failed stops here with the chain's reason
          api.order = (async (...x: Parameters<RouterHouse['order']>) => { const o = await c.api().order(...x) as unknown as SolanaOrder; if (o.simulation?.status === 'failed') throw new Said(o.simulation.text ?? simWords(null), 'SIMULATION_FAILED'); return o; }) as unknown as RouterHouse['order'];
          const r = await executeSolanaOrder(api, through, { ...p, taker: me, simulate: true, referral: solRef(), ...(agreed ? { acceptPriceImpactBps: agreed } : {}) }, {
            onStep: async ({ order }) => {
              const fresh = Date.now(); last = order.lastValidBlockHeight ?? null; const least = String((order as { minOutAmount?: string }).minOutAmount ?? order.otherAmountThreshold);
              if (order.inputMint !== s.mint || order.outputMint !== b.mint || BigInt(order.inAmount) !== raw || (to && (order.platformFee?.feeBps !== f.bps))) throw new Said('The order is not the one you asked for, so it was not sent to your wallet.', 'UNSAFE_ORDER');
              const rf = order.gullyFee; if (rf?.status === 'charged' && !(Number.isInteger(rf.feeBps) && rf.feeBps >= 0)) throw new Said('The router fee of this order has no rate, so it was not sent to your wallet.', 'UNSAFE_ORDER'); // nothing to hold it to
              if (!await agree(order)) throw new Said('old', 'NEW_PRICE'); // the yes took time: a new order, asked again only when it is worse
              const transaction = Uint8Array.from(atob(order.transaction as string), (x) => x.charCodeAt(0));
              const ck = await checkSolanaOrder(transaction, { taker: me, inputMint: s.mint, outputMint: b.mint, amount: raw, minOutAmount: least, routerFee: order.gullyFee?.status === 'charged' ? order.gullyFee : null, siteFee: to && order.platformFee ? { ...order.platformFee, to } : null, decimals: { input: s.decimals, output: b.decimals } });
              if (!ck.ok) throw new Said(`This swap was not sent to your wallet: ${ck.problems[0]}`, 'UNSAFE_ORDER');
              await testRun(transaction, order);
              // decimals neither built in nor checked by Solana in this order are read from the site's own node: they decide how much is really sold, so no proof = no swap
              for (const [t, ok] of [[s, ck.decimalsProved.input], [b, ck.decimalsProved.output]] as const) if (!ok) { const n = await onChain(t.mint); if (n === null) throw new Said(at('solana-rpc') ? `We could not check ${t.symbol} on Solana. Nothing was sent to your wallet. Try again in a moment.` : `This page cannot check ${t.symbol} on Solana, so it was not sent to your wallet. You can swap it at app.routerhouse.xyz.`, 'UNCHECKED_TOKEN'); if (n !== t.decimals) throw new Said(`This swap was not sent to your wallet: the amount of ${t.symbol} is counted with the wrong decimals.`, 'UNSAFE_ORDER'); }
              await review(order, ck, raw, s, b, least, f, wasOut, fresh, wasLeast);
              track(2);
            },
            options: { preflightCommitment: 'confirmed' } as never,
          });
          sent = r.signature; track(3, sent); event('sent', { hash: sent, signature: sent, chainId: 'solana' }); await follow(sent, last, me, b.symbol);
        } catch (e) { if (handed) { if (saidNo(e)) unclear.clear(me); if (sent || saidNo(e)) throw e; unsure = true; event('error', new Said('The wallet did not say whether the swap was sent.', 'MAYBE_SENT')); await waitOut(me); return; }
          const pi = e as { code?: string; details?: { priceImpactBps?: number; quote?: { minOutAmount?: string } } }; // the API may ask for the yes itself
          if (pi.code === 'PRICE_IMPACT_CONFIRM' && !await agree({ ...pi.details?.quote, priceImpactBps: pi.details?.priceImpactBps })) { again = true; continue; }
          if (['NEW_PRICE', 'ORDER_EXPIRED'].includes((e as Said).code) || noFeeAccount(e)) { again = true; continue; } throw e; }
      }
    } catch (e) {
      const quiet = (e as Said).code === 'BACK'; shut();
      if (quiet) tell('Nothing was sent.', 'muted'); else { tell(errWords(e), 'err'); event('error', e); }
    } finally { working = false; paintGo(); if (!sent && !unsure) { const keep = [msg.className, msg.textContent] as const; ask(); tell(keep[1] ?? '', keep[0]); } }
  }
  /** An independent price was compared with this order. */
  const priced = (o: object) => ['ok', 'warn', 'refuse'].includes(String((o as { fairPrice?: { verdict?: string } | null }).fairPrice?.verdict));
  const solRef = (): string | undefined => { const r = at('referral-solana') ?? at('referral'); return isMint(r) ? r : undefined; };

  /** From 15 % the person has to say yes to the loss, in numbers, before anything else happens. */
  async function askImpact(b0: number | null, raw: bigint, s: SolToken, b: SolToken, least?: string): Promise<boolean> {
    if (b0 === null) {
      const yes = h('button', { class: 'go', type: 'button', disabled: true }, 'Go on') as HTMLButtonElement; const tick = h('input', { type: 'checkbox', onchange: (e: Event) => { yes.disabled = !(e.target as HTMLInputElement).checked; } });
      const ok = await question('The price could not be checked', [h('p', {}, `Nobody could say how far your trade moves the price, and there is no independent price for this pair.${least ? ` You would get at least ${amt(least, b.decimals)} ${b.symbol} for ${amt(raw, s.decimals)} ${s.symbol}.` : ''}`), h('label', { class: 'yes' }, tick, h('span', {}, 'I compared this price myself'))], yes, 'Go back'); shut(); if (ok) blind = true; return ok;
    }
    const loss = Math.min(100, b0 / 100); const text = `${loss.toFixed(loss < 10 ? 2 : 1)}%`;
    const yes = h('button', { class: 'go', type: 'button', disabled: true }, 'Trade at this price') as HTMLButtonElement; const bar = h('i'); bar.style.setProperty('width', `${loss}%`);
    const tick = h('input', { type: 'checkbox', onchange: (e: Event) => { yes.disabled = !(e.target as HTMLInputElement).checked; } });
    const ok = await question('This trade loses a lot', [h('div', { class: 'loss' }, h('b', {}, `−${text}`), h('div', { class: 'lossbar', role: 'img', 'aria-label': `${text} lost to the price` }, bar), h('p', {}, `The pool is small for ${amt(raw, s.decimals)} ${s.symbol}, so your own trade moves the price against you.${least ? ` You would get at least ${amt(least, b.decimals)} ${b.symbol}.` : ''}`)), h('p', {}, 'A smaller amount loses less.'),
      h('label', { class: 'yes' }, tick, h('span', {}, `I accept losing about ${text}`))], yes, 'Go back'); shut(); if (ok) agreed = Math.min(10000, Math.ceil(b0) + 100); return ok;
  }

  /** The wallet opened and then gave no clear answer: the swap may be on its way. No second swap of this wallet until this one can no longer happen. */
  async function waitOut(who: string, title = 'Your wallet did not answer'): Promise<void> {
    const say = (title: string, text: string, done: boolean) => page(title, h('p', { role: 'status' }, text), h('div', { class: 'act' }, h('a', { href: `https://solscan.io/account/${who}`, target: '_blank', rel: 'noopener noreferrer' }, 'See your wallet on Solscan'), done ? h('button', { class: 'go', type: 'button', onclick: () => { shut(); ask(); } }, 'Done') : null));
    tell(''); say(title, 'The swap may have been sent. Wait here: this page says when it can no longer happen.', false);
    for (let u = unclear.get(who); u && !stopped; u = unclear.get(who)) {
      await new Promise((r) => setTimeout(r, 3000)); const { last, at: from } = u;
      if (last === null ? Date.now() - from > 120_000 : await solanaHeight(c.api()).then((x) => x.blockHeight > last, () => false)) unclear.clear(who);
    }
    if (!stopped) say('Look before you swap again', 'This order can no longer start. If it was sent, it is already in your wallet: check your balance first.', true);
  }

  /** The test run on the chain's current state, signed by nobody: the site's own node when it names one, else the one in the order. No test, no wallet. */
  async function onChain(mint: string): Promise<number | null> {
    const v = await rpcAsk('getTokenSupply', [mint]) as { value?: { decimals?: unknown } } | null; const n = v?.value?.decimals; return Number.isInteger(n) ? n as number : null;
  }
  /** One question to the node the site names in solana-rpc; null without one, or without an answer. */
  async function rpcAsk(method: string, params: unknown[]): Promise<unknown> {
    const rpc = at('solana-rpc'); if (!rpc || !/^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)[:/])/.test(rpc)) return null;
    try { return ((await (await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()) as { result?: unknown }).result ?? null; } catch { return null; }
  }
  async function testRun(tx: Uint8Array, o: SolanaOrder): Promise<void> {
    const none = 'The test run of this swap gave no answer, so it was not sent to your wallet. Try again in a moment.';
    if (!at('solana-rpc')) { if (o.simulation?.status !== 'passed') throw new Said(none, 'SIMULATION_FAILED'); return; }
    tell('Testing your swap…', 'muted'); const b64 = btoa(Array.from(tx, (x) => String.fromCharCode(x)).join(''));
    const v = ((await rpcAsk('simulateTransaction', [b64, { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' }])) as { value?: { err?: unknown } } | null)?.value;
    if (!v || !('err' in v)) throw new Said(none, 'SIMULATION_FAILED'); if (v.err) throw new Said(simWords(v.err), 'SIMULATION_FAILED');
  }

  async function review(o: SolanaOrder, k: SolanaCheck, raw: bigint, s: SolToken, b: SolToken, least: string, f: SolFee, was: bigint, fresh: number, wasLeast: bigint): Promise<void> {
    const kv = h('dl', { class: 'kv' }); const row = (a: string, v: Kid, sub?: string | null, id?: string) => kv.append(h('div', { 'data-row': id }, h('dt', {}, a), h('dd', {}, v, sub ? h('small', {}, sub) : null)));
    
    row('Goes to', `your own wallet ${short(acc as string)}`); row('Route', venueList(o)); const im = impactOf(o as never); row('Price impact', h('span', { class: im.level }, im.text));
    row('Router fee', k.routerFee ? `${pc(o.gullyFee?.feeBps as number)} · ${coinAmt(k.routerFee)}` : 'none', k.routerFee?.to ? `to RouterHouse, ${short(k.routerFee.to)}` : null, 'router-fee');
    if (k.siteFee && f.to) row('Site fee', `${pc(f.bps)} · ${coinAmt(k.siteFee)}`, `to this site, ${short(f.to)}`, 'site-fee');
    const ref = solRef(); if (ref) row('Referral', 'costs you nothing extra', `part of the router fee, to ${short(ref)}`, 'referral');
    row('Network fee', `up to ${amt(k.networkLamports, 9, 6)} SOL`, null, 'network-fee');
    const own = o.simulation?.depositLamports; if (k.opens.includes(b.mint) && own !== '0') row('Account deposit', own == null ? 'a small amount of SOL' : `${amt(own, 9)} SOL`, `Solana keeps it while your ${b.symbol} account is open; closing the account returns it`, 'account-deposit');
    const dep = BigInt(o.hopAccounts?.depositLamports ?? 0); const mid = k.opens.filter((m) => m !== s.mint && m !== b.mint);
    if (mid.length || dep > 0n) row('Deposit', dep > 0n ? `${amt(dep, 9)} SOL` : 'none, if you already have this account', `for your account of ${mid.map((m) => list().find((t) => t.mint === m)?.symbol ?? short(m)).join(', ') || 'a coin on the route'}, which stays open; you can take it back`, 'deposit');
    const ck = h('ul', { class: 'ck' }); const line = (cls: string, t: string) => ck.append(h('li', { class: cls }, c.icon(cls === 'ok' ? 'check' : 'x', 16), h('span', {}, t)));
    line('ok', 'Read step by step: it does only what is listed here.'); line('ok', 'Test run passed just now.');
    if (o.fairPrice?.verdict === 'warn') line('warn', o.fairPrice.text); if (o.fairPrice?.verdict === 'none' || !o.fairPrice) line('warn', 'No independent price for this pair: compare it before you sign.');
    for (const r of (o.safety?.risks ?? []).slice(0, 3)) line(r.level === 'risk' ? 'bad' : 'warn', r.text);
    if (BigInt(o.outAmount) * 100n < was * 99n || BigInt(least) * 100n < wasLeast * 99n) line('warn', `You get less than your quote said: at least ${amt(least, b.decimals)} ${b.symbol}, it was ${amt(wasLeast, b.decimals)}.`);
    if (im.bps === null) line('warn', 'How far this trade moves the price is not known.');
    const time = reviewMs(o.signWithinSeconds); const left = Math.max(0, time - (Date.now() - fresh)); const bar = h('i'); bar.style.setProperty('--t', `${left}ms`); let old = false;
    const yes = h('button', { class: 'go', type: 'button' }, `Swap in ${wal?.name ?? 'your wallet'}`) as HTMLButtonElement; const note = h('p', { class: 'muted', role: 'status' });
    const clock = setTimeout(() => { old = true; yes.textContent = 'Get a new price'; note.textContent = 'This price is too old to sign.'; }, left);
    tell(''); const ok = await question('Check your swap', [pair(amt(raw, s.decimals), s, amt(least, b.decimals), b), kv, ck, h('div', { class: 'left', 'aria-hidden': 'true' }, bar), note], yes, 'Cancel'); clearTimeout(clock);
    if (!ok) throw new Said('back', 'BACK'); if (old || Date.now() - fresh > time + 1000) throw new Said('old', 'NEW_PRICE');
  }

  /** The way of a swap after the review: sign, send, land. */
  function track(n: 2 | 3 | 4, sig = '', end?: { cls: 'done' | 'bad' | ''; title: string; text: string }) {
    const st = (i: number, t: string) => { const cls = i < n || (n === 4 && end?.cls === 'done') ? 'done' : i === n ? (end?.cls === 'bad' ? 'bad' : 'on') : ''; return h('li', { class: cls }, h('i', {}, cls === 'done' ? c.icon('check', 12) : cls === 'bad' ? c.icon('x', 12) : null), h('span', {}, t)); };
    const steps = h('ol', { class: 'steps' }, st(1, 'Checked'), st(2, n === 2 ? `Sign it in ${wal?.name ?? 'your wallet'}` : 'Signed'), st(3, n === 3 ? 'Sent. Waiting for Solana…' : 'Sent'), st(4, 'Landed on Solana'));
    page(end?.title ?? (n === 2 ? 'Waiting for your wallet' : 'Swap sent'), steps, end ? h('p', { role: 'status' }, end.text) : null,
      sig ? h('div', { class: 'act' }, h('a', { href: EXPLORER + sig, target: '_blank', rel: 'noopener noreferrer' }, 'See it on Solscan'), end ? h('button', { class: 'go', type: 'button', onclick: () => { shut(); ask(); } }, 'Done') : null) : null);
  }
  async function follow(sig: string, last: number | null, who: string, coin: string) {
    const until = Date.now() + 120_000; tell('');
    while (Date.now() < until && !stopped) {
      const v = await solanaStatus(c.api(), sig, { lastValidBlockHeight: last }).catch(() => null);
      if (v && ['success', 'failed', 'expired'].includes(v.status)) unclear.clear(who);
      if (v?.status === 'success') { track(4, sig, { cls: 'done', title: 'Swap done', text: `Your ${coin} is in your wallet.` }); event('done', { signature: sig, chainId: 'solana', status: 'success' }); return; }
      if (v?.status === 'failed') { track(4, sig, { cls: 'bad', title: 'The swap failed on Solana', text: 'Nothing was swapped. Only the network fee was paid.' }); event('done', { signature: sig, chainId: 'solana', status: 'failed' }); return; }
      if (v?.status === 'expired') { track(4, sig, { cls: 'bad', title: 'The swap did not go through', text: 'Its time ran out before Solana took it. Nothing was swapped; you can ask for a new price.' }); event('done', { signature: sig, chainId: 'solana', status: 'expired' }); return; }
      await new Promise((r) => setTimeout(r, 2000));
    }
    if (!stopped) { track(3, sig, { cls: '', title: 'Not seen on Solana yet', text: 'Look at it on Solscan before you try again: it may still have gone through.' }); event('done', { signature: sig, chainId: 'solana', status: 'unknown' }); }
  }

  // ---------- picking a coin ----------
  function openPicker(which: 'sell' | 'buy', cur: SolToken) {
    const title = which === 'sell' ? 'Coin you sell' : 'Coin you buy'; const rows = h('div', { class: 'rows' }); let found: SolToken[] = []; let deep: SolToken[] = []; let hint = ''; let t: ReturnType<typeof setTimeout> | undefined; let turn = 0;
    const close = () => { clearTimeout(t); turn = -1; sheet.hidden = true; sheet.replaceChildren(); };
    const pickRow = (x: SolToken) => h('button', { type: 'button', class: x.mint === cur.mint ? 'on' : '', 'data-mint': x.mint, onclick: () => { learn(x); close(); if (x.mint !== cur.mint) node.setAttribute(which, x.mint); } }, c.mark(markOf(x), 24), h('span', { class: 'lb' }, x.symbol), h('span', { class: 'muted' }, x.note ?? short(x.mint)), x.mint === cur.mint ? c.icon('check', 16) : null);
    const paint = () => { const s = inp.value.trim().toLowerCase(); const m = new Map<string, SolToken>(); for (const x of [...list(), ...deep, ...found]) if (!s || x.symbol.toLowerCase().includes(s) || x.mint.toLowerCase() === s || found.includes(x)) m.set(x.mint, { ...m.get(x.mint), ...x }); rows.replaceChildren(...(m.size ? [...m.values()].slice(0, 60).map(pickRow) : [h('div', { class: 'hint' }, hint || 'Nothing matches. Paste the coin’s address.')])); };
    const search = () => {
      const s = inp.value.trim(); found = []; hint = s ? 'Searching…' : ''; paint(); clearTimeout(t); if (s.length < 2) return; const mine = ++turn;
      t = setTimeout(async () => {
        try {
          if (isMint(s)) { const f = await read(`/v1/tokens/solana/${s}`); if (f && typeof f.decimals === 'number') found = [{ mint: s, symbol: f.symbol ?? short(s), decimals: f.decimals, logo: f.logo, program: f.program }]; }
          else found = ((await read(`/v1/tokens/search?chainId=solana&q=${encodeURIComponent(s)}&limit=20`))?.results ?? []).filter((r: any) => isMint(r.address) && typeof r.decimals === 'number').map((r: any) => ({ mint: r.address, symbol: r.symbol ?? short(r.address), decimals: r.decimals, logo: r.logo }));
          hint = '';
        } catch { hint = 'The search cannot be reached just now.'; }
        if (mine === turn) paint();
      }, 300);
    };
    const inp = h('input', { type: 'search', placeholder: 'Name or address', 'aria-label': 'Search a coin by name or address', autocomplete: 'off', spellcheck: false, oninput: search });
    sheet.setAttribute('aria-label', title); sheet.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    sheet.replaceChildren(h('div', { class: 'sh' }, h('strong', {}, title), h('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: close }, c.icon('x', 16))), inp, rows); paint(); sheet.hidden = false; inp.focus({ preventScroll: true });
    read('/v1/chains/solana/venues/deep/markets').then((d) => {
      if (turn < 0) return; deep = ((d?.markets ?? []) as any[]).filter((m) => m.routed && isMint(m.token?.mint) && typeof m.token.decimals === 'number').map((m) => ({ mint: m.token.mint, symbol: m.token.symbol ?? short(m.token.mint), decimals: m.token.decimals, logo: m.token.logo, program: m.token.program, note: m.kind === 'curve' ? `DEEP Curve${m.curve?.progressPct == null ? '' : ` ${Math.round(m.curve.progressPct)}%`}` : 'DeepSwap' })); paint();
    }).catch(() => { /* the list stays without DEEP's own coins */ });
  }

  // ---------- the coin card (lock or facts="on", as on the other chains) ----------
  let cardOf = '';
  function coinFacts() {
    const w = at('facts'); const b = side('buy'); if (w === 'off' || (w !== 'on' && !lock()) || !b.ready || b.t.mint === SOL || cardOf === b.t.mint) return;
    const m = b.t.mint; cardOf = m; const p = `/v1/launchpad/tokens/solana/${m}`;
    Promise.all([read(p).catch(() => null), read(`${p}/candles?interval=15m`).catch(() => null)]).then(([t, k]) => {
      if (stopped || cardOf !== m || !t) return;
      const day = Date.now() / 1000 - 86400; const points = ((k?.candles ?? []) as number[][]).filter((x) => x[0] >= day).map((x) => [x[0], x[4]] as [number, number]);
      c.coinCard({ chainId: 0, address: m, symbol: t.symbol ?? null, name: t.name ?? null, decimals: t.decimals, logo: picture(t.logo), testToken: null, priceUsd: t.price?.usd ?? null, unpriced: !t.price, price: t.price ?? null, marketCapUsd: t.marketCap?.usd ?? null, marketCap: null,
        liquidity: t.liquidity ?? null, change24hPct: t.change24hPct ?? null, chart: { range: '24h', points, source: '', text: 'Price over the last 24 hours' }, curve: { onCurve: t.market?.kind === 'curve', venue: t.market?.venue ?? null, graduatesTo: null, routing: 'live', text: null }, notes: [] });
    });
  }

  // ---------- the card ----------
  function draw() {
    const s = side('sell').t; const b = side('buy').t; const l = lock(); const fixed = (w: 'sell' | 'buy') => l === 'pair' || (l === 'buy' && w === 'buy');
    const coin = (w: 'sell' | 'buy', t: SolToken) => fixed(w) ? h('span', { class: 'tok-locked', role: 'img', title: 'Set by this site', 'data-locked': w, 'aria-label': `${w === 'sell' ? 'Coin you sell' : 'Coin you buy'}: ${t.symbol}. Set by this site` }, c.mark(markOf(t), 20), t.symbol)
      : h('button', { class: 'pick tok', type: 'button', 'aria-haspopup': 'dialog', 'data-side': w, 'aria-label': `${w === 'sell' ? 'Coin you sell' : 'Coin you buy'}: ${t.symbol}. Change`, onclick: () => openPicker(w, t) }, c.mark(markOf(t), 20), h('span', {}, t.symbol), c.icon('down', 14));
    const amount = h('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: '0.0', 'aria-label': 'Amount you sell', value: at('amount') ?? '', oninput: (e: Event) => node.setAttribute('amount', (e.target as HTMLInputElement).value) }); amount.dataset.amount = '';
    const flip = h('button', { class: 'flip', type: 'button', hidden: l !== null, 'aria-label': 'Swap sell and buy', onclick: () => { node.setAttribute('sell', b.mint); node.setAttribute('buy', s.mint); } }, c.icon('flip', 16));
    card.replaceChildren(h('div', { class: 'top' }, h('div', { class: 'brand' }, l ? `Buy $${b.symbol}` : 'Swap'), c.chainButton()), c.coin,
      h('div', { class: 'side' }, h('label', {}, l ? 'You pay' : 'You sell'), h('div', { class: 'row' }, amount, coin('sell', s))), flip,
      h('div', { class: 'side' }, h('label', {}, 'You get (about)'), h('div', { class: 'row' }, outEl, coin('buy', b))),
      facts, feeRow, venues, box, who, go, msg, h('div', { class: 'note' }, 'Routed by RouterHouse. Your own wallet signs every step.'),
      h('a', { class: 'docs', href: 'https://docs.routerhouse.xyz/', target: '_blank', rel: 'noopener noreferrer' }, c.icon('book', 16), h('span', {}, 'RouterHouse docs'), c.icon('out', 14)), sheet, dlg);
    if (!dlg.hidden) for (const k of Array.from(card.children)) if (k !== dlg) (k as HTMLElement).inert = true; // what lies under an open page stays out of reach
    paintFee(); paintGo(); coinFacts();
  }
  draw(); ask();
  return {
    card, css: SOL_CSS, sheet,
    changed(n) {
      if (n === 'amount') { const i = card.querySelector<HTMLInputElement>('input[data-amount]'); const v = at('amount') ?? ''; if (i && i.value !== v) i.value = v; ask(); return; }
      if (n === 'facts') { cardOf = ''; c.coinCard(null); coinFacts(); return; }
      if (n === 'sell' || n === 'buy' || n === 'lock' || n === 'logos' || n === 'solana-rpc' || n.startsWith('fee') || n === 'api-key' || n === 'base-url' || n === 'tokens') { closeDlg?.(); draw(); if (n !== 'solana-rpc') ask(); }
    },
    stop() { stopped = true; clearTimeout(wait); quoteAc?.abort(); closeDlg?.(); offWallets(); unwatch(); },
  };
}
