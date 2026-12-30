/** Makes a copy of the workflow file that is safer to send, and a list of what a person still has to read. */
import { isObject, NOTE } from './read.ts';
import type { Json, RawWorkflow } from './read.ts';
import { EMAIL, KEYS, safe } from './safe.ts';
import { quote } from './text.ts';

export interface Cleaned {
  json: string;
  removed: string[];
  /** Places, never values. */
  review: { place: string; steps: string[] }[];
}

export const PROMISE = 'Cleaned, not guaranteed clean. Read these places yourself before you send the file.';
export const GONE = 'REMOVED';

const STRONG = /^(?:.*[-_ ])?(?:authorization|api[-_ ]?key|apikey|(?:access|auth|bearer|refresh|api|bot|secret)[-_ ]?token|token|secret|password|passwd|pwd|cookie)$/i;
/** Words that mean a key in a header or an address, but often something harmless elsewhere. */
const WEAK = /^(?:.*[-_ ])?(?:key|auth|pass|signature|sig|session(?:[-_ ]?id)?|code)$/i;
const camel = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1_$2');
const isSecretName = (name: string, path: string[] = []) => STRONG.test(camel(name)) || (/^(?:header|query)/i.test(path[0] ?? '') && WEAK.test(camel(name)));
const isExpression = (value: string) => value.startsWith('=') && value.includes('{{');
const PHONE = /\+\d[\d ()-]{7,}\d/;
const ORDER = ['a web address', 'the headers', 'the query', 'the body text', 'the code', 'a field with a name like "token" or "password"', 'the note on the step', 'an email address', 'a phone number', 'the account name', 'notes on the canvas', 'the description'];

/** What a person should look at in one text, or nothing. */
function place(path: string[], value: string, code: boolean): string | undefined {
  const last = [...path].reverse().find((p) => !/^\d+$/.test(p) && p !== 'value') ?? '';
  const inside = path.join('.').toLowerCase();
  if (code) return 'the code';
  if (/\?[^\s{]*=/.test(value) || /:\/\/[^/\s]+\/\S/.test(value)) return 'a web address';
  if (inside.includes('header')) return 'the headers';
  if (inside.includes('query') && !/^=?\s*(?:select|insert|update|delete|with)\b/i.test(value)) return 'the query';
  if (/body|json/i.test(last)) return 'the body text';
  if (value.match(EMAIL)) return 'an email address';
  if (PHONE.test(value)) return 'a phone number';
  if (isSecretName(last) && value !== GONE) return 'a field with a name like "token" or "password"';
  return undefined;
}

export function clean(raw: RawWorkflow): Cleaned {
  const copy = structuredClone(raw) as RawWorkflow;
  const removed: string[] = [];
  const review = new Map<string, Set<string>>();
  const note = (step: string, where: string) => (review.get(where) ?? review.set(where, new Set()).get(where)!).add(step);

  const saved = isObject(copy.pinData) ? Object.keys(copy.pinData).length : 0;
  if (saved) removed.push(`Saved sample data of ${saved} ${saved === 1 ? 'step' : 'steps'}. It often holds real customers.`);
  delete copy.pinData;
  if (copy.staticData !== undefined && copy.staticData !== null) removed.push('What the workflow remembered between runs.');
  delete copy.staticData;
  if (isObject(copy.meta) && 'instanceId' in copy.meta) removed.push('The id of the n8n it came from.');
  for (const key of ['meta', 'id', 'versionId', 'activeVersionId', 'activeVersion', 'versionCounter', 'triggerCount', 'shared', 'homeProject', 'usedCredentials', 'scopes', 'tags', 'createdAt', 'updatedAt', 'startedAt', 'isArchived', 'parentFolder', 'parentFolderId']) delete copy[key];
  copy.active = false;

  const keys = new Set<string>();
  let fields = 0;
  const scrub = (value: string, step: string): string => {
    let out = value;
    for (const shape of KEYS) out = out.replace(shape, () => (keys.add(step), GONE));
    return out.replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^/\s:@{}]+:[^/\s@{}]+@/gi, (_, start: string) => (keys.add(step), `${start}${GONE}@`));
  };

  // Walks with a list, not with recursion, so a very deep file cannot stop it.
  const walk = (holder: Json, step: string, code: (path: string[]) => boolean) => {
    const queue: { at: Json | unknown[]; path: string[] }[] = [{ at: holder, path: [] }];
    while (queue.length) {
      const { at, path } = queue.pop()!;
      // { name: 'X-Api-Key', value: '...' } is how n8n keeps headers and query fields.
      if (isObject(at) && typeof at.name === 'string' && isSecretName(at.name, path) && typeof at.value === 'string' && at.value && !isExpression(at.value) && at.value !== GONE) {
        at.value = GONE;
        fields++;
        keys.add(step);
      }
      for (const [key, value] of Object.entries(at)) {
        const here = path.length < 40 ? [...path, key] : path;
        if (typeof value === 'object' && value !== null) queue.push({ at: value as Json, path: here });
        else if (typeof value === 'string' && value) {
          const next = scrub(value, step);
          if (next !== value) (at as Json)[key] = next;
          const where = place(here, next, code(here));
          if (where) note(step, where);
        }
      }
    }
  };

  copy.nodes.forEach((node, i) => {
    const step = node.type === NOTE ? 'A note on the canvas' : safe(node.name).text || `Step ${i + 1}`;
    const kind = node.type.replace(/^.*\./, '');
    if (isObject(node.parameters)) {
      if (node.type === NOTE) {
        if (typeof node.parameters.content === 'string') node.parameters.content = scrub(node.parameters.content, step);
        note('', 'notes on the canvas');
      } else walk(node.parameters, step, (path) => /^(?:jsCode|pythonCode|functionCode|code|command)$/.test(path.at(-1) ?? '') || (kind === 'toolCode' && path.at(-1) !== 'name'));
    }
    if (typeof node.notes === 'string' && node.notes) {
      node.notes = scrub(node.notes, step);
      note(step, 'the note on the step');
    }
    if (isObject(node.credentials)) for (const c of Object.values(node.credentials)) if (isObject(c) && typeof c.name === 'string' && safe(c.name).hidden) note(step, 'the account name');
  });
  if (typeof copy.description === 'string' && copy.description) {
    copy.description = scrub(copy.description, 'Description');
    note('', 'the description');
  }
  if (keys.size) removed.push(`Text that looks like a key, in ${[...keys].map(quote).join(', ')}.${fields ? ' Header and query fields with names like "Authorization" were emptied too.' : ''} Put these keys in an n8n credential, and change them if this file was sent before.`);

  return {
    json: `${JSON.stringify(copy, null, 2)}\n`,
    removed,
    review: ORDER.filter((place) => review.has(place)).map((place) => ({ place, steps: [...review.get(place)!].filter(Boolean) })),
  };
}
