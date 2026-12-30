#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { markdown } from '../src/markdown.ts';
import { pack } from '../src/pack.ts';
import { pick } from '../src/pick.ts';
import { read } from '../src/read.ts';

const USAGE = `Writes the first draft of a handover page for a workflow made in n8n.

  node cli/index.ts workflow.json > handover.md

The Markdown is the same as the page makes in the browser. Nothing is sent anywhere.`;

const fail = (line: string) => {
  process.stderr.write(`${line}\n`);
  process.exitCode = 1;
};

const args = process.argv.slice(2);
if (!args.length || args.includes('--help') || args.includes('-h')) process.stdout.write(`${USAGE}\n`);
else if (args.length > 1) fail('Give one workflow file at a time.');
else {
  let text: string | undefined;
  try {
    text = readFileSync(args[0]!, 'utf8');
  } catch {
    fail(`I could not open ${args[0]}.`);
  }
  if (text !== undefined) {
    const found = read(text);
    if ('problem' in found) fail(found.problem);
    else process.stdout.write(markdown(pack(pick(found.workflow))));
  }
}
