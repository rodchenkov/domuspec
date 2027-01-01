import { describe, expect, test } from 'vitest';
import { loadHome } from '../../src/core/load.js';
import { checkHome } from '../../src/core/rules.js';
import type { Finding } from '../../src/core/types.js';
import { HOME, list, pipes, room, validHome } from '../helpers.js';

const TODAY = new Date('2027-01-10T12:00:00Z');
const A = { id: 'pipe-a', location: 'loc-home' };

function check(files: Record<string, string>): Finding[] {
  return checkHome(loadHome(validHome(files), [pipes]), [pipes], TODAY);
}
const withPipes = (...records: Record<string, unknown>[]) => check({ 'inventory/pipes.yaml': list('pipes', ...records) });
const withLocations = (...records: Record<string, unknown>[]) => check({ 'inventory/locations.yaml': list('locations', ...records) });
const brief = (findings: Finding[]) => findings.map(f => `${f.rule} ${f.id}`);

test('a valid home has no findings', () => {
  expect(withPipes(A, { ...A, id: 'pipe-b', from: 'pipe-a' })).toEqual([]);
  expect(withLocations(HOME, { id: 'loc-up', kind: 'floor', parent: 'loc-home' }, room('loc-bath', { parent: 'loc-up' }),
    { id: 'loc-garden', kind: 'outdoor', parent: 'loc-home' })).toEqual([]);
});

describe('schema', () => {
  test('names the record and the field', () => {
    const [missing, ...rest] = withPipes({ id: 'pipe-a' });
    expect(rest).toEqual([]);
    expect(missing).toMatchObject({ level: 'error', rule: 'schema', file: 'inventory/pipes.yaml', id: 'pipe-a', message: "'location' is missing." });
    expect(withPipes({ ...A, colour: 'red' })[0]).toMatchObject({ rule: 'schema', id: 'pipe-a', message: "'colour' is not a field of this record." });
    expect(withPipes({ ...A, status: 'broken' })[0]?.message).toBe("'status' must be one of: active, planned, spare, retired.");
  });
  test('reports a record without an ID, and a list that is not a list', () => {
    expect(withPipes({ location: 'loc-home' }).map(f => f.message)).toEqual(["pipes, record 1: 'id' is missing."]);
    expect(check({ 'inventory/pipes.yaml': 'pipes: many\n' }).map(f => f.rule)).toEqual(['schema']);
  });
});

test.each([
  ['duplicate', [A, A], ['id pipe-a']],
  ['wrong prefix', [{ ...A, id: 'tube-a' }], ['id tube-a']],
  ['reserved example', [{ ...A, id: 'pipe-example-a' }], ['id pipe-example-a']],
  ['unknown reference', [{ ...A, location: 'loc-nowhere' }], ['reference pipe-a']],
  ['reference into another list', [{ ...A, location: 'pipe-a' }], ['reference pipe-a']],
  ['no source', [{ ...A, source: undefined }], ['verification pipe-a']],
  ['no date', [{ ...A, checked_on: undefined }], ['verification pipe-a']],
  ['source too weak', [{ ...A, verification: 'verified' }], ['verification pipe-a']],
  ['impossible date', [{ ...A, checked_on: '2027-02-30' }], ['verification pipe-a']],
  ['date after tomorrow', [{ ...A, checked_on: '2027-01-12' }], ['verification pipe-a']],
  ['tbd without missing', [{ ...A, verification: 'tbd', source: undefined, checked_on: undefined }], ['verification pipe-a']],
  ['doc does not exist', [{ ...A, doc: 'docs/none.md' }], ['doc-path pipe-a']],
])('%s is an error', (_, records, expected) => {
  expect(brief(withPipes(...records))).toEqual(expected);
});

test('an ID is unique across all lists', () => {
  const findings = check({
    'inventory/locations.yaml': list('locations', HOME, room('loc-a')),
    'inventory/pipes.yaml': list('pipes', { ...A, id: 'loc-a' }),
  });
  expect(findings.map(f => f.message).join()).toContain('unique');
});

test.each([
  ['strong source', { verification: 'verified', source: 'on-site' }],
  ['tomorrow, for time zones ahead of UTC', { checked_on: '2027-01-11' }],
  ['tbd with missing', { verification: 'tbd', source: undefined, checked_on: undefined, missing: 'All of it' }],
  ['TBD as a reference', { location: 'TBD' }],
])('%s is fine', (_, extra) => {
  expect(withPipes({ ...A, ...extra })).toEqual([]);
});

test('references into an unreadable file are not reported', () => {
  const findings = check({ 'inventory/locations.yaml': 'locations: [\n', 'inventory/pipes.yaml': list('pipes', A) });
  expect(findings.map(f => f.rule)).toEqual(['parse']);
});

test.each([
  ['two roots', [HOME, { id: 'loc-other', kind: 'house' }], ['hierarchy loc-other']],
  ['root with a parent', [{ ...HOME, parent: 'loc-a' }, room('loc-a', { parent: 'TBD' })], ['hierarchy loc-home']],
  ['room without a parent', [HOME, room('loc-a', { parent: undefined })], ['hierarchy loc-a']],
  ['floor in a room', [HOME, room('loc-a'), { id: 'loc-up', kind: 'floor', parent: 'loc-a' }], ['hierarchy loc-up']],
  ['garden on a floor', [HOME, room('loc-a'), { id: 'loc-garden', kind: 'outdoor', parent: 'loc-a' }], ['hierarchy loc-garden']],
  ['cycle', [HOME, room('loc-a', { parent: 'loc-b' }), room('loc-b', { parent: 'loc-a' })], ['hierarchy loc-a', 'hierarchy loc-b']],
])('%s is a wrong hierarchy', (_, records, expected) => {
  expect(brief(withLocations(...records))).toEqual(expected);
});

test('a parent may be unknown', () => {
  expect(withLocations(HOME, room('loc-a', { parent: 'TBD' }))).toEqual([]);
});

test('adds the findings of present modules only', () => {
  const finding: Finding = { level: 'warning', rule: 'pipes', file: 'x', message: 'Leak' };
  const leaking = { ...pipes, check: () => [finding] };
  expect(checkHome(loadHome(validHome(), [leaking]), [leaking], TODAY)).toEqual([finding]);
  const absent = validHome({ 'home.yaml': 'format: 1\nname: A\nmodules: { pipes: absent }\n' });
  expect(checkHome(loadHome(absent, [leaking]), [leaking], TODAY)).toEqual([]);
});
