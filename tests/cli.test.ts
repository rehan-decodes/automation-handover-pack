import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { fixture, markdownOf } from './helpers.ts';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const run = (...args: string[]) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [at('../cli/index.ts'), ...args], { encoding: 'utf8' });
  return { status, stdout, stderr };
};
test.each(['bakery-lead', 'bakery-orders'])('%s: the same Markdown as the page', (name) => expect(run(at(`fixtures/${name}.json`))).toEqual({ status: 0, stdout: markdownOf(fixture(name)), stderr: '' }));
test('no file: how to use it', () => expect(run()).toMatchObject({ status: 0, stderr: '', stdout: expect.stringContaining('node cli/index.ts workflow.json > handover.md') }));
test('one line and exit code 1 when it fails', () => {
  expect(run('nowhere.json')).toEqual({ status: 1, stdout: '', stderr: 'I could not open nowhere.json.\n' });
  expect(run(at('../package.json'))).toEqual({ status: 1, stdout: '', stderr: 'This is JSON, but not a workflow. It has no steps.\n' });
  expect(run('a.json', 'b.json').status).toBe(1);
});
