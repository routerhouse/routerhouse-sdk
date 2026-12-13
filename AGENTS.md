# AGENTS.md: using RouterHouse from an AI agent

RouterHouse by Gully Core is a swap router API (`https://api.routerhouse.xyz`). This repo holds its SDKs, CLI, widget,
MCP server and starters. This file is for coding agents and AI assistants that use them for a user, and for agents
working on this repo.

## Safety rules (always)

- **Never sign.** Build unsigned orders only. The user's own wallet signs and sends. Nothing in this repo signs, sends
  or holds a private key, and an agent must not add code that does.
- **Never handle keys.** Do not ask for, accept, store or print a private key, seed phrase, keystore or wallet password.
  If the user pastes one, tell them to move their funds and stop using that key.
- **Show before signing:** the minimum out (`minOutAmount`), the router fee, the price impact, the fair-price verdict
  (`fairPrice.verdict`) and the checks (`safety.summaryText`). A `warn` verdict is said plainly; a refused route
  (`FAIR_PRICE_REFUSED`, HTTP 422) is not worked around.
- **No price promises.** Say "the route RouterHouse chose from the venues it compared" and list `venues`. The route
  is picked on `netOutAmount` (after the route's network fee); `ranking.text` says why.
- **Not open yet means not open.** Signed limit orders and DCA, cross-chain orders, the EVM integrator fee, the Solana
  `closeInputAccount` option and stealth addresses are built but closed: the SDK throws `RouterHouseError` with code
  `NOT_OPEN_YET`, the CLI exits 75. Report it to the user; do not retry another way.
- No investment advice, and never call a token safe.

## Ways in

<!-- rh:npm-state -->
> The npm packages are **not published yet** (the first release, 0.2.0, waits for the owner's upload). Until then,
> `npx routerhouse ...` and `npm install @routerhouse/...` do not work: call the API directly (one GET per call) or use
> the docs-site skill. Remove this note when 0.2.0 is on npm.
<!-- /rh:npm-state -->

| | |
|---|---|
| Agent skill | `npx skills add docs.routerhouse.xyz` (served by the docs site). The same files are in [`skills/routerhouse/`](skills/routerhouse) and ship inside `@routerhouse/sdk`, so `npx skills sync` links them from `node_modules`. |
| Docs for models | https://docs.routerhouse.xyz/llms.txt, the API contract https://api.routerhouse.xyz/openapi.json |
| MCP server | `npx routerhouse mcp` (stdio, on the user's computer; [`packages/mcp`](packages/mcp)). Hosted, nothing to install: `https://mcp.routerhouse.xyz/mcp` (Streamable HTTP; `build_order` returns unsigned orders only). |
| TypeScript | [`@routerhouse/sdk`](packages/sdk): `quote`, `order`, `status`, `executeOrder` (the user's wallet signs) |
| Terminal | [`routerhouse`](packages/cli) CLI: `quote`, `order --dry-run`, `--json` on every command |

No key is needed to try the API (a small per-IP limit applies). A Gully RPC key (https://app.gullyrpc.xyz/dashboard/keys)
raises the limits; keep it on a server, never in a web page or a prompt.

## Working on this repo

- `npm ci && npm run build && npm test`. Before a release also `npm run check:meta`, `npm run check:pkg`,
  `npm run check:live`.
- `skills/routerhouse/` and `packages/sdk/skills/routerhouse/` are copies of the routerhouse pack in
  gully-labs/gully-agent-skills: change the pack, then `node tools/sync-skill.mjs --from <checkout>`
  (`tools/skill.test.mjs` fails on a local edit).
- Package READMEs share a banner, badges and the agents/links/support sections: edit `tools/readmes.mjs`, then
  `node tools/readmes.mjs`. README art (banners, buttons, diagrams): `node tools/brand/github.mjs` (brand/github/).
- Package metadata (keywords, homepage, repository): `tools/package-meta.json`, then `node tools/sync-meta.mjs`.
- Every sentence must be true today: an install line only for a published version, no hosted address that does not
  answer, no audit claim.
