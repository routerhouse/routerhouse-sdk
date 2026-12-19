// The repo's one list of RouterHouse links (tools/links.mjs) is the owner's community list, and every other list of
// links in the repo (CLI welcome screen, demo footer) names only links from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { LINKS, COMMUNITY, byId } from './links.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const hrefs = new Set(LINKS.map((l) => l.href));

test('the community links are the owner\'s list of 2026-12-13, in order', () => {
  assert.deepEqual(['website', 'docs', ...COMMUNITY.map((l) => l.id)].map((id) => byId[id].href), [
    'https://routerhouse.xyz', 'https://docs.routerhouse.xyz/', 'https://blog.routerhouse.xyz/', 'https://github.com/routerhouse',
    'https://x.com/RouterHouse', 'https://medium.com/@routerhouse', 'https://discord.gg/nN5ZBJpZVm', 'https://www.facebook.com/routerhouseapp',
    'https://www.instagram.com/routerhouseapp', 'https://status.routerhouse.xyz', 'https://t.me/Router_House', 'https://t.me/routerhousebot',
    'https://www.youtube.com/@Router_House', 'https://dev.to/routerhouse', 'https://hashnode.com/@routerhouse',
    'https://bsky.app/profile/routerhouse.bsky.social', 'https://mastodon.social/@routerhouse', 'https://www.tumblr.com/routerhouse',
    'https://www.tiktok.com/@routerhouse3', 'https://routerhouse.substack.com', 'https://linktr.ee/routerhouse',
  ]);
});

test('every link has a button with an official mark or a Lucide icon', () => {
  const icons = JSON.parse(read('tools/brand/icons.json'));
  for (const l of LINKS) {
    assert.ok(l.mark || icons[l.icon], `${l.id}: mark or icon`);
    if (l.mark) for (const m of ['dark', 'light']) assert.ok(existsSync(new URL(`../brand/github/marks/${l.mark(m)}`, import.meta.url)), `${l.id} ${m}`);
  }
});

test('the CLI welcome screen names only links from tools/links.mjs, the demo footer only accounts of the registry', () => {
  const cli = [...read('packages/cli/src/brand.ts').matchAll(/\['[^']+', '(https:[^']+)'\]/g)].map((m) => m[1]);
  assert.ok(cli.length >= 8);
  for (const u of cli) assert.ok(hrefs.has(u), `packages/cli/src/brand.ts: ${u} is not in tools/links.mjs`);
  const urls = [...read('examples/demo-kit/chrome/footer.html').matchAll(/<a href="(https:\/\/[^"]+)"[^>]*data-social=/g)].map((m) => m[1]);
  assert.ok(urls.length >= 5);
  // the footer is the one of every RouterHouse site: its accounts come from the registry (the group chat is there, and has no README button)
  const reg = new Set(Object.values(JSON.parse(read('.stack/snapshot.json')).socials.routerhouse));
  for (const u of urls) assert.ok(reg.has(u), `examples/demo-kit/chrome/footer.html: ${u} is not an account in the registry`);
});

test('no "no Instagram" text is left', () => {
  for (const p of ['tools/brand/github.mjs', 'tools/readmes.mjs', 'README.md', 'brand/github/marks/SOURCES.md']) assert.doesNotMatch(read(p), /no instagram/i, p);
});
