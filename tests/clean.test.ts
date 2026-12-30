import { expect, test } from 'vitest';
import { clean } from '../src/clean.ts';
import type { Json } from '../src/read.ts';
import { fixture, line, markdownOf, opened, step } from './helpers.ts';

const cleaned = (w: Json | string) => {
  const c = clean(opened(typeof w === 'string' ? w : JSON.stringify(w)));
  return { ...c, file: JSON.parse(c.json) as Json & { nodes: (Json & { parameters: Json })[] } };
};
const key = ['sk', 'live', 'q7Zk2Vn9Xc4Bm8Lp3Tj6'].join('_');

test('the steps and the lines stay the same', () => {
  const before = JSON.parse(fixture('bakery-orders')) as Json;
  const { file, removed } = cleaned(fixture('bakery-orders'));
  expect(file.nodes).toEqual(before.nodes);
  expect(file.connections).toEqual(before.connections);
  expect(file.settings).toEqual(before.settings);
  expect(removed).toEqual([]);
  expect(markdownOf(file)).toBe(markdownOf(before));
});
test('sample data, memory and the id of the server go', () => {
  const { file, removed } = cleaned({ ...line([step('Go', 'manualTrigger')]), pinData: { Go: [{ json: { email: 'a@b.example' } }] }, staticData: { last: 5 }, meta: { instanceId: 'abc' }, id: 'x', versionId: 'y', tags: [{ name: 'Client' }], shared: [{ project: { name: 'Sara <sara@b.example>' } }], active: true });
  expect(Object.keys(file).sort()).toEqual(['active', 'connections', 'name', 'nodes', 'settings']);
  expect(file.active).toBe(false);
  expect(removed).toHaveLength(3);
});
test('keys go, expressions stay, and the original is not touched', () => {
  const w = line([step('Go', 'manualTrigger'), step('Call', 'httpRequest', { notes: `old: ${key}`, parameters: { url: 'https://admin:hunter2@shop.example/x?token=1', headerParameters: { parameters: [{ name: 'Authorization', value: 'plain-old-text' }, { name: 'X-Api-Key', value: '={{ $env.SHOP_KEY }}' }, { name: 'Accept', value: 'application/json' }] }, jsonBody: `{"k":"${key}"}` } })]);
  const raw = opened(JSON.stringify(w));
  const copy = structuredClone(raw);
  const { json } = clean(raw);
  expect(raw).toEqual(copy);
  expect(json).not.toContain(key);
  expect(json).not.toContain('hunter2');
  expect(json).not.toContain('plain-old-text');
  expect(json).toContain('$env.SHOP_KEY');
  expect(json).toContain('application/json');
  const { review, removed } = clean(raw);
  expect(review.map((x) => x.place)).toEqual(['a web address', 'the headers', 'the body text', 'the note on the step']);
  expect(removed[0]).toContain('in "Call"');
});
test('places to read by eye', () => {
  const { review } = cleaned(line([step('Go', 'manualTrigger'), step('Run', 'code', { parameters: { jsCode: 'x' } }), step('Mail', 'gmail', { parameters: { sendTo: 'sara@b.example' }, credentials: { gmailOAuth2: { id: '1', name: 'sara@b.example' } } }), step('Text', 'twilio', { parameters: { to: '+1 555 010 0199' } }), step('Note', 'stickyNote', { parameters: { content: 'Call Sara' } })], { description: 'For Sara' }));
  expect(review).toEqual([
    { place: 'the code', steps: ['Run'] },
    { place: 'an email address', steps: ['Mail'] },
    { place: 'a phone number', steps: ['Text'] },
    { place: 'the account name', steps: ['Mail'] },
    { place: 'notes on the canvas', steps: [] },
    { place: 'the description', steps: [] },
  ]);
});
