// <routerhouse-fee bps="25" chain="8453" amount-usd="1000">: integrator fee preview. Integrator fees are open on Base,
// BNB Chain and Robinhood Chain (INTEGRATOR_FEE_CHAINS); there it previews the fee, on any other chain it shows
// "Integrator fees: coming". `v2-chains` (comma list of chain ids) replaces the built-in list, e.g. with the chains
// where GET /v1/chains says integratorFees.open.
import { chainName } from '@routerhouse/sdk';
import { Base, el, paint } from './dom.js';
import { feeState, parseChainList, INTEGRATOR_FEE_CHAINS } from './logic.js';

const CSS = `
.line { font-size: 13px; line-height: 18px; color: var(--rh-ink-2); }
.big { font-family: var(--rh-mono); font-size: 20px; line-height: 28px; }
`;

export class RouterHouseFeeElement extends Base {
  static observedAttributes = ['bps', 'chain', 'amount-usd', 'v2-chains', 'theme', 'accent'];
  private root!: ShadowRoot;
  private ready = false;
  constructor() { super(); this.root = this.attachShadow({ mode: 'open' }); }
  connectedCallback() { this.ready = true; this.render(); }
  attributeChangedCallback(name: string) { if (this.ready && name !== 'theme' && name !== 'accent') this.render(); }

  /** The current decision ("coming", "invalid" or "preview"), same rule as feeState(). */
  get state() {
    const b = this.getAttribute('bps');
    const a = this.getAttribute('amount-usd');
    const list = this.getAttribute('v2-chains');
    return feeState(b === null || b.trim() === '' ? null : Number(b), Number(this.getAttribute('chain') ?? 8453), list === null ? INTEGRATOR_FEE_CHAINS : parseChainList(list), a === null ? null : Number(a));
  }

  private render() {
    const s = this.state;
    const chainId = Number(this.getAttribute('chain') ?? 8453);
    const kids: Node[] = [el('div', { class: 'title' }, s.state === 'coming' ? 'Integrator fees: coming' : 'Integrator fee preview')];
    if (s.state === 'coming') kids.push(el('div', { class: 'line', 'data-fee': 'coming' }, `Integrator fees are open on Base, BNB Chain and Robinhood Chain, not yet on ${chainName(chainId)}. Until they open there, no integrator fee is added to a swap on it.`));
    else if (s.state === 'invalid') kids.push(el('div', { class: 'check bad', 'data-fee': 'invalid' }, s.reason));
    else {
      kids.push(el('div', { class: 'big', 'data-fee': 'preview' }, `${(s.bps / 100).toFixed(2)}%`));
      kids.push(el('div', { class: 'line' }, s.feeUsd === null ? `On ${chainName(chainId)}, this is the share of each swap that would go to you.` : `On a $${Number(this.getAttribute('amount-usd')).toLocaleString('en-US')} swap on ${chainName(chainId)}: about $${s.feeUsd.toFixed(2)} to you.`));
      kids.push(el('div', { class: 'line muted' }, 'Preview. When your app sends this fee with the order, it is paid to you in the same transaction as the swap.'));
    }
    paint(this.root, CSS, el('div', { class: 'box', part: 'box' }, ...kids));
  }
}
