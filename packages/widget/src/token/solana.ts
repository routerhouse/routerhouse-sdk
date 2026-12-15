// Solana swap box of <routerhouse-token> (lazy module: only a Solana token loads it). The widget signs EVM only: this box quotes through
// /v1/quote (real answer, the router's own fee shown before anything is signed) and opens the buy in the RouterHouse app.
import { routerHouseChainMark } from '../marks.js';
import { h, icon, ICONS } from './dom.js';
import { fmtUnits, shortAddr } from './logic.js';

type Fee = { label: string; amount?: string; bps?: number | null; onInput: boolean; to?: string };
export interface SolanaCtx { token: { symbol?: string | null; decimals?: number | null; logo?: string | null } | null; address: string; base: string; apiKey: string | null; referral: string | null; amount: string | null; signal: AbortSignal; venueImg: (v: string | null | undefined) => HTMLElement; setQuote: (q: { inAmount: string; outAmount: string; fees: Fee[] }, i: { sym: string; dec: number }) => void }
export function solanaBox(c: SolanaCtx): HTMLElement {
  const t = c.token; const sym = t?.symbol ?? shortAddr(c.address); const SOL = 'So11111111111111111111111111111111111111112';
  const input = h('input', { class: 'num mono', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Amount of SOL to sell', value: c.amount ?? '0.1' }) as HTMLInputElement;
  const outEl = h('div', { class: 'num mono', 'aria-live': 'polite' }, '…'); const facts = h('div', { class: 'sfacts small' }); const venues = h('div', { class: 'sven small' }); const status = h('div', { class: 'small muted', role: 'status' });
  const cm = routerHouseChainMark('solana');
  const tokLogo = t?.logo && /^https:\/\//.test(t.logo) ? h('img', { src: t.logo, alt: '', width: 20, height: 20, referrerpolicy: 'no-referrer' }) : null;
  const ref = c.referral;
  const go = h('a', { class: 'btn full', href: `https://app.routerhouse.xyz/?chain=solana&buy=${c.address}${ref ? '&ref=' + encodeURIComponent(ref) : ''}`, target: '_blank', rel: 'noopener noreferrer' }, `Buy ${sym} in the RouterHouse app`, icon(ICONS.out, 16));
  const fees = h('div', { class: 'fees', 'data-fees': '', 'data-feature': 'fees-breakdown' });
  let timer: ReturnType<typeof setTimeout> | undefined; let ac: AbortController | undefined;
  const ask = () => {
    clearTimeout(timer); ac?.abort(); const n = Number(input.value.replace(',', '.'));
    if (!(n > 0) || n > 1e6) { outEl.textContent = '0.0'; facts.replaceChildren(); venues.replaceChildren(); fees.replaceChildren(); status.textContent = ''; return; }
    timer = setTimeout(async () => {
      const mine = new AbortController(); ac = mine; status.textContent = 'Finding a route…';
      try {
        const lamports = BigInt(Math.round(n * 1e9)).toString(); const key = c.apiKey;
        const r = await fetch(`${c.base}/v1/quote?chainId=solana&inputToken=${SOL}&outputToken=${c.address}&amount=${lamports}`, { headers: { accept: 'application/json', ...(key ? { 'x-api-key': key } : {}) }, signal: AbortSignal.any([mine.signal, c.signal]) });
        const q = await r.json() as Record<string, any>; if (mine.signal.aborted) return;
        if (!r.ok) { status.textContent = String(q?.error?.message ?? 'No route for this amount.'); outEl.textContent = '0.0'; facts.replaceChildren(); venues.replaceChildren(); fees.replaceChildren(); return; }
        status.textContent = ''; const dec = t?.decimals ?? 6; outEl.textContent = fmtUnits(q.outAmount, dec);
        const row = (a: string, b: string) => h('div', { class: 'fl' }, h('span', {}, a), h('span', { class: 'mono' }, b));
        const chosen = (q.venues ?? []).find((v: any) => v.chosen);
        facts.replaceChildren(row('At least', `${fmtUnits(q.minOutAmount, dec)} ${sym}`), row('Price protection', `${(q.slippageBps / 100).toFixed(2)}%`), row('Route', chosen?.name ?? q.routePlan?.[0]?.venue ?? '–'));
        venues.replaceChildren(...(q.venues ?? []).filter((v: any) => v.outAmount).slice(0, 4).map((v: any) => h('div', { class: 'fl' + (v.chosen ? ' on' : '') }, h('span', { class: 'row' }, c.venueImg(v.name), v.name), h('span', { class: 'mono' }, fmtUnits(v.netOutAmount ?? v.outAmount, dec, 4)))));
        const fl: Array<{ label: string; amount?: string; bps?: number | null; onInput: boolean; to?: string }> = [];
        if (q.gullyFee) fl.push({ label: 'Router fee', amount: q.gullyFee.amount, bps: q.gullyFee.feeBps, onInput: true });
        if (q.platformFee) fl.push({ label: 'App fee', amount: q.platformFee.amount, bps: q.platformFee.feeBps ?? null, onInput: true });
        c.setQuote({ inAmount: q.inAmount, outAmount: q.outAmount, fees: fl }, { sym: 'SOL', dec: 9 });
      } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) status.textContent = 'The quote is not reachable right now.'; }
    }, 350);
  };
  input.addEventListener('input', ask); queueMicrotask(ask);
  return h('div', { class: 'sbox' },
    h('div', { class: 'row' }, h('strong', {}, `Buy $${sym}`), h('div', { class: 'sp' }), h('span', { class: 'chip' }, cm ? h('img', { src: cm, alt: '', width: 16, height: 16, referrerpolicy: 'no-referrer' }) : null, 'Solana')),
    h('div', { class: 'fld' }, h('span', { class: 'small muted' }, 'You pay'), h('div', { class: 'row nw' }, input, h('span', { class: 'chip big' }, cm ? h('img', { src: cm, alt: '', width: 20, height: 20, referrerpolicy: 'no-referrer' }) : null, 'SOL'))),
    h('div', { class: 'fld' }, h('span', { class: 'small muted' }, 'You get (about)'), h('div', { class: 'row nw' }, outEl, h('span', { class: 'chip big' }, tokLogo, sym))),
    status, facts, venues, fees, go,
    h('div', { class: 'small muted' }, 'Solana swaps are signed in the RouterHouse app, with your own wallet.'));

}
