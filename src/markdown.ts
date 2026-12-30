import { DRAFT, HELP, NO_NOTES, SETUP_END } from './pack.ts';
import type { Pack } from './pack.ts';

/** What only a person knows. The tool never fills these. */
export interface Filled {
  title?: string;
  owner?: string;
  contact?: string;
  tested?: string;
  never?: string;
  /** By account id. */
  owners?: Record<string, string>;
  /** True once the builder has read it, so the first-draft line goes. */
  checked?: boolean;
  /** Leave the set-up list out. */
  short?: boolean;
}

export const BLANK = '____________';
/** Names come from the file, so nothing in them may act as Markdown or as HTML. */
export const plain = (value: string) => value.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>|~]|&(?=#?\w+;)/g, '\\$&');
const box = (value: string | undefined) => (value?.trim() ? plain(value.trim()) : BLANK);

export function markdown(pack: Pack, filled: Filled = {}): string {
  const title = filled.title?.trim() || pack.title;
  const out = [`# ${title ? plain(title) : BLANK}`, ''];
  if (!filled.checked) out.push(`*${DRAFT}*`, '');
  out.push('## When something goes wrong', '');
  out.push(`- **Contact:** ${box(filled.contact)}`, `- **Owner of this workflow:** ${box(filled.owner)}`, `- **Last tested:** ${box(filled.tested)}`, '');
  HELP.forEach((line, i) => out.push(`${i + 1}. ${line}`));
  out.push('', '**May stop or go wrong without telling you**', '');
  for (const note of pack.notes) out.push(`- ${plain(note)}`);
  if (pack.unchecked) out.push(`- ${pack.unchecked}`);
  if (!pack.notes.length && !pack.unchecked) out.push(`- ${NO_NOTES}`);

  out.push('', '## Accounts and who owns them', '');
  if (pack.accounts.length) {
    out.push('| Account | App | Used by | Owner |', '|---|---|---|---|');
    for (const row of pack.accounts) out.push(`| ${plain(row.name)} | ${plain(row.app)} | ${row.usedBy.map(plain).join(', ')} | ${box(filled.owners?.[row.id])} |`);
  } else if (!pack.missing.length) out.push('No accounts needed.');
  if (pack.missing.length) {
    if (pack.accounts.length) out.push('');
    out.push('No account chosen yet:', '');
    for (const gap of pack.missing) out.push(`- "${plain(gap.step)}" needs one for ${plain(gap.app)}`);
  }

  out.push('', '## What it does', '');
  for (const line of pack.starts) out.push(plain(line));
  if (pack.steps.length) out.push('');
  pack.steps.forEach((step, i) => out.push(`${i + 1}. "${plain(step.name)}" ${plain(step.text)}`));
  if (pack.loose) out.push('', plain(pack.loose));
  out.push('', `**It must never:** ${box(filled.never)}`);

  if (!filled.short) {
    out.push('', '## Setting it up in another n8n', '');
    pack.setup.forEach((item, i) => out.push(`${i + 1}. **${item.head}.** ${plain(item.text)}`));
    out.push('', SETUP_END);
  }
  return `${out.join('\n')}\n`;
}
