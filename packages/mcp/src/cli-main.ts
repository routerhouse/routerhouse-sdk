import { serveStdio } from './stdio.js';
import { serveHttp } from './http.js';
import { VERSION } from './server.js';
import { LINKS, banner, bannerOn, versionLine } from './brand.js';

const HELP = `routerhouse mcp ${VERSION}: the RouterHouse MCP server (quotes, venues, status, UNSIGNED orders; never signs)

  routerhouse mcp                          stdio (Claude Desktop, Claude Code, Cursor, VS Code)
  routerhouse mcp --http [--port 3333] [--host 127.0.0.1]
                                           Streamable HTTP at /mcp (stateless), localhost by default

  Environment (optional): ROUTERHOUSE_API_KEY or RAILHAUS_KEY (your plan's limits; never logged),
  ROUTERHOUSE_BASE_URL, ROUTERHOUSE_RPC_TEMPLATE, ROUTERHOUSE_LISTING_URL (or "off").
  routerhouse-mcp --version                prints the version and the docs address

  Site: ${LINKS.site}
  Docs: ${LINKS.docs}`;

/** The key from the environment: ROUTERHOUSE_API_KEY, then RAILHAUS_KEY, then GULLY_RPC_KEY (the name from before Railhaus, still read). */
export const keyFromEnv = (env: Record<string, string | undefined>): string | undefined => env.ROUTERHOUSE_API_KEY || env.RAILHAUS_KEY || env.GULLY_RPC_KEY || undefined;

/** `routerhouse mcp ...` and the `routerhouse-mcp` bin. Hosted-only switches come from the environment, never flags. */
export async function runMcpCli(argv: string[], env: Record<string, string | undefined> = process.env): Promise<void> {
  if (argv.includes('--version') || argv.includes('-v')) {
    const b = banner(bannerOn(process.stdout, env), VERSION);
    if (b) console.log(b);
    console.log(versionLine(VERSION));
    return;
  }
  if (argv.includes('--help') || argv.includes('-h')) {
    // help goes to stderr: stdout is the protocol channel of this command
    const b = banner(bannerOn(process.stderr, env), VERSION);
    if (b) console.error(b);
    console.error(HELP);
    return;
  }
  const opt = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const listing = env.ROUTERHOUSE_LISTING_URL;
  const common = {
    ...(env.ROUTERHOUSE_BASE_URL ? { baseUrl: env.ROUTERHOUSE_BASE_URL } : {}),
    ...(env.ROUTERHOUSE_RPC_TEMPLATE ? { rpcTemplate: env.ROUTERHOUSE_RPC_TEMPLATE } : {}),
    ...(listing ? { listingUrl: listing === 'off' ? null : listing } : {}),
  };
  if (!argv.includes('--http')) {
    const apiKey = keyFromEnv(env);
    await serveStdio({ ...common, ...(apiKey ? { apiKey } : {}) });
    return;
  }
  const n = (s: string | undefined, d: number) => (s && /^\d+$/.test(s) ? Number(s) : d);
  serveHttp({
    ...common,
    port: n(opt('--port') ?? env.PORT, 3333),
    host: opt('--host') ?? env.HOST ?? '127.0.0.1',
    // hosted only: behind the edge proxy that writes X-Real-IP, calling its own API on the same machine
    trustRealIp: env.RH_MCP_TRUST_REAL_IP === '1',
    forwardIp: env.RH_MCP_FORWARD_IP === '1',
    limit: { rps: n(env.RH_MCP_RPS, 10), burst: n(env.RH_MCP_BURST, 40) },
  });
}
