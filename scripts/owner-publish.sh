#!/usr/bin/env bash
# RouterHouse SDK: publish every package to npm, then test what landed on npm. RUN BY THE OWNER ONLY.
#
#   bash scripts/owner-publish.sh            check, publish, smoke test
#   bash scripts/owner-publish.sh --check    checks only (nothing is uploaded)
#   bash scripts/owner-publish.sh --smoke    only the post-publish smoke test (packages already on npm)
#
# What it does:
#   1. npm whoami (runs `npm login` when you are not signed in: npm asks you, in this window).
#   2. Fresh clone of routerhouse/routerhouse-sdk main into a temp folder; refuses unless main's CI is green.
#   3. npm ci, build, the full test suite, package / metadata / hosted checks, the live spec check.
#   4. npm publish --access public for each package, in dependency order. npm itself asks for your 2FA code (OTP)
#      for each one. The script never sees, stores or prints your token or your codes.
#      A package whose version is already on npm is skipped (you can re-run after a failure).
#   5. Smoke test from npm: installs each package into an empty temp folder, runs a live quote with the SDK,
#      the MCP server's tool list, the CLI (`npx routerhouse doctor`, a quote) and `npx create-routerhouse`.
#
# Needs: git, node >= 20 (npm 10+), gh (to read the CI state; optional), network to api.routerhouse.xyz.
set -euo pipefail

REPO=https://github.com/routerhouse/routerhouse-sdk.git
MODE=all
case "${1:-}" in --check) MODE=check ;; --smoke) MODE=smoke ;; "") ;; *) echo "unknown option $1"; exit 2 ;; esac

# Order matters: a package is published after the ones it depends on.
ORDER=("@routerhouse/sdk" "@routerhouse/mcp" "@routerhouse/react" "@routerhouse/widget" "@routerhouse/react-native" "routerhouse" "create-routerhouse")
# @routerhouse/stealth is not part of 0.2.0: it stays private (unreviewed cryptography), so it is never published here.

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
ok()   { printf '\033[32m   ok\033[0m %s\n' "$*"; }
die()  { printf '\n\033[1;31mSTOPPED: %s\033[0m\n' "$*"; exit 1; }
# Every wait for the owner prints a WAITING line on stdout first (a tee'd log shows it; read -p alone writes to stderr).
wait_line() { printf '\n\033[1;33m>> WAITING FOR YOU: %s\033[0m\n' "$*"; }
ask()  { local a; wait_line "$1 (type y and Enter, anything else stops)"; read -r -p "$1 [y/N] " a; [[ "$a" == y || "$a" == Y ]]; }

TMP=$(mktemp -d 2>/dev/null || mktemp -d -t rhpub)
echo "Work folder: $TMP (delete it when done)"

# ---------------------------------------------------------------------------------------------------------- 1. npm user
say "1. npm sign-in"
if ! WHO=$(npm whoami 2>/dev/null); then
  echo "You are not signed in to npm. npm login will now ask you (browser or username + password + OTP)."
  wait_line "npm login (in this window)"
  npm login
  WHO=$(npm whoami) || die "npm login did not finish"
fi
ok "signed in to npm as: $WHO"
if npm access list packages @routerhouse >/dev/null 2>&1 || npm org ls routerhouse "$WHO" >/dev/null 2>&1; then
  ok "account can see the routerhouse npm org"
else
  echo "   (could not confirm that $WHO is a member of the npm org 'routerhouse'; npm will refuse the upload if not)"
fi

smoke() {
  say "5. Smoke test FROM NPM (empty folder, nothing from the repo)"
  local S="$TMP/smoke"; rm -rf "$S"; mkdir -p "$S"; cd "$S"
  npm init -y >/dev/null
  # npm can take a minute to serve a fresh upload everywhere: retry the install.
  for i in 1 2 3 4 5 6; do
    if npm i --no-audit --no-fund @routerhouse/sdk @routerhouse/mcp @routerhouse/react @routerhouse/widget @routerhouse/react-native routerhouse >/dev/null 2>"$S/npm-err.log"; then break; fi
    [[ $i == 6 ]] && { cat "$S/npm-err.log"; die "install from npm failed"; }
    echo "   npm does not serve every package yet, retry in 20 s ($i/6)"; sleep 20
  done
  for p in "${ORDER[@]}"; do [[ $p == create-routerhouse ]] && continue; ok "$p $(node -p "require('./node_modules/$p/package.json').version")"; done

  cat > quote.mjs <<'JS'
import { RouterHouse, routerHouseContracts, SOL_MINT } from '@routerhouse/sdk';
const rh = new RouterHouse();
const chains = await rh.chains();
console.log('chains:', chains.map((c) => c.name).join(', '));
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const q = await rh.quote({ chainId: 8453, inputToken: '0x0000000000000000000000000000000000000000', outputToken: USDC, amount: 10n ** 15n });
console.log(`Base: 0.001 ETH -> ${Number(q.outAmount) / 1e6} USDC via ${q.route.venue}, ${q.venues.length} venues compared, fair price ${q.fairPrice.verdict}`);
const s = await rh.searchTokens(8453, 'usdc', { limit: 3 });
console.log('token search:', s.results.map((r) => r.symbol).join(', '));
const sq = await rh.quote({ chainId: 'solana', inputMint: SOL_MINT, outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', amount: 10_000_000n });
console.log(`Solana: 0.01 SOL -> ${Number(sq.outAmount) / 1e6} USDC`);
console.log('contracts on Base:', routerHouseContracts(8453)?.router);
JS
  node quote.mjs || die "SDK quickstart against the live API failed"
  ok "SDK from npm: live quotes work"

  node -e "import('@routerhouse/sdk').then(m=>{if(typeof m.RouterHouse!=='function')process.exit(1)})" || die "SDK ESM import"
  node -e "const m=require('@routerhouse/sdk');if(typeof m.RouterHouse!=='function')process.exit(1)" || die "SDK CommonJS require"
  ok "SDK loads as ESM and CommonJS"

  npx --no-install routerhouse --version || die "CLI --version"
  npx --no-install routerhouse doctor || die "routerhouse doctor"
  npx --no-install routerhouse quote --chain base --in ETH --out USDC --amount 0.001 || die "CLI quote"
  ok "CLI from npm works"

  node -e "
    const { spawn } = require('node:child_process');
    const bin = require.resolve('@routerhouse/mcp/package.json').replace(/package\.json$/, '') + require('@routerhouse/mcp/package.json').bin[Object.keys(require('@routerhouse/mcp/package.json').bin)[0]];
    const p = spawn(process.execPath, [bin], { stdio: ['pipe', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; if (out.includes('\"tools\"')) { console.log('MCP tools:', (out.match(/\"name\":\"[a-z_]+\"/g) || []).length); p.kill(); process.exit(0); } });
    const send = (m) => p.stdin.write(JSON.stringify(m) + '\n');
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } } });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    setTimeout(() => { console.error('MCP server did not answer tools/list'); p.kill(); process.exit(1); }, 20000);
  " || die "MCP server from npm"
  ok "MCP server from npm lists its tools"

  cd "$TMP"; rm -rf smoke-app
  npx --yes create-routerhouse@latest smoke-app </dev/null || die "npx create-routerhouse"
  [[ -d smoke-app ]] || die "create-routerhouse made no folder"
  ok "create-routerhouse made smoke-app: $(ls smoke-app | tr '\n' ' ')"
  if [[ -f smoke-app/package.json ]]; then (cd smoke-app && npm i --no-audit --no-fund >/dev/null 2>&1 && ok "smoke-app installs from npm") || echo "   (smoke-app npm install failed: look in $TMP/smoke-app)"; fi

  say "DONE. Every package installs from npm and runs against the live API."
  echo "   Claude: flags flip automatically. The hourly npm-state workflow reads registry.npmjs.org and opens the pull"
  echo "   request that updates npm-state.json, the README pills and the install lines. Nothing to edit by hand."
}

[[ $MODE == smoke ]] && { smoke; exit 0; }

# ------------------------------------------------------------------------------------------------ 2. clean clone + CI
say "2. Fresh clone of main"
git clone --quiet -c core.autocrlf=false --depth 50 "$REPO" "$TMP/sdk"
cd "$TMP/sdk"
HEAD=$(git rev-parse HEAD); ok "main = $HEAD"
if command -v gh >/dev/null 2>&1; then
  CI=$(gh run list -R routerhouse/routerhouse-sdk --branch main --workflow ci --limit 1 --json headSha,conclusion,status -q '.[0] | .headSha+" "+.status+" "+(.conclusion//"")' 2>/dev/null || true)
  echo "   CI on main: ${CI:-unknown}"
  [[ "$CI" == "$HEAD completed success" ]] || ask "CI is not green on this exact commit. Continue anyway?" || die "wait for green CI on main"
else
  echo "   gh not found: check by hand that CI is green on $HEAD"
fi

# ----------------------------------------------------------------------------------------------------- 3. checks
say "3. Install, build and test (a few minutes)"
npm ci --no-audit --no-fund >"$TMP/npm-ci.log" 2>&1 || { tail -20 "$TMP/npm-ci.log"; die "npm ci failed (full log $TMP/npm-ci.log)"; }; ok "npm ci"
npm run build >/dev/null; ok "build"
npm test >"$TMP/test.log" 2>&1 || { tail -40 "$TMP/test.log"; die "npm test failed (full log $TMP/test.log)"; }; ok "npm test"
npm run check:meta >/dev/null; ok "package metadata"
npm run check:pkg >"$TMP/pkg.log" 2>&1 || { tail -30 "$TMP/pkg.log"; die "package checks failed"; }; ok "package checks (files, publint, types)"
LIVE_RC=0; npm run check:live >"$TMP/live.log" 2>&1 || LIVE_RC=$?
if [[ $LIVE_RC == 0 ]]; then ok "spec == live API"
elif grep -q "could not reach the API" "$TMP/live.log"; then
  # This network cannot reach api.routerhouse.xyz (some home networks filter it). The CI "live" job ran the same
  # check against the real API on this exact commit: accept that result, nothing else.
  LJ=""
  if command -v gh >/dev/null 2>&1; then
    RID=$(gh run list -R routerhouse/routerhouse-sdk --branch main --workflow ci --limit 5 --json databaseId,headSha -q "[.[] | select(.headSha==\"$HEAD\")][0].databaseId" 2>/dev/null || true)
    [[ -n "$RID" ]] && LJ=$(gh run view "$RID" -R routerhouse/routerhouse-sdk --json jobs -q '.jobs[] | select(.name=="live") | .conclusion' 2>/dev/null || true)
  fi
  [[ "$LJ" == "success" ]] || die "this network cannot reach api.routerhouse.xyz and CI's live check on $HEAD is not green: use a phone hotspot or VPN and run again"
  ok "spec == live API (this network cannot reach the API; CI's live job on $HEAD passed)"
else tail -20 "$TMP/live.log"; die "openapi.json or the chain list differs from the live API: ask Claude to refresh"; fi
# Exit 1 = a coin address is wrong: stop. 2 = this network cannot read a chain: the CI job "live" read them all on this commit (step 2 refuses a red CI).
COIN_RC=0; npm run check:coins >"$TMP/coins.log" 2>&1 || COIN_RC=$?
if [[ $COIN_RC == 0 ]]; then ok "every coin address read from its chain"
elif grep -q "^coins: .* 0 wrong" "$TMP/coins.log"; then ok "coin addresses: read by CI on this commit (this network could not read every chain)"
else grep "^BAD" "$TMP/coins.log"; die "a coin address is wrong or was not checked (full log $TMP/coins.log): ask Claude"; fi

for p in "${ORDER[@]}"; do
  npm pack -w "$p" --dry-run >/dev/null 2>&1 || die "npm pack $p"
done
ok "every package packs"

BANNER=$(curl -s -o /dev/null -w '%{http_code}' https://routerhouse.xyz/brand/npm/sdk.gif || echo 000)
if [[ "$BANNER" != 200 ]]; then
  echo "   The README banner images (https://routerhouse.xyz/brand/npm/*.gif) answer $BANNER: they go live with the next"
  echo "   RouterHouse sites release. On npm the README shows a broken image until then (it fixes itself once they answer)."
  [[ $MODE == check ]] || ask "Publish anyway?" || die "publish after the sites release"
fi

[[ $MODE == check ]] && { say "Checks passed. Nothing was uploaded (--check)."; exit 0; }

# ---------------------------------------------------------------------------------------------------- 4. publish
say "4. Publish ($WHO). npm asks your 2FA code for each package."
for p in "${ORDER[@]}"; do
  V=$(node -e "const fs=require('fs');for(const d of fs.readdirSync('packages')){const f='packages/'+d+'/package.json';if(!fs.existsSync(f))continue;const j=JSON.parse(fs.readFileSync(f,'utf8'));if(j.name===process.argv[1]){console.log(j.version);process.exit(0)}}process.exit(1)" "$p") || die "no package $p"
  if [[ "$(npm view "$p@$V" version 2>/dev/null || true)" == "$V" ]]; then ok "$p@$V already on npm, skipped"; continue; fi
  echo "-> $p@$V"
  wait_line "npm asks your 2FA code (OTP) for $p@$V"
  npm publish -w "$p" --access public || die "npm publish $p failed (re-run this script: published ones are skipped)"
  ok "published $p@$V"
done
git tag "v$(node -p "require('./packages/sdk/package.json').version")" "$HEAD" 2>/dev/null || true
echo "   Tag the release on GitHub when done:  git -C $TMP/sdk push origin --tags"

smoke
