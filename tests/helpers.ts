import { readFileSync } from 'node:fs';
import { markdown } from '../src/markdown.ts';
import type { Filled } from '../src/markdown.ts';
import { pack } from '../src/pack.ts';
import type { Pack } from '../src/pack.ts';
import { pick } from '../src/pick.ts';
import { read } from '../src/read.ts';
import type { Json, RawWorkflow } from '../src/read.ts';

export const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8');
export function opened(text: string): RawWorkflow {
  const found = read(text);
  if ('problem' in found) throw new Error(found.problem);
  return found.workflow;
}
export const packOf = (workflow: Json | string): Pack => pack(pick(opened(typeof workflow === 'string' ? workflow : JSON.stringify(workflow))));
export const markdownOf = (workflow: Json | string, filled?: Filled) => markdown(packOf(workflow), filled);

const LANG = '@n8n/n8n-nodes-langchain.';
/** `gmail` is n8n's own step, `@agent` an AI one, and anything with a dot is written out in full. */
export const step = (name: string, type: string, extra: Json = {}): Json => ({
  name,
  type: type.startsWith('@') && !type.includes('.') ? LANG + type.slice(1) : type.includes('.') ? type : `n8n-nodes-base.${type}`,
  typeVersion: 1,
  position: [0, 0],
  parameters: {},
  ...extra,
});
/** `['A', 'B']`, `['If', 'No', 1]` for the second output, `['Model', 'Agent', 0, 'ai_languageModel']` for an AI part. */
export type Wire = [from: string, to: string, output?: number, kind?: string];
export function workflow(nodes: Json[], wires: Wire[] = [], more: Json = {}): Json {
  const connections: Record<string, Record<string, { node: string; type: string; index: number }[][]>> = {};
  for (const [from, to, output = 0, kind = 'main'] of wires) {
    const outs = ((connections[from] ??= {})[kind] ??= []);
    while (outs.length <= output) outs.push([]);
    outs[output]!.push({ node: to, type: kind, index: 0 });
  }
  return { name: 'Invented', nodes, connections, settings: { executionOrder: 'v1' }, active: false, ...more };
}
/** A straight line: each step leads to the next. */
export const line = (nodes: Json[], more: Json = {}) => workflow(nodes, nodes.slice(1).map((n, i): Wire => [String(nodes[i]!.name), String(n.name)]), more);
