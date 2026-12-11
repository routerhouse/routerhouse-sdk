/**
 * Run an order with a viem WalletClient (or the one wagmi getWalletClient returns).
 * @packageDocumentation
 * @module @routerhouse/sdk/viem
 */
// @routerhouse/sdk/viem: run a RouterHouse order with a viem WalletClient (also what wagmi's getWalletClient returns).
// No import of viem: the wallet client is used through the few methods below, so this file adds nothing to your bundle
// beyond itself and works with any viem 2.x. The wallet signs every step; RouterHouse never holds a key.
import { routerHouseError } from './errors.js';
import { eip1193Sender, executeOrder } from './client.js';
import type { RouterHouse, TransactionSender, ExecuteOptions } from './client.js';
import type { Address, Hex, Order, OrderParams } from './types.js';

/** The parts of a viem WalletClient this module uses. */
export interface ViemWalletClientLike {
  account?: { address: Address; type?: string } | null;
  request(args: { method: string; params?: unknown }): Promise<unknown>;
  getChainId(): Promise<number>;
  switchChain?(args: { id: number }): Promise<void>;
  sendTransaction(args: { account: unknown; to: Address; data: Hex; value: bigint; chain: null }): Promise<Hex>;
}

/**
 * A TransactionSender backed by a viem WalletClient. A browser wallet (JSON-RPC account) is asked to switch to the
 * order's chain and may send approval calls as one batch (EIP-5792). A local account (a key you hold on your own
 * server) is never switched: its client must already be on the order's chain, else the call is refused.
 */
export function viemSender(wallet: ViemWalletClientLike): TransactionSender {
  const local = wallet.account?.type === 'local';
  const rpc = eip1193Sender({ request: (a) => wallet.request(a) });
  return {
    async sendTransaction(tx) {
      const current = await wallet.getChainId();
      if (current !== tx.chainId) {
        if (local || !wallet.switchChain) {
          throw routerHouseError(`The wallet client is on chain ${current}, the order is for chain ${tx.chainId}. Use a client for chain ${tx.chainId}.`, 'UNSAFE_ORDER', 0, { walletChainId: current, orderChainId: tx.chainId });
        }
        await wallet.switchChain({ id: tx.chainId });
        const after = await wallet.getChainId();
        if (after !== tx.chainId) throw routerHouseError(`The wallet did not switch to chain ${tx.chainId}`, 'UNSAFE_ORDER', 0);
      }
      const account = local ? wallet.account : (wallet.account?.address ?? tx.account);
      if (wallet.account && wallet.account.address.toLowerCase() !== tx.account.toLowerCase()) {
        throw routerHouseError('The wallet client account is not the order taker', 'UNSAFE_ORDER', 0, { wallet: wallet.account.address, taker: tx.account });
      }
      // chain: null = viem skips its own chain check; the check above already pinned the chain.
      return wallet.sendTransaction({ account, to: tx.to, data: tx.data, value: tx.value, chain: null });
    },
    sendCalls: local ? undefined : (calls, ctx) => rpc.sendCalls!(calls, ctx),
  };
}

/** executeOrder() with a viem WalletClient: `taker` defaults to the client's account. */
export function executeOrderWithViem(client: RouterHouse, wallet: ViemWalletClientLike, params: Omit<OrderParams, 'taker'> & { taker?: Address }, opts: ExecuteOptions = {}): Promise<{ order: Order; hash: Hex }> {
  const taker = params.taker ?? wallet.account?.address;
  if (!taker) throw routerHouseError('Pass taker, or a WalletClient with an account', 'BAD_REQUEST', 0);
  return executeOrder(client, viemSender(wallet), { ...params, taker } as OrderParams, opts);
}
