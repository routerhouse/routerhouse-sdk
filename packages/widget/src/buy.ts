// <routerhouse-buy>: a compact "Buy $SYMBOL" button for any page. A click opens the swap sheet (a <dialog>) with the
// pair locked: <routerhouse-swap lock="pair"> selling the chain's native coin (or `sell`) for the coin in `buy`.
// Like the swap box it never signs and holds no key: the visitor's own wallet asks for every step.
import { readFacts } from './facts.js';
import { defineRouterHouseSwap } from './element.js';

const Base: typeof HTMLElement = typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as unknown as typeof HTMLElement);
const PASS = ['chain', 'buy', 'sell', 'amount', 'api-key', 'base-url', 'theme', 'accent', 'fee-bps', 'fee-recipient', 'fee-recipient-solana', 'solana-rpc', 'share', 'referral', 'referral-solana'] as const;

const CSS = `
:host { all: initial; display: inline-block; font-family: var(--rh-text, "Geist", system-ui, -apple-system, "Segoe UI", sans-serif);
  --rh-accent: #FD7716; --rh-on-accent: #0F0E0B; --rh-bg: #0F0E0B; --rh-ink: #FEF4E3; --rh-line: #332F25; }
:host([theme="light"]) { --rh-bg: #FBF5E9; --rh-ink: #0F0E0B; --rh-line: #E2D5BC; }
:host([accent="lime"]) { --rh-accent: #C6F432; }
:host([accent="rail"]) { --rh-accent: #7C9BFF; }
* { box-sizing: border-box; }
.buy { display: inline-flex; align-items: center; gap: 8px; height: 44px; padding: 0 16px; border-radius: 12px; border: 0; background: var(--rh-accent);
  color: var(--rh-on-accent); font: 600 15px/20px inherit; font-family: inherit; cursor: pointer; white-space: nowrap; }
.buy img { width: 22px; height: 22px; border-radius: 50%; background: rgba(0,0,0,.15); }
.buy:focus-visible { outline: 2px solid var(--rh-ink); outline-offset: 2px; }
dialog { border: 0; padding: 0; background: transparent; max-width: min(420px, calc(100vw - 16px)); width: 100%; color: var(--rh-ink); }
dialog::backdrop { background: rgba(8, 7, 5, .6); }
.sheet { display: grid; gap: 8px; }
.bar { display: flex; justify-content: flex-end; }
.close { width: 44px; height: 44px; border: 1px solid var(--rh-line); border-radius: 12px; background: var(--rh-bg);
  color: var(--rh-ink); font: 600 20px/1 inherit; font-family: inherit; cursor: pointer; }
.close:focus-visible { outline: 2px solid var(--rh-accent); }
routerhouse-swap { max-width: none; }
@media (max-width: 480px) { dialog { margin: auto auto 0; max-width: 100vw; } }
`;

let shared: CSSStyleSheet | null | undefined;
function sheet(): CSSStyleSheet | null {
  if (shared !== undefined) return shared;
  try { const s = new CSSStyleSheet(); s.replaceSync(CSS); shared = 'adoptedStyleSheets' in Document.prototype ? s : null; } catch { shared = null; }
  return shared;
}

export class RouterHouseBuyElement extends Base {
  static observedAttributes = [...PASS, 'label'];
  private root: ShadowRoot;
  private btn: HTMLButtonElement | null = null;
  private dlg: HTMLDialogElement | null = null;
  private symbol: string | null = null;
  private logo: string | null = null;

  constructor() { super(); this.root = this.attachShadow({ mode: 'open' }); }

  connectedCallback() { defineRouterHouseSwap(); this.render(); this.load(); }
  attributeChangedCallback(name: string) {
    if (!this.btn) return;
    if (name === 'chain' || name === 'buy' || name === 'base-url') { this.symbol = null; this.logo = null; this.load(); }
    this.label();
  }

  private chainId(): number | 'solana' { const c = this.getAttribute('chain') ?? '8453'; return /^sol/i.test(c) ? 'solana' : Number(c) || 8453; }
  private load() {
    const buy = this.getAttribute('buy') ?? '';
    if (!(this.chainId() === 'solana' ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ : /^0x[0-9a-fA-F]{40}$/).test(buy)) { this.symbol = buy || null; this.label(); return; }
    const base = this.getAttribute('base-url') ?? 'https://api.routerhouse.xyz';
    readFacts(base, this.getAttribute('api-key'), this.chainId(), buy).then((f) => {
      if (!f) return;
      this.symbol = f.symbol; this.logo = f.logo && /^https:\/\//.test(f.logo) ? f.logo : null; this.label();
    });
  }

  private label() {
    const b = this.btn; if (!b) return;
    const text = this.getAttribute('label') ?? (this.symbol ? `Buy $${this.symbol}` : 'Buy');
    b.replaceChildren();
    if (this.logo) {
      const img = document.createElement('img'); img.src = this.logo; img.alt = ''; img.width = 22; img.height = 22; img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => img.remove(), { once: true });
      b.append(img);
    }
    b.append(text);
  }

  private render() {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'buy'; btn.setAttribute('part', 'button'); btn.setAttribute('aria-haspopup', 'dialog');
    btn.addEventListener('click', () => this.open());
    this.btn = btn;
    const dlg = document.createElement('dialog');
    dlg.setAttribute('aria-label', 'Buy with RouterHouse');
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // a click on the backdrop closes
    this.dlg = dlg;
    if (sheet()) { this.root.adoptedStyleSheets = [sheet()!]; this.root.replaceChildren(btn, dlg); }
    else { const st = document.createElement('style'); st.textContent = CSS; this.root.replaceChildren(st, btn, dlg); }
    this.label();
  }

  /** Open the sheet: a swap box with the pair locked, built fresh from the current attributes. */
  open() {
    const dlg = this.dlg; if (!dlg) return;
    const swap = document.createElement('routerhouse-swap');
    for (const a of PASS) { const v = this.getAttribute(a); if (v !== null) swap.setAttribute(a, v); }
    if (!swap.hasAttribute('sell')) swap.setAttribute('sell', this.chainId() === 'solana' ? 'SOL' : '0x0000000000000000000000000000000000000000');
    swap.setAttribute('lock', 'pair');
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'close'; close.setAttribute('aria-label', 'Close'); close.textContent = '×';
    close.addEventListener('click', () => dlg.close());
    const bar = document.createElement('div'); bar.className = 'bar'; bar.append(close);
    const wrap = document.createElement('div'); wrap.className = 'sheet';
    wrap.append(bar, swap);
    dlg.replaceChildren(wrap);
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    this.dispatchEvent(new CustomEvent('routerhouse:open', { detail: { chainId: this.chainId(), buy: this.getAttribute('buy') }, bubbles: true, composed: true }));
  }
}

export function defineRouterHouseBuy(tag = 'routerhouse-buy') {
  if (typeof customElements !== 'undefined' && !customElements.get(tag)) customElements.define(tag, RouterHouseBuyElement);
}
