/** Puts the pack together. The page, the Markdown and the command line all read this one object. */
import { accounts, missing } from './accounts.ts';
import type { AccountRow } from './accounts.ts';
import { flow, route } from './flow.ts';
import { N8N } from './pick.ts';
import type { Picked } from './pick.ts';
import { appName, says, starts } from './sentences.ts';
import { join, names, quote } from './text.ts';
import { warnings } from './warnings.ts';

export interface PackStep {
  name: string;
  /** Everything after the name. */
  text: string;
  known: boolean;
}
export interface Pack {
  title: string;
  counts: { steps: number; accounts: number };
  notes: string[];
  /** Said when the file is a copied selection, which carries no settings. */
  unchecked?: string;
  accounts: AccountRow[];
  missing: { step: string; app: string }[];
  starts: string[];
  steps: PackStep[];
  loose?: string;
  setup: { head: string; text: string }[];
}

export const HELP = [
  'Open the workflow in n8n and choose Executions. The newest failed run shows the step where it stopped.',
  'Find that step in the list below. If it uses an account, check that the account still works.',
  'Send the name of the step, the time and the message to the contact above.',
];
export const NO_NOTES =
  'Three things were checked: a missing error workflow, steps that carry on after an error, and a missing timezone. None was found. It can still fail in other ways.';
export const DRAFT = 'First draft, made from the workflow file. Check it before you send it.';
export const SETUP_END =
  'This list only covers what the file shows. Open each step once as well: a step can still point at a spreadsheet, folder or channel in the old account.';

/** The AI model, tools and memory that hang under an AI step. */
function parts(picked: Picked, index: number): string {
  const under = (kind: RegExp) => picked.links.filter((l) => l.to === index && kind.test(l.kind)).map((l) => picked.steps[l.from]!).filter((s) => !s.off);
  const models = [...new Set(under(/^ai_languageModel$/).map((s) => appName(s.app)))];
  const tools = under(/^ai_tool$/).map((s) => {
    const app = appName(s.app);
    return app.toLowerCase() === s.name.toLowerCase() ? quote(s.name) : `${quote(s.name)} (${app})`;
  });
  const stores = [...new Set(under(/^ai_(?:vectorStore|retriever)$/).map((s) => appName(s.app)))];
  const listed = tools.length > 6 ? [...tools.slice(0, 5), `${tools.length - 5} more`] : tools;
  return [
    models.length ? ` The AI model comes from ${join(models)}.` : '',
    listed.length ? ` The AI can use ${join(listed)}.` : '',
    stores.length ? ` It reads from ${join(stores)}.` : '',
    under(/^ai_memory$/).length ? ' It remembers earlier messages.' : '',
  ].join('');
}

function setup(picked: Picked, rows: AccountRow[], gaps: Pack['missing']): Pack['setup'] {
  const on = picked.steps.filter((s) => !s.off);
  const list: Pack['setup'] = [];
  const named = (steps: { name: string }[]) => names(steps.map((s) => s.name));
  if (rows.length) list.push({ head: 'Connect the accounts', text: `The file holds their names, not the sign-ins. In the new n8n, sign in to each one and choose it in these steps: ${rows.map((r) => `${r.short} in ${names(r.usedBy)}`).join('; ')}.` });
  if (gaps.length) list.push({ head: 'Choose an account', text: `${names(gaps.map((g) => g.step))} ${gaps.length > 1 ? 'need' : 'needs'} an account, and the file names none.` });
  const addresses = on.filter((s) => s.webAddress);
  if (addresses.length) list.push({ head: 'Pass on the new web address', text: `${named(addresses)} ${addresses.length > 1 ? 'get' : 'gets'} a new web address in the new n8n. Give it to every system, form or person that used the old one.` });
  const calls = on.filter((s) => s.callsWorkflow);
  if (calls.length) list.push({ head: 'Bring the linked workflows', text: `${named(calls)} ${calls.length > 1 ? 'run' : 'runs'} another workflow. Import that one too, then choose it again in the step.` });
  const variables = [...new Set(on.flatMap((s) => s.variables))].sort();
  if (variables.length) {
    const env = variables.some((v) => v.startsWith('$env.'));
    list.push({ head: 'Set the variables', text: `The steps read ${variables.length > 12 ? `${variables.slice(0, 12).join(', ')} and ${variables.length - 12} more` : join(variables)}. The values are not in the file.${env ? ' For $env, n8n also blocks steps from reading these unless the person who runs the server allows it.' : ''}` });
  }
  // Seen in n8n 3.7.8: Import JSON brings the steps and the lines, not the workflow settings.
  const settings = [
    picked.errorWorkflow ? 'Failures go to another workflow: import that one too, then choose it as the error workflow.' : '',
    picked.timezone ? `Set the timezone to ${picked.timezone}.` : picked.hasSettings && on.some((s) => s.usesTime) ? 'Choose a timezone. The file sets none, and this workflow works with dates or times.' : '',
    picked.otherSettings ? 'Compare the other settings with the old workflow.' : '',
  ].filter(Boolean);
  if (settings.length) list.push({ head: 'Fill in the workflow settings', text: `Importing a file leaves them out. ${settings.join(' ')}` });
  list.push({ head: 'Switch it on', text: 'An imported workflow is off. A run by hand does the real work, so test it with your own address and test data first. Switch the old copy off, then press Publish (older versions have an Active switch).' });
  return list;
}

export function pack(picked: Picked): Pack {
  const { triggers, order, loose } = flow(picked);
  const rows = accounts(picked);
  const gaps = missing(picked);
  const many = triggers.length > 1;
  const begin = triggers.map((i) => {
    const it = picked.steps[i]!;
    if (it.off) return `${quote(it.name)} could start it, but is switched off.`;
    const first = [...new Set(picked.links.filter((l) => l.from === i && l.kind === 'main').map((l) => order.indexOf(l.to) + 1).filter(Boolean))].sort((a, b) => a - b);
    return `${starts(it)}${many && first.length ? ` That leads to step ${join(first.map(String))}.` : ''}`;
  });
  return {
    title: picked.title.text,
    counts: { steps: triggers.length + order.length + loose.length, accounts: rows.length },
    notes: warnings(picked),
    ...(picked.hasSettings ? {} : { unchecked: 'This file carries no settings, so the error workflow and the timezone were not checked. Export the whole workflow to include them.' }),
    accounts: rows,
    missing: gaps,
    starts: [...new Set(begin)].concat(triggers.length ? [] : ['Nothing in this file starts it.']),
    steps: order.map((i) => {
      const it = picked.steps[i]!;
      const what = it.off ? 'is switched off, so it is skipped.' : `${says(it)}.${parts(picked, i)}`;
      return { name: it.name, text: `${what}${route(picked, order, i)}`, known: it.known };
    }),
    ...(loose.length ? { loose: `n8n never reaches ${loose.length > 1 ? 'these steps, so they do' : 'this step, so it does'} not run: ${names(loose.map((i) => picked.steps[i]!.name))}.` } : {}),
    setup: setup(picked, rows, gaps),
  };
}

export const MADE_WITH = `Step names and defaults come from n8n ${N8N}.`;
