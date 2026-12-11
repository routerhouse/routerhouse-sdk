/**
 * Run an order with an ethers v6 Signer.
 * @packageDocumentation
 * @module @routerhouse/sdk/ethers
 */
// @routerhouse/sdk/ethers: run a RouterHouse order with an ethers v6 Signer (BrowserProvider.getSigner(), a Wallet on
// your own server...). No import of ethers: the signer is used through the few members below. The signer signs every
// step; RouterHouse never holds a key.
import { routerHouseError } from './errors.js';
import { eip1193Sender, executeOrder } from './client.js';
import type { RouterHouse, TransactionSender, ExecuteOptions } from './client.js';
import type { Address, Hex, Order, OrderParams } from './types.js';

/** The parts of an ethers v6 Signer this module uses. */
export interface EthersSignerLike {
  getAddress(): Promise<string>;
  sendTransaction(tx: { to: string; data: string; value: bigint; chainId: bigint }): Promise<{ hash: string }>;
  provider?: {
    getNetwork(): Promise<{ chainId: bigint }>;
    /** BrowserProvider / JsonRpcProvider: a raw JSON-RPC call (used to switch chain and send call batches). */
    send?(method: string, params: unknown[]): Promise<unknown>;
  } | null;
}

/**
 * A TransactionSender backed by an ethers v6 Signer. With a BrowserProvider the wallet is asked to switch chain and may
 * take approvals as one batch (EIP-5792). Any other signer must already be connected to the order's chain.
 * Create the BrowserProvider with network "any" (`new BrowserProvider(window.ethereum, 'any')`) so ethers accepts the
 * switch.
 */
export function ethersSender(signer: EthersSignerLike): TransactionSender {
  const provider = signer.provider;
  if (!provider) throw routerHouseError('The ethers signer has no provider: connect it (signer.connect(provider))', 'BAD_REQUEST', 0);
  const send = provider.send?.bind(provider);
  const rpc = send ? eip1193Sender({ request: ({ method, params }) => send(method, (params as unknown[]) ?? []) }) : null;
  return {
    async sendTransaction(tx) {
      const from = (await signer.getAddress()).toLowerCase();
      if (from !== tx.account.toLowerCase()) throw routerHouseError('The ethers signer is not the order taker', 'UNSAFE_ORDER', 0, { signer: from, taker: tx.account });
      let current = Number((await provider.getNetwork()).chainId);
      if (current !== tx.chainId) {
        if (!send) throw routerHouseError(`The signer is on chain ${current}, the order is for chain ${tx.chainId}. Connect it to chain ${tx.chainId}.`, 'UNSAFE_ORDER', 0, { walletChainId: current, orderChainId: tx.chainId });
        await send('wallet_switchEthereumChain', [{ chainId: '0x' + tx.chainId.toString(16) }]);
        current = Number((await provider.getNetwork()).chainId);
        if (current !== tx.chainId) throw routerHouseError(`The wallet did not switch to chain ${tx.chainId}`, 'UNSAFE_ORDER', 0);
      }
      const r = await signer.sendTransaction({ to: tx.to, data: tx.data, value: tx.value, chainId: BigInt(tx.chainId) });
      return r.hash as Hex;
    },
    sendCalls: rpc ? (calls, ctx) => rpc.sendCalls!(calls, ctx) : undefined,
  };
}

/** executeOrder() with an ethers v6 Signer: `taker` defaults to the signer's address. */
export async function executeOrderWithEthers(client: RouterHouse, signer: EthersSignerLike, params: Omit<OrderParams, 'taker'> & { taker?: Address }, opts: ExecuteOptions = {}): Promise<{ order: Order; hash: Hex }> {
  const taker = (params.taker ?? (await signer.getAddress())) as Address;
  return executeOrder(client, ethersSender(signer), { ...params, taker } as OrderParams, opts);
}
