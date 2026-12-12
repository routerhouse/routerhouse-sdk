# MCP registry listing drafts (not submitted)

> **Hold (2026-12-12):** the server runs at the RouterHouse origin, but `mcp.routerhouse.xyz` has no DNS record yet (no answer). Do not submit this listing, and do not
> name the hosted address anywhere public, until `https://mcp.routerhouse.xyz/mcp` answers. Local stdio works today.

RouterHouse has its own MCP server (`@routerhouse/mcp`, `packages/mcp` in this repo; also `npx routerhouse mcp`), hosted
at `https://mcp.routerhouse.xyz/mcp` (Streamable HTTP, stateless, no install). Tools: `chains`, `venues`, `quote`,
`explain_route`, `build_order` (UNSIGNED), `order_status`, `parse_order`. Nothing signs or sends, and no wallet key is
taken as input. (The older `router_*` tools in the Gully MCP server, `@gullylabs/mcp`, stay for its current users.)

Owner steps, in order:

1. The hosted URL needs DNS: `mcp` pointed at the RouterHouse origin, proxied (Cloudflare), like the other
   routerhouse.xyz hosts.
2. Publish `@routerhouse/mcp` (then `routerhouse`, which depends on it) to npm (2FA).
3. Official MCP registry (`registry.modelcontextprotocol.io`): `server.json` (beside this file) goes in the repo root
   with `mcpName` added to `packages/mcp/package.json`, then `mcp-publisher` signed in with the GitHub org. The
   hosted remote can be listed before npm. Check the draft against the registry's current schema first.
4. Community lists (each takes a PR or a form): the text in `listing.md`.

Nothing here has been sent to any registry.
