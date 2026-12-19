// The places RouterHouse lives: ONE list in this repo. The README buttons (tools/brand/github.mjs BUTTONS, then
// tools/readmes.mjs LINKS), the examples repo (tools/examples-repo.mjs) read it; tools/links.test.mjs holds the CLI
// welcome screen (packages/cli/src/brand.ts) to it. The demo header and footer are generated (examples/demo-kit/chrome).
// The community links are the owner's list of 2026-12-13, in the owner's order (the same accounts as the gully-ops
// registry `routerhouse.socials` and sites/routerhouse/links.json). Instagram is official since 2026-12-13.
//
// Each entry: id (button file brand/github/buttons/<id>-{dark,light}.svg), label (on the button), name (in text lists),
// href, alt (README image alt), and either `mark` (official file in brand/github/marks, byte-identical: SOURCES.md
// there) or `icon` (Lucide, tools/brand/icons.json) for links with no official mark (our own sites, Linktree).
import { shownVersion, ORG_URL } from './npm-state.mjs';

const pair = (name) => (m) => `social/${name}-${m === 'dark' ? 'white' : 'black'}.${name === 'x' || name === 'tumblr' ? 'png' : 'svg'}`;
const one = (f) => () => `social/${f}`;

export const LINKS = [
  { id: 'website', label: 'routerhouse.xyz', name: 'Website', href: 'https://routerhouse.xyz', alt: 'Website: routerhouse.xyz', kind: 'primary', mark: (m) => `kit/mark-roofline-on-${m === 'dark' ? 'light' : 'dark'}.svg` },
  { id: 'app', label: 'Open app', name: 'App', href: 'https://app.routerhouse.xyz', alt: 'Open the app', icon: 'arrow-up-right' },
  { id: 'docs', label: 'Docs', name: 'Docs', href: 'https://docs.routerhouse.xyz/', alt: 'Docs', icon: 'book-open' },
  { id: 'api', label: 'API reference', name: 'API reference', href: 'https://docs.routerhouse.xyz/api-reference/', alt: 'API reference', icon: 'braces' },
  { id: 'blog', label: 'Blog', name: 'Blog', href: 'https://blog.routerhouse.xyz/', alt: 'RouterHouse blog', icon: 'newspaper', social: true },
  { id: 'github', label: 'GitHub', name: 'GitHub', href: 'https://github.com/routerhouse', alt: 'RouterHouse on GitHub', mark: pair('github'), social: true },
  { id: 'x', label: '@RouterHouse', name: 'X', href: 'https://x.com/RouterHouse', alt: 'RouterHouse on X', mark: pair('x'), social: true },
  { id: 'medium', label: 'Medium', name: 'Medium', href: 'https://medium.com/@routerhouse', alt: 'RouterHouse on Medium', mark: pair('medium'), social: true },
  { id: 'discord', label: 'Discord', name: 'Discord', href: 'https://discord.gg/nN5ZBJpZVm', alt: 'RouterHouse on Discord', mark: one('discord.svg'), social: true },
  { id: 'facebook', label: 'Facebook', name: 'Facebook', href: 'https://www.facebook.com/routerhouseapp', alt: 'RouterHouse on Facebook', mark: one('facebook.png'), social: true },
  { id: 'instagram', label: 'Instagram', name: 'Instagram', href: 'https://www.instagram.com/routerhouseapp', alt: 'RouterHouse on Instagram', mark: pair('instagram'), social: true },
  { id: 'status', label: 'Status', name: 'Status', href: 'https://status.routerhouse.xyz', alt: 'Status', icon: 'activity', social: true },
  { id: 'telegram', label: 'Telegram channel', name: 'Telegram', href: 'https://t.me/Router_House', alt: 'Telegram channel', mark: one('telegram.svg'), social: true },
  { id: 'bot', label: 'Telegram bot', name: 'Bot', href: 'https://t.me/routerhousebot', alt: 'Telegram bot', mark: one('telegram.svg'), social: true },
  { id: 'youtube', label: 'YouTube', name: 'YouTube', href: 'https://www.youtube.com/@Router_House', alt: 'RouterHouse on YouTube', mark: one('youtube.png'), social: true },
  { id: 'devto', label: 'DEV', name: 'DEV', href: 'https://dev.to/routerhouse', alt: 'RouterHouse on DEV', mark: one('devto.svg'), social: true },
  // Hashnode's one monochrome file (currentColor = black): drawn inverted on dark grounds, as its brand page asks
  { id: 'hashnode', label: 'Hashnode', name: 'Hashnode', href: 'https://hashnode.com/@routerhouse', alt: 'RouterHouse on Hashnode', mark: one('hashnode.svg'), invertOnDark: true, social: true },
  { id: 'bluesky', label: 'Bluesky', name: 'Bluesky', href: 'https://bsky.app/profile/routerhouse.bsky.social', alt: 'RouterHouse on Bluesky', mark: one('bluesky.svg'), social: true },
  { id: 'mastodon', label: 'Mastodon', name: 'Mastodon', href: 'https://mastodon.social/@routerhouse', alt: 'RouterHouse on Mastodon', mark: one('mastodon.svg'), social: true },
  { id: 'tumblr', label: 'Tumblr', name: 'Tumblr', href: 'https://www.tumblr.com/routerhouse', alt: 'RouterHouse on Tumblr', mark: pair('tumblr'), social: true },
  { id: 'tiktok', label: 'TikTok', name: 'TikTok', href: 'https://www.tiktok.com/@routerhouse3', alt: 'RouterHouse on TikTok', mark: one('tiktok.png'), social: true },
  { id: 'substack', label: 'Substack', name: 'Substack', href: 'https://routerhouse.substack.com', alt: 'RouterHouse on Substack', mark: one('substack.png'), social: true },
  // no official Linktree file is reachable (its press images sit behind a Dropbox sign-in): the Lucide link icon
  { id: 'linktree', label: 'All links', name: 'All links', href: 'https://linktr.ee/routerhouse', alt: 'All RouterHouse links (Linktree)', icon: 'link', social: true },
  { id: 'demos', label: 'Live demos', name: 'Live demos', href: 'https://demo.routerhouse.xyz', alt: 'Live demos', icon: 'play' },
  // the label follows npm-state.json (registry.npmjs.org): "npm v0.2.0" once a package is on npm (owner 2026-12-13)
  shownVersion()
    ? { id: 'npm', label: `npm v${shownVersion()}`, name: 'npm', href: ORG_URL, alt: `npm v${shownVersion()}: the RouterHouse packages on npm`, icon: 'package' }
    : { id: 'npm', label: 'npm: not yet', name: 'npm', href: ORG_URL, alt: 'npm: not published yet', icon: 'package', quiet: true },
];

export const byId = Object.fromEntries(LINKS.map((l) => [l.id, l]));

/** The community links (owner's list), in order. */
export const COMMUNITY = LINKS.filter((l) => l.social);

/** "[Website](…) · [Docs](…) · …" for a Markdown links line. */
export const mdLine = (ids) => ids.map((id) => `[${byId[id].name}](${byId[id].href})`).join(' · ');
