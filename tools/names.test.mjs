// The wallet is Oriden Wallet since 2026-12-18. What npm shows and what an editor shows on hover must not use the old name.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const FILES = ['packages/sdk/README.md', 'packages/widget/README.md', 'packages/react-native/README.md', 'packages/mcp/README.md',
  'packages/react/README.md', 'packages/cli/README.md', 'packages/create-routerhouse/README.md', 'packages/sdk/src/client.ts', 'docs/gully-wallet.md', 'docs/quickstart/widget.md'];

test('READMEs and SDK type comments say Oriden Wallet', () => {
  for (const f of FILES) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /Gully (Wallet|ID)\b/, f);
});
