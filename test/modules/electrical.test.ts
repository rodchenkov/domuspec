import { expect, test } from 'vitest';
import { loadHome } from '../../src/core/load.js';
import { checkHome } from '../../src/core/rules.js';
import { circuitsBehind, electricalModule } from '../../src/modules/electrical/index.js';
import { HOME, list, room, validHome } from '../helpers.js';

const TODAY = new Date('2027-01-10T12:00:00Z');
type Data = Record<string, unknown>;
const BOARD = { id: 'board-main', location: 'loc-kitchen' };
const device = (id: string, position: string, extra: Data = {}) => ({ id, board: 'board-main', position, kind: 'mcb', rating: 'B16', ...extra });
const circuit = (id: string, on: string, serves: unknown, extra: Data = {}) => ({ id, protective_device: on, serves, loads: 'Sockets', cable: '3 x 2.5 mm²', ...extra });

const RCD = device('pd-rcd', '1', { kind: 'rcd', rcd_type: 'A', rating: '40 A, 30 mA' });
const DEVICES = [RCD, device('pd-a', '2', { upstream: 'pd-rcd' }), device('pd-b', '3', { upstream: 'pd-rcd' })];
const CIRCUITS = [circuit('circ-a', 'pd-a', ['loc-kitchen']), circuit('circ-b', 'pd-b', ['loc-bath'])];

function inspect(devices: Data[] = DEVICES, circuits: Data[] = CIRCUITS, boards: Data[] = [BOARD]) {
  const electrical = list('boards', ...boards) + list('protective_devices', ...devices) + list('circuits', ...circuits);
  return inspectFile(electrical);
}
function inspectFile(electrical: string) {
  const root = validHome({
    'inventory/locations.yaml': list('locations', HOME, room('loc-kitchen'), room('loc-bath')),
    'inventory/electrical.yaml': electrical,
  });
  const home = loadHome(root, [electricalModule]);
  const findings = checkHome(home, [electricalModule], TODAY);
  return { home, brief: findings.map(f => `${f.level} ${f.rule} ${f.id}`), progress: electricalModule.progress(home), links: electricalModule.planLinks(home) };
}
const linkOf = (id: string, result = inspect()) => result.links.find(l => l.itemId === id)?.locations.sort();

test('a complete board has no findings and is filled', () => {
  const { brief, progress } = inspect();
  expect(brief).toEqual([]);
  expect(progress).toEqual({ state: 'filled', total: 6, verified: 0, missing: [] });
});

test('a source that is not enough does not count as verified', () => {
  const told = { verification: 'verified', source: 'owner' };
  expect(inspect([device('pd-a', '1', told)], [circuit('circ-a', 'pd-a', ['loc-kitchen'], told)]).progress).toMatchObject({ verified: 0 });
});

test('a room also lists what is recorded for the home around it, and says so', () => {
  const summary = (circuits: Data[]) => electricalModule.roomSummary?.of(inspect(DEVICES, circuits).home, 'loc-kitchen', ['loc-kitchen']) ?? '';
  const around = summary([circuit('circ-a', 'pd-a', ['loc-home'])]);
  expect(around).toContain('href="electrical.html#pd-a"');
  expect(around).toContain("recorded for 'A name'");
  expect(summary([circuit('circ-a', 'pd-a', ['loc-home']), circuit('circ-b', 'pd-a', ['loc-kitchen'])])).not.toContain('recorded for');
  expect(summary([circuit('circ-x', 'TBD', ['loc-home'])])).toContain("recorded for 'A name'");
});

test('a room is summed up by the breakers whose own circuits serve it', () => {
  const summary = (devices: Data[], circuits: Data[], places = ['loc-kitchen']) => electricalModule.roomSummary?.of(inspect(devices, circuits).home, 'loc-kitchen', places) ?? '';
  const named = [RCD, device('pd-a', '2', { name: 'Oven <1>', upstream: 'pd-rcd' }), device('pd-b', '3', { name: 'Bath' })];
  expect(summary(named, CIRCUITS)).toContain('Oven &#60;1&#62;');
  expect(summary(named, CIRCUITS)).toContain('href="electrical.html#pd-a"');
  expect(summary(named, CIRCUITS)).not.toMatch(/pd-rcd|Bath/);
  expect(summary(named, CIRCUITS, ['loc-kitchen', 'loc-bath'])).toContain('Bath');
  const loose = summary(named, [circuit('circ-x', 'TBD', ['loc-kitchen'], { name: 'Hob' })]);
  expect(loose).toContain('Hob');
  expect(loose).toContain('breaker not recorded');
  expect(loose).toContain('href="electrical.html#circ-x"');
  expect(summary(named, [circuit('circ-x', 'pd-a', ['loc-kitchen'], { status: 'retired' })])).toBe('');
  expect(summary(named, [circuit('circ-x', 'pd-a', 'TBD')])).toBe('');
});

test('two active devices at one position are an error', () => {
  expect(inspect([...DEVICES, device('pd-c', '2')]).brief).toEqual(['error electrical-position pd-c']);
  expect(inspect([...DEVICES, device('pd-c', '2', { status: 'retired' })]).brief).toEqual([]);
  expect(inspect([...DEVICES, device('pd-c', 'TBD'), device('pd-d', 'TBD')]).brief).toEqual([]);
  const garage = { id: 'board-garage', location: 'loc-home' };
  expect(inspect([...DEVICES, device('pd-c', '2', { board: 'board-garage' })], CIRCUITS, [BOARD, garage]).brief).toEqual([]);
});

test('an active circuit on a retired device is an error', () => {
  const devices = [...DEVICES, device('pd-old', '4', { status: 'retired' })];
  expect(inspect(devices, [...CIRCUITS, circuit('circ-c', 'pd-old', ['loc-bath'])]).brief).toEqual(['error electrical-retired circ-c']);
  expect(inspect(devices, [...CIRCUITS, circuit('circ-c', 'pd-old', ['loc-bath'], { status: 'retired' })]).brief).toEqual([]);
});

test('an upstream cycle is an error, and does not hang', () => {
  const result = inspect([device('pd-a', '1', { upstream: 'pd-b' }), device('pd-b', '2', { upstream: 'pd-a' })]);
  expect(result.brief).toEqual(['error hierarchy pd-a', 'error hierarchy pd-b']);
  expect(linkOf('pd-a', result)).toEqual(['loc-bath', 'loc-kitchen']);
});

test('an unquoted position is an error', () => {
  expect(inspect([...DEVICES, { ...device('pd-c', ''), position: 4 }]).brief).toEqual(['error schema pd-c']);
});

test('only an on-site check verifies a breaker', () => {
  const verified = (source: string) => inspect([RCD, device('pd-a', '2', { verification: 'verified', source })], []).brief;
  expect(verified('owner')).toEqual(['error verification pd-a']);
  expect(verified('on-site')).toEqual([]);
});

test('an RCD covers everything downstream', () => {
  expect(linkOf('pd-rcd')).toEqual(['loc-bath', 'loc-kitchen']);
  expect(linkOf('pd-a')).toEqual(['loc-kitchen']);
  expect(linkOf('circ-b')).toEqual(['loc-bath']);
  expect(circuitsBehind(inspect().home, 'pd-rcd').map(c => c.id)).toEqual(['circ-a', 'circ-b']);
});

test('a device with nothing behind it, and a circuit with unknown rooms, have an empty link', () => {
  const result = inspect([...DEVICES, device('pd-main', '9', { kind: 'switch' })], [...CIRCUITS, circuit('circ-c', 'pd-a', 'TBD')]);
  expect(result.brief).toEqual([]);
  expect(linkOf('pd-main', result)).toEqual([]);
  expect(linkOf('circ-c', result)).toEqual([]);
});

test('says when only some of the rooms are known', () => {
  const result = inspect(DEVICES, [...CIRCUITS, circuit('circ-c', 'pd-a', 'TBD'), circuit('circ-d', 'pd-b', ['loc-bath', 'TBD'])]);
  const note = (id: string) => result.links.find(l => l.itemId === id)?.note;
  expect(note('pd-rcd')).toBe('The rooms of 2 of the 4 circuits behind this device are not fully recorded.');
  expect(note('circ-d')).toBe('Not all rooms of this circuit are recorded.');
  expect(note('circ-a')).toBeUndefined();
});

test('a required field that is left out counts as unknown', () => {
  const { progress } = inspect([RCD, device('pd-a', '2', { rating: undefined })], [circuit('circ-a', 'pd-a', ['loc-bath'])]);
  expect(progress).toMatchObject({ state: 'in-progress', missing: ['protective devices: rating unknown for 1'] });
});

test('retired circuits and devices have no link', () => {
  const result = inspect([...DEVICES, device('pd-old', '4', { status: 'retired' })], [circuit('circ-a', 'pd-a', ['loc-bath'], { status: 'retired' })]);
  expect(linkOf('pd-a', result)).toEqual([]);
  expect(linkOf('pd-old', result)).toBeUndefined();
  expect(linkOf('circ-a', result)).toBeUndefined();
});

test('counts what is unknown', () => {
  const { progress } = inspect([RCD, device('pd-a', '2', { rating: 'TBD' }), device('pd-b', '3', { rating: 'TBD' })],
    [circuit('circ-a', 'pd-a', ['loc-bath'], { cable: 'TBD' })]);
  expect(progress).toMatchObject({ state: 'in-progress', missing: ['protective devices: rating unknown for 2', 'circuits: cable unknown for 1'] });
});

test('is in progress with a board and nothing else', () => {
  expect(inspect([], []).progress).toMatchObject({ state: 'in-progress', missing: ['No protective devices yet', 'No circuits yet'] });
});

test('is not started without records', () => {
  expect(inspectFile('boards: []\n').progress).toEqual({ state: 'not-started', total: 0, verified: 0, missing: [] });
});

test('is verified when every active record is', () => {
  const sure = { verification: 'verified', source: 'on-site' };
  const all = (records: Data[]) => records.map(r => ({ ...r, ...sure }));
  const old = device('pd-old', '4', { status: 'retired' });
  expect(inspect([...all(DEVICES), old], all(CIRCUITS), all([BOARD])).progress).toMatchObject({ state: 'verified', total: 6, verified: 6 });
});

test('says when the file cannot be read', () => {
  expect(inspectFile('boards: [\n').progress).toMatchObject({ state: 'in-progress', missing: ['inventory/electrical.yaml cannot be read'] });
});
