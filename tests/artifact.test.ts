import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { sunday, tally } from '../artifact/sunday.ts';
import { plainText } from '../artifact/text.ts';
import { fixture, line, packOf, step, workflow } from './helpers.ts';

const flour = packOf(readFileSync('artifact/flour.json', 'utf8'));
const lead = packOf(readFileSync('src/data/example.json', 'utf8'));
const right = (q: { options: string[]; right: number[] }) => q.right.map((i) => q.options[i]);

describe('the second invented workflow', () => {
  test('has a timer, a web request, no timezone and a step that carries on', () => {
    expect(flour.starts).toEqual(['Starts by itself, on a timer.']);
    expect(flour.steps[0]!.text).toBe('calls the web service at stock.example.');
    expect(flour.notes).toHaveLength(3);
    expect(flour.notes[1]).toMatch(/^"Order at the mill" is set to carry on/);
    expect(flour.notes[2]).toMatch(/sets no timezone/);
    expect(flour.steps.every((s) => s.known)).toBe(true);
  });
});

describe('it stopped on Sunday', () => {
  test('an empty page answers one of three questions', () => {
    const { step: at, questions } = sunday(lead);
    expect(at).toEqual({ name: 'Save lead', number: 1 });
    expect(questions.map(right)).toEqual([['Adds a row in Google Sheets.'], ['Bakery Google'], ["The page doesn't say"]]);
    expect(questions.map((q) => q.gap)).toEqual([undefined, { owner: '1' }, { field: 'contact' }]);
    expect(tally({ questions })).toBe('The page answers one of three questions. The missing answers are not in the workflow file. Somebody who knows has to fill them in.');
  });
  test('filled lines close the gaps, spaces do not', () => {
    expect(sunday(lead, { contact: '  ', owners: { 1: ' ' } }).questions.filter((q) => q.gap)).toHaveLength(2);
    const one = sunday(lead, { contact: 'Omar' });
    expect(tally(one)).toBe('The page answers two of three questions. The missing answer is not in the workflow file. Somebody who knows has to fill it in.');
    const all = sunday(lead, { contact: 'Omar', owners: { 1: 'Sara' } });
    expect(all.questions.map(right).at(-1)).toEqual(['The page names somebody']);
    expect(all.questions.map((q) => q.yes)).toEqual(["Yes. It's step 1 on the page.", 'Yes. Owner: Sara.', 'Yes: Omar']);
    expect(all.questions[1]!.no).toBe('That step uses Bakery Google. Owner: Sara.');
    expect(tally(all)).toBe('The page answers all three questions now.');
  });
  test('the failed step is one that runs and has an account, even far down', () => {
    const slack = { slackApi: { id: '1', name: 'Shop chat' } };
    const pack = packOf(line([step('Go', 'manualTrigger'), step('Off', 'slack', { disabled: true, credentials: slack }), step('Wait', 'wait'), step('Tell', 'slack', { credentials: slack })]));
    const { step: at, questions } = sunday(pack);
    expect(at).toEqual({ name: 'Tell', number: 3 });
    expect(questions[0]!.options.join()).not.toMatch(/switched off/i);
  });
  test('a step with two accounts has two right answers', () => {
    const pack = packOf(line([step('Go', 'manualTrigger'), step('Call', 'httpRequest', { credentials: { httpBasicAuth: { id: '1', name: 'A' }, httpHeaderAuth: { id: '2', name: 'B' } } })]));
    const [, account] = sunday(pack, { owners: { 1: 'Sara' } }).questions;
    expect(right(account!)).toEqual(['A', 'B']);
    expect(account!.gap).toEqual({ owner: '2' });
  });
  test('no accounts, no steps or only an account on the trigger still give fair questions', () => {
    expect(sunday(packOf(line([step('Go', 'manualTrigger'), step('Wait', 'wait')]))).questions).toHaveLength(2);
    const only = sunday(packOf(workflow([step('Go', 'manualTrigger')])));
    expect(only.step).toBeUndefined();
    expect(tally(only)).toBe("The page doesn't answer it yet. The missing answer is not in the workflow file. Somebody who knows has to fill it in.");
    const [, account] = sunday(packOf(line([step('Mail', 'gmailTrigger', { credentials: { gmailOAuth2: { id: '1', name: 'Post' } } }), step('Wait', 'wait')]))).questions;
    expect(right(account!)).toEqual(['None, it uses no account']);
    expect(account!.gap).toBeUndefined();
  });
  test('a big workflow offers few choices and never loses the right one', () => {
    const { questions } = sunday(packOf(fixture('bakery-orders')));
    expect(questions[0]!.options).toHaveLength(4);
    expect(questions[1]!.options).toHaveLength(5);
    for (const q of questions) expect(q.right.every((i) => i >= 0 && i < q.options.length)).toBe(true);
  });
});

describe('the page as plain text', () => {
  test('has every line of the page, and blanks where a person has to write', () => {
    const text = plainText(flour, { contact: 'Omar,\n+1 555 0100', owners: { 1: 'Sara' } });
    expect(text).toContain('Contact: Omar, +1 555 0100\nOwner of this workflow: ____________');
    expect(text).toContain('- Bakery stock system (Web service), used by Count the flour. Owner: Sara');
    for (const s of [...flour.steps.map((x) => x.text), ...flour.notes]) expect(text).toContain(s);
    expect(text).toContain('First draft');
    expect(plainText(flour, { checked: true })).not.toContain('First draft');
  });
  test('says when an account is missing, and when none is needed', () => {
    expect(plainText(lead)).toContain('- No account chosen yet: "Tell Sara" needs one for Slack');
    expect(plainText(packOf(line([step('Go', 'manualTrigger'), step('Wait', 'wait')])))).toContain('No accounts needed.');
  });
});
