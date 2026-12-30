import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { clean } from '../src/clean.ts';
import { pack } from '../src/pack.ts';
import { pick } from '../src/pick.ts';
import type { Json } from '../src/read.ts';
import { host, safe } from '../src/safe.ts';
import { line, markdownOf, opened, packOf, step } from './helpers.ts';

// Put together here, so no scanner takes this file for a leak.
const r = 'q7Zk2Vn9Xc4Bm8Lp3Tj6Wd1R';
const FAKE: Record<string, string> = {
  openai: `sk-proj-${r}${r}`,
  stripe: ['sk', 'live', r].join('_'),
  google: `AI${'za'}Sy${r}${r.slice(0, 9)}`,
  slack: ['xoxb', '123456789012', r].join('-'),
  'slack address': `https://hooks.slack.com/${'services'}/T0AB12CD3/B0AB12CD3/${r}`,
  github: `gh${'p_'}${r}${r.slice(0, 12)}`,
  aws: `AK${'IA'}Q7ZK2VN9XC4BM8LP`,
  jwt: `ey${'J'}hbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.${r}${r}`,
  telegram: `123456789:AA${r}${r.slice(0, 11)}`,
  sendgrid: `SG.${r}.${r}${r}`,
  bearer: `Bearer ${r}${r}`,
  airtable: `pat${r.slice(0, 14)}.${'0123456789abcdef'.repeat(4)}`,
  'private key': `-----BEGIN ${'PRIVATE'} KEY-----\nMIIEvQ${r}\n-----END ${'PRIVATE'} KEY-----`,
  'sign-in in an address': `https://admin:${r}@shop.example/x`,
};
/** The parts of a key that would give it away. */
const pieces = (key: string) => [...new Set((key.match(/[A-Za-z0-9]{12,}/g) ?? []).filter((p) => /\d/.test(p)))];
const leaks = (text: string, key: string) => pieces(key).filter((p) => text.includes(p) || text.includes(p.slice(0, 12)));

/** The same key in every place a workflow file can hold text. */
function everywhere(key: string): Json {
  const deep = { url: key, method: key, authentication: key, nodeCredentialType: key, resource: key, operation: key, mode: key, path: key, jsonBody: `{"key":"${key}"}`, jsCode: `const k = '${key}';`, text: `=Use {{ '${key}' }} and {{ $env.${key.replace(/\W/g, '')} }} {{ $now }}`, headerParameters: { parameters: [{ name: 'X-Thing', value: key }, { name: key, value: 'x' }] }, options: { list: [key, { [key]: key }] } };
  const types = ['httpRequest', 'slack', 'gmail', 'webhook', 'set', 'code', '@agent', 'n8n-nodes-thing.thing', `n8n-nodes-thing.${key}`, 'switch'];
  const nodes = types.flatMap((type, i) => [
    step(`Step ${i}`, type, { parameters: deep, notes: key, webhookId: key, id: key, onError: key, credentials: { httpHeaderAuth: { id: key, name: key }, [key]: { id: key, name: key } } }),
    step(`${key} ${i}`, type, { parameters: deep, typeVersion: key as unknown as number }),
  ]);
  return { ...line([step('Go', 'scheduleTrigger'), ...nodes]), name: `Orders ${key}`, description: key, settings: { timezone: key, errorWorkflow: key, callerIds: key, [key]: key }, tags: [{ name: key }], pinData: { 'Step 0': [{ json: { a: key } }] }, staticData: { [key]: key }, meta: { instanceId: key } };
}

test.each(Object.entries(FAKE))('%s: in every field, and never in the pack', (_, key) => {
  expect(pieces(key).length).toBeGreaterThan(0);
  const w = everywhere(key);
  expect(leaks(JSON.stringify(w), key).length).toBeGreaterThan(0);
  expect(leaks(JSON.stringify(packOf(w)), key)).toEqual([]);
  expect(leaks(markdownOf(w), key)).toEqual([]);
  // The review list names places and steps, never the text itself.
  const { removed, review } = clean(opened(JSON.stringify(w)));
  expect(leaks(JSON.stringify([removed, review]), key)).toEqual([]);
});

test('a value from a step never reaches the pack, whatever it is', () => {
  // A word no rule could know, so only the gate itself can keep it out.
  const word = 'plumcakeoverlord';
  const w = line([step('Go', 'webhook', { parameters: { path: word } }), step('A', 'httpRequest', { typeVersion: 4.3, notes: word, parameters: { url: `https://api.example/${word}?a=${word}`, body: word, headerParameters: { parameters: [{ name: word, value: word }] } } }), step('B', 'code', { parameters: { jsCode: word } }), step('C', 'gmail', { typeVersion: 2.2, parameters: { sendTo: word, subject: word, operation: word } }), step('D', '@agent', { parameters: { text: word, options: { systemMessage: word } } })], { description: word, settings: { timezone: word, errorWorkflow: word, x: word }, tags: [{ name: word }], pinData: { A: [{ json: { word } }] } });
  expect(JSON.stringify(packOf(w))).not.toContain(word);
});

test('hosts only: no path, no sign-in, no question mark', () => {
  expect(host('https://user:pw@api.example:8443/v1/x?key=1#y')).toBe('api.example');
  expect(host(`https://${r.toLowerCase()}.proxy.example/x`)).toBe('[hidden].proxy.example');
  expect(host('not a web address')).toBeUndefined();
});
test('ordinary names are left alone', () => {
  for (const name of ['invoice-2026-12-30-final', 'Order_confirmation_customer_v2', 'GPT-4.1 mini', 'If amount > 1000', 'Sara & Omar', 'Wochenbericht Bäckerei']) expect(safe(name)).toEqual({ text: name });
});

const word = fc.string({ unit: 'binary', maxLength: 30 });
const anyStep = fc.record({ name: word, type: fc.constantFrom('n8n-nodes-base.if', 'n8n-nodes-base.gmail', 'n8n-nodes-base.webhook', 'n8n-nodes-base.splitInBatches', '@n8n/n8n-nodes-langchain.agent', '@n8n/n8n-nodes-langchain.lmOllama', 'x.y'), typeVersion: fc.anything(), parameters: fc.anything(), credentials: fc.anything(), disabled: fc.anything(), onError: fc.constantFrom('continueErrorOutput', 'continueRegularOutput', undefined) }, { requiredKeys: ['name', 'type'] });
const anyFile = fc.array(anyStep, { minLength: 1, maxLength: 12 }).chain((nodes) =>
  fc.record({ name: fc.anything(), nodes: fc.constant(nodes), settings: fc.anything(), connections: fc.dictionary(fc.constantFrom(...nodes.map((n) => n.name)), fc.record({ main: fc.array(fc.array(fc.record({ node: fc.constantFrom(...nodes.map((n) => n.name)) }), { maxLength: 3 }), { maxLength: 3 }) })) }),
);
test('any file: no crash, every step once, the same pack twice', async () => {
  await fc.assert(
    fc.property(anyFile, (file) => {
      const text = JSON.stringify(file);
      const w = opened(text);
      const picked = pick(w);
      const made = pack(picked);
      expect(pack(pick(opened(text)))).toEqual(made);
      const attached = new Set(picked.links.filter((l) => l.kind !== 'main').map((l) => l.from)).size;
      expect(made.counts.steps + attached).toBe(w.nodes.length);
      expect(made.steps.map((s) => s.text).join()).not.toMatch(/undefined|NaN|\[object|step 0|\{\}/);
      markdownOf(text);
      const { json } = clean(w);
      expect((JSON.parse(json) as { nodes: unknown[] }).nodes).toHaveLength(w.nodes.length);
    }),
    { numRuns: 1500 },
  );
});
