# Swapping with the Oriden Wallet

Most sites are not reviewed by Oriden. On those sites the Oriden Wallet signs only a RouterHouse swap that it can read
exactly, plus the approval that swap needs. It asks for the user's passkey every time. The site's origin is shown in the
approval window, with "this site is not reviewed by Oriden".

The swap networks are switched on per chain. Base is open now. A network that is not open answers 4902 (unsupported chain).

For the wallet to sign, send the order the way RouterHouse builds it:

1. **taker = recipient = the wallet account.** Use the address from `eth_accounts`. A swap that pays any other address is refused.
2. **Approvals come before the swap.** Send them as separate transactions (as `/v1/order` returns them) or in the same
   `wallet_sendCalls` batch, before the swap call. The approval must be for the exact input amount, to the chain's fill
   router or to Permit2. Unlimited approvals are refused.
3. **A Permit2 allowance may last at most 1 day.** This affects Gully Core pool routes with an ERC-20 input. An
   approval with a longer expiry is refused. `executeOrder` in `@routerhouse/sdk` shortens a longer Permit2 expiry
   to under 1 hour before the wallet sees it (an approval ends with the swap), and checks rules 1, 2 and 5 before anything is signed.
4. **Change nothing in the transaction.** No extra calls after the swap, no other contract, no integrator fee.
5. **Keep the price close.** The wallet checks a fresh RouterHouse quote and refuses a minimum more than 5 % under
   that quote's output. Use `slippageBps: "auto"` or a small value.

Anything else from such a site is refused with a plain message (`rpcCode` 4100), and nothing is signed. That includes
plain transfers, other contracts, message signing and one-tap keys.
