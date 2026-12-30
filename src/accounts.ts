import type { Picked } from './pick.ts';
import { appName } from './sentences.ts';

export interface AccountRow {
  /** Stays the same for the same file, so a filled-in owner box finds its row again. */
  id: string;
  name: string;
  /** The name without the reason why it was left out. */
  short: string;
  app: string;
  usedBy: string[];
}

export function accounts(picked: Picked): AccountRow[] {
  const rows = new Map<string, Omit<AccountRow, 'short'> & { why?: 'email' | 'key' }>();
  for (const step of picked.steps) {
    for (const account of step.accounts) {
      const id = String(account.id);
      const app = appName(step.app);
      const row = rows.get(id);
      if (!row) rows.set(id, { id, name: account.name.text, app, usedBy: [step.name], ...(account.name.hidden ? { why: account.name.hidden } : {}) });
      else {
        if (!row.usedBy.includes(step.name)) row.usedBy.push(step.name);
        if (!row.app.split(', ').includes(app)) row.app += `, ${app}`;
      }
    }
  }
  const nameless = new Map<string, number>();
  const all = [...rows.values()];
  return all.map(({ why, ...row }) => {
    if (!why && row.name) return { ...row, short: row.name };
    const twins = all.filter((r) => (r.why || !r.name) && r.app === row.app).length;
    const number = (nameless.get(row.app) ?? 0) + 1;
    nameless.set(row.app, number);
    const short = `${row.app} account${twins > 1 ? ` ${number}` : ''}`;
    const reason = why === 'email' ? ' (name left out: it holds an email address)' : why === 'key' ? ' (name left out: it looks like a key)' : ' (it has no name)';
    return { ...row, name: short + reason, short };
  });
}

export const missing = (picked: Picked) => picked.steps.filter((s) => s.accountMissing && !s.off).map((s) => ({ step: s.name, app: appName(s.app) }));
