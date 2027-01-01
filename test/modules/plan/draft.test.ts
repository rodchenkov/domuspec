import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { loadHome } from '../../../src/core/load.js';
import { checkHome } from '../../../src/core/rules.js';
import { HomeError } from '../../../src/core/types.js';
import { createPlanSvg, draftPlan } from '../../../src/modules/plan/draft.js';
import { parseXml, readPlan } from '../../../src/modules/plan/drawio.js';
import { planModule } from '../../../src/modules/plan/index.js';
import { HOME, list, room, validHome } from '../../helpers.js';

const SQUARE = [[0, 0], [3000, 0], [3000, 4000], [0, 4000]];
const L_SHAPE = [[3000, 0], [9000, 0], [9000, 2000], [5000, 2000], [5000, 5000], [3000, 5000]];
const FILE = 'plan/home.drawio.svg';
const CONFIG = `format: 1\nname: A\nmodules: { plan: { floors: [{ location: loc-home, file: ${FILE}, verification: assumed, source: owner, checked_on: 2027-01-01 }] } }\n`;

/** Runs `plan draft` with this input in a home that has loc-a, loc-b and loc-nook, which is inside loc-a. */
function draft(input: object, options: { force?: boolean; files?: Record<string, string> } = {}) {
  const root = validHome({
    'home.yaml': CONFIG,
    'inventory/locations.yaml': list('locations', HOME, room('loc-nook', { parent: 'loc-a' }), room('loc-a', { name: 'Спальня <2> & co' }), room('loc-b')),
    'rooms.yaml': JSON.stringify(input),
    ...options.files,
  });
  const home = loadHome(root, [planModule]);
  const run = () => draftPlan(home, join(root, 'rooms.yaml'), options.force ?? false);
  return { root, home, run };
}
const NOOK = { location: 'loc-nook', corners: [[0, 0], [1000, 0], [1000, 1000], [0, 1000]] };
const INPUT = { floor: 'loc-home', rooms: [NOOK, { location: 'loc-a', corners: SQUARE }, { location: 'loc-b', corners: L_SHAPE }] };

test('a draft passes the checks of the plan and keeps the sizes', () => {
  const { root, home, run } = draft(INPUT);
  expect(run()).toBe(FILE);
  expect(checkHome(home, [planModule])).toEqual([]);
  const sizes = readPlan(readFileSync(join(root, FILE), 'utf8')).shapes.map(s => [s.id, s.width, s.height]);
  expect(sizes).toContainEqual(['loc-a', 3000, 4000]);
  expect(sizes).toContainEqual(['loc-b', 6000, 5000]);
});

test('draws a room inside another one above it', () => {
  const { root, run } = draft(INPUT);
  run();
  const plan = readPlan(readFileSync(join(root, FILE), 'utf8'));
  for (const ids of [plan.shapes.map(s => s.id), plan.pictureIds]) expect(ids.indexOf('loc-nook')).toBeGreaterThan(ids.indexOf('loc-a'));
});

test('writes names literally, in the drawing and in the picture', () => {
  const svg = createPlanSvg([{ id: 'loc-a', name: 'Спальня <2> & "co"', corners: [[0, 0], [3000, 0], [3000, 4000]] }]);
  const root = parseXml(svg).documentElement;
  expect(root?.textContent).toContain('Спальня <2> & "co"');
  const labels = Array.from(parseXml(root?.getAttribute('content') ?? '').getElementsByTagName('mxCell')).map(c => c.getAttribute('value'));
  expect(labels).toContain('Спальня <2> & "co"');
});

test('shows all of a room with negative corners', () => {
  const svg = createPlanSvg([{ id: 'loc-a', name: 'A', corners: [[-5000, -2000], [1000, -2000], [1000, 3000], [-5000, 3000]] }]);
  const [x = 0, y = 0, width = 0, height = 0] = svg.match(/viewBox="([^"]*)"/)?.[1]?.split(' ').map(Number) ?? [];
  const drawn = svg.match(/<path d="([^"]*)"/)?.[1]?.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  const xs = drawn.filter((_, i) => i % 2 === 0);
  const ys = drawn.filter((_, i) => i % 2 === 1);
  expect(Math.min(...xs)).toBeGreaterThanOrEqual(x);
  expect(Math.max(...xs)).toBeLessThanOrEqual(x + width);
  expect(Math.min(...ys)).toBeGreaterThanOrEqual(y);
  expect(Math.max(...ys)).toBeLessThanOrEqual(y + height);
  expect(Math.max(...xs) - Math.min(...xs)).toBe(6000);
});

test('an empty plan can be read', () => {
  expect(readPlan(createPlanSvg([]))).toMatchObject({ shapes: [], pictureIds: [] });
  expect(createPlanSvg([])).toContain('layer-rooms');
});

test('overwrites only with force', () => {
  const files = { [FILE]: 'my drawing' };
  const kept = draft(INPUT, { files });
  expect(kept.run).toThrow('--force');
  expect(readFileSync(join(kept.root, FILE), 'utf8')).toBe('my drawing');
  const replaced = draft(INPUT, { files, force: true });
  replaced.run();
  expect(readFileSync(join(replaced.root, FILE), 'utf8')).toContain('<svg');
});

test.each([
  ['a floor without an entry', { ...INPUT, floor: 'loc-up' }, 'home.yaml'],
  ['no floor', { rooms: INPUT.rooms }, 'floor'],
  ['no rooms', { floor: 'loc-home', rooms: [] }, 'rooms'],
  ['an unknown room', { floor: 'loc-home', rooms: [{ location: 'loc-x', corners: SQUARE }] }, 'loc-x'],
  ['a location that is no room', { floor: 'loc-home', rooms: [{ location: 'loc-home', corners: SQUARE }] }, 'loc-home'],
  ['a room twice', { floor: 'loc-home', rooms: [NOOK, NOOK] }, 'twice'],
  ['two corners', { floor: 'loc-home', rooms: [{ location: 'loc-a', corners: [[0, 0], [1, 1]] }] }, 'corners'],
  ['corners that are no numbers', { floor: 'loc-home', rooms: [{ location: 'loc-a', corners: [[0, 0], [1, 1], ['3 m', 0]] }] }, 'corners'],
])('rejects %s', (_, input, message) => {
  const { root, run } = draft(input);
  expect(run).toThrow(HomeError);
  expect(run).toThrow(message);
  expect(existsSync(join(root, FILE))).toBe(false);
});
