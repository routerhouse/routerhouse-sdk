// <routerhouse-swap>: a swap box for any web page. One script tag, or `import '@routerhouse/widget'`.
// It never signs: every transaction goes to the wallet the visitor picks (EIP-6963 wallets such as the Gully Wallet,
// MetaMask, Rabby, or window.ethereum), and the wallet asks the visitor. No innerHTML with data from the network.
import {
  RouterHouse, RouterHouseError, isEvmChain, FALLBACK_CHAINS, tokensFor, chainName, executeOrder, eip1193Sender, formatUnits, parseUnits, bps,
  type Quote, type TokenInfo, type Address, type ChainIdentity,
} from '@routerhouse/sdk';
import { CSS } from './styles.js';
import { phoneLinks } from './phone-links.js';
import { loadMarks } from './marks-load.js';
import { routerHouseChainMark } from './marks.js';
import { readFacts, type CoinFacts } from './facts.js';
import { loadFactsUi } from './facts-load.js';
import { loadSolana } from './solana-load.js';
import type { SolPanel } from './solana/box.js';

interface Eip1193 { request(a: { method: string; params?: unknown[] }): Promise<unknown> }
interface WalletEntry { name: string; icon: string | null; rdns: string; provider: Eip1193 }

const GULLY_RDNS = 'xyz.gullyid.wallet';
/** Where a visitor goes when the Solana part of the box cannot be loaded. */
const SOLANA_APP = 'https://app.routerhouse.xyz/?chain=solana';
const ZERO = '0x0000000000000000000000000000000000000000';
const isAddr = (v: string | null): v is string => !!v && /^0x[0-9a-fA-F]{40}$/.test(v);
const svg = (tag: string, at: Record<string, string>): SVGElement => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) e.setAttribute(k, at[k]); return e; };

/** The site fee a box may send: only where /v1/chains says integratorFees.open (cap maxBps), with a 0x recipient. Never silently dropped: any other case says why. */
export function siteFee(feeBps: string | null, recipient: string | null, chain: { name?: string; integratorFees?: { open: boolean; maxBps: number } } | undefined): { bps: number; state: 'none' | 'ok' | 'closed' | 'over' | 'norecipient' | 'unknown'; text: string; maxBps?: number } {
  const bps = Number(feeBps ?? '');
  if (!Number.isFinite(bps) || bps <= 0) return { bps: 0, state: 'none', text: '' };
  const pc = (n: number) => `${(n / 100).toFixed(2).replace(/\.?0+$/, '')}%`;
  const f = chain?.integratorFees; const nm = chain?.name ?? 'this chain'; const t = `Site fee ${pc(bps)}`;
  const r = (state: 'unknown' | 'closed' | 'over' | 'norecipient', text: string, maxBps?: number) => ({ bps, state, text: `${t} ${text}`, maxBps });
  if (!f) return r('unknown', 'not sent: fees not confirmed open here.');
  if (!f.open) return r('closed', `not charged: not open on ${nm} yet.`);
  if (bps > f.maxBps) return r('over', `refused: ${nm} allows up to ${pc(f.maxBps)}.`, f.maxBps);
  if (!isAddr(recipient)) return r('norecipient', 'not sent: fee-recipient is not a 0x address.');
  return { bps, state: 'ok', text: `${t}, paid to ${recipient.slice(0, 6)}…${recipient.slice(-4)} in the same transaction` };
}

const werr = (e: unknown) => ((e as { code?: number }).code === 4001 ? 'You declined in your wallet.' : (e as Error).message);
const lvl = (v: string) => (v === 'risk' || v === 'refuse' ? 'bad' : v === 'caution' || v === 'warn' ? 'warn' : 'ok');
let shared: CSSStyleSheet | null | undefined;
let factsCss = ''; // the coin card's rules, added when the card module first loads
function sheet(): CSSStyleSheet | null {
  if (shared !== undefined) return shared;
  try {
    const s = new CSSStyleSheet();
    s.replaceSync(CSS + factsCss);
    shared = 'adoptedStyleSheets' in Document.prototype ? s : null;
  } catch { shared = null; }
  return shared;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Array<Node | string | null>): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
    else if (k in e && k !== 'list') (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, String(v));
  }
  for (const c of kids) if (c !== null) e.append(c);
  return e;
}

/** An official mark (https URL from routerhouse.xyz), or the plain dot when there is none or it does not load. */
function mark(u: string | null | undefined, size: number): HTMLElement {
  if (!u) return el('span', { class: 'dot' });
  const im = el('img', { src: u, alt: '', width: size, height: size, class: 'mk', referrerPolicy: 'no-referrer' });
  im.onerror = () => im.replaceWith(el('span', { class: 'dot' }));
  return im;
}
const ICONS: Record<string, string[]> = {
  down: ['m6 9 6 6 6-6'],
  flip: ['m21 16-4 4-4-4', 'M17 20V4', 'm3 8 4-4 4 4', 'M7 4v16'],
  check: ['M20 6 9 17l-5-5'],
  book: ['M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20'],
  out: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
  x: ['M18 6 6 18', 'm6 6 12 12'],
};
/** A small line icon (Lucide paths, ISC), drawn with DOM calls only. */
function icon(name: keyof typeof ICONS | string, size = 16): SVGSVGElement {
  const s = svg('svg', { viewBox: '0 0 24 24', width: String(size), height: String(size), fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  for (const d of ICONS[name] ?? []) s.append(svg('path', { d }));
  return s as SVGSVGElement;
}

/** Wallets announced through EIP-6963, the Gully Wallet first; window.ethereum when nothing announces. */
export function discoverWallets(win: Window = window, waitMs = 300): Promise<WalletEntry[]> {
  return new Promise((resolve) => {
    const found = new Map<string, WalletEntry>();
    const on = (ev: Event) => {
      const d = (ev as CustomEvent).detail as { info?: { name?: string; icon?: string; rdns?: string; uuid?: string }; provider?: Eip1193 } | undefined;
      if (!d?.provider || !d.info) return;
      const icon = typeof d.info.icon === 'string' && /^data:image\/(png|svg\+xml|webp|jpeg);/.test(d.info.icon) ? d.info.icon : null;
      found.set(d.info.uuid ?? d.info.rdns ?? String(found.size), { name: String(d.info.name ?? 'Wallet').slice(0, 40), icon, rdns: String(d.info.rdns ?? ''), provider: d.provider });
    };
    win.addEventListener('eip6963:announceProvider', on);
    win.dispatchEvent(new Event('eip6963:requestProvider'));
    setTimeout(() => {
      win.removeEventListener('eip6963:announceProvider', on);
      const list = [...found.values()].sort((a, b) => (a.rdns === GULLY_RDNS ? -1 : b.rdns === GULLY_RDNS ? 1 : 0));
      const eth = (win as unknown as { ethereum?: Eip1193 }).ethereum;
      if (!list.length && eth) list.push({ name: 'Browser wallet', icon: null, rdns: '', provider: eth });
      resolve(list);
    }, waitMs);
  });
}

// On a server (Next.js, Remix SSR) there is no HTMLElement: importing this module must still work there.
const Base: typeof HTMLElement = typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as unknown as typeof HTMLElement);

export class RouterHouseSwapElement extends Base {
  // theme and accent are CSS only (:host([theme])), referral is read at the swap: a change needs no redraw, so they are not listed
  static observedAttributes = ['chain', 'sell', 'buy', 'amount', 'api-key', 'base-url', 'lock', 'facts', 'fee-bps', 'fee-recipient', 'fee-recipient-solana', 'share', 'compact'];
  /** Extra tokens per chain id, merged with the defaults. */
  tokens: Record<number, TokenInfo[]> = {};
  private root: ShadowRoot;
  private client!: RouterHouse;
  private quote: Quote | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private ac: AbortController | null = null;
  private account: Address | null = null;
  private wallet: WalletEntry | null = null;
  private busy = false;
  private ui!: Record<string, HTMLElement>;
  /** The chains to offer: the API's /v1/chains answer once it arrives, the built-in list until then. */
  private chains: readonly ChainIdentity[] = FALLBACK_CHAINS;
  /** Tokens named by address in sell / buy, resolved through /v1/tokens (symbol, decimals, logo), per chain. */
  private extra = new Map<string, TokenInfo & { logo?: string | null }>();
  private resolving = new Set<string>();
  private facts: CoinFacts | null = null;
  private factsFor = '';
  /** The Solana side of the box (its own module, loaded the first time a box is on Solana). */
  private panel: SolPanel | null = null;
  private solMax = 1000;
  private loading: object | null = null;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
  }

  /** Moved on the page (taken out and put back at once, as a redraw around it does), the box stays as it is: amount, wallet, open review, running swap. */
  private live = false;
  connectedCallback() {
    if (this.live) return; this.live = true;
    this.connect();
    this.loadChains();
    if (this.sol) { this.openSolana(); return; }
    this.render();
    this.ask();
    this.loadFacts();
  }
  private connect() { this.client = new RouterHouse({ apiKey: this.apiKey() ?? undefined, baseUrl: this.getAttribute('base-url') ?? undefined }); }
  private loadChains() {
    this.client.getChains().then((c) => {
      this.solMax = (c.find((x) => String(x.chainId) === 'solana') as { integratorFees?: { maxBps?: number } } | undefined)?.integratorFees?.maxBps ?? 1000;
      const next = c.filter(isEvmChain).filter((x) => x.family === 'evm' && x.status !== 'unavailable');
      const key = (l: readonly ChainIdentity[]) => l.map((x) => `${x.chainId}:${x.name}`).join(',');
      if (!next.length || key(next) === key(this.chains)) return;
      this.chains = next;
      if (this.ui && !this.sol) { this.render(); this.ask(); }
    }).catch(() => { /* keep the built-in list */ });
  }
  disconnectedCallback() { queueMicrotask(() => { if (this.isConnected || !this.live) return; this.live = false; this.ac?.abort(); clearTimeout(this.timer); this.closeSolana(); }); }
  attributeChangedCallback(name: string) {
    if (!this.ui) return;
    if (name === 'api-key' || name === 'base-url') { this.connect(); this.loadChains(); }
    if (this.sol) { if (!this.panel || name === 'chain') { clearTimeout(this.timer); this.ac?.abort(); this.openSolana(); } else this.panel.changed(name); return; }
    this.closeSolana();
    if (/^(fee|share|facts)/.test(name)) { this.render(); this.loadFacts(); return; }
    if (name === 'amount') {
      const i = this.ui.amount as HTMLInputElement;
      const v = this.getAttribute('amount') ?? '';
      if (i.value !== v) i.value = v;
    } else this.render();
    this.ask();
    if (name === 'chain' || name === 'buy' || name === 'lock') this.loadFacts();
  }

  private get sol(): boolean { return /^sol/i.test(this.getAttribute('chain') ?? ''); }
  private closeSolana() { this.panel?.stop(); this.panel = null; }
  /** Solana: the same card, drawn by its own module. A site on other chains never downloads it. */
  private openSolana() {
    this.closeSolana();
    const shell = el('div', { class: 'sheet', hidden: true, role: 'dialog', 'aria-modal': 'true' });
    const wait = el('div', { class: 'card', part: 'card' }, el('div', { class: 'top' }, el('div', { class: 'brand' }, 'Swap'), this.chainButton()), el('div', { class: 'side solwait', role: 'status' }, 'Loading Solana…'), shell);
    this.ui = { sheet: shell }; this.paint(wait);
    const mine = this.loading = {};
    loadSolana().then((m) => {
      if (!this.sol || !this.isConnected || this.panel || this.loading !== mine) return;
      const coin = el('div', { class: 'coinbox', hidden: true });
      const p = m.mountSolana({
        node: this, api: () => this.client, h: el as never, icon, mark, coin, chainMark: routerHouseChainMark('solana'), chainButton: () => this.chainButton(),
        phoneMarks: loadMarks, maxFeeBps: () => this.solMax, moreTokens: () => (this.tokens as Record<string, never>).solana ?? [],
        coinCard: (f) => { this.ui.coin = coin; this.facts = f; this.paintFacts(); if (f) this.emit('facts', f); },
      });
      this.panel = p; this.ui = { sheet: p.sheet, coin }; this.paint(p.card, p.css);
    }).catch(() => {
      if (!this.sol || this.panel) return;
      const q = (k: string, a: string) => { const v = this.getAttribute(a); return v ? `&${k}=${encodeURIComponent(v)}` : ''; };
      (wait.querySelector('.solwait') as HTMLElement).replaceChildren('The Solana part of this box could not be loaded.');
      shell.before(el('a', { class: 'go', href: SOLANA_APP + q('in', 'sell') + q('out', 'buy') + q('amount', 'amount'), target: '_blank', rel: 'noopener noreferrer' }, 'Swap in the RouterHouse app'));
    });
  }
  get chainId(): number {
    const n = Number(this.getAttribute('chain') ?? 8453);
    return this.chains.some((c) => c.chainId === n) ? n : (this.chains.find((c) => c.chainId === 8453) ?? this.chains[0])?.chainId ?? 8453;
  }
  /** lock="buy": the visitor cannot change the token bought (nor the chain); lock="pair": nor the token sold. */
  get lock(): 'buy' | 'pair' | null { const v = this.getAttribute('lock'); return v === 'buy' || v === 'pair' ? v : null; }
  private list(): TokenInfo[] {
    const base = [...tokensFor(this.chainId, this.chains), ...(this.tokens[this.chainId] ?? [])];
    for (const [k, t] of this.extra) if (k.startsWith(this.chainId + ':') && !base.some((b) => b.address.toLowerCase() === t.address.toLowerCase())) base.push(t);
    return base;
  }
  /** True while sell / buy names a token address whose decimals are not known yet (no quote until it is). */
  private unresolved(attr: 'sell' | 'buy'): boolean {
    const v = this.getAttribute(attr);
    return isAddr(v) && !this.list().some((t) => t.address.toLowerCase() === v.toLowerCase());
  }
  private pick(attr: 'sell' | 'buy', fallbackIndex: number): TokenInfo {
    const v = this.getAttribute(attr);
    const l = this.list();
    const lc = v?.toLowerCase(); const hit = l.find((t) => lc && (t.symbol.toLowerCase() === lc || t.address.toLowerCase() === lc));
    if (hit) return hit;
    if (isAddr(v)) { this.resolve(v); return { address: v as Address, symbol: v.slice(0, 6) + '…' + v.slice(-4), decimals: 18 }; }
    return l[fallbackIndex] ?? l[0];
  }
  /** The site fee for the current chain, from the API's own chain list. */
  siteFee() { return siteFee(this.getAttribute('fee-bps'), this.getAttribute('fee-recipient'), this.chains.find((c) => c.chainId === this.chainId)); }
  private feeParams(): { platformFeeBps?: number; feeRecipient?: Address } { const f = this.siteFee(); return f.state === 'ok' ? { platformFeeBps: f.bps, feeRecipient: this.getAttribute('fee-recipient') as Address } : {}; }
  /** referral="0x…": sent on the order only, so the quote is the same with or without it. Anything else is not a wallet: not sent. Read when the visitor swaps, so nothing is redrawn when it changes. */
  private refOf(): Address | undefined { const r = this.getAttribute('referral'); return isAddr(r) ? r as Address : undefined; }
  private apiKey(): string | null { return this.getAttribute('api-key'); }
  private resolve(addr: string) {
    const k = `${this.chainId}:${addr.toLowerCase()}`;
    if (this.resolving.has(k) || this.extra.has(k)) return;
    this.resolving.add(k);
    readFacts(this.client.baseUrl, this.apiKey(), this.chainId, addr).then((f) => {
      if (!f || typeof f.decimals !== 'number') { this.say('That token address was not found on this chain.', 'err'); return; }
      this.extra.set(k, { address: addr as Address, symbol: f.symbol ?? addr.slice(0, 6), decimals: f.decimals, logo: f.logo });
      if (this.ui) { this.render(); this.ask(); this.loadFacts(); }
    }).finally(() => this.resolving.delete(k));
  }
  /** Coin facts for the bought token: shown with lock set or facts="on", hidden with facts="off". */
  private factsOn(): boolean { const f = this.getAttribute('facts'); return f === 'off' ? false : f === 'on' || this.lock !== null; }
  private loadFacts() {
    if (!this.factsOn()) { this.facts = null; return; }
    const buy = this.pick('buy', 1);
    if (!buy || buy.address.toLowerCase() === ZERO || this.unresolved('buy')) return;
    const k = `${this.chainId}:${buy.address.toLowerCase()}`;
    if (this.factsFor === k && this.facts) return;
    this.factsFor = k;
    readFacts(this.client.baseUrl, this.apiKey(), this.chainId, buy.address).then((f) => {
      if (this.factsFor !== k) return;
      this.facts = f;
      this.paintFacts();
      if (f) this.emit('facts', f);
    });
  }
  private async paintFacts() {
    const f = this.facts;
    if (!f || !this.factsOn()) { const b = this.ui?.coin; if (b) { b.replaceChildren(); b.hidden = true; } return; }
    const m = await loadFactsUi();
    if (!factsCss) { factsCss = m.FACTS_CSS; if (shared) shared.replaceSync(CSS + factsCss); else this.root.querySelector('style')?.append(factsCss); }
    const box = this.ui?.coin; if (!box || this.facts !== f) return;
    box.replaceChildren(); box.hidden = false;
    box.append(m.factsCard(el, f, !this.sol && this.getAttribute('share') !== 'off' ? { share: () => this.share(f) } : {}));
  }
  private async share(f: CoinFacts): Promise<string> {
    const url = (await loadFactsUi()).shareUrl(this.client.baseUrl, this.chainId, f.address, this.lock ?? 'buy');
    const title = `Buy $${f.symbol ?? ''} on ${chainName(this.chainId, this.chains)}`;
    const nav = navigator as Navigator & { share?: (d: { title?: string; url?: string }) => Promise<void> };
    try { if (nav.share) { await nav.share({ title, url }); return ''; } } catch { /* fall through to copy */ }
    try { await navigator.clipboard.writeText(url); return 'Link copied'; } catch { return url; }
  }

  private chainButton(): HTMLElement {
    const lock = this.lock; const nm = this.sol ? 'Solana' : chainName(this.chainId, this.chains);
    return el('button', { class: 'pick', type: 'button', 'aria-haspopup': 'dialog', disabled: lock !== null, title: lock ? 'Set by this site' : undefined, 'aria-label': `Chain: ${nm}. ${lock ? 'Set by this site' : 'Change'}`,
      onclick: () => this.openSheet('Chain', [
        ...this.chains.map((c) => ({ key: String(c.chainId), label: c.name, on: !this.sol && c.chainId === this.chainId, icon: routerHouseChainMark(c.chainId) })),
        { key: 'solana', label: 'Solana', on: this.sol, icon: routerHouseChainMark('solana') },
      ], (k) => { this.setAttribute('chain', k); this.removeAttribute('sell'); this.removeAttribute('buy'); }) },
      el('span', {}, nm), lock ? null : icon('down', 14));
  }

  /** Put a card in the shadow root. A constructed stylesheet works under a strict Content-Security-Policy (no 'unsafe-inline'
   *  for styles); a <style> element is the fallback for browsers without adoptedStyleSheets. */
  private paint(card: HTMLElement, more = '') {
    const s = sheet();
    if (s) {
      const list = [s]; if (more) { const x = new CSSStyleSheet(); x.replaceSync(more); list.push(x); }
      this.root.adoptedStyleSheets = list; this.root.replaceChildren(card);
    } else {
      const style = document.createElement('style'); style.textContent = CSS + factsCss + more;
      this.root.replaceChildren(style, card);
    }
  }

  private render() {
    const sell = this.pick('sell', 0);
    const buy = this.pick('buy', 1);
    const lock = this.lock;
    // Pickers are buttons that open a list inside the card (a sheet over the card, with a search box): no native
    // <select>, so they look the same in every browser and are easy to hit on a phone. A site lock keeps them fixed.
    const locked = (which: 'sell' | 'buy') => lock === 'pair' || (lock === 'buy' && which === 'buy');
    const tokSel = (which: 'sell' | 'buy', cur: TokenInfo) => locked(which) ? this.lockedToken(which, cur) : el('button', { class: 'pick tok', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': `${which === 'sell' ? 'Token you sell' : 'Token you buy'}: ${cur.symbol}. Change`,
      onclick: () => this.openSheet(which === 'sell' ? 'Token you sell' : 'Token you buy', this.list().map((t) => ({ key: t.address, label: t.symbol, sub: /^0x0{40}$/.test(t.address) ? 'native coin' : `${t.address.slice(0, 6)}…${t.address.slice(-4)}`, on: t.address === cur.address })), (k) => this.setAttribute(which, k), true) },
      el('span', {}, cur.symbol), icon('down', 14));
    const amount = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: '0.0', 'aria-label': 'Amount you sell', value: this.getAttribute('amount') ?? '',
      oninput: (e: Event) => { this.setAttribute('amount', (e.target as HTMLInputElement).value); } });
    const out = el('div', { class: 'out', 'aria-live': 'polite' }, '0.0');
    const facts = el('div', { class: 'facts' });
    const venues = el('div', { class: 'venues', 'aria-label': 'Venues compared' });
    const msg = el('div', { role: 'status' });
    const go = el('button', { class: 'go', type: 'button', onclick: () => this.onGo() }, 'Connect wallet');
    const wallets = el('div', { class: 'wallets', hidden: true });
    const sf = this.siteFee();
    const feeRow = sf.state !== 'none'
      ? el('div', { class: 'fee', 'data-fee': sf.state }, el('span', {}, sf.text))
      : null;
    const coin = el('div', { class: 'coinbox', hidden: true });
    const flip = el('button', { class: 'flip', type: 'button', hidden: lock !== null, 'aria-label': 'Swap sell and buy', onclick: () => { this.setAttribute('sell', buy.address); this.setAttribute('buy', sell.address); } }, icon('flip', 16));
    const sheetBox = el('div', { class: 'sheet', hidden: true, role: 'dialog', 'aria-modal': 'true' });
    const was = this.ui?.msg; if (was && this.busy) { msg.className = was.className; msg.textContent = was.textContent; } // a running swap keeps its words through a redraw
    this.ui = { amount, out, facts, venues, msg, go, wallets, coin, sheet: sheetBox };
    const card = el('div', { class: 'card', part: 'card' },
      el('div', { class: 'top' }, el('div', { class: 'brand' }, lock ? `Buy $${buy.symbol}` : 'Swap'), this.chainButton()),
      coin,
      el('div', { class: 'side' }, el('label', {}, lock ? 'You pay' : 'You sell'), el('div', { class: 'row' }, amount, tokSel('sell', sell))),
      flip,
      el('div', { class: 'side' }, el('label', {}, 'You get (about)'), el('div', { class: 'row' }, out, tokSel('buy', buy))),
      facts, feeRow, venues, wallets, go, msg,
      el('div', { class: 'note' }, 'Routed by RouterHouse. Your own wallet signs every step.'),
      el('a', { class: 'docs', href: 'https://docs.routerhouse.xyz/', target: '_blank', rel: 'noopener noreferrer' }, icon('book', 16), el('span', {}, 'RouterHouse docs'), icon('out', 14)),
      sheetBox);
    this.paint(card);
    this.updateButton();
    this.paintFacts();
  }

  private lockedToken(which: 'sell' | 'buy', t: TokenInfo & { logo?: string | null }): HTMLElement {
    const logo = t.logo && this.getAttribute('logos') !== 'off' && /^https:\/\//.test(t.logo) ? el('img', { src: t.logo, alt: '', width: 20, height: 20, referrerPolicy: 'no-referrer' }) : null;
    return el('span', { class: 'tok-locked', role: 'img', 'aria-label': `${which === 'sell' ? 'Token you sell' : 'Token you buy'}: ${t.symbol}. Set by this site`, title: 'Set by this site', 'data-locked': which }, logo, t.symbol);
  }

  /** A list to pick from, over the card: rows are buttons, Escape or the close button dismisses it. */
  private openSheet(title: string, rows: Array<{ key: string; label: string; sub?: string; on: boolean; icon?: string | null }>, choose: (key: string) => void, search = false) {
    const box = this.ui.sheet;
    const close = () => { box.hidden = true; box.replaceChildren(); };
    const list = el('div', { class: 'rows' });
    const paint = (f: string) => {
      const hit = rows.filter((r) => !f || r.label.toLowerCase().includes(f) || r.key.toLowerCase() === f);
      list.replaceChildren(...(hit.length ? hit.map((r) => el('button', { type: 'button', class: r.on ? 'on' : '', onclick: () => { close(); if (!r.on) choose(r.key); } },
          mark(r.icon, 24), el('span', { class: 'lb' }, r.label), r.sub ? el('span', { class: 'muted' }, r.sub) : null, r.on ? icon('check', 16) : null)) : [el('div', { class: 'muted none' }, 'Nothing matches.')]));
    };
    const find = search && rows.length > 5 ? el('input', { type: 'search', placeholder: 'Search', 'aria-label': `Search: ${title}`, autocomplete: 'off', oninput: (e: Event) => paint((e.target as HTMLInputElement).value.trim().toLowerCase()) }) : null;
    const x = el('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: close }, icon('x', 16));
    box.setAttribute('aria-label', title);
    box.replaceChildren(el('div', { class: 'sh' }, el('strong', {}, title), x), ...(find ? [find] : []), list);
    box.onkeydown = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    paint('');
    box.hidden = false;
    ((list.querySelector('button.on') ?? list.querySelector('button') ?? x) as HTMLElement).focus();
  }


  private amountRaw(): bigint | null {
    const v = this.getAttribute('amount')?.trim();
    if (!v || this.unresolved('sell')) return null;
    try { const r = parseUnits(v, this.pick('sell', 0).decimals); return r > 0n ? r : null; } catch { return null; }
  }

  private ask() {
    clearTimeout(this.timer);
    this.ac?.abort();
    this.quote = null;
    this.showQuote();
    const raw = this.amountRaw();
    const sell = this.pick('sell', 0); const buy = this.pick('buy', 1);
    if (!raw || sell.address === buy.address || this.unresolved('buy')) return;
    this.timer = setTimeout(async () => {
      const ac = new AbortController(); this.ac = ac;
      this.say('Finding a route…', 'muted');
      try {
        const q = await this.client.quote({ chainId: this.chainId, inputToken: sell.address, outputToken: buy.address, amount: raw, ...this.feeParams() }, ac.signal);
        if (ac.signal.aborted) return;
        this.quote = q; this.say('', '');
        this.showQuote();
        this.emit('quote', q);
      } catch (e) {
        if (ac.signal.aborted) return;
        const noRoute = e instanceof RouterHouseError && e.code === 'NO_ROUTE';
        const curveNote = this.facts?.curve && !this.facts.curve.onCurve && this.facts.curve.routing === 'not-listed'
          ? ' Its launchpad is not listed yet.' : '';
        this.say(noRoute ? 'No route for this pair and amount.' + curveNote : (e as Error).message, 'err');
      }
    }, 400);
  }

  private showQuote() {
    const { out, facts, venues } = this.ui;
    const q = this.quote;
    const buy = this.pick('buy', 1);
    out.textContent = q ? formatUnits(q.outAmount, buy.decimals) : '0.0';
    facts.replaceChildren();
    venues.replaceChildren();
    if (q) {
      const row = (a: string, b: string) => el('div', {}, el('span', {}, a), el('span', {}, b));
      facts.append(
        row('At least', `${formatUnits(q.minOutAmount, buy.decimals)} ${buy.symbol}`),
        row('Price protection', bps(q.slippageBps) + (q.slippageMode === 'auto' ? ' (auto)' : '')),
        row('Route', q.venues.find((v) => v.chosen)?.name ?? q.route.venue),
        row('Router fee', q.routerFee.bps === 0 ? 'none (Gully Core pools)' : bps(q.routerFee.bps)),
        ...(q.platformFee.supported ? [row('App fee', bps(q.platformFee.bps))] : []),
      );
      // Shown before anything is signed: the fair-price verdict and the safety checks, in the API's own words.
      const fp = q.fairPrice;
      if (fp) facts.append(el('div', { class: 'check ' + lvl(fp.verdict), 'data-check': 'fair-price' },
        ...(() => { const lb = ({ ok: 'Fair price', warn: 'Price warning', refuse: 'Price refused' } as Record<string, string>)[fp.verdict] ?? 'No reference price'; return /^no reference price/i.test(fp.text) && lb === 'No reference price' ? [fp.text] : [el('strong', {}, lb), ' ', fp.text]; })()));
      const sf = q.safety;
      if (sf) {
        facts.append(el('div', { class: 'check ' + lvl(sf.summary), 'data-check': 'safety' }, el('strong', {}, 'Checks'), ' ', sf.summaryText));
        for (const r of (sf.risks ?? []).slice(0, 3)) facts.append(el('div', { class: 'check ' + lvl(r.level), 'data-check': 'risk' }, r.text));
      }
      if (q.tradable === false) facts.append(el('div', { class: 'check bad', 'data-check': 'not-tradable' }, el('strong', {}, 'Not tradable'), ' ', q.tradableReason ?? 'No transaction is built for this route.'));
      // ranked on netOutAmount (the amount out minus that route's network fee), as the API ranks them
      if (q.venues.length) venues.append(el('div', { class: 'v head muted' }, el('span', {}, 'Venues compared'), el('span', {}, 'after network fee'), el('span', {}, '')));
      for (const v of q.venues.slice(0, 4)) {
        venues.append(el('div', { class: 'v' + (v.chosen ? ' on' : '') }, el('span', {}, v.name), el('span', {}, formatUnits((v as { netOutAmount?: string }).netOutAmount ?? v.outAmount, buy.decimals, 4)), el('span', { class: 'muted' }, v.chosen ? 'route' : v.vsChosenBps === null ? '' : `${(v.vsChosenBps / 100).toFixed(2)}%`)));
      }
    }
    this.updateButton();
  }

  private updateButton() {
    const go = this.ui.go as HTMLButtonElement;
    const blocked = !!this.quote && (this.quote.tradable === false || this.quote.fairPrice?.verdict === 'refuse');
    go.textContent = this.busy ? 'Waiting for your wallet…' : !this.account ? 'Connect wallet' : !this.quote ? 'Enter an amount' : blocked ? 'Not tradable' : `Swap on ${chainName(this.chainId, this.chains)}`;
    go.disabled = this.busy || (!!this.account && (!this.quote || blocked));
  }

  private emit(n: string, detail: unknown) { this.dispatchEvent(new CustomEvent('routerhouse:' + n, { detail, bubbles: true, composed: true })); }
  private say(text: string, cls: string) { this.ui.msg.className = cls; this.ui.msg.textContent = text; }

  private async onGo() {
    if (!this.account) return this.chooseWallet();
    if (!this.quote || !this.wallet) return;
    if (this.quote.tradable === false || this.quote.fairPrice?.verdict === 'refuse') return;
    const sell = this.pick('sell', 0); const buy = this.pick('buy', 1);
    const raw = this.amountRaw(); if (!raw) return;
    this.busy = true; this.updateButton();
    try {
      const { hash } = await executeOrder(this.client, eip1193Sender(this.wallet.provider), { chainId: this.chainId, inputToken: sell.address, outputToken: buy.address, amount: raw, taker: this.account, ...this.feeParams(), referral: this.refOf() }, {
        onStep: (s) => this.say(s.kind === 'approval' ? 'Approve in your wallet…' : 'Confirm the swap in your wallet…', 'muted'),
        onSent: (s) => { if (s.kind === 'approval') this.say('Waiting for the approval…', 'muted'); },
      });
      this.say('Swap sent. Waiting for the chain…', 'muted');
      this.emit('sent', { hash, chainId: this.chainId });
      const st = await this.client.waitForStatus(hash, this.chainId);
      if (st.status === 'success') this.say('Swap done.', 'ok'); else this.say('The swap reverted on chain.', 'err');
    } catch (e) {
      this.say(werr(e), 'err');
      this.emit('error', e);
    } finally {
      this.busy = false; this.updateButton(); this.ask();
    }
  }

  private async chooseWallet() {
    const box = this.ui.wallets;
    const list = await discoverWallets(window);
    box.replaceChildren();
    if (!list.length) this.say('No wallet in this browser.', '');
    for (const w of list) {
      box.append(el('button', { type: 'button', onclick: async () => {
        try {
          const acc = (await w.provider.request({ method: 'eth_requestAccounts' })) as string[];
          if (!acc?.[0]) throw new Error('The wallet gave no account');
          this.account = acc[0] as Address; this.wallet = w; box.hidden = true; this.say('', ''); this.updateButton();
        } catch (e) { this.say(werr(e), 'err'); }
      } }, w.icon ? el('img', { src: w.icon, alt: '' }) : null, w.rdns === GULLY_RDNS ? 'Gully Wallet' : w.name));
    }
    // on a phone, or with no wallet but the Gully Wallet here: open this page in a wallet app's own browser
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (coarse || !list.some((w) => w.rdns !== GULLY_RDNS)) {
      const url = location.href; const grid = el('div', { class: 'phone-g' });
      const marks = loadMarks();
      for (const p of phoneLinks(this.chainId, url)) {
        const img = el('img', { alt: '' }); marks.then((m) => { img.src = m[p.id]; }, () => img.remove());
        if (p.href) grid.append(el('a', { class: 'pw', href: p.href, rel: 'noopener' }, img, p.name));
        else { const t = el('span', {}, `${p.name}: copy link`); grid.append(el('button', { type: 'button', class: 'pw', onclick: async () => { try { await navigator.clipboard.writeText(url); t.textContent = `Copied. Paste it in ${p.name}.`; } catch { t.textContent = `Open this page in ${p.name}.`; } } }, img, t)); }
      }
      box.append(el('div', { class: 'phone' }, el('strong', {}, 'Open this swap in a wallet app'), grid));
    }
    box.hidden = false;
  }
}

export function defineRouterHouseSwap(tag = 'routerhouse-swap') {
  if (typeof customElements !== 'undefined' && !customElements.get(tag)) customElements.define(tag, RouterHouseSwapElement);
}
