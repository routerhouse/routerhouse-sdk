// <routerhouse-token-picker>: search a chain's tokens and pick one. Official logos through the shared icon seam
// (../token-icons.ts), a Thin chip for liquidity under $500, and the /v1/quote safety flags for the quoted tokens.
// Fires `routerhouse:token-select` with { chainId, token }. Never signs, never fetches token data on its own.
import { tokensFor, type Safety } from '@routerhouse/sdk';
import { chainAttr, notAvailable, warnUnknown } from '../chain-attr.js';
import { Base, el, emit, logo, paint } from './dom.js';
import { matchToken, tokenFlags, type KitToken } from './logic.js';
import { tokenIconUrl } from '../token-icons.js';

const CSS = `
.search { height: 44px; width: 100%; padding: 0 12px; border-radius: var(--rh-r); border: 1px solid var(--rh-line); background: var(--rh-surface-2); outline: none; }
.list { display: grid; gap: 4px; max-height: var(--rh-list-height, 360px); overflow-y: auto; overscroll-behavior: contain; padding: 0; margin: 0; }
.sym { font-weight: 600; }
.name { color: var(--rh-muted); font-size: 12px; margin-left: 4px; }
.flags { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; max-width: 50%; }
.empty { font-size: 13px; color: var(--rh-muted); padding: 8px 4px; }
`;

export class RouterHouseTokenPickerElement extends Base {
  static observedAttributes = ['chain', 'selected', 'placeholder', 'theme', 'accent'];
  private _tokens: KitToken[] | null = null;
  private _safety: Safety | null = null;
  private root!: ShadowRoot;
  private q = '';
  private listEl: HTMLElement | null = null;

  constructor() { super(); this.root = this.attachShadow({ mode: 'open' }); }

  /** Tokens to list (replaces the built-in list for the chain). Each may carry logoURI, name, liquidityUsd. */
  get tokens(): KitToken[] { return this._tokens ?? tokensFor(this.chainId); }
  set tokens(v: KitToken[] | null) { this._tokens = Array.isArray(v) ? v : null; this.renderList(); }
  /** The `safety` block of a /v1/quote answer: its flags are shown next to the quoted tokens. */
  get safety(): Safety | null { return this._safety; }
  set safety(v: Safety | null) { this._safety = v ?? null; this.renderList(); }

  /** The chain of the `chain` attribute, or 0 when it is not one. Never another chain. */
  get chainId(): number { return chainAttr(this); }

  connectedCallback() { this.render(); }
  attributeChangedCallback(name: string) {
    if (!this.listEl || name === 'theme' || name === 'accent') return;
    if (name === 'placeholder') return this.render();
    this.renderList();
  }

  private render() {
    const search = el('input', { class: 'search', type: 'search', autocomplete: 'off', spellcheck: false, 'aria-label': 'Search tokens',
      placeholder: this.getAttribute('placeholder') ?? 'Search name, symbol or address', value: this.q,
      oninput: (e: Event) => { this.q = (e.target as HTMLInputElement).value; this.renderList(); } });
    this.listEl = el('div', { class: 'list', role: 'listbox', 'aria-label': 'Tokens' });
    paint(this.root, CSS, el('div', { class: 'box', part: 'box' }, search, this.listEl));
    this.renderList();
  }

  private renderList() {
    const list = this.listEl; if (!list) return;
    const sel = (this.getAttribute('selected') ?? '').toLowerCase();
    const rows = this.tokens.filter((t) => matchToken(t, this.q));
    list.replaceChildren();
    if (!this.tokens.length && !this._tokens) {
      warnUnknown('routerhouse-token-picker', 'chain', this.getAttribute('chain'));
      list.append(el('div', { class: 'empty', role: 'status' }, notAvailable('chain'))); return;
    }
    if (!rows.length) { list.append(el('div', { class: 'empty', role: 'status' }, 'No token matches. Paste the full token address.')); return; }
    for (const t of rows) {
      const flags = tokenFlags(t, this._safety);
      const on = sel !== '' && (t.address.toLowerCase() === sel || t.symbol.toLowerCase() === sel);
      list.append(el('button', { type: 'button', class: 'item', role: 'option', 'aria-selected': String(on), 'data-address': t.address,
        onclick: () => { this.setAttribute('selected', t.address); emit(this, 'routerhouse:token-select', { chainId: this.chainId, token: t }); } },
        logo(tokenIconUrl(this.chainId, t.address, t.logoURI)),
        el('span', { class: 'grow' }, el('span', { class: 'sym' }, t.symbol), t.name ? el('span', { class: 'name' }, t.name) : null),
        flags.length ? el('span', { class: 'flags' }, ...flags.map((f) => el('span', { class: 'chip' + (f.level === 'bad' ? ' bad' : f.level === 'warn' ? ' warn' : ''), 'data-flag': f.code, title: f.text }, f.code === 'thin' ? 'Thin' : f.text))) : null));
    }
  }
}
