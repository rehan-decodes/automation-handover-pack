import { describe, expect, test } from 'vitest';
import { LIMIT, read } from '../src/read.ts';
import { fixture, line, markdownOf, packOf, step, workflow } from './helpers.ts';
import type { Json } from '../src/read.ts';

const go = step('Go', 'manualTrigger');
const texts = (w: Json | string) => packOf(w).steps.map((s, i) => `${i + 1}. ${s.name}: ${s.text}`);
const setup = (w: Json) => Object.fromEntries(packOf(w).setup.map((s) => [s.head, s.text]));

test('the invented bakery form', () => {
  expect(markdownOf(fixture('bakery-lead'))).toBe(`# New lead to sheet

*First draft, made from the workflow file. Check it before you send it.*

## When something goes wrong

- **Contact:** ____________
- **Owner of this workflow:** ____________
- **Last tested:** ____________

1. Open the workflow in n8n and choose Executions. The newest failed run shows the step where it stopped.
2. Find that step in the list below. If it uses an account, check that the account still works.
3. Send the name of the step, the time and the message to the contact above.

**May stop or go wrong without telling you**

- Nobody is told when this workflow fails. No error workflow is set, so a failure only shows in the Executions list in n8n.

## Accounts and who owns them

| Account | App | Used by | Owner |
|---|---|---|---|
| Bakery Google | Google Sheets | Save lead | ____________ |

No account chosen yet:

- "Tell Sara" needs one for Slack

## What it does

Starts when someone submits its form.

1. "Save lead" adds a row in Google Sheets.
2. "Tell Sara" sends a message with Slack.

**It must never:** ____________

## Setting it up in another n8n

1. **Connect the accounts.** The file holds their names, not the sign-ins. In the new n8n, sign in to each one and choose it in these steps: Bakery Google in "Save lead".
2. **Choose an account.** "Tell Sara" needs an account, and the file names none.
3. **Pass on the new web address.** "Contact form" gets a new web address in the new n8n. Give it to every system, form or person that used the old one.
4. **Switch it on.** An imported workflow is off. A run by hand does the real work, so test it with your own address and test data first. Switch the old copy off, then press Publish (older versions have an Active switch).

This list only covers what the file shows. Open each step once as well: a step can still point at a spreadsheet, folder or channel in the old account.
`);
});

test('the 12-step bakery: a loop, a branch, an error path and an AI step', () => {
  expect(texts(fixture('bakery-orders'))).toEqual([
    '1. Cake orders: reads rows from Google Sheets.',
    '2. Only for today: keeps only the items that pass a check.',
    '3. One order at a time: goes through the items one batch at a time. For each batch, step 4 is next. When all are done, step 11 is next.',
    '4. Write the baker note: gives the job to an AI agent. The AI model comes from OpenAI.',
    '5. Check allergens: calls the web service at api.allergens.example. If it fails, step 10 is next.',
    '6. Any nuts?: checks the data. If the answer is yes, step 7 is next. If not, step 8 is next.',
    '7. Warn the kitchen: sends a message with Slack.',
    '8. Mark as baking: updates rows in Google Sheets.',
    '9. Tell the customer: sends an email with Gmail. Then back to step 3.',
    '10. Ask Sara to look: sends a message with Telegram. Then back to step 3.',
    '11. Day is ready: sends an email.',
  ]);
  expect(packOf(fixture('bakery-orders')).loose).toBe('n8n never reaches this step, so it does not run: "Old text message".');
});

describe('edge cases', () => {
  test('no trigger', () => {
    const p = packOf(line([step('A', 'set'), step('B', 'noOp')]));
    expect(p.starts).toEqual(['Nothing in this file starts it.']);
    expect(p.steps.map((s) => s.name)).toEqual(['A', 'B']);
  });
  test('two triggers', () => {
    const p = packOf(workflow([step('Form', 'formTrigger'), step('Timer', 'scheduleTrigger'), step('A', 'set'), step('B', 'noOp')], [['Form', 'A'], ['Timer', 'B'], ['A', 'B']]));
    expect(p.starts).toEqual(['Starts when someone submits its form. That leads to step 1.', 'Starts by itself, on a timer. That leads to step 2.']);
  });
  test('switched-off steps and triggers', () => {
    const p = packOf(line([step('Timer', 'scheduleTrigger', { disabled: true }), step('A', 'gmail', { disabled: true, typeVersion: 2.2 }), step('B', 'noOp')]));
    expect(p.starts).toEqual(['"Timer" could start it, but is switched off.']);
    expect(p.steps[0]!.text).toBe('is switched off, so it is skipped.');
    expect(p.missing).toEqual([]);
  });
  test('sticky notes only', () => expect(read(JSON.stringify(workflow([step('N', 'stickyNote')])))).toEqual({ problem: 'This workflow holds only notes, and no steps to describe.' }));
  test('a call to another workflow', () => {
    const w = line([go, step('Send invoice', 'executeWorkflow', { typeVersion: 1.3, parameters: { workflowId: 'abc' } })]);
    expect(texts(w)).toEqual(['1. Send invoice: runs another n8n workflow.']);
    expect(setup(w)['Bring the linked workflows']).toBe('"Send invoice" runs another workflow. Import that one too, then choose it again in the step.');
  });
  test('an AI agent with a model, tools and memory', () => {
    const w = workflow(
      [step('Chat', '@chatTrigger'), step('Helper', '@agent', { typeVersion: 3 }), step('Brain', '@lmChatAnthropic', { typeVersion: 1.3 }), step('Look in calendar', 'googleCalendarTool', { typeVersion: 1.3 }), step('Calculator', '@toolCalculator'), step('Memory', '@memoryBufferWindow')],
      [['Chat', 'Helper'], ['Brain', 'Helper', 0, 'ai_languageModel'], ['Look in calendar', 'Helper', 0, 'ai_tool'], ['Calculator', 'Helper', 0, 'ai_tool'], ['Memory', 'Helper', 0, 'ai_memory']],
    );
    expect(texts(w)).toEqual(['1. Helper: gives the job to an AI agent. The AI model comes from Anthropic. The AI can use "Look in calendar" (Google Calendar) and "Calculator". It remembers earlier messages.']);
  });
  // Found with a real workflow: n8n drops such a line on import, and nothing after it runs.
  test('an AI model wired like an ordinary step', () => {
    const p = packOf(line([step('Webhook', 'webhook'), step('Model', '@lmOllama'), step('Answer', 'respondToWebhook')]));
    expect(p.steps).toEqual([]);
    expect(p.loose).toBe('n8n never reaches these steps, so they do not run: "Model" and "Answer".');
  });
  test('the same step name twice', () => {
    const w = line([go, step('Save', 'googleSheets', { typeVersion: 4.7 })]);
    (w.nodes as Json[]).push(step('Save', 'slack', { typeVersion: 2.4 }));
    const p = packOf(w);
    expect(p.steps.map((s) => s.text)).toEqual(['reads rows from Google Sheets.']);
    expect(p.loose).toContain('"Save"');
  });
  test('right-to-left names and emojis stay whole', () => {
    const w = line([go, step('حفظ الطلب 🎂', 'googleSheets', { typeVersion: 4.7 }), step('👩‍🍳'.repeat(60), 'noOp')], { name: 'הזמנות עוגה' });
    const p = packOf(w);
    expect(p.title).toBe('הזמנות עוגה');
    expect(p.steps[0]!.name).toBe('حفظ الطلب 🎂');
    expect(() => encodeURIComponent(p.steps[1]!.name)).not.toThrow(); // no half emoji
  });
  test('87 KB of saved sample data changes nothing', () => {
    const w = line([go, step('A', 'set')]);
    const pinData = { A: Array.from({ length: 600 }, (_, i) => ({ json: { customer: `Customer ${i}`, note: 'x'.repeat(110) } })) };
    expect(JSON.stringify(pinData).length).toBeGreaterThan(87_000);
    expect(markdownOf({ ...w, pinData })).toBe(markdownOf(w));
  });
  test('an account name that holds an email address or a key', () => {
    const w = line([go, step('A', 'gmail', { typeVersion: 2.2, credentials: { gmailOAuth2: { id: '1', name: 'sara@sunny-bakery.example' } } }), step('B', 'gmail', { typeVersion: 2.2, credentials: { gmailOAuth2: { id: '2', name: 'omar@sunny-bakery.example' } } }), step('C', 'slack', { typeVersion: 2.4, credentials: { slackApi: { id: '3', name: '' } } })]);
    expect(packOf(w).accounts.map((a) => [a.name, a.usedBy])).toEqual([['Gmail account 1 (name left out: it holds an email address)', ['A']], ['Gmail account 2 (name left out: it holds an email address)', ['B']], ['Slack account (it has no name)', ['C']]]);
    expect(markdownOf(w)).not.toContain('sunny-bakery');
  });
  test('an expression where a value should be', () => {
    expect(texts(line([go, step('A', 'googleSheets', { typeVersion: 4.7, parameters: { operation: '={{ $json.action }}' } })]))).toEqual(['1. A: uses Google Sheets.']);
  });
  test('no account needed', () => expect(markdownOf(line([go, step('A', 'set')]))).toContain('No accounts needed.'));
  test('a copied selection carries no settings, and the page says so', () => {
    const w = line([go, step('A', 'dateTime')]);
    delete w.settings;
    delete w.name;
    const p = packOf(w);
    expect(p.notes).toEqual([]);
    expect(p.unchecked).toContain('were not checked');
    expect(markdownOf(w)).toMatch(/^# ____________\n/);
  });
  test('a name cannot become a heading, a link or HTML', () => {
    const md = markdownOf(line([go, step('# Hi <img src=x> [a](b) | `c`\n- d', 'set')]));
    expect(md).toContain('1. "# Hi \\<img src=x\\> \\[a\\](b) \\| \\`c\\` - d" sets');
  });
  test('5,000 steps in one line, and one very deep parameter', () => {
    let deep: Json = {};
    for (let i = 0; i < 3000; i++) deep = { a: deep };
    const many = Array.from({ length: 5000 }, (_, i) => step(`S${i}`, 'noOp', i === 9 ? { parameters: deep } : {}));
    expect(packOf(line([go, ...many])).steps).toHaveLength(5000);
  });
});

describe('three warnings, one for and one against', () => {
  const notes = (settings: Json, ...steps: Json[]) => packOf(line([go, ...steps], { settings })).notes.join('\n');
  const quiet = { errorWorkflow: 'w1', timezone: 'Europe/London' };
  test('nobody is told', () => {
    expect(notes({})).toContain('Nobody is told');
    expect(notes({ errorWorkflow: 'DEFAULT' })).toContain('Nobody is told');
    expect(notes({ errorWorkflow: 'w1' })).toBe('');
    expect(packOf(workflow([go, step('On error', 'errorTrigger'), step('A', 'set')], [['Go', 'A'], ['On error', 'A']], { settings: {} })).notes).toEqual([]);
  });
  test('carries on after an error', () => {
    expect(notes(quiet, step('A', 'slack', { onError: 'continueRegularOutput' }))).toContain('"A" is set to carry on');
    expect(notes(quiet, step('A', 'slack', { continueOnFail: true }))).toContain('"A" is set to carry on');
    expect(notes(quiet, step('A', 'slack', { onError: 'continueErrorOutput' }))).toContain('"A" is set to carry on');
    expect(notes(quiet, step('A', 'slack', { onError: 'stopWorkflow' }))).toBe('');
    expect(notes(quiet, step('A', 'slack', { onError: 'continueRegularOutput', disabled: true }))).toBe('');
    const handled = workflow([go, step('A', 'slack', { onError: 'continueErrorOutput' }), step('B', 'gmail')], [['Go', 'A'], ['A', 'B', 1]], { settings: quiet });
    expect(packOf(handled).notes).toEqual([]);
    expect(packOf(handled).steps[0]!.text).toContain('If it fails, step 2 is next.');
  });
  test('the same step next, with or without an error', () => {
    const w = workflow([go, step('A', 'slack', { typeVersion: 2.4, onError: 'continueErrorOutput' }), step('B', 'noOp')], [['Go', 'A'], ['A', 'B', 0], ['A', 'B', 1]]);
    expect(packOf(w).steps[0]!.text).toBe('sends a message with Slack. It goes on to step 2, even if it fails.');
  });
  test('uses the time without a timezone', () => {
    const timed = step('A', 'set', { parameters: { day: '={{ $now }}' } });
    expect(notes({ errorWorkflow: 'w1' }, timed)).toContain('sets no timezone');
    expect(notes({ errorWorkflow: 'w1', timezone: 'DEFAULT' }, timed)).toContain('sets no timezone');
    expect(notes(quiet, timed)).toBe('');
    expect(notes({ errorWorkflow: 'w1' }, step('A', 'set'))).toBe('');
  });
});

test('importing drops the workflow settings, so the list asks for them again', () => {
  const w = (settings: Json) => setup(line([step('T', 'scheduleTrigger'), step('A', 'set')], { settings }))['Fill in the workflow settings'];
  expect(w({ executionOrder: 'v1', errorWorkflow: 'w1', timezone: 'Asia/Karachi', executionTimeout: 60 })).toBe('Importing a file leaves them out. Failures go to another workflow: import that one too, then choose it as the error workflow. Set the timezone to Asia/Karachi. Compare the other settings with the old workflow.');
  expect(w({ executionOrder: 'v1' })).toContain('Choose a timezone.');
  expect(setup(line([go, step('A', 'set')]))).not.toHaveProperty('Fill in the workflow settings');
});
test('variables are listed by name', () => {
  const w = line([go, step('A', 'set', { parameters: { a: '={{ $vars.shopName }}', b: "={{ $env['CAKE_LIMIT'] }}" } })]);
  expect(setup(w)['Set the variables']).toMatch(/^The steps read \$env\.CAKE_LIMIT and \$vars\.shopName\. The values are not in the file\. For \$env/);
});
test('what a person fills in lands in the Markdown, and nowhere else', () => {
  const md = markdownOf(fixture('bakery-lead'), { owner: 'Sara', contact: 'Omar, +1 555 0100', tested: '2026-12-30', never: 'email a customer twice', checked: true, short: true, title: 'Cakes' });
  expect(md).toMatch(/^# Cakes\n\n## When/);
  expect(md).toContain('**Contact:** Omar, +1 555 0100');
  expect(md).toContain('**It must never:** email a customer twice');
  expect(md).not.toContain('Setting it up');
});

test.each([
  ['', 'nothing here yet'],
  ['hello', 'not a workflow file'],
  ['{"a":1}', 'It has no steps'],
  ['{"nodes":[]}', 'It has no steps'],
  ['[{"nodes":[]},{"nodes":[]}]', 'holds 2 workflows'],
  ['"'.padEnd(LIMIT + 1, 'x'), 'larger than 5 MB'],
])('a clear message for %.12s', (text, message) => expect(read(text)).toEqual({ problem: expect.stringContaining(message) }));
