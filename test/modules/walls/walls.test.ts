import { expect, test } from 'vitest';
import { loadHome } from '../../../src/core/load.js';
import { checkHome } from '../../../src/core/rules.js';
import { wallsModule } from '../../../src/modules/walls/index.js';
import { HOME, list, room, validHome } from '../../helpers.js';

const TODAY = new Date('2027-01-10T12:00:00Z');
type Data = Record<string, unknown>;
const DOOR = { kind: 'door', from: 900, to: 1700, bottom: 0, top: 2300 };
const WINDOW = { kind: 'window', from: 1700, to: 3300, bottom: 850, top: 2300 };
const OPENING = { from: 900, to: 3300, bottom: 0, top: 2300, fillings: [DOOR, WINDOW] };
const wall = (extra: Data = {}): Data => ({ id: 'wall-a', room: 'loc-a', length: 4500, height: 2600, openings: [OPENING], ...extra });
const other = (extra: Data = {}) => wall({ id: 'wall-b', room: 'loc-b', ...extra });
const opening = (extra: Data) => wall({ openings: [{ ...OPENING, ...extra }] });
const passage = (from: unknown, to: unknown, bottom: unknown = 0, top: unknown = 2000) => ({ from, to, bottom, top });
const SURE = { verification: 'verified', source: 'on-site' };

function inspectFile(walls: string) {
  const root = validHome({
    'inventory/locations.yaml': list('locations', HOME, room('loc-a'), room('loc-b'), room('loc-inner', { parent: 'loc-a' })),
    'inventory/walls.yaml': walls,
  });
  const home = loadHome(root, [wallsModule]);
  const findings = checkHome(home, [wallsModule], TODAY);
  return { findings, brief: findings.map(f => `${f.level} ${f.rule} ${f.id}`), progress: wallsModule.progress(home), links: wallsModule.planLinks(home) };
}
const inspect = (...walls: Data[]) => inspectFile(list('walls', ...walls));

test.each([
  ['a door and a window in one opening', wall()],
  ['a passage', wall({ openings: [passage(900, 1700)] })],
  ['no openings', wall({ openings: [] })],
  ['unknown openings', wall({ openings: 'TBD' })],
  ['nothing known', wall({ length: 'TBD', height: 'TBD', openings: [{ ...passage('TBD', 'TBD', 'TBD', 'TBD'), fillings: [{ kind: 'TBD', ...passage('TBD', 'TBD', 'TBD', 'TBD') }] }] })],
  ['openings above each other', wall({ openings: [passage(900, 1700, 0, 2000), passage(900, 1700, 2100, 2500)] })],
  ['an opening as large as the wall', wall({ openings: [passage(0, 4500, 0, 2600)] })],
  ['an unknown edge', wall({ openings: [passage('TBD', 900), passage(100, 1700)] })],
  ['an unknown length', wall({ length: 'TBD', openings: [passage(900, 9000)] })],
  ['a wrong size in a retired wall', wall({ status: 'retired', openings: [passage(900, 9000)] })],
])('has no findings: %s', (_, record) => {
  expect(inspect(record).brief).toEqual([]);
});

test.each([
  ['from equals to', wall({ openings: [passage(900, 900)] })],
  ['from after to', wall({ openings: [passage(1700, 900)] })],
  ['bottom equals top', wall({ openings: [passage(900, 1700, 2000, 2000)] })],
  ['bottom above top', wall({ openings: [passage(900, 1700, 2000, 100)] })],
  ['beyond the end of the wall', wall({ openings: [passage(900, 4600)] })],
  ['higher than the wall', wall({ openings: [passage(900, 1700, 0, 2700)] })],
  ['a window outside its opening', opening({ fillings: [DOOR, { ...WINDOW, to: 3400 }] })],
  ['a window above its opening', opening({ fillings: [DOOR, { ...WINDOW, top: 2400 }] })],
  ['a window with its edges swapped', opening({ fillings: [{ ...WINDOW, from: 3300, to: 1700 }] })],
  ['openings that overlap', wall({ openings: [passage(900, 1700), passage(1600, 2500)] })],
  ['fillings that overlap', opening({ fillings: [DOOR, { ...WINDOW, from: 1600 }] })],
])('is an error: %s', (_, record) => {
  expect(inspect(record).brief).toEqual(['error walls-size wall-a']);
});

test('a message names the place and the sizes', () => {
  expect(inspect(wall({ openings: [passage(900, 4600)] })).findings[0]?.message).toBe('Opening 1 (900-4600) goes beyond the wall, which is 4500 long.');
});

test.each([
  ['half a millimetre', wall({ length: 4500.5 })],
  ['text', wall({ length: '4,5 m' })],
  ['a negative size', wall({ openings: [passage(-1, 900)] })],
  ['openings left out', wall({ openings: undefined })],
])('has the wrong form: %s', (_, record) => {
  const { brief } = inspect(record);
  expect(new Set(brief)).toEqual(new Set(['error schema wall-a']));
});

test('only a measurement in the home verifies a wall or an opening', () => {
  expect(inspect(wall({ verification: 'verified', source: 'owner' })).brief).toEqual(['error verification wall-a']);
  expect(inspect(opening({ verification: 'verified', source: 'owner', checked_on: '2027-01-01' })).brief).toEqual(['error verification wall-a']);
  expect(inspect(opening({ verification: 'assumed' })).brief).toContain('error verification wall-a');
  expect(inspect(opening({ ...SURE, checked_on: '2027-01-01' })).brief).toEqual([]);
});

test.each([['source', 'photo'], ['checked_on', '2027-01-01'], ['missing', 'The edges are behind the trim']])(
  'an opening with %s but without verification is an error, and is not sure', (field, value) => {
    const { findings, brief, progress } = inspect(wall({ ...SURE, openings: [{ ...OPENING, [field]: value }] }), other(SURE));
    expect(brief).toEqual(['error verification wall-a']);
    expect(findings[0]?.message).toBe("Opening 1: 'verification' is missing.");
    expect(progress).toMatchObject({ verified: 1 });
  });

test('is not started without walls', () => {
  expect(inspectFile('walls: []\n').progress).toEqual({ state: 'not-started', total: 0, verified: 0, missing: [] });
});

test('names rooms without walls, but not a room inside another one', () => {
  expect(inspect(wall()).progress).toMatchObject({ state: 'in-progress', missing: ['Rooms without walls: loc-b'] });
});

test.each([
  ['length unknown for 1', { length: 'TBD' }],
  ['height unknown for 1', { height: 'TBD' }],
  ['room unknown for 1', { id: 'wall-c', room: 'TBD' }],
  ['openings unknown for 1', { openings: 'TBD' }],
  ['sizes of openings unknown for 1', { openings: [passage('TBD', 1700)] }],
  ['sizes of openings unknown for 1', { openings: [{ ...OPENING, fillings: [{ ...DOOR, to: 'TBD' }] }] }],
])('counts what is missing: %s', (message, extra) => {
  expect(inspect(wall(), other(), wall({ id: 'wall-c', ...extra })).progress).toMatchObject({ state: 'in-progress', missing: [message] });
});

test('is filled when everything is known, and verified when it was measured', () => {
  expect(inspect(wall(), other()).progress).toEqual({ state: 'filled', total: 2, verified: 0, missing: [] });
  expect(inspect(wall(SURE), other(SURE)).progress).toEqual({ state: 'verified', total: 2, verified: 2, missing: [] });
});

test('a wall with an assumed opening does not count as verified', () => {
  const openings = [{ ...OPENING, verification: 'assumed', source: 'photo', checked_on: '2027-01-01' }];
  expect(inspect(wall({ ...SURE, openings }), other(SURE)).progress).toEqual({ state: 'filled', total: 2, verified: 1, missing: [] });
});

test('says when the file cannot be read', () => {
  expect(inspectFile('walls: [\n').progress).toMatchObject({ state: 'in-progress', missing: ['inventory/walls.yaml cannot be read'] });
});

test('links each active wall with its room', () => {
  expect(inspect(wall(), other({ status: 'retired' }), wall({ id: 'wall-c', room: 'TBD' })).links).toEqual([
    { itemId: 'wall-a', locations: ['loc-a'], room: 'loc-a' },
    { itemId: 'wall-c', locations: [], note: 'It is not recorded in which room this wall is.' },
  ]);
});
