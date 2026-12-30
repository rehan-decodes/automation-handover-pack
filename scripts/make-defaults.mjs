// Reads names and default choices of every built-in step from the published n8n packages.
// Usage: npm run defaults -- 3.7.8 2.50.22 1.123.113
// The first version wins. Older ones only add steps, or step versions, that the first one no longer has.
// Only facts are kept (names, default values, which sign-in needs an account). No n8n code or help text is copied.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const releases = process.argv.slice(2);
if (!releases.length || releases.some((r) => !/^\d+\.\d+\.\d+$/.test(r))) {
  console.error('Give n8n versions, newest first, for example: npm run defaults -- 3.7.8 2.50.22 1.123.113');
  process.exit(1);
}

const packages = { 'n8n-nodes-base': 'nodes-base', '@n8n/n8n-nodes-langchain': '@n8n/nodes-langchain' };

async function versionInRelease(n8n, folder) {
  const url = `https://raw.githubusercontent.com/n8n-io/n8n/n8n@${n8n}/packages/${folder}/package.json`;
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  return (await answer.json()).version;
}

async function readNodes(name, version) {
  const url = `https://registry.npmjs.org/${name}/-/${name.replace(/^.*\//, '')}-${version}.tgz`;
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  const dir = mkdtempSync(join(tmpdir(), 'handover-'));
  try {
    writeFileSync(join(dir, 'package.tgz'), Buffer.from(await answer.arrayBuffer()));
    execFileSync('tar', ['-xzf', 'package.tgz', 'package/dist/types/nodes.json'], { cwd: dir });
    return JSON.parse(readFileSync(join(dir, 'package/dist/types/nodes.json'), 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const list = (value) => (Array.isArray(value) ? value : [value]);

/** The show and hide rules n8n uses to decide whether a field applies. `null` means "depends on something else". */
function applies(rules, known) {
  const test = (wanted, have) =>
    list(wanted).some((w) => {
      if (w === null || typeof w !== 'object' || !('_cnd' in w)) return w === have;
      const [[op, value]] = Object.entries(w._cnd);
      if (op === 'eq') return have === value;
      if (op === 'not') return have !== value;
      if (op === 'gte') return have >= value;
      if (op === 'gt') return have > value;
      if (op === 'lte') return have <= value;
      if (op === 'lt') return have < value;
      if (op === 'between') return have >= value.from && have <= value.to;
      return false;
    });
  let unsure = false;
  for (const [key, wanted] of Object.entries(rules?.show ?? {})) {
    if (!(key in known)) unsure = true;
    else if (!test(wanted, known[key])) return false;
  }
  for (const [key, wanted] of Object.entries(rules?.hide ?? {})) {
    if (!(key in known)) unsure = true;
    else if (test(wanted, known[key])) return false;
  }
  return unsure ? null : true;
}

/** The one definition of a field that applies, or undefined when that is not certain. */
function field(node, name, known) {
  const found = node.properties.filter((p) => p.name === name && applies(p.displayOptions, known) !== false);
  return found.length === 1 && applies(found[0].displayOptions, known) === true ? found[0] : undefined;
}

function facts(node, version) {
  const known = { '@version': version };
  const out = {};
  const resource = field(node, 'resource', known);
  if (resource?.options) {
    out.resource = resource.default;
    out.resources = Object.fromEntries(resource.options.filter((o) => 'value' in o).map((o) => [o.value, o.name]));
    out.operations = {};
    for (const value of Object.keys(out.resources)) {
      const operation = field(node, 'operation', { ...known, resource: value });
      if (typeof operation?.default === 'string' && operation.default) out.operations[value] = operation.default;
    }
  } else {
    const operation = field(node, 'operation', known);
    if (typeof operation?.default === 'string' && operation.default) out.operation = operation.default;
  }
  const mode = /^(vectorStore|chatHubVectorStore)/.test(node.name) ? field(node, 'mode', known) : undefined;
  if (mode) out.mode = mode.default;

  const needed = (node.credentials ?? []).filter((c) => c.required);
  const sign = field(node, 'authentication', known);
  if (needed.some((c) => applies(c.displayOptions, known) === true)) out.account = 'always';
  else if (needed.length && sign?.options) {
    const when = sign.options.map((o) => o.value).filter((v) => needed.some((c) => applies(c.displayOptions, { ...known, authentication: v }) === true));
    if (when.length) out.account = { default: sign.default, when };
  }
  return out;
}

const lists = await Promise.all(
  releases.flatMap((release) =>
    Object.entries(packages).map(async ([name, folder]) => ({ name, nodes: await readNodes(name, await versionInRelease(release, folder)) })),
  ),
);

const steps = {};
for (const { name, nodes } of lists) {
  for (const node of nodes) {
    const type = `${name}.${node.name.replace(/^.*\./, '')}`;
    const outputs = Array.isArray(node.outputs) ? node.outputs.map((o) => (typeof o === 'string' ? o : o.type)) : ['main'];
    const step = (steps[type] ??= { name: node.displayName, versions: [] });
    if (node.group.includes('trigger')) step.trigger = true;
    if (outputs.length && !outputs.includes('main')) step.helper = true;
    for (const version of list(node.version)) {
      if (step.versions.some((v) => v.of.includes(version))) continue;
      const found = facts(node, version);
      const same = step.versions.find((v) => JSON.stringify(v.facts) === JSON.stringify(found));
      if (same) same.of.push(version);
      else step.versions.push({ of: [version], facts: found });
    }
  }
}
for (const step of Object.values(steps)) for (const v of step.versions) v.of.sort((a, b) => a - b);

const sorted = Object.fromEntries(Object.entries(steps).sort(([a], [b]) => (a < b ? -1 : 1)));
const lines = Object.entries(sorted).map(([type, step]) => `    ${JSON.stringify(type)}: ${JSON.stringify(step)}`);
writeFileSync(
  new URL('../src/data/defaults.json', import.meta.url),
  `{\n  "n8n": ${JSON.stringify(releases)},\n  "steps": {\n${lines.join(',\n')}\n  }\n}\n`,
);
console.log(`${lines.length} step types from n8n ${releases.join(', ')}`);
