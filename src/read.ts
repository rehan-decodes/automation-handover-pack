/** Opens the text of a workflow file and checks its shape. Says in plain words what is wrong when it is not one. */

export type Json = Record<string, unknown>;
export interface RawStep extends Json {
  name: string;
  type: string;
}
export interface RawWorkflow extends Json {
  nodes: RawStep[];
}
export type Read = { workflow: RawWorkflow } | { problem: string };

export const LIMIT = 5 * 1024 * 1024;
export const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
export const NOTE = 'n8n-nodes-base.stickyNote';

export function read(text: string): Read {
  if (!text.trim()) return { problem: 'There is nothing here yet. Paste the text of a workflow, or choose a file.' };
  if (text.length > LIMIT) return { problem: 'This file is larger than 5 MB. Saved sample data is the usual reason: remove it in n8n and export again.' };
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { problem: 'This is not a workflow file. In n8n, open the workflow menu and choose Export JSON (older versions say Download).' };
  }
  if (Array.isArray(data)) {
    if (data.length !== 1) return { problem: `This file holds ${data.length} workflows. Open them one at a time.` };
    data = data[0];
  }
  if (!isObject(data) || !Array.isArray(data.nodes)) return { problem: 'This is JSON, but not a workflow. It has no steps.' };
  const steps = data.nodes.filter((n): n is RawStep => isObject(n) && typeof n.type === 'string' && typeof n.name === 'string');
  if (!steps.length) return { problem: 'This is JSON, but not a workflow. It has no steps.' };
  if (steps.every((n) => n.type === NOTE)) return { problem: 'This workflow holds only notes, and no steps to describe.' };
  return { workflow: { ...data, nodes: steps } };
}
