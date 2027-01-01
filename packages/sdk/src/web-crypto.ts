/** WebCrypto: the global one (browsers, Node 19+, Bun, Deno, workers), else Node's node:crypto webcrypto (Node 18). */
export async function subtle(): Promise<SubtleCrypto> {
  const g = (globalThis as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
  if (g) return g;
  const spec = ['node', 'crypto'].join(':'); // joined, so a minifier cannot turn it back into a name that browser bundlers try to find
  const m = (await import(/* @vite-ignore */ /* webpackIgnore: true */ spec)) as { webcrypto: { subtle: SubtleCrypto } };
  return m.webcrypto.subtle;
}
