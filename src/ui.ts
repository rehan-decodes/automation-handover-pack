import './style.css';
import './print.css';
import example from './data/example.json' with { type: 'json' };
import { clean, PROMISE } from './clean.ts';
import { markdown } from './markdown.ts';
import type { Filled } from './markdown.ts';
import { DRAFT, HELP, MADE_WITH, NO_NOTES, pack, SETUP_END } from './pack.ts';
import type { Pack } from './pack.ts';
import { pick } from './pick.ts';
import { LIMIT, read } from './read.ts';
import type { RawWorkflow } from './read.ts';
import { quote } from './text.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Text only ever goes in as text, so nothing in a file can become part of the page. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { cls?: string } = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const { cls, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (cls) node.className = cls;
  node.append(...children);
  return node;
}
/** A name from the file. Keeps right-to-left names from turning the sentence around. */
const named = (text: string) => el('bdi', {}, text);

const FIELDS = {
  title: { label: 'Name of this workflow', hint: 'Name of this workflow' },
  contact: { label: 'Contact', hint: 'Name, and phone or email' },
  owner: { label: 'Owner of this workflow', hint: 'Who decides about it' },
  tested: { label: 'Last tested', hint: 'Date, and by whom' },
  never: { label: 'It must never', hint: 'For example: email a customer twice' },
} as const;
type Field = keyof typeof FIELDS;

let current: { pack: Pack; raw: RawWorkflow; file: string } | undefined;
let filled: Filled = {};
let kept = true;

function box(label: string, hint: string, value: string, change: (value: string) => void): HTMLElement[] {
  const text = el('span', { cls: 'typed' }, value);
  const input = el('input', { type: 'text', placeholder: hint, value, autocomplete: 'off', dir: 'auto' });
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => {
    text.textContent = input.value;
    kept = false;
    change(input.value);
  });
  return [input, text];
}

function show(raw: RawWorkflow, file: string): void {
  const made = pack(pick(raw));
  current = { pack: made, raw, file };
  filled = { owners: {} };
  kept = true;
  $('open').hidden = true;
  $('result').hidden = false;
  const { steps, accounts } = made.counts;
  $('found').replaceChildren(el('b', {}, file), ` ${steps} ${steps === 1 ? 'step' : 'steps'}, ${accounts} ${accounts === 1 ? 'account' : 'accounts'}`);

  $('draft').textContent = DRAFT;
  ($('checked') as HTMLInputElement).checked = false;
  ($('with-setup') as HTMLInputElement).checked = true;
  $('draft').hidden = false;
  $('setup-page').hidden = false;
  for (const holder of document.querySelectorAll<HTMLElement>('[data-field]')) {
    const field = holder.dataset.field as Field;
    const { label, hint } = FIELDS[field];
    const parts = box(label, hint, field === 'title' ? made.title : '', (value) => (filled[field] = value));
    holder.replaceChildren(...(field === 'title' ? [] : [el('b', {}, `${label}:`)]), ...parts);
  }
  $('help').replaceChildren(...HELP.map((line) => el('li', {}, line)));
  const notes = [...made.notes, ...(made.unchecked ? [made.unchecked] : [])];
  $('notes').replaceChildren(...(notes.length ? notes : [NO_NOTES]).map((line) => el('li', {}, line)));
  $('notes').classList.toggle('none', !notes.length);
  $('accounts').replaceChildren(...accountRows(made));
  $('starts').replaceChildren(...made.starts.map((line) => el('p', {}, line)));
  $('steps').replaceChildren(...made.steps.map((step) => el('li', step.known ? {} : { cls: 'unknown' }, el('b', {}, '"', named(step.name), '"'), ` ${step.text}`)));
  $('loose').textContent = made.loose ?? '';
  $('setup').replaceChildren(...made.setup.map((item) => el('li', {}, el('b', {}, `${item.head}.`), ` ${item.text}`)));
  $('setup-end').textContent = SETUP_END;
  showClean(raw);
  for (const id of ['copied', 'cleaned', 'problem']) $(id).textContent = '';
  window.scrollTo({ top: 0 });
  $('page').focus({ preventScroll: true });
}

function accountRows(made: Pack): HTMLElement[] {
  const out: HTMLElement[] = [];
  if (made.accounts.length) {
    const rows = made.accounts.map((row) => {
      const owner = box(`Owner of ${row.name}`, 'Who owns it', '', (value) => (filled.owners![row.id] = value));
      return el('tr', {}, el('td', {}, el('b', {}, named(row.name)), row.name.startsWith(row.app) ? '' : el('span', { cls: 'app' }, row.app)), el('td', {}, el('span', { cls: 'mini' }, 'Used by '), row.usedBy.join(', ')), el('td', { cls: 'fill' }, el('span', { cls: 'mini' }, 'Owner '), ...owner));
    });
    out.push(el('table', {}, el('thead', {}, el('tr', {}, ...['Account', 'Used by', 'Owner'].map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...rows)));
  } else if (!made.missing.length) out.push(el('p', {}, 'No accounts needed.'));
  if (made.missing.length) {
    out.push(el('p', { cls: 'gap' }, el('b', {}, 'No account chosen yet')));
    out.push(el('ul', {}, ...made.missing.map((gap) => el('li', {}, '"', named(gap.step), `" needs one for ${gap.app}`))));
  }
  return out;
}

function showClean(raw: RawWorkflow): void {
  const { removed, review } = clean(raw);
  $('promise').textContent = PROMISE;
  $('removed').replaceChildren(el('h3', {}, 'Taken out'), removed.length ? el('ul', {}, ...removed.map((line) => el('li', {}, line))) : el('p', {}, 'I found nothing to take out.'));
  const line = (steps: string[]) => (steps.length ? `: ${steps.slice(0, 4).map(quote).join(', ')}${steps.length > 4 ? ` and ${steps.length - 4} more` : ''}` : '');
  $('review').replaceChildren(
    el('h3', {}, 'Read these by eye'),
    review.length ? el('ul', {}, ...review.map((r) => el('li', {}, el('b', {}, r.place.replace(/^(?:a|an|the) /, '').replace(/^./, (c) => c.toUpperCase())), line(r.steps)))) : el('p', {}, 'I found no web addresses, headers, texts or code. Look through the file once all the same.'),
  );
}

function open(text: string, file: string): void {
  const found = read(text);
  $('problem').textContent = 'problem' in found ? found.problem : '';
  if ('workflow' in found) show(found.workflow, file);
}

async function openFile(file: File | undefined): Promise<void> {
  if (!file) return;
  open(file.size > LIMIT ? 'x'.repeat(LIMIT + 1) : await file.text(), file.name);
}

$('file').addEventListener('change', async (event) => {
  const input = event.target as HTMLInputElement;
  await openFile(input.files?.[0]);
  input.value = '';
});
$('example').addEventListener('click', () => open(JSON.stringify(example), 'The invented example:'));
const paste = $<HTMLTextAreaElement>('paste');
paste.addEventListener('input', () => {
  if (!paste.value.trim()) $('problem').textContent = '';
  else open(paste.value, 'Pasted text:');
});
$('again').addEventListener('click', () => {
  if (!kept && !confirm('What you filled in is not saved. Open another file anyway?')) return;
  kept = true;
  $('result').hidden = true;
  $('open').hidden = false;
  paste.value = '';
  $('file').focus();
});

const drop = $('drop');
for (const name of ['dragenter', 'dragover'])
  addEventListener(name, (event) => {
    event.preventDefault();
    drop.classList.add('over');
  });
for (const name of ['dragleave', 'drop']) addEventListener(name, () => drop.classList.remove('over'));
addEventListener('drop', (event) => {
  event.preventDefault();
  if ($('open').hidden) return;
  void openFile((event as DragEvent).dataTransfer?.files[0]);
});

$('checked').addEventListener('change', (event) => {
  filled.checked = (event.target as HTMLInputElement).checked;
  $('draft').hidden = filled.checked;
});
$('with-setup').addEventListener('change', (event) => {
  filled.short = !(event.target as HTMLInputElement).checked;
  $('setup-page').hidden = filled.short;
});
$('print').addEventListener('click', () => {
  kept = true;
  print();
});
$('copy').addEventListener('click', async () => {
  if (!current) return;
  const text = markdown(current.pack, filled);
  try {
    await navigator.clipboard.writeText(text);
    $('copied').textContent = 'Copied. Paste it into a document, an email or a README.';
    kept = true;
  } catch {
    const area = el('textarea', { value: text, readOnly: true, rows: 8 });
    area.setAttribute('aria-label', 'The page as Markdown');
    $('copied').replaceChildren('Your browser blocked copying. Here is the text, already selected:', area);
    area.select();
  }
});
$('save-clean').addEventListener('click', () => {
  if (!current) return;
  const url = URL.createObjectURL(new Blob([clean(current.raw).json], { type: 'application/json' }));
  const name = (current.pack.title || 'workflow').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'workflow';
  el('a', { href: url, download: `${name}-cleaned.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  $('cleaned').textContent = 'Saved. Read the places above in that file before you send it.';
});
addEventListener('beforeunload', (event) => {
  if (!kept) event.preventDefault();
});

$('made').textContent = MADE_WITH;
