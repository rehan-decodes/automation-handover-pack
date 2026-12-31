/** "It stopped on Sunday." Three questions the owner has to answer from the page, and what the page really says. */
import type { Filled } from '../src/markdown.ts';
import type { Pack } from '../src/pack.ts';
import { join } from '../src/text.ts';

/** The box on the page that would hold the answer. */
export type Box = { field: 'contact' } | { owner: string };
export interface Question {
  ask: string;
  options: string[];
  /** Places in `options`. A step can use two accounts, so more than one can be right. */
  right: number[];
  /** Said after a right and after a wrong choice. */
  yes: string;
  no: string;
  /** The first empty box this answer needs. */
  gap?: Box;
}
export interface Sunday {
  /** Where the invented failure happened. Missing when no step can fail. */
  step?: { name: string; number: number };
  questions: Question[];
}

const OFF = 'is switched off';
const first = (text: string) => `${text.split('. ')[0]!.replace(/\.$/, '')}.`;
const big = (text: string) => text.replace(/^./, (c) => c.toUpperCase());

/** Up to `most` of them in their own order, never without the ones that are right. */
function some<T>(all: T[], right: T[], most: number): T[] {
  const others = all.filter((x) => !right.includes(x)).slice(0, Math.max(0, most - right.length));
  return all.filter((x) => right.includes(x) || others.includes(x));
}

export function sunday(pack: Pack, filled: Filled = {}): Sunday {
  const questions: Question[] = [];
  const running = pack.steps.filter((s) => !s.text.startsWith(OFF));
  const used = (name: string) => pack.accounts.filter((a) => a.usedBy.includes(name));
  // A step with an account makes the better story: a sign-in that ended is a common reason to stop.
  const failed = running.find((s) => used(s.name).length) ?? running[0];
  const number = failed ? pack.steps.indexOf(failed) + 1 : 0;

  if (failed) {
    const does = big(first(failed.text));
    const options = some([...new Set(running.map((s) => big(first(s.text))))], [does], 3);
    questions.push({
      ask: 'What does that step do?',
      options: [...options, "The page doesn't say"],
      right: [options.indexOf(does)],
      yes: `Yes. It's step ${number} on the page.`,
      no: `Look at step ${number} on the page. It ${first(failed.text)}`,
    });
    if (pack.accounts.length) {
      const mine = used(failed.name);
      const rows = some(pack.accounts, mine, 4);
      const empty = mine.filter((a) => !filled.owners?.[a.id]?.trim());
      const owners = [...new Set(mine.map((a) => filled.owners?.[a.id]?.trim()).filter((o): o is string => Boolean(o)))];
      const who = !mine.length ? '' : empty.length ? " But the page doesn't say who owns it." : ` Owner: ${join(owners)}.`;
      questions.push({
        ask: 'Which account do you check, and who owns it?',
        options: [...rows.map((a) => a.short), 'None, it uses no account'],
        right: mine.length ? mine.map((a) => rows.indexOf(a)) : [rows.length],
        yes: `Yes.${who}`,
        no: mine.length ? `That step uses ${join(mine.map((a) => a.short))}${empty.length ? ", and the page doesn't say who owns it." : `.${who}`}` : 'That step has no account next to it.',
        ...(empty.length ? { gap: { owner: empty[0]!.id } } : {}),
      });
    }
  }
  const contact = filled.contact?.trim();
  questions.push({
    ask: 'Who do you tell?',
    options: ['The page names somebody', "The page doesn't say"],
    right: [contact ? 0 : 1],
    yes: contact ? `Yes: ${contact}` : 'Right. The contact line is empty.',
    no: contact ? `It does: ${contact}` : 'Look again. The contact line is empty.',
    ...(contact ? {} : { gap: { field: 'contact' as const } }),
  });
  return { ...(failed ? { step: { name: failed.name, number } } : {}), questions };
}

const WORDS = ['none', 'one', 'two', 'three'];
/** How many of the questions the page can answer now. */
export function tally({ questions }: Sunday): string {
  const open = questions.filter((q) => q.gap).length;
  const all = questions.length;
  if (!open) return all === 1 ? 'The page answers the question.' : `The page answers all ${WORDS[all]} questions now.`;
  const rest = open === 1 ? 'The missing answer is' : 'The missing answers are';
  const said = all === 1 ? "The page doesn't answer it yet." : `The page answers ${WORDS[all - open]} of ${WORDS[all]} questions.`;
  return `${said} ${rest} not in the workflow file. Somebody who knows has to fill ${open === 1 ? 'it' : 'them'} in.`;
}
