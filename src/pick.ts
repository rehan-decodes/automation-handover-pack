/**
 * The safety gate. Everything after this file sees only what is copied out here:
 * names, step types, known operations, account names, web hosts and a few settings.
 * No other value from a step can reach the pack, because it never leaves this file.
 */
import table from './data/defaults.json' with { type: 'json' };
import { isObject, NOTE } from './read.ts';
import type { Json, RawStep, RawWorkflow } from './read.ts';
import { host, safe } from './safe.ts';
import type { Safe } from './safe.ts';

interface Facts {
  resource?: string;
  resources?: Record<string, string>;
  operations?: Record<string, string>;
  operation?: string;
  mode?: string;
  account?: 'always' | { default: string; when: string[] };
}
interface TableStep {
  name: string;
  trigger?: boolean;
  helper?: boolean;
  versions: { of: number[]; facts: Facts }[];
}
const STEPS = new Map(Object.entries(table.steps as unknown as Record<string, TableStep>));
export const N8N = table.n8n[0]!;

export interface Account {
  /** Tells two accounts with a hidden name apart. A plain number, never the id from the file. */
  id: number;
  name: Safe;
}
export interface Step {
  name: string;
  /** The short type, for looking up the words. Empty when the step is not one of n8n's own. */
  type: string;
  app: string;
  known: boolean;
  version: number;
  trigger: boolean;
  /** A part that belongs to an AI step, not a step of its own. */
  helper: boolean;
  off: boolean;
  resource?: string;
  noun?: string;
  operation?: string;
  mode?: string;
  hosts: string[];
  /** The web address, or its host, is only known while the workflow runs. */
  hostWorkedOut: boolean;
  accounts: Account[];
  accountMissing: boolean;
  onError: 'stop' | 'continue' | 'branch';
  webAddress: boolean;
  callsWorkflow: boolean;
  usesTime: boolean;
  variables: string[];
}
export interface Link {
  from: number;
  to: number;
  kind: string;
  output: number;
}
export interface Picked {
  title: Safe;
  steps: Step[];
  links: Link[];
  hasSettings: boolean;
  errorWorkflow: boolean;
  timezone?: string;
  /** The file sets something else in the workflow settings, such as a time limit. */
  otherSettings: boolean;
}

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' && !value.startsWith('=') ? value : undefined);
const TIMED = new Set(['scheduleTrigger', 'cron', 'dateTime', 'interval']);
const NEW_ADDRESS = new Set(['webhook', 'formTrigger', 'chatTrigger', 'mcpTrigger']);
const CALLS = new Set(['executeWorkflow', 'toolWorkflow', 'retrieverWorkflow']);

/** Follows every string in a step, without recursion so a deep file cannot break it. */
function strings(start: unknown): string[] {
  const found: string[] = [];
  const queue: unknown[] = [start];
  while (queue.length) {
    const value = queue.pop();
    if (typeof value === 'string') found.push(value);
    else if (Array.isArray(value)) for (const v of value) queue.push(v);
    else if (isObject(value)) for (const v of Object.values(value)) queue.push(v);
  }
  return found;
}

/** `n8n-nodes-base.gmailTool` is the Gmail step, offered to an AI step as a tool. */
function find(type: string): { step?: TableStep; tool: boolean; type: string } {
  const own = STEPS.get(type);
  if (own) return { step: own, tool: false, type };
  const plain = type.replace(/(?:Hitl)?Tool$/, '');
  const base = plain === type ? undefined : STEPS.get(plain);
  return base ? { step: base, tool: true, type: plain } : { tool: false, type };
}

function pickStep(raw: RawStep, ids: Map<string, number>): Step {
  const { step, tool, type } = find(raw.type);
  const short = type.replace(/^.*\./, '');
  const parameters: Json = isObject(raw.parameters) ? raw.parameters : {};
  const said: unknown = Array.isArray(raw.typeVersion) ? raw.typeVersion[0] : (raw.typeVersion ?? 1);
  const version = typeof said === 'number' ? said : NaN;
  // A version the table does not hold gets no default: the default may have changed.
  const facts = step?.versions.find((v) => v.of.includes(version))?.facts;
  const newest = step?.versions.at(-1)?.facts;

  const saidResource = 'resource' in parameters;
  const resource = saidResource ? text(parameters.resource) : facts?.resource;
  const noun = resource === undefined ? undefined : (facts ?? newest)?.resources?.[resource];
  const saidOperation = 'operation' in parameters;
  const operation = saidOperation ? text(parameters.operation) : resource === undefined ? facts?.operation : facts?.operations?.[resource];

  const accounts: Account[] = [];
  if (isObject(raw.credentials)) {
    for (const [key, value] of Object.entries(raw.credentials)) {
      const name = isObject(value) ? value.name : value;
      if (/^[A-Za-z][A-Za-z0-9]{1,60}$/.test(key)) {
        const real = `${key}|${JSON.stringify([isObject(value) ? value.id : '', name])}`;
        if (!ids.has(real)) ids.set(real, ids.size + 1);
        accounts.push({ id: ids.get(real)!, name: safe(typeof name === 'string' ? name : '') });
      }
    }
  }
  let needs = false;
  if (short === 'httpRequest') {
    needs = facts?.account && facts.account !== 'always' ? signs(facts.account, parameters) : ['predefinedCredentialType', 'genericCredentialType'].includes(text(parameters.authentication) ?? '');
  } else if (facts?.account) needs = facts.account === 'always' || signs(facts.account, parameters);

  const all = strings(parameters);
  const hosts = new Set<string>();
  let hostWorkedOut = false;
  if (short === 'httpRequest' || short === 'graphql') {
    const address = parameters.url ?? parameters.endpoint;
    // The host must be written out in full. A part worked out while it runs is left out.
    const fixed = typeof address === 'string' ? /^=?\s*(https?:\/\/[^/?#{}\s]+)(?=[/?#]|$)/i.exec(address)?.[1] : undefined;
    const found = fixed && host(fixed);
    if (found) hosts.add(found);
    else hostWorkedOut = typeof address === 'string' && address.includes('{{');
  }
  const variables = new Set<string>();
  let usesTime = TIMED.has(short);
  for (const value of all) {
    if (/\$(?:now|today)\b|\bDateTime\.|\bnew Date\(/.test(value)) usesTime = true;
    for (const m of value.matchAll(/\$(env|vars)(?:\.([A-Za-z_]\w{0,60})|\[\s*['"]([A-Za-z_]\w{0,60})['"]\s*\])/g)) {
      const name = safe((m[2] ?? m[3])!);
      if (!name.hidden) variables.add(`$${m[1]}.${name.text}`);
    }
  }
  const onError = raw.onError === 'continueErrorOutput' ? 'branch' : raw.onError === 'continueRegularOutput' || (raw.onError === undefined && raw.continueOnFail === true) ? 'continue' : 'stop';

  return {
    name: safe(raw.name).text || 'Step without a name',
    type: step ? short : '',
    app: step ? step.name : (safe(raw.type.replace(/^.*\./, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2'), 40).text || 'an unknown step').replace(/^./, (c) => c.toUpperCase()),
    known: Boolean(step),
    version: Number.isFinite(version) ? version : 0,
    trigger: Boolean(step?.trigger) || (!step && /trigger$/i.test(raw.type)),
    helper: Boolean(step?.helper) || tool,
    off: raw.disabled === true,
    ...(resource !== undefined && noun !== undefined ? { resource, noun } : {}),
    ...(operation !== undefined ? { operation } : {}),
    ...(facts?.mode !== undefined ? { mode: text(parameters.mode) ?? facts.mode } : {}),
    hosts: [...hosts],
    hostWorkedOut,
    accounts,
    accountMissing: needs && !accounts.length,
    onError,
    webAddress: NEW_ADDRESS.has(short),
    callsWorkflow: CALLS.has(short),
    usesTime,
    variables: [...variables],
  };
}

function signs(account: { default: string; when: string[] }, parameters: Json): boolean {
  const chosen = 'authentication' in parameters ? parameters.authentication : account.default;
  return typeof chosen === 'string' && account.when.includes(chosen);
}

function pickLinks(connections: unknown, steps: RawStep[]): Link[] {
  if (!isObject(connections)) return [];
  const at = new Map<string, number>();
  steps.forEach((s, i) => at.has(s.name) || at.set(s.name, i));
  const links: Link[] = [];
  const seen = new Set<string>();
  for (const [name, kinds] of Object.entries(connections)) {
    const from = at.get(name);
    if (from === undefined || !isObject(kinds)) continue;
    for (const [kind, outputs] of Object.entries(kinds)) {
      if (!/^(main|ai_[A-Za-z]+)$/.test(kind) || !Array.isArray(outputs)) continue;
      outputs.forEach((targets, output) => {
        if (!Array.isArray(targets)) return;
        for (const target of targets) {
          const to = isObject(target) && typeof target.node === 'string' ? at.get(target.node) : undefined;
          const id = `${from} ${to} ${kind} ${output}`;
          if (to === undefined || seen.has(id)) continue;
          seen.add(id);
          links.push({ from, to, kind, output });
        }
      });
    }
  }
  return links;
}

const isZone = (value: string) => {
  if (!/^[A-Za-z]+(?:[/_+-][A-Za-z0-9]+)*$/.test(value)) return false;
  try {
    return Boolean(new Intl.DateTimeFormat('en', { timeZone: value }));
  } catch {
    return false;
  }
};

export function pick(raw: RawWorkflow): Picked {
  const rawSteps = raw.nodes.filter((n) => n.type !== NOTE);
  const ids = new Map<string, number>();
  const steps = rawSteps.map((s) => pickStep(s, ids));
  const links = pickLinks(raw.connections, rawSteps);
  // Whatever feeds a step through an AI connection is a part of that step.
  for (const link of links) if (link.kind !== 'main') steps[link.from]!.helper = true;
  const settings = isObject(raw.settings) ? raw.settings : undefined;
  // n8n itself treats DEFAULT, an empty value and an expression as "none set".
  const error = text(settings?.errorWorkflow);
  const zone = text(settings?.timezone);
  return {
    title: safe(typeof raw.name === 'string' ? raw.name : ''),
    steps,
    links,
    hasSettings: settings !== undefined,
    otherSettings: Object.keys(settings ?? {}).some((key) => !['executionOrder', 'binaryMode', 'availableInMCP', 'errorWorkflow', 'timezone'].includes(key)),
    errorWorkflow: error !== undefined && error !== 'DEFAULT',
    ...(zone !== undefined && zone !== 'DEFAULT' && isZone(zone) ? { timezone: zone } : {}),
  };
}
