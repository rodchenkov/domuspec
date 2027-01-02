import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { parse } from 'yaml';
import { main } from '../src/cli.js';
import { modules } from '../src/modules/index.js';
import { makeHome } from './helpers.js';

const text = (path: string) => readFileSync(path, 'utf8');
const AGENTS = 'src/templates/AGENTS.md';
const yamlBlocks = (id: string) => [...text(modules.find(m => m.id === id)?.guide ?? '').matchAll(/```yaml\n([\s\S]*?)```/g)].map(m => m[1] ?? '');

async function run(cwd: string, ...args: string[]) {
  const lines: string[] = [];
  const code = await main(args, { cwd, out: l => lines.push(l), err: l => lines.push(l) });
  return { code, text: lines.join('\n') };
}

test.each(modules.map(m => [m.id, m.guide] as const))('the guide of %s is more than a stub', (_, path) => {
  expect(text(path).length).toBeGreaterThan(500);
});

test('guides, rules and README mention only commands that exist', async () => {
  const usage = (await run('.', '--help')).text;
  const mentioned = [...modules.map(m => m.guide), AGENTS, 'README.md'].flatMap(path =>
    [...text(path).matchAll(/npx domuspec ([a-z]+(?: draft)?)/g)].map(m => m[1] ?? ''));
  expect(mentioned.length).toBeGreaterThan(5);
  for (const command of mentioned) expect(usage).toContain(`domuspec ${command}`);
});

test('someone who copies the examples of the guides gets a home without errors', async () => {
  const root = makeHome({});
  await run(root, 'init', '--kind', 'apartment');
  const [locations = '', config = '', rooms = ''] = yamlBlocks('plan');
  appendFileSync(join(root, 'inventory/locations.yaml'), locations);
  writeFileSync(join(root, 'home.yaml'), `format: 1\nname: Home\n${config}`);
  writeFileSync(join(root, 'rooms.yaml'), rooms);
  expect(await run(root, 'plan', 'draft', 'rooms.yaml')).toMatchObject({ code: 0 });
  writeFileSync(join(root, 'inventory/walls.yaml'), yamlBlocks('walls').join('\n'));
  writeFileSync(join(root, 'inventory/electrical.yaml'), yamlBlocks('electrical').join('\n'));
  expect((await run(root, 'check')).text).toBe('0 errors, 0 warnings');
  expect((await run(root, 'status')).text).toContain('Floor plan: filled');
});

test('the README installs the newest release and asks for what is needed', () => {
  const readme = text('README.md');
  expect(readme).toContain('npx github:rodchenkov/domuspec#semver:x init --kind apartment');
  // A fixed version would have to be changed with every release.
  expect(readme).not.toMatch(/domuspec#v\d/);
  expect(readme).toContain('git-scm.com');
  expect(readme).not.toContain('npm init');
});

test('no example in a guide claims to be verified', () => {
  for (const block of modules.flatMap(m => yamlBlocks(m.id))) {
    expect(parse(block)).toBeTruthy();
    expect(block).not.toContain('verification: verified');
  }
});
