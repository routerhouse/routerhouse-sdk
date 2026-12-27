=== RouterHouse Swap ===
Contributors: gullylabs
Tags: swap, crypto, dex, web3, token
Requires at least: 6.1
Tested up to: 6.8
Requires PHP: 7.4
Stable tag: 0.2.1
License: MIT
License URI: https://opensource.org/licenses/MIT

A token swap box for your site. The visitor's own wallet signs every swap.

== Description ==

Add the "RouterHouse Swap" block, or the shortcode `[routerhouse_swap chain="8453" sell="ETH" buy="USDC"]`, to any page.

* Chains: Base (8453), BNB Chain (56), Robinhood Chain (4663), Kinetiq Elysium (99901).
* Every quote shows the routes that were compared and the least the visitor receives.
* The plugin holds no keys and never signs. The visitor confirms each swap in their own wallet.
* No account is needed to start.

Shortcode attributes: `chain`, `sell`, `buy`, `amount`, `theme` (auto, dark, light), `accent` (#rrggbb), `lock` (buy: visitors cannot change the coin bought; pair: nor the coin they pay with), `facts` (on, off: the coin card with price, market cap, liquidity and a 24 hour chart; on with a lock), `share` (off hides the Share button).

A Buy button for your coin: `[routerhouse_buy chain="8453" buy="0xYourToken"]` (attributes `chain`, `buy`, `theme`, `accent`, `label`). It opens the swap box with the pair fixed.

== External services ==

The swap box asks the RouterHouse API (https://api.routerhouse.xyz) for quotes and for the transaction the visitor signs. It sends the chain, the two tokens, the amount and, when the visitor connects a wallet, their public wallet address. Terms and privacy: https://routerhouse.xyz.

By default the script is served from this plugin. Under Settings > Reading you can load the same file from https://routerhouse.xyz instead; the browser checks it against a fixed hash.

Trading crypto assets carries risk. Token prices can fall to zero.

== Changelog ==

= 0.2.1 =
* Safety fix: a chain or token the box does not know is no longer replaced by Base, ETH or USDC; the box says it is not available. Widget 0.4.6.

= 0.2.0 =
* lock, facts and share attributes; the [routerhouse_buy] shortcode; widget 0.2.0.

= 0.1.0 =
* First version: block, shortcode, bundled widget.
