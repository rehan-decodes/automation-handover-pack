/** Draws the handover page. The tool and the Claude artifact use the same one. */
import { $, el, named } from './dom.ts';
import type { Filled } from './markdown.ts';
import { HELP, NO_NOTES } from './pack.ts';
import type { Pack } from './pack.ts';

const FIELDS = {
  title: { label: 'Name of this workflow', hint: 'Name of this workflow' },
  contact: { label: 'Contact', hint: 'Name, and phone or email' },
  owner: { label: 'Owner of this workflow', hint: 'Who decides about it' },
  tested: { label: 'Last tested', hint: 'Date, and by whom' },
  never: { label: 'It must never', hint: 'For example: email a customer twice' },
} as const;
type Field = keyof typeof FIELDS;

function box(label: string, hint: string, value: string, change: (value: string) => void): HTMLElement[] {
  const text = el('span', { cls: 'typed' }, value);
  const input = el('input', { type: 'text', placeholder: hint, value, autocomplete: 'off', dir: 'auto' });
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => {
    text.textContent = input.value;
    change(input.value);
  });
  return [input, text];
}

/** What is typed goes straight into `filled`, and `changed` is called after it. */
export function drawPage(made: Pack, filled: Filled, changed: () => void): void {
  for (const holder of document.querySelectorAll<HTMLElement>('[data-field]')) {
    const field = holder.dataset.field as Field;
    const { label, hint } = FIELDS[field];
    const parts = box(label, hint, field === 'title' ? (filled.title ?? made.title) : (filled[field] ?? ''), (value) => {
      filled[field] = value;
      changed();
    });
    holder.replaceChildren(...(field === 'title' ? [] : [el('b', {}, `${label}:`)]), ...parts);
  }
  $('help').replaceChildren(...HELP.map((line) => el('li', {}, line)));
  const notes = [...made.notes, ...(made.unchecked ? [made.unchecked] : [])];
  $('notes').replaceChildren(...(notes.length ? notes : [NO_NOTES]).map((line) => el('li', {}, line)));
  $('notes').classList.toggle('none', !notes.length);
  $('accounts').replaceChildren(...accountRows(made, filled, changed));
  $('starts').replaceChildren(...made.starts.map((line) => el('p', {}, line)));
  $('steps').replaceChildren(...made.steps.map((step) => el('li', step.known ? {} : { cls: 'unknown' }, el('b', {}, '"', named(step.name), '"'), ` ${step.text}`)));
  $('loose').textContent = made.loose ?? '';
}

function accountRows(made: Pack, filled: Filled, changed: () => void): HTMLElement[] {
  const out: HTMLElement[] = [];
  if (made.accounts.length) {
    const rows = made.accounts.map((row) => {
      const owner = box(`Owner of ${row.name}`, 'Who owns it', filled.owners?.[row.id] ?? '', (value) => {
        (filled.owners ??= {})[row.id] = value;
        changed();
      });
      const line = el('tr', {}, el('td', {}, el('b', {}, named(row.name)), row.name.startsWith(row.app) ? '' : el('span', { cls: 'app' }, row.app)), el('td', {}, el('span', { cls: 'mini' }, 'Used by '), row.usedBy.join(', ')), el('td', { cls: 'fill' }, el('span', { cls: 'mini' }, 'Owner '), ...owner));
      line.dataset.owner = row.id;
      return line;
    });
    out.push(el('table', {}, el('thead', {}, el('tr', {}, ...['Account', 'Used by', 'Owner'].map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...rows)));
  } else if (!made.missing.length) out.push(el('p', {}, 'No accounts needed.'));
  if (made.missing.length) {
    out.push(el('p', { cls: 'gap' }, el('b', {}, 'No account chosen yet')));
    out.push(el('ul', {}, ...made.missing.map((gap) => el('li', {}, '"', named(gap.step), `" needs one for ${gap.app}`))));
  }
  return out;
}
