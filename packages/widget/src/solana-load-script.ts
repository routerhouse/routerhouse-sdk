// Script tag: the Solana part sits beside this script and is added as a second script tag the first time a box is on Solana.
// Its hash is written into this script when it is built, so a page that pins the widget with integrity pins this part too.
declare const __RH_SOLANA__: { v: string; sri: string };
type Part = typeof import('./solana-box.js');
const NAME = 'routerhouse-widget-solana.js'; const HOST = 'https://routerhouse.xyz';
const me = typeof document === 'undefined' ? null : (document.currentScript as HTMLScriptElement | null);
const src = me?.src ?? ''; const nonce = me?.nonce ?? '';
/** Beside a versioned or self-hosted widget; the short address /w.js and a script without an address use the versioned file. */
const pinned = `/sdk/${__RH_SOLANA__.v}/${NAME}`;
const url = !src ? HOST + pinned : /\/w\.js$/.test(new URL(src).pathname) ? new URL(pinned, src).href : new URL(NAME, src).href;
let part: Promise<Part> | null = null;
export const loadSolana = (): Promise<Part> => (part ??= new Promise<Part>((ok, no) => {
  const s = document.createElement('script'); s.src = url; s.integrity = __RH_SOLANA__.sri; s.crossOrigin = 'anonymous'; if (nonce) s.nonce = nonce;
  s.onload = () => { const g = (window as unknown as { RouterHouseSolanaBox?: Part }).RouterHouseSolanaBox; if (g) ok(g); else no(new Error('not loaded')); };
  s.onerror = () => { s.remove(); part = null; no(new Error('not loaded')); };
  document.head.append(s);
}));
