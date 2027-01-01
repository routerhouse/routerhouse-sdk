// Script tag: the parts of the widget that most pages never need sit beside it and are added as a second script tag when needed.
// Their hashes are written into the widget when it is built, so a page that pins the widget with integrity pins its parts too.
declare const __RH_PARTS__: { v: string; sri: Record<string, string> };
const me = typeof document === 'undefined' ? null : (document.currentScript as HTMLScriptElement | null);
const src = me?.src || 'https://routerhouse.xyz/w.js'; const nonce = me?.nonce;
const parts: Record<string, Promise<any> | undefined> = {};
export const loadPart = <T>(name: 'solana' | 'marks'): Promise<T> => (parts[name] ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  // beside a versioned or self-hosted widget; the short address /w.js and a script without an address use the versioned file
  s.src = new URL(`${/\/w\.js(\?|$)/.test(src) ? `/sdk/${__RH_PARTS__.v}/` : ''}routerhouse-widget-${name}.js`, src).href;
  s.integrity = __RH_PARTS__.sri[name]; s.crossOrigin = 'anonymous'; if (nonce) s.nonce = nonce;
  s.onload = () => { const g = (window as any)[`RouterHouse_${name}`]; if (g) ok(g); else s.onerror!(''); };
  s.onerror = () => { s.remove(); parts[name] = undefined; no(new Error('not loaded')); };
  document.head.append(s);
}));
