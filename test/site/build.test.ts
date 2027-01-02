import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { BUILD_LABEL } from '../../src/core/version.js';
import { buildSite } from '../../src/site/build.js';
import { HOME, list, makeHome, planSvg, room, validHome } from '../helpers.js';

const PLAN = 'plan/home.drawio.svg';
const config = (rest = '') => `format: 1\nname: My <home>\nmodules:\n  plan: { floors: [{ location: loc-home, file: ${PLAN}, verification: assumed, source: owner, checked_on: 2027-01-01 }] }\n${rest}`;
const device = (id: string, position: string, extra = {}) => ({ id, board: 'board-main', position, kind: 'mcb', rating: 'B16', source: 'photo', ...extra });
const ELECTRICAL = list('boards', { id: 'board-main', location: 'loc-cabinet' })
  + list('protective_devices', device('pd-a', '10', { name: 'Breaker A' }), device('pd-b', '9', { name: 'Breaker B' }), device('pd-unknown', '11'))
  + list('circuits',
    { id: 'circ-a', protective_device: 'pd-a', serves: ['loc-a', 'loc-cabinet'], loads: 'Lamp <1>', cable: 'TBD', missing: 'The cable' },
    { id: 'circ-b', protective_device: 'pd-b', serves: ['loc-garden'], loads: 'Pump', cable: '3 x 1.5 mm²', verification: 'verified', source: 'on-site' },
    { id: 'circ-c', protective_device: 'pd-unknown', serves: 'TBD', loads: 'TBD', cable: 'TBD' });

const files = (overrides: Record<string, string> = {}) => ({
  'home.yaml': config(),
  'inventory/locations.yaml': list('locations', HOME, room('loc-a', { name: 'Спальня <2>' }), { id: 'loc-cabinet', name: 'Cabinet', kind: 'spot', parent: 'loc-a' },
    { id: 'loc-garden', name: 'Garden', kind: 'outdoor', parent: 'loc-home' }),
  'inventory/electrical.yaml': ELECTRICAL,
  [PLAN]: planSvg([{ id: 'loc-a' }]),
  ...overrides,
});
function build(overrides: Record<string, string> = {}) {
  const root = makeHome(files(overrides));
  const result = buildSite(root);
  const read = (name: string) => readFileSync(join(root, 'site', name), 'utf8');
  return { root, result, read, index: read('index.html') };
}
const planData = (html: string) => JSON.parse(html.match(/<script type="application\/json" id="plan-data">(.*?)<\/script>/s)?.[1] ?? 'null');

test('shows every module with its state, numbers and what is missing', () => {
  const { index } = build();
  expect(index).toMatch(/Floor plan[\s\S]*filled[\s\S]*0 of 2 verified/);
  expect(index).toMatch(/Electrical[\s\S]*in progress[\s\S]*1 of 7 verified[\s\S]*circuits: cable unknown for 2/);
  expect(index).toContain('href="electrical.html"');
  expect(index).toContain('data-cell-id="loc-a"');
});

test('lists modules that are not in this home, and removes their old page', () => {
  const { root, read } = build();
  writeFileSync(join(root, 'home.yaml'), config('  walls: absent\n  electrical: absent\n'));
  writeFileSync(join(root, 'site/mine.txt'), 'keep me');
  buildSite(root);
  expect(read('settings.html')).toMatch(/Not in this home[\s\S]*Walls, Electrical/);
  expect(read('index.html')).not.toContain('Not in this home');
  expect(readdirSync(join(root, 'site')).sort()).toEqual(['index.html', 'mine.txt', 'settings.html']);
});

test('every page leads to every section of this home', () => {
  const { root, read } = build();
  const pages = ['index.html', 'walls.html', 'electrical.html'];
  for (const page of pages) for (const other of pages) expect(read(page)).toContain(`href="${other}"`);
  writeFileSync(join(root, 'home.yaml'), config('  walls: absent\n'));
  buildSite(root);
  for (const page of ['index.html', 'electrical.html']) expect(read(page)).not.toContain('walls.html');
});

test('what is missing names rooms by their names', () => {
  const { index, read } = build({ 'inventory/walls.yaml': list('walls', { id: 'wall-a', room: 'TBD', length: 1000, height: 2600, openings: [] }) });
  for (const page of [index, read('walls.html')]) expect(page).toContain('Rooms without walls: Спальня &#60;2&#62;');
});

test('the overview tells only about modules that are in the home', () => {
  expect(build().index).toMatch(/data-about="loc-a"[\s\S]*Breakers/);
  const { index } = build({ 'home.yaml': config('  electrical: absent\n') });
  expect(index).toContain('data-about="loc-a"');
  expect(index).not.toContain('Breakers');
});

test('builds without a plan', () => {
  const root = validHome({ 'inventory/electrical.yaml': ELECTRICAL });
  buildSite(root);
  const index = readFileSync(join(root, 'site/index.html'), 'utf8');
  expect(index).toMatch(/Floor plan[\s\S]*not started/);
  expect(readFileSync(join(root, 'site/electrical.html'), 'utf8')).toContain('Breaker A');
});

test('one floor needs no switch, and no plan is said on every page', () => {
  expect(build().read('electrical.html')).not.toContain('data-floor=');
  const root = validHome();
  buildSite(root);
  for (const name of ['index.html', 'walls.html', 'electrical.html']) expect(readFileSync(join(root, 'site', name), 'utf8')).toContain('There is no plan yet.');
});

test('a plan that cannot be read leaves its reason, and the other floor', () => {
  const two = config().replace('floors: [', 'floors: [{ location: loc-garden, file: plan/broken.drawio.svg, verification: assumed, source: owner, checked_on: 2027-01-01 }, ');
  const { read } = build({ 'home.yaml': two, 'plan/broken.drawio.svg': '<svg' });
  const page = read('electrical.html');
  expect(page).toMatch(/data-floor-of="loc-garden"[\s\S]*?<p>[^<]+<\/p>/);
  expect(page).toContain('data-cell-id="loc-a"');
});

test('shows errors on top and still builds', () => {
  const { index, result } = build({ [PLAN]: planSvg([{ id: 'loc-a' }, { id: 'loc-attic' }]) });
  expect(result.findings.map(f => f.rule)).toEqual(['plan-room']);
  expect(index.indexOf('loc-attic')).toBeGreaterThan(-1);
  expect(index.indexOf('loc-attic')).toBeLessThan(index.indexOf('Floor plan'));
});

test('a broken electrical.yaml leaves the home page and the plan', () => {
  const { index, read } = build({ 'inventory/electrical.yaml': 'boards: [\n' });
  expect(index).toContain('data-cell-id="loc-a"');
  expect(index).toContain('inventory/electrical.yaml cannot be read');
  expect(read('electrical.html')).toContain('inventory/electrical.yaml cannot be read');
});

test('wrong types in the data do not stop the build', () => {
  const broken = list('boards', { id: 'board-main', location: 5 }) + list('protective_devices', { ...device('pd-a', '1'), position: 4, name: undefined, status: undefined }) + 'circuits: 3\n';
  expect(build({ 'inventory/electrical.yaml': broken }).result.findings.length).toBeGreaterThan(0);
});

test('escapes text from the files', () => {
  const { index, read } = build();
  const all = index + read('electrical.html');
  expect(all).toContain('My &#60;home&#62;');
  expect(all).toContain('Спальня &#60;2&#62;');
  expect(all).toContain('Lamp &#60;1&#62;');
  expect(all).not.toMatch(/<home>|<2>|<1>/);
});

test('marks unverified records with source and date', () => {
  const page = build().read('electrical.html');
  expect(page).toMatch(/Breaker A[\s\S]*not verified: photo, 2027-01-01/);
  expect(page).toContain('Unconfirmed: The cable');
  expect(page).toContain('verified: on-site, 2027-01-01');
});

test('shows errors on the page of a module too, and no verified mark without an accepted source', () => {
  const { read } = build({ 'inventory/electrical.yaml': ELECTRICAL.replace('"verification":"verified","source":"on-site"', '"verification":"verified","source":"told"') });
  const page = read('electrical.html');
  expect(page).toContain('Errors in the files: 1');
  expect(page).toContain('not verified: told, 2027-01-01');
  expect(page).not.toMatch(/[^t] verified: told|>verified: told/);
});

test('writes "not recorded" for what is unknown or left out', () => {
  const page = build({ 'inventory/electrical.yaml': ELECTRICAL.replace(',"rating":"B16"', '') }).read('electrical.html');
  expect(page).toContain('rating not recorded');
  expect(page).toContain('cable not recorded');
  expect(page.replace(/<script>[\s\S]*?<\/script>/g, '')).not.toMatch(/undefined|TBD/);
});

test('every page ends with the build number', () => {
  const { index, read } = build();
  for (const page of [index, read('electrical.html'), read('settings.html')]) expect(page).toContain(`<footer>${BUILD_LABEL}</footer>`);
});

test('always warns on the electrical page', () => {
  expect(build().read('electrical.html')).toContain('Do not rely on this page for electrical work.');
});

test('sorts by position as a number', () => {
  const page = build().read('electrical.html');
  expect(page.indexOf('Breaker B')).toBeLessThan(page.indexOf('Breaker A'));
});

test('links items to shapes and explains what the plan cannot show', () => {
  const page = build({
    'inventory/electrical.yaml': ELECTRICAL.replace('circuits:\n', `${list('x', device('pd-main', '1')).replace('x:\n', '')}circuits:\n`),
  }).read('electrical.html');
  const { links: data, names } = planData(page);
  expect(data['circ-a']).toEqual({ shapes: ['loc-a'], notes: ["'Cabinet' is not on the plan; it is in 'Спальня <2>'."] });
  expect(data['circ-b']).toEqual({ shapes: [], notes: ["'Garden' is not on the plan."] });
  expect(data['circ-c']).toEqual({ shapes: [], notes: ['It is not recorded which rooms this circuit serves.'] });
  expect(data['pd-main']).toEqual({ shapes: [], notes: ['No circuits are recorded behind this device.'], parts: [] });
  expect(data['pd-a'].parts).toEqual(['circ-a']);
  expect(names).toEqual({ 'loc-a': 'Спальня <2>' });
  for (const id of ['pd-a', 'circ-a']) expect(page).toContain(`data-item="${id}"`);
});

test('needs no other file or server, and allows only its own script', () => {
  const { root, read } = build();
  for (const name of ['index.html', 'electrical.html']) {
    expect(read(name)).not.toMatch(/(src|href)="(https?:)?\/\//);
    expect(read(name)).toContain("default-src 'none'");
  }
  for (const name of ['index.html', 'electrical.html', 'settings.html']) {
    const scripts = [...read(name).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1] ?? '');
    expect(scripts.length).toBeGreaterThan(1);
    for (const script of scripts) expect(read(name)).toContain(`'sha256-${createHash('sha256').update(script).digest('base64')}'`);
    // The theme is set before anything is drawn.
    expect(read(name).indexOf('<script>')).toBeLessThan(read(name).indexOf('<style>'));
  }
  expect(existsSync(join(root, 'site/client.js'))).toBe(false);
});

test('data cannot end the script block', () => {
  const { read } = build({ 'inventory/locations.yaml': list('locations', HOME, room('loc-a', { name: '</script><b>' }), { id: 'loc-cabinet', name: 'C', kind: 'spot', parent: 'loc-a' }, { id: 'loc-garden', name: 'G', kind: 'outdoor', parent: 'loc-home' }) });
  expect(read('electrical.html')).not.toContain('</script><b>');
  expect(planData(read('electrical.html')).links['circ-a'].notes[0]).toContain('</script><b>');
});
