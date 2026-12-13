# Listing text (draft)

> **Live (2026-12-12):** `https://mcp.routerhouse.xyz/mcp` answers publicly (`/healthz` 200, 7 tools). Nothing has been
> submitted to any registry: the owner sends the listings.

**Name:** RouterHouse

**One line:** Swap quotes with the venue comparison and unsigned orders for AI agents, on Base, BNB Chain, Robinhood
Chain, Kinetiq Elysium, Anubis and Solana.

**Description:** RouterHouse by Gully Core compares every venue it routes through and ranks routes on the amount out
after each route's network fee. The MCP server gives agents the chains, the venues, a quote with that comparison, the
fair-price check and the pre-sign safety checks, a plain-words explanation, and unsigned orders for the user's own
wallet. It never signs, never sends and never takes a private key.

**Connect (no install):** `https://mcp.routerhouse.xyz/mcp` (Streamable HTTP). Optional header `X-API-Key: <Gully RPC key>`.

**Local:** `{ "mcpServers": { "routerhouse": { "command": "npx", "args": ["-y", "routerhouse", "mcp"] } } }`

**Category:** Finance / Blockchain. **Licence:** MIT. **Repo:** https://github.com/routerhouse/routerhouse-sdk
