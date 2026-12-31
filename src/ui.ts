import './style.css';
import './print.css';
import example from './data/example.json' with { type: 'json' };
import { clean, PROMISE } from './clean.ts';
import { $, el } from './dom.ts';
import { markdown } from './markdown.ts';
import type { Filled } from './markdown.ts';
import { DRAFT, MADE_WITH, pack, SETUP_END } from './pack.ts';
import type { Pack } from './pack.ts';
import { drawPage } from './page.ts';
import { pick } from './pick.ts';
import { LIMIT, read } from './read.ts';
import type { RawWorkflow } from './read.ts';
import { quote } from './text.ts';

let current: { pack: Pack; raw: RawWorkflow; file: string } | undefined;
let filled: Filled = {};
let kept = true;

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
  drawPage(made, filled, () => (kept = false));
  $('setup').replaceChildren(...made.setup.map((item) => el('li', {}, el('b', {}, `${item.head}.`), ` ${item.text}`)));
  $('setup-end').textContent = SETUP_END;
  showClean(raw);
  for (const id of ['copied', 'cleaned', 'problem']) $(id).textContent = '';
  window.scrollTo({ top: 0 });
  $('page').focus({ preventScroll: true });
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
