# Binance Wallet dApp listing: RouterHouse (NOT ready: needs a build step first)

| | |
|---|---|
| What we gain | RouterHouse in the Binance Wallet dApp browser |
| Intake | Self-listing: https://developers.binance.com/en/docs/products/web3-dapp/self-listing ; apply at https://developers.binance.com/en/dapps/application-management/apply (Binance developer account) |
| They need | "Binance will only list the dApps that complete Binance Web3 wallet integration", their logo shown among the wallet choices, and a self-test checklist. Review within 7 business days, then a quality test within 5 |
| Cost / minimum | None stated |
| Do we qualify today | **No.** The app finds wallets through EIP-6963; it has not been tested inside Binance Wallet and shows no Binance Wallet entry |
| Not read | Their listing manual https://developers.binance.com/docs/web3-dapp-plt/listing-manual |
| Read | 2026-12-12 |

## What has to happen first (goes on the "next" list)

1. Test app.routerhouse.xyz in the Binance Wallet in-app browser and extension on BNB Chain and Base (connect, quote, swap, sell).
2. If their wallet announces itself over EIP-6963, no code is needed; if not, add their connector. Read their listing manual first.
3. Then the owner opens a Binance developer account and applies.
