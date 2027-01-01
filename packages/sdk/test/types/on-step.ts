// Compiled by features.test.mjs, never run: callbacks that were fine with @routerhouse/sdk 0.4.5 (onStep returned void).
import { executeSolanaOrder, type StandardSolanaWallet } from '../../src/solana';
import { RouterHouse } from '../../src/index';

declare const wallet: StandardSolanaWallet;
const steps: string[] = [];
const params = { inputMint: 'A', outputMint: 'B', amount: '1' };
void executeSolanaOrder(new RouterHouse(), wallet, params, { onStep: (s) => steps.push(s.kind) });
void executeSolanaOrder(new RouterHouse(), wallet, params, { onStep: (s) => { steps.push(s.kind); } });
void executeSolanaOrder(new RouterHouse(), wallet, params, { onStep: async (s) => steps.push(s.kind) });
