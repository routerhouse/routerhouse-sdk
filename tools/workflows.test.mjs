// The GitHub workflows: other people's actions are pinned to a commit, and what can write runs no installed code.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const dir = new URL('../.github/workflows/', import.meta.url);
const files = Object.fromEntries(readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).map((f) => [f, readFileSync(new URL(f, dir), 'utf8').replace(/\r\n/g, '\n')]));

test('every action is pinned by commit, with its version beside it', () => {
  for (const [f, s] of Object.entries(files)) for (const l of s.split('\n').filter((x) => /^\s*(- )?uses:/.test(x))) assert.match(l, /uses: [\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d/, `${f}: ${l.trim()}`);
});

test('no checkout leaves the workflow token in the git config', () => {
  for (const [f, s] of Object.entries(files)) for (const step of s.split(/\n(?=\s*- )/).filter((x) => /uses: actions\/checkout@/.test(x))) {
    if (/secrets\.EXAMPLES_REPO_TOKEN/.test(step)) continue; // the checkout of the examples repo, which that job pushes to
    assert.match(step, /persist-credentials: false/, `${f}: ${step.trim().slice(0, 120)}`);
  }
});

test('the API sync: the job that runs npm can only read, the job that can write runs one script', () => {
  const [head, generate, propose] = files['api-sync.yml'].replace(/^\s*#.*$/gm, '').split(/\n {2}(?=generate:|propose:)/);
  assert.match(head, /\npermissions: \{\}\n/);
  assert.match(generate, /permissions: \{ contents: read \}/); assert.doesNotMatch(generate, /GH_TOKEN|github\.token|secrets\.|: write/);
  assert.match(propose, /: write/); assert.doesNotMatch(propose, /npm |npx|node |setup-node/);
  assert.deepEqual(propose.match(/^\s*(- )?run: .*$/gm).map((l) => l.trim()), ['run: bash tools/api-sync.sh']);
  const sh = readFileSync(new URL('api-sync.sh', import.meta.url), 'utf8').replace(/^\s*#.*$/gm, '');
  assert.doesNotMatch(sh, /^\s*(node|npm|npx|python3?)\b|git (checkout|stash|apply (?!--cached))|gh pr create|gh workflow/m);
});
