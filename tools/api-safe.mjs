// The API's answers are text from outside. Before a generator turns them into code, docs or file names:
//   checkSpec(spec)            every name that becomes an identifier, a path or a file name is a plain one, or nothing is written
//   pyDoc / line / md          free text (summaries, descriptions) cannot end the docstring, comment or line it is put in
//   writeInside(base, p, text) never writes outside the folder it is meant for
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';

const METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);
const TYPES = new Set(['string', 'integer', 'number', 'boolean', 'array', 'object', 'null']);
const NAME = /^[A-Za-z][A-Za-z0-9]{0,63}$/;
const FIELD = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const PATH = /^(\/([A-Za-z0-9][A-Za-z0-9_-]*|\{[A-Za-z][A-Za-z0-9_]*\}))+$/;
const need = (re, v, what) => { if (typeof v !== 'string' || !re.test(v)) throw new Error(`the API names ${what} ${JSON.stringify(v)?.slice(0, 120)}: not a plain name, nothing was generated`); return v; };

export function checkSpec(spec) {
  const schemas = spec.components?.schemas ?? {};
  const schema = (s, at) => {
    if (!s || typeof s !== 'object') return;
    if (s.$ref !== undefined) { const n = need(/^#\/components\/schemas\/[A-Za-z][A-Za-z0-9]{0,63}$/, s.$ref, `a schema in ${at}`).split('/').pop(); if (!Object.hasOwn(schemas, n)) throw new Error(`${at} points to the schema ${n}, which the API does not have`); }
    for (const t of [s.type ?? []].flat()) if (!TYPES.has(t)) throw new Error(`${at} has the unknown type ${JSON.stringify(t)?.slice(0, 120)}`);
    for (const [k, v] of Object.entries(s.properties ?? {})) { need(FIELD, k, `a field of ${at}`); schema(v, `${at}.${k}`); }
    for (const k of ['oneOf', 'anyOf', 'allOf']) for (const x of s[k] ?? []) schema(x, at);
    schema(s.items, at); schema(s.additionalProperties, at);
  };
  need(/^https:\/\/api\.routerhouse\.xyz$/, spec.servers?.[0]?.url, 'its own address');
  need(/^[0-9A-Za-z][0-9A-Za-z.+-]{0,39}$/, spec.info?.version, 'its version');
  const ids = new Set();
  for (const [path, item] of Object.entries(spec.paths)) {
    need(PATH, path, 'a path');
    for (const [method, op] of Object.entries(item)) {
      if (!METHODS.has(method)) throw new Error(`${path} has the unknown method ${JSON.stringify(method).slice(0, 120)}`);
      const id = need(NAME, op?.operationId, `the operation ${method} ${path}`);
      if (ids.has(id.toLowerCase())) throw new Error(`two operations are named ${id}`);
      ids.add(id.toLowerCase());
      for (const t of op.tags ?? []) need(/^[A-Za-z0-9][A-Za-z0-9 _-]{0,63}$/, t, `a group of ${id}`);
      for (const p of op.parameters ?? []) { need(p?.in === 'header' ? /^[A-Za-z][A-Za-z0-9-]{0,63}$/ : FIELD, p?.name, `a parameter of ${id}`); need(/^(path|query|header)$/, p.in, `the place of ${id}.${p.name}`); schema(p.schema, `${id}.${p.name}`); }
      for (const body of [op.requestBody, ...Object.values(op.responses ?? {})]) for (const c of Object.values(body?.content ?? {})) schema(c.schema, id);
    }
  }
  for (const [name, s] of Object.entries(schemas)) { need(NAME, name, 'a schema'); schema(s, name); }
  return spec;
}

// control characters, and the invisible marks that make code read differently from what runs
const HIDDEN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
const text = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(HIDDEN, ' ');
/** One line, for // comments, tables and key: value files. */
export const line = (s) => text(s).replace(/\s*\n\s*/g, ' ');
/** Inside a Python """docstring""". */
export const pyDoc = (s) => text(s).replace(/\\/g, '\\\\').replace(/"(?="|$)/g, '\\"');
/** One line of Markdown: no heading, no fence, no HTML (code spans stay as they are). */
export const md = (s) => line(s).split(/((?<![\\`])`[^`]+`(?!`))/).map((x, i) => (i % 2 ? x : x.replace(/<(?=[A-Za-z/!?])/g, '&lt;'))).join('');
/** A value of a Bruno file: one line, no variable and no multi-line mark of its own. */
export const bru = (s) => line(s).replace(/'''/g, "'").replace(/\{\{/g, '{ {');

export function writeInside(base, path, data) {
  const to = resolve(base, path); const rel = relative(resolve(base), to);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error(`refused to write outside ${base}: ${path}`);
  mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, data);
}
