import type { Picked } from './pick.ts';
import { names } from './text.ts';

/** Only three checks, and only when the file itself shows the answer. */
export function warnings(picked: Picked): string[] {
  const found: string[] = [];
  const running = picked.steps.filter((s) => !s.off);
  const handlesErrors = running.some((s) => s.type === 'errorTrigger');
  if (picked.hasSettings && !picked.errorWorkflow && !handlesErrors) {
    found.push('Nobody is told when this workflow fails. No error workflow is set, so a failure only shows in the Executions list in n8n.');
  }
  const quiet = picked.steps.flatMap((s, i) => {
    if (s.off || s.onError === 'stop') return [];
    // An error path that leads somewhere is a plan, not a silence.
    if (s.onError === 'branch' && errorTargets(picked, i).length) return [];
    return [s.name];
  });
  if (quiet.length) {
    const many = quiet.length > 1;
    found.push(`${names(quiet)} ${many ? 'are' : 'is'} set to carry on after an error. If ${many ? 'one of them' : 'it'} fails, the run can still show as finished.`);
  }
  if (picked.hasSettings && picked.timezone === undefined && running.some((s) => s.usesTime)) {
    found.push('It works with dates or times, but the file sets no timezone. n8n then uses the timezone of its server, or New York time when that is not set either.');
  }
  return found;
}

/** Outputs a step has besides the one for errors, or undefined when that depends on its settings. */
export function normalOutputs(type: string): number | undefined {
  if (type === 'if' || type === 'splitInBatches') return 2;
  if (type === 'switch' || type === 'textClassifier' || type === 'sentimentAnalysis' || type === 'compareDatasets' || type === 'guardrails' || type === '') return undefined;
  return 1;
}

/** Which output carries the errors, when the step has one. */
export function errorOutput(picked: Picked, step: number): number | undefined {
  if (picked.steps[step]!.onError !== 'branch') return undefined;
  // The error path is always the last output, so with an unknown number of outputs only a later one counts.
  return normalOutputs(picked.steps[step]!.type) ?? Math.max(1, ...picked.links.filter((l) => l.from === step && l.kind === 'main').map((l) => l.output));
}

export function errorTargets(picked: Picked, step: number): number[] {
  const at = errorOutput(picked, step);
  return at === undefined ? [] : picked.links.filter((l) => l.from === step && l.kind === 'main' && l.output === at).map((l) => l.to);
}
