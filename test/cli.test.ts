import { createServer } from 'node:net';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { main } from '../src/cli.js';
import { HOME, list, makeHome, planSvg, room, validHome } from './helpers.js';

async function run(cwd: string, ...args: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(args, { cwd, out: line => out.push(line), err: line => err.push(line) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}
const PLAN = 'plan/home.drawio.svg';
const CONFIG = `format: 1\nname: A\nmodules: { plan: { floors: [{ location: loc-home, file: ${PLAN}, verification: assumed, source: owner, checked_on: 2027-01-01 }] } }\n`;

test('prints the usage without a command, with --help, and for an unknown command', async () => {
  const root = makeHome({});
  expect(await run(root)).toMatchObject({ code: 1, err: expect.stringContaining('domuspec check') });
  expect(await run(root, '--help')).toMatchObject({ code: 0, out: expect.stringContaining('domuspec check') });
  const unknown = await run(root, 'fly');
  expect(unknown.code).toBe(1);
  expect(unknown.err).toContain("Unknown command 'fly'");
  expect(unknown.err).toContain('domuspec check');
});

test('prints the build number', async () => {
  // The tests run from the source, which was never built.
  expect((await run(makeHome({}), '--version')).out).toBe(`${JSON.parse(readFileSync('package.json', 'utf8')).version}-dev`);
});

test('rejects an unknown option', async () => {
  expect(await run(validHome(), 'check', '--fast')).toMatchObject({ code: 1, err: expect.stringContaining('--fast') });
});

test('init asks for the kind and does not guess it', async () => {
  const root = makeHome({});
  const { code, err } = await run(root, 'init');
  expect(code).toBe(1);
  expect(err).toContain('--kind apartment');
  expect(err).toContain('--kind house');
  expect(existsSync(join(root, 'home.yaml'))).toBe(false);
  expect((await run(root, 'init', '--kind', 'castle')).code).toBe(1);
});

test('init reports what it created and what it kept', async () => {
  const root = makeHome({ 'package.json': '{}' });
  const { code, out } = await run(root, 'init', '--kind', 'house');
  expect(code).toBe(0);
  expect(out).toContain('Created home.yaml');
  expect(out).toContain('Kept package.json');
  expect(out).toMatch(/npm install --save-dev github:rodchenkov\/domuspec#v\d/);
  expect(out).toContain('npx domuspec status');
});

test('init does not ask to add the tool when package.json already has it', async () => {
  for (const field of ['dependencies', 'devDependencies']) {
    const root = makeHome({ 'package.json': JSON.stringify({ [field]: { domuspec: 'file:../domuspec.tgz' } }) });
    expect((await run(root, 'init', '--kind', 'house')).out).not.toContain('--save-dev');
  }
  expect((await run(makeHome({ 'package.json': 'broken' }), 'init', '--kind', 'house')).out).toContain('--save-dev');
});

test('check prints level, file, ID and message, and fails on errors', async () => {
  const root = validHome({ 'inventory/locations.yaml': list('locations', HOME, room('loc-a', { parent: 'loc-x' })) });
  const { code, out } = await run(root, 'check');
  expect(code).toBe(1);
  expect(out).toContain("ERROR inventory/locations.yaml loc-a: 'parent' refers to 'loc-x', which is not in 'locations'.");
  expect(out).toContain('1 error, 0 warnings');
});

test('check succeeds with warnings', async () => {
  const root = validHome({ 'home.yaml': CONFIG, 'inventory/locations.yaml': list('locations', HOME, room('loc-a')), [PLAN]: planSvg([]) });
  const { code, out } = await run(root, 'check');
  expect(out).toContain('WARNING plan/home.drawio.svg loc-a:');
  expect(code).toBe(0);
});

test('every command that needs a home says how to start one, without a command that may not exist', async () => {
  for (const args of [['check'], ['status'], ['build'], ['plan', 'draft', 'a.yaml'], ['serve']]) {
    expect(await run(makeHome({}), ...args)).toMatchObject({ code: 1, err: expect.stringContaining("Start a new home with the command 'init'.") });
  }
});

test('status prints the states, what is missing and the next step', async () => {
  const { code, out } = await run('example', 'status');
  expect(code).toBe(0);
  expect(out).toContain('Floor plan: filled, 9 of 12 verified');
  expect(out).toContain('Electrical: in progress, 5 of 20 verified');
  expect(out).toContain('  - circuits: cable unknown for 2');
  expect(out).toContain('Next: npx domuspec guide walls');
});

test('status puts errors first, and names absent modules and unchecked files', async () => {
  const broken = { 'inventory/devices.yaml': 'devices: []\n', 'inventory/locations.yaml': list('locations', HOME, room('loc-a', { parent: 'loc-x' })) };
  const { out } = await run(validHome({ ...broken, 'home.yaml': 'format: 1\nname: A\nmodules: { electrical: absent }\n' }), 'status');
  expect(out).toContain('Not in this home: Electrical');
  expect(out).toContain('inventory/devices.yaml: not checked by this tool');
  expect(out).toContain("Next: fix 1 error, see 'npx domuspec check'");
});

test('guide names the modules when the name is unknown or missing', async () => {
  for (const args of [['guide'], ['guide', 'gas']]) {
    expect(await run(makeHome({}), ...args)).toMatchObject({ code: 1, err: expect.stringContaining('plan, walls, electrical') });
  }
  expect((await run(makeHome({}), 'guide', 'plan')).code).toBe(0);
});

test('all commands work in a folder with spaces and other letters', async () => {
  const root = makeHome({}, 'Мой дом');
  expect((await run(root, 'init', '--kind', 'apartment')).code).toBe(0);
  writeFileSync(join(root, 'home.yaml'), CONFIG);
  writeFileSync(join(root, 'inventory/locations.yaml'), list('locations', HOME, room('loc-a')));
  writeFileSync(join(root, 'мои комнаты.yaml'), JSON.stringify({ floor: 'loc-home', rooms: [{ location: 'loc-a', corners: [[0, 0], [3000, 0], [3000, 3000]] }] }));
  const draft = await run(root, 'plan', 'draft', 'мои комнаты.yaml');
  expect(draft).toMatchObject({ code: 0, out: expect.stringContaining(PLAN) });
  expect(await run(root, 'plan', 'draft', 'мои комнаты.yaml')).toMatchObject({ code: 1, err: expect.stringContaining('--force') });
  expect((await run(root, 'plan', 'draft', 'мои комнаты.yaml', '--force')).code).toBe(0);
  expect((await run(root, 'check')).code).toBe(0);
  expect((await run(root, 'status')).out).toContain('Floor plan: filled');
  expect(await run(root, 'build')).toMatchObject({ code: 0, out: expect.stringContaining('index.html') });
  expect(readFileSync(join(root, 'site/index.html'), 'utf8')).toContain('data-cell-id="loc-a"');
});

test('build succeeds with errors in the data and mentions them', async () => {
  const root = validHome({ 'inventory/electrical.yaml': 'boards: [\n' });
  expect(await run(root, 'build')).toMatchObject({ code: 0, out: expect.stringContaining('1 error') });
});

test('serve explains a port that is in use, and a wrong port', async () => {
  const other = createServer();
  const port = await new Promise<number>(resolve => other.listen(0, '127.0.0.1', () => resolve((other.address() as { port: number }).port)));
  try {
    expect(await run(validHome(), 'serve', '--port', String(port)))
      .toMatchObject({ code: 1, err: `Port ${port} is in use. Choose another one with --port.` });
  } finally {
    other.close();
  }
  expect(await run(validHome(), 'serve', '--port', 'many')).toMatchObject({ code: 1, err: expect.stringContaining('--port') });
});
