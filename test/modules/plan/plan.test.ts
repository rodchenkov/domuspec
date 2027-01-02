import { expect, test } from 'vitest';
import { loadHome } from '../../../src/core/load.js';
import { checkHome } from '../../../src/core/rules.js';
import { planModule, roomsOfFloor } from '../../../src/modules/plan/index.js';
import { HOME, list, planSvg, room, validHome } from '../../helpers.js';

const TODAY = new Date('2027-01-10T12:00:00Z');
const FLOOR = { location: 'loc-home', file: 'plan/home.drawio.svg', verification: 'assumed', source: 'owner', checked_on: '2027-01-01' };
const config = (...floors: object[]) => `format: 1\nname: A\nmodules: { plan: { floors: ${JSON.stringify(floors)} } }\n`;

function inspect(locations: Record<string, unknown>[], floors: object[], files: Record<string, string>) {
  const root = validHome({ 'home.yaml': config(...floors), 'inventory/locations.yaml': list('locations', ...locations), ...files });
  const home = loadHome(root, [planModule]);
  const findings = checkHome(home, [planModule], TODAY);
  return { home, findings, brief: findings.map(f => `${f.level} ${f.rule} ${f.id ?? '-'}`), progress: planModule.progress(home) };
}
const onePlan = (svg: string, ...rooms: Record<string, unknown>[]) => inspect([HOME, ...rooms], [FLOOR], { [FLOOR.file]: svg });

test('a plan with a shape for every room is filled', () => {
  const { brief, progress } = onePlan(planSvg([{ id: 'loc-a' }]), room('loc-a'));
  expect(brief).toEqual([]);
  expect(progress).toEqual({ state: 'filled', total: 2, verified: 0, missing: [] });
});

test('a shape without a record is an error', () => {
  expect(onePlan(planSvg([{ id: 'loc-a' }, { id: 'loc-attic' }]), room('loc-a')).brief).toEqual(['error plan-room loc-attic']);
});

test('a room without a shape is a warning and keeps the plan in progress', () => {
  const { brief, progress } = onePlan(planSvg([{ id: 'loc-a' }]), room('loc-a'), room('loc-b'));
  expect(brief).toEqual(['warning plan-room loc-b']);
  expect(progress.state).toBe('in-progress');
  expect(progress.missing).toEqual(['Rooms without a shape on the plan: loc-b']);
});

test.each([[['loc-a']], [['loc-a', 'loc-b', 'loc-c']]])('a picture with the rooms %j differs from the drawing', pictureIds => {
  const { findings } = onePlan(planSvg([{ id: 'loc-a' }, { id: 'loc-b' }], { pictureIds }), room('loc-a'), room('loc-b'));
  expect(findings.map(f => f.rule)).toEqual(['plan-picture']);
  expect(findings[0]?.message).toContain('open the file in draw.io and save it');
});

test('a side that is too short or too long is a warning', () => {
  const size = (width: number, height: number) => onePlan(planSvg([{ id: 'loc-a', width, height }]), room('loc-a')).brief;
  expect(size(299, 4000)).toEqual(['warning plan-scale loc-a']);
  expect(size(4000, 50001)).toEqual(['warning plan-scale loc-a']);
  expect(size(300, 50000)).toEqual([]);
});

test('a room in another layer is a warning, a spot is not', () => {
  const spot = { id: 'loc-board', kind: 'spot', parent: 'loc-a' };
  const svg = planSvg([{ id: 'loc-a', layer: 'walls' }, { id: 'loc-board', layer: 'things', width: 100, height: 100 }]);
  expect(onePlan(svg, room('loc-a'), spot).brief).toEqual(['warning plan-layer loc-a']);
});

test('a missing plan file is a warning, a broken one an error', () => {
  const missing = inspect([HOME, room('loc-a')], [FLOOR], {});
  expect(missing.findings).toMatchObject([{ level: 'warning', rule: 'plan-file', file: FLOOR.file }]);
  expect(missing.progress.state).toBe('in-progress');
  expect(onePlan('hello', room('loc-a')).findings).toMatchObject([{ level: 'error', rule: 'plan-file' }]);
});

test('a floor must be the home or a floor of it', () => {
  const at = (location: string) => inspect([HOME, room('loc-a')], [{ ...FLOOR, location }], { [FLOOR.file]: planSvg([]) }).brief;
  expect(at('loc-a')).toContain('error plan-floor -');
  expect(at('loc-nowhere')).toContain('error plan-floor -');
});

test('the source of a floor follows the same rules as that of a record', () => {
  const floor = (extra: object) => inspect([HOME, room('loc-a')], [{ ...FLOOR, ...extra }], { [FLOOR.file]: planSvg([{ id: 'loc-a' }]) }).brief;
  expect(floor({ verification: 'verified', source: 'photo' })).toEqual(['error verification -']);
  expect(floor({ source: undefined })).toEqual(['error verification -']);
  expect(floor({ verification: 'sure' })).toEqual(['error verification -']);
});

test('a room is expected on its own floor only', () => {
  const floors = [{ ...FLOOR, location: 'loc-ground', file: 'plan/ground.svg' }, { ...FLOOR, location: 'loc-up', file: 'plan/up.svg' }];
  const { home, brief, progress } = inspect([
    { id: 'loc-home', kind: 'house' }, { id: 'loc-ground', kind: 'floor', parent: 'loc-home' }, { id: 'loc-up', kind: 'floor', parent: 'loc-home' },
    room('loc-a', { parent: 'loc-ground' }), room('loc-pantry', { parent: 'loc-a' }), room('loc-b', { parent: 'loc-up' }),
  ], floors, { 'plan/ground.svg': planSvg([{ id: 'loc-a' }, { id: 'loc-pantry' }]), 'plan/up.svg': planSvg([{ id: 'loc-b' }]) });
  expect(brief).toEqual([]);
  expect(roomsOfFloor(home, 'loc-ground').map(r => r.id)).toEqual(['loc-a', 'loc-pantry']);
  expect(progress).toMatchObject({ state: 'filled', total: 5 });
});

test('a room on a floor without a plan is missing', () => {
  const { progress } = inspect([HOME, room('loc-a')], [], {});
  expect(progress).toMatchObject({ state: 'in-progress', missing: ['Rooms on a floor without a plan: loc-a'] });
});

test('is not started without rooms and floors', () => {
  expect(inspect([HOME], [], {}).progress).toMatchObject({ state: 'not-started', missing: [] });
});

test('a plan without rooms is in progress', () => {
  expect(onePlan(planSvg([])).progress).toMatchObject({ state: 'in-progress', missing: ['No rooms yet'] });
});

test('is verified when every floor and room is', () => {
  const sure = { verification: 'verified', source: 'on-site' };
  const verify = (floor: object, rooms: object) => inspect([HOME, room('loc-a', rooms as Record<string, unknown>)], [{ ...FLOOR, ...floor }],
    { [FLOOR.file]: planSvg([{ id: 'loc-a' }]) }).progress;
  expect(verify(sure, sure)).toEqual({ state: 'verified', total: 2, verified: 2, missing: [] });
  expect(verify(sure, {})).toMatchObject({ state: 'filled', verified: 1 });
  expect(verify({}, sure)).toMatchObject({ state: 'filled', verified: 1 });
  expect(verify({ ...sure, source: 'told' }, sure)).toMatchObject({ state: 'filled', verified: 1 });
});

test('says when the locations cannot be read', () => {
  const root = validHome({ 'home.yaml': config(FLOOR), 'inventory/locations.yaml': 'locations: [\n', [FLOOR.file]: planSvg([{ id: 'loc-a' }]) });
  const home = loadHome(root, [planModule]);
  expect(planModule.progress(home)).toMatchObject({ state: 'in-progress', missing: ['inventory/locations.yaml cannot be read'] });
  expect(checkHome(home, [planModule], TODAY).map(f => f.rule)).toEqual(['parse']);
});
