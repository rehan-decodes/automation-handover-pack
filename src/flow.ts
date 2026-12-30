/** The order the steps run in, and which step follows which. */
import type { Picked } from './pick.ts';
import { join } from './text.ts';
import { errorOutput } from './warnings.ts';

export interface Flow {
  triggers: number[];
  /** Step indexes in reading order. A step's number is its place here, plus one. */
  order: number[];
  loose: number[];
}

export function flow(picked: Picked): Flow {
  const { steps, links } = picked;
  // An AI model or tool wired like an ordinary step is a line n8n cannot follow. It drops that line on import.
  const main = links.filter((l) => l.kind === 'main' && !steps[l.from]!.helper && !steps[l.to]!.helper);
  const next = new Map<number, number[]>();
  // A loop puts "all done" first. People read the loop itself first.
  const place = (l: { from: number; output: number }) => (steps[l.from]!.type === 'splitInBatches' && steps[l.from]!.version >= 3 ? 1 - l.output : l.output);
  for (const link of [...main].sort((a, b) => place(a) - place(b))) {
    const list = next.get(link.from) ?? [];
    if (!list.includes(link.to)) list.push(link.to);
    next.set(link.from, list);
  }
  const all = steps.map((_, i) => i);
  const triggers = all.filter((i) => steps[i]!.trigger && !steps[i]!.helper);
  const normal = all.filter((i) => !steps[i]!.trigger && !steps[i]!.helper);
  const fed = new Set(main.map((l) => l.to));
  const heads = triggers.length ? triggers : normal.filter((i) => !fed.has(i));

  // Depth first, then reversed: every step comes after the ones that lead to it, and the first path comes first.
  const seen = new Set<number>();
  const done: number[] = [];
  const walk = (start: number) => {
    if (seen.has(start)) return;
    seen.add(start);
    const stack = [{ at: start, left: [...(next.get(start) ?? [])] }];
    while (stack.length) {
      const top = stack.at(-1)!;
      const to = top.left.pop();
      if (to === undefined) {
        done.push(top.at);
        stack.pop();
      } else if (!seen.has(to)) {
        seen.add(to);
        stack.push({ at: to, left: [...(next.get(to) ?? [])] });
      }
    }
  };
  for (const head of [...heads].reverse()) walk(head);
  if (!triggers.length) for (const i of [...normal].reverse()) walk(i);
  const order = done.reverse().filter((i) => !steps[i]!.trigger && !steps[i]!.helper);
  const attached = new Set(links.filter((l) => l.kind !== 'main').map((l) => l.from));
  const loose = all.filter((i) => !steps[i]!.trigger && !order.includes(i) && !attached.has(i));
  return { triggers, order, loose };
}

const step = (numbers: number[]) => (numbers.length === 1 ? `step ${numbers[0]}` : `steps ${join(numbers.map(String))}`);

/** What comes after a step, only where the numbers alone would mislead. */
export function route(picked: Picked, order: number[], index: number): string {
  const { steps } = picked;
  const it = steps[index]!;
  const number = (i: number) => order.indexOf(i) + 1;
  const mine = number(index);
  const outs = picked.links.filter((l) => l.from === index && l.kind === 'main' && number(l.to));
  const at = (output: number) => [...new Set(outs.filter((l) => l.output === output).map((l) => number(l.to)))].sort((a, b) => a - b);
  const errors = errorOutput(picked, index);
  const failed = errors === undefined ? [] : at(errors);
  const onFail = failed.length ? ` If it fails, ${step(failed)} ${failed.length > 1 ? 'are' : 'is'} next.` : '';
  const goes = (to: number[]) => `${step(to)} ${to.length > 1 ? 'are' : 'is'} next`;

  if (it.off) {
    const to = at(0);
    return to.length && (to.length > 1 || to[0] !== mine + 1) ? ` Then ${step(to)}.` : '';
  }
  if (it.type === 'if') {
    const [yes, no] = [at(0), at(1)];
    if (!yes.length && !no.length) return onFail;
    return ` If the answer is yes, ${yes.length ? goes(yes) : 'it ends there'}. If not, ${no.length ? goes(no) : 'it ends there'}.${onFail}`;
  }
  if (it.type === 'splitInBatches' && it.version >= 2) {
    const [done, loop] = it.version >= 3 ? [at(0), at(1)] : [at(1), at(0)];
    return `${loop.length ? ` For each batch, ${goes(loop)}.` : ''}${done.length ? ` When all are done, ${goes(done)}.` : ''}`;
  }
  const normal = outs.filter((l) => l.output !== errors);
  const to = [...new Set(normal.map((l) => number(l.to)))].sort((a, b) => a - b);
  const paths = new Set(normal.map((l) => l.output)).size;
  if (to.length && String(to) === String(failed)) return ` It goes on to ${step(to)}, even if it fails.`;
  if (!to.length) return `${mine < order.length ? ' This path ends here.' : ''}${onFail}`;
  if (paths > 1) return ` Next comes step ${join(to.map(String), 'or')}, depending on the item.${onFail}`;
  if (to.length === 1 && to[0] === mine + 1) return onFail;
  return to.length === 1 && to[0]! <= mine ? ` Then back to ${step(to)}.${onFail}` : ` Then ${step(to)}.${onFail}`;
}
