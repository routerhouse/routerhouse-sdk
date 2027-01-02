// Swaps that were handed to a wallet and have no clear end yet, by wallet address. Kept outside the box: a page that redraws the box,
// shows two of them or reloads must not offer a second swap while the first may still happen. This tab only, no secret in it.
export interface Unclear { /** the last block the order can start in, null when it did not say */ last: number | null; at: number }
const KEY = 'routerhouse:unclear'; let mem: Record<string, Unclear> = {};
const read = (): Record<string, Unclear> => { try { const v = JSON.parse(sessionStorage.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? { ...mem, ...v } : mem; } catch { return mem; } };
const write = (v: Record<string, Unclear>) => { mem = v; try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage is off on this page: this copy of the box still knows */ } };
export const unclear = {
  get(wallet: string): Unclear | null { const u = read()[wallet]; return u && typeof u.at === 'number' && Date.now() - u.at < 600_000 ? u : null; },
  set(wallet: string, last: number | null) { write({ ...read(), [wallet]: { last, at: Date.now() } }); },
  clear(wallet: string) { const v = { ...read() }; delete v[wallet]; write(v); },
};
