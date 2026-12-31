import '../src/style.css';
import './style.css';
import lead from '../src/data/example.json' with { type: 'json' };
import { $, el, named } from '../src/dom.ts';
import { markdown } from '../src/markdown.ts';
import type { Filled } from '../src/markdown.ts';
import { DRAFT, MADE_WITH, pack } from '../src/pack.ts';
import type { Pack } from '../src/pack.ts';
import { drawPage } from '../src/page.ts';
import { pick } from '../src/pick.ts';
import { read } from '../src/read.ts';
import flour from './flour.json' with { type: 'json' };
import { sunday, tally } from './sunday.ts';
import type { Box } from './sunday.ts';
import { plainText } from './text.ts';

const SAMPLES = [
  { name: lead.name, text: JSON.stringify(lead, null, 2), never: 'email a customer twice' },
  { name: flour.name, text: JSON.stringify(flour, null, 2), never: 'order the same flour twice' },
];
const SAFE = 'Nothing leaves this page. Still, remove keys before you paste a workflow anywhere.';
const EXAMPLE = 'An invented example, not a real business.';

const raw = $<HTMLTextAreaElement>('raw');
let current: { pack: Pack; text: string } | undefined;
let filled: Filled = {};
/** What the visitor chose, by question. */
let chosen: (number | undefined)[] = [];

const sample = () => SAMPLES.find((s) => s.text === raw.value);

const picks = [...SAMPLES.map((s) => s.name), 'Paste your own'].map((name, i) => {
  const button = el('button', { type: 'button' }, name);
  button.addEventListener('click', () => {
    // Pressed again while your own text is there, it must not throw that text away.
    if (i === SAMPLES.length && !sample()) return raw.focus();
    raw.value = SAMPLES[i]?.text ?? '';
    raw.scrollTop = 0;
    if (i === SAMPLES.length) raw.focus();
    noteFile();
  });
  return button;
});
$('picks').append(...picks);

function noteFile(): void {
  const at = SAMPLES.findIndex((s) => s.text === raw.value);
  picks.forEach((button, i) => button.setAttribute('aria-pressed', String(i === (at < 0 ? SAMPLES.length : at))));
  $('raw-note').textContent = at < 0 ? `In n8n, open the workflow menu, choose Export JSON and paste the text of that file here. ${SAFE}` : `${EXAMPLE} ${SAFE}`;
  $('problem').textContent = '';
}
raw.addEventListener('input', noteFile);

$('make').addEventListener('click', () => {
  const found = read(raw.value);
  if ('problem' in found) {
    $('problem').textContent = raw.value.trim() ? found.problem : 'There is nothing here yet. Paste the text of a workflow, or pick an example.';
    return;
  }
  // Back to the file and here again without a change: what was filled in stays.
  if (current?.text !== raw.value) {
    current = { pack: pack(pick(found.workflow)), text: raw.value };
    filled = { owners: {} };
    chosen = [];
  }
  show();
});

function show(): void {
  if (!current) return;
  const made = current.pack;
  const { steps, accounts } = made.counts;
  $('open').hidden = true;
  $('result').hidden = false;
  $('found').replaceChildren(el('b', {}, sample() ? 'Invented example:' : 'Your workflow:'), ` ${steps} ${steps === 1 ? 'step' : 'steps'}, ${accounts} ${accounts === 1 ? 'account' : 'accounts'}`);
  $('draft').textContent = DRAFT;
  $('draft').hidden = Boolean(filled.checked);
  ($('checked') as HTMLInputElement).checked = Boolean(filled.checked);
  $('invent').hidden = !sample();
  $('copied').textContent = '';
  drawPage(made, filled, answer);
  ask();
  window.scrollTo({ top: 0 });
  $('page').focus({ preventScroll: true });
}

function ask(): void {
  const { step, questions } = sunday(current!.pack, filled);
  $('story').replaceChildren(...(step ? ['You open n8n. The newest failed run stopped at "', el('b', {}, named(step.name)), '". Answer from the page.'] : ['You open n8n and see a failed run. Answer from the page.']));
  $('questions').replaceChildren(
    ...questions.map((q, i) => {
      const options = q.options.map((option, at) => {
        const input = el('input', { type: 'radio', name: `q${i}`, checked: chosen[i] === at });
        input.addEventListener('change', () => {
          chosen[i] = at;
          answer();
        });
        return el('label', { cls: 'tick' }, input, el('span', {}, named(option)));
      });
      const reply = el('div', { cls: 'reply', id: `reply-${i}` });
      reply.setAttribute('role', 'status');
      return el('fieldset', {}, el('legend', {}, q.ask), ...options, reply);
    }),
  );
  answer();
}

/** Runs again with every letter typed on the page, so an answer changes the moment its line is filled. */
function answer(): void {
  const state = sunday(current!.pack, filled);
  state.questions.forEach((q, i) => {
    const at = chosen[i];
    const reply = $(`reply-${i}`);
    if (at === undefined) return reply.replaceChildren();
    const right = q.right.includes(at);
    const line = el('p', {}, right ? q.yes : q.no);
    // Only a change is said out loud.
    if (reply.firstChild?.textContent === line.textContent) return;
    reply.className = `reply ${q.gap ? 'open' : right ? 'good' : ''}`;
    reply.replaceChildren(line);
    if (!q.gap) return;
    const { gap } = q;
    const go = el('button', { type: 'button', cls: 'link' }, 'Fill it in');
    go.addEventListener('click', () => fill(gap));
    reply.append(go);
  });
  const all = state.questions.every((_, i) => chosen[i] !== undefined);
  const said = all ? tally(state) : '';
  if ($('tally').textContent !== said) $('tally').textContent = said;
}

function fill(gap: Box): void {
  const at = 'field' in gap ? '[data-field="contact"] input' : `[data-owner="${gap.owner}"] input`;
  const input = document.querySelector<HTMLInputElement>(`#page ${at}`);
  input?.scrollIntoView({ block: 'center' });
  input?.focus({ preventScroll: true });
}

/** So nobody has to type six lines to see a finished page. */
$('invent').addEventListener('click', () => {
  const names = { contact: 'Omar, +1 555 0100', owner: 'Sara, shop owner', tested: '30 December, by Omar', never: sample()?.never ?? '' };
  // Only empty lines: what the visitor typed stays.
  for (const key of Object.keys(names) as (keyof typeof names)[]) filled[key] = filled[key]?.trim() || names[key];
  filled.owners = Object.fromEntries(current!.pack.accounts.map((a) => [a.id, filled.owners?.[a.id]?.trim() || 'Sara']));
  drawPage(current!.pack, filled, answer);
  answer();
});
$('again').addEventListener('click', () => {
  $('result').hidden = true;
  $('open').hidden = false;
  window.scrollTo({ top: 0 });
  raw.focus({ preventScroll: true });
});
$('checked').addEventListener('change', (event) => {
  filled.checked = (event.target as HTMLInputElement).checked;
  $('draft').hidden = filled.checked;
});

async function copy(text: string, what: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    $('copied').textContent = 'Copied. Paste it into an email or a document.';
  } catch {
    const area = el('textarea', { value: text, readOnly: true, rows: 8 });
    area.setAttribute('aria-label', what);
    $('copied').replaceChildren(el('p', {}, 'Your browser blocked copying. Here is the text, already selected:'), area);
    area.select();
  }
}
$('copy-text').addEventListener('click', () => copy(plainText(current!.pack, filled), 'The page as text'));
$('copy-markdown').addEventListener('click', () => copy(markdown(current!.pack, { ...filled, short: true }), 'The page as Markdown'));

$('made').textContent = MADE_WITH;
raw.value = SAMPLES[0]!.text;
noteFile();
