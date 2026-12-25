# Quickstart: CLI

Package `routerhouse` installs two commands: `routerhouse` and the short name `rh` (the same program).

```sh
npx routerhouse                    # the RouterHouse mark and every command
npx routerhouse doctor             # Node, the API, your key and your settings
npx routerhouse chains
npx routerhouse venues --chain elysium
npx routerhouse quote --chain base --in ETH --out USDC --amount 0.01
npx routerhouse quote --chain bnb --in BNB --out USDT --amount 0.05 --slippage 50 --json
npx routerhouse order --chain base --in USDC --out ETH --amount 5 --taker 0xYourWallet --dry-run
npx routerhouse status --chain base --tx 0x<hash>
```

Installed globally (`npm i -g routerhouse`), `rh quote ...` works the same.

Settings and key:

```sh
routerhouse init --chain elysium   # default chain for later commands (settings file, owner-only)
routerhouse keys set < key.txt     # your Railhaus key, read from stdin; never printed
routerhouse keys status            # set or not, and from where
routerhouse keys check             # the API's answer: tier and limits
routerhouse keys remove
```

Key order: `--api-key`, `ROUTERHOUSE_API_KEY`, `RAILHAUS_KEY`, then the settings file
(`~/.config/routerhouse/config.json`, `%APPDATA%\routerhouse\config.json` on Windows, or `ROUTERHOUSE_CONFIG`).
Without a key a small per-IP limit applies.

The CLI only reads and never holds a private key. `order` needs `--dry-run` and prints the unsigned transaction (and
any approval transactions first) for your wallet to sign. To sign from a terminal use `gullycore router swap` from
`@gullylabs/core-cli`. `routerhouse venue check` opens with the venue registry (until then it says so, exit 75).

Colour only in a terminal; `--json`, `--no-color`, `NO_COLOR` or a pipe give plain output. Human output ends with a
one-line `next:` hint. Exit codes: 0 ok, 1 error, 2 usage, 75 try again later (or not open yet).
