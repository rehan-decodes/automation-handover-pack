import type { Step } from './pick.ts';
import { ACTIONS, ALWAYS, EXACT, MESSAGE, MODES, NOUNS, PART, PLAIN, ROW_APPS, ROWS, STARTS, WHOLE } from './words.ts';

const OTHER = "(not one of n8n's own steps)";

/** "OpenAI Chat Model" and "Stripe Trigger" are n8n's names for a part. People know the app. */
export function appName(name: string): string {
  if (name === 'Data table') return 'n8n data tables';
  if (name === 'HTTP Request') return 'Web service';
  if (name === 'Send Email') return 'Email server';
  return name
    .replace(/\s*\((?:Beta|internal|IMAP|Google Search|Formerly Twitter|n8n training|Split in Batches|Set)\)/g, '')
    .replace(/^Embeddings\s+/, '')
    .replace(/\s+(?:Trigger|Chat Model|Inference Model|Model|Embeddings|Vector Store|Chat Memory|Tool)$/, '')
    .replace(/^Reranker\s+/, '');
}

const VOWEL = /^(?:[aeio]|u(?!ni|se|r[il]))/i;
const SPOKEN_VOWEL = /^(?:[AEFHILMNORSX](?![a-z])|MMS|SMS|FAQ)/;
const withArticle = (noun: string) => `${(/^[A-Z]{2,}\b/.test(noun) ? SPOKEN_VOWEL.test(noun) : VOWEL.test(noun)) ? 'an' : 'a'} ${noun}`;
const plural = (noun: string) => (/(?:[^aeiou])y$/.test(noun) ? `${noun.slice(0, -1)}ies` : /(?:s|x|z|ch|sh)$/.test(noun) ? `${noun}es` : `${noun}s`);

/** "Database Page" to "database page", or nothing when the word would read wrong. */
function nounOf(label: string | undefined): string | undefined {
  if (label === undefined) return undefined;
  if (label in NOUNS) return NOUNS[label];
  if (!/^[A-Za-z][A-Za-z -]{1,28}$/.test(label)) return undefined;
  if (/[^s]s$/.test(label) && !/(?:us|is|as)$/.test(label)) return undefined;
  if (/(?:ing|ics|ware|media|data|info|information|content|history|analysis|model)$/i.test(label)) return undefined;
  return label
    .split(' ')
    .map((word) => (/^[A-Z]{2,}|[a-z][A-Z]/.test(word) ? word : word.toLowerCase()))
    .join(' ');
}

/** What one step does, without its name: `adds a row in Google Sheets`. */
export function says(step: Step): string {
  const app = appName(step.app);
  const uses = step.known ? `uses ${app}` : `uses ${app} ${OTHER}`;
  if (!step.known) return uses;
  const own = <T>(words: Record<string, T>, key: string): T | undefined => (Object.hasOwn(words, key) ? words[key] : undefined);

  if (step.type === 'httpRequest' || step.type === 'graphql') {
    if (step.hosts.length) return `calls the web service at ${step.hosts.join(', ')}`;
    return step.hostWorkedOut ? 'calls a web address that is worked out while it runs' : 'calls another web service';
  }
  const always = own(ALWAYS, step.type);
  if (always) return step.operation === 'sendAndWait' ? 'asks a person by email and waits for the answer' : always;
  if (step.mode !== undefined) return own(MODES, step.mode)?.replaceAll('{}', app) ?? uses;
  if (step.operation === undefined) return uses;

  const exact = own(EXACT, [step.type, step.resource, step.operation].filter((p) => p !== undefined).join('|'));
  if (exact) return exact;
  let words: string | undefined;
  if (own(ROW_APPS, step.type)?.includes(step.resource ?? '')) words = own(ROWS, step.operation);
  if (!words && step.resource && /^message$/i.test(step.noun ?? '')) words = own(MESSAGE, step.operation);
  const noun = nounOf(step.noun);
  const clear = noun && !WHOLE.has(step.operation) && (!/^(?:add|remove)$/.test(step.operation) || PART.test(noun));
  if (!words && noun && clear) words = own(ACTIONS, step.operation)?.replace('{a}', withArticle(noun)).replace('{s}', plural(noun));
  words ??= own(PLAIN, step.operation);
  return words?.replaceAll('{}', app) ?? uses;
}

/** How the workflow starts, for one trigger. */
export function starts(step: Step): string {
  if (Object.hasOwn(STARTS, step.type)) return STARTS[step.type]!;
  return `Starts when something happens in ${appName(step.app)}${step.known ? '' : ` ${OTHER}`}.`;
}
