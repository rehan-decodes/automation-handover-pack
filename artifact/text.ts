/** The page as plain text, for an email or a chat. */
import { BLANK } from '../src/markdown.ts';
import type { Filled } from '../src/markdown.ts';
import { DRAFT, HELP, NO_NOTES } from '../src/pack.ts';
import type { Pack } from '../src/pack.ts';

const flat = (value: string) => value.replace(/\s+/g, ' ').trim();
const box = (value: string | undefined) => flat(value ?? '') || BLANK;

export function plainText(pack: Pack, filled: Filled = {}): string {
  const out = [box(filled.title?.trim() || pack.title), ''];
  if (!filled.checked) out.push(DRAFT, '');
  out.push('WHEN SOMETHING GOES WRONG', `Contact: ${box(filled.contact)}`, `Owner of this workflow: ${box(filled.owner)}`, `Last tested: ${box(filled.tested)}`, '');
  HELP.forEach((line, i) => out.push(`${i + 1}. ${line}`));
  const notes = [...pack.notes, ...(pack.unchecked ? [pack.unchecked] : [])];
  out.push('', 'May stop or go wrong without telling you:', ...(notes.length ? notes : [NO_NOTES]).map((note) => `- ${flat(note)}`));

  out.push('', 'ACCOUNTS AND WHO OWNS THEM');
  for (const row of pack.accounts) {
    const app = row.name.startsWith(row.app) ? '' : ` (${row.app})`;
    out.push(`- ${flat(row.name)}${app}, used by ${row.usedBy.map(flat).join(', ')}. Owner: ${box(filled.owners?.[row.id])}`);
  }
  if (!pack.accounts.length && !pack.missing.length) out.push('No accounts needed.');
  for (const gap of pack.missing) out.push(`- No account chosen yet: "${flat(gap.step)}" needs one for ${gap.app}`);

  out.push('', 'WHAT IT DOES', ...pack.starts.map(flat));
  pack.steps.forEach((step, i) => out.push(`${i + 1}. "${flat(step.name)}" ${flat(step.text)}`));
  if (pack.loose) out.push(flat(pack.loose));
  out.push('', `It must never: ${box(filled.never)}`);
  return `${out.join('\n')}\n`;
}
