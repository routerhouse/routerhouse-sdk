// server.json is what the official MCP Registry publishes for this package. It must fit the registry's own schema (a
// copy of https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json is kept in fixtures), agree with
// package.json and name the hosted server. And the published entry point must start on stdio and list its tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { TOOLS } from '../dist/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(readFileSync(join(HERE, '..', p), 'utf8'));
const pkg = read('package.json');
const server = read('server.json');
const schema = read('test/fixtures/server.schema.2025-12-11.json');

function validate(node, value, path, errs) {
  if (node.$ref) node = schema.definitions[node.$ref.split('/').pop()];
  if (node.allOf) for (const n of node.allOf) validate(n, value, path, errs);
  if (node.anyOf && !node.anyOf.some((n) => { const e = []; validate(n, value, path, e); return e.length === 0; })) errs.push(`${path}: fits none of anyOf`);
  if (node.oneOf && node.oneOf.filter((n) => { const e = []; validate(n, value, path, e); return e.length === 0; }).length !== 1) errs.push(`${path}: does not fit exactly one of oneOf`);
  if (node.enum && !node.enum.includes(value)) errs.push(`${path}: ${JSON.stringify(value)} not in ${JSON.stringify(node.enum)}`);
  if (node.type === 'string') {
    if (typeof value !== 'string') return void errs.push(`${path}: not a string`);
    if (node.minLength && value.length < node.minLength) errs.push(`${path}: shorter than ${node.minLength}`);
    if (node.maxLength && value.length > node.maxLength) errs.push(`${path}: longer than ${node.maxLength}`);
    if (node.pattern && !new RegExp(node.pattern).test(value)) errs.push(`${path}: does not match ${node.pattern}`);
    if (node.format === 'uri') { try { new URL(value); } catch { errs.push(`${path}: not a URI`); } }
  }
  if (node.type === 'boolean' && typeof value !== 'boolean') errs.push(`${path}: not a boolean`);
  if (node.type === 'array') {
    if (!Array.isArray(value)) return void errs.push(`${path}: not an array`);
    if (node.items) value.forEach((v, i) => validate(node.items, v, `${path}[${i}]`, errs));
  }
  if (node.type === 'object' || node.properties || node.required) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return void errs.push(`${path}: not an object`);
    for (const r of node.required ?? []) if (!(r in value)) errs.push(`${path}: missing ${r}`);
    for (const [k, v] of Object.entries(value)) {
      if (node.properties?.[k]) validate(node.properties[k], v, `${path}.${k}`, errs);
      else if (node.additionalProperties === false) errs.push(`${path}: unknown field ${k}`);
    }
  }
}

test('server.json fits the registry schema 2025-12-11', () => {
  assert.equal(server.$schema, 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json');
  const errs = [];
  validate(schema, server, 'server', errs);
  assert.deepEqual(errs, []);
  const bad = []; validate(schema, { ...server, name: 'no-slash', description: 'x'.repeat(101) }, 'server', bad);
  assert.equal(bad.length, 2, 'the validator catches a wrong file');
});

test('server.json and package.json agree', () => {
  assert.equal(server.name, pkg.mcpName, 'the registry checks that the npm package carries this exact mcpName');
  assert.match(server.name, /^xyz\.routerhouse\//, 'the name sits in the routerhouse.xyz namespace (DNS proof of the domain)');
  assert.equal(server.version, pkg.version);
  const npm = server.packages.find((p) => p.registryType === 'npm');
  assert.equal(npm.identifier, pkg.name);
  assert.equal(npm.version, pkg.version);
  assert.equal(npm.transport.type, 'stdio');
  assert.equal(server.remotes[0].type, 'streamable-http');
  assert.equal(server.remotes[0].url, 'https://mcp.routerhouse.xyz/mcp');
  assert.ok(server.description.length <= 100);
  assert.ok(pkg.files.includes('server.json'));
  assert.doesNotMatch(JSON.stringify(server), /Gully (RPC|ID|Pay|AI|Chain)|485590/i, 'no retired name');
});

test('stdio: the published entry point starts and lists its tools', async () => {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(HERE, '..', pkg.bin['routerhouse-mcp'])], env: { ...process.env, ROUTERHOUSE_BASE_URL: 'http://127.0.0.1:9' }, stderr: 'pipe' }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), TOOLS.map((t) => t.name).sort());
  for (const t of tools) { assert.ok(t.title, `${t.name} has a title`); assert.equal(t.annotations.readOnlyHint, true); assert.equal(t.annotations.destructiveHint, false); }
  await client.close();
});
