import { expect, test } from 'vitest';
import { loadHome } from '../../src/core/load.js';
import { activeRooms, ancestors, locationsRegistry } from '../../src/core/locations.js';
import { countVerified } from '../../src/core/progress.js';
import { HOME, list, room, validHome } from '../helpers.js';

const home = (...records: Record<string, unknown>[]) => loadHome(validHome({ 'inventory/locations.yaml': list('locations', ...records) }), []);

test('ancestors start with the location itself', () => {
  expect(ancestors(home(HOME, room('loc-a'), room('loc-b', { parent: 'loc-a' })), 'loc-b')).toEqual(['loc-b', 'loc-a', 'loc-home']);
});

test('ancestors stop at TBD, at unknown locations and in a cycle', () => {
  expect(ancestors(home(HOME, room('loc-a', { parent: 'TBD' })), 'loc-a')).toEqual(['loc-a']);
  expect(ancestors(home(HOME), 'loc-nowhere')).toEqual([]);
  expect(ancestors(home(room('loc-a', { parent: 'loc-b' }), room('loc-b', { parent: 'loc-a' })), 'loc-a')).toEqual(['loc-a', 'loc-b']);
});

test('active rooms leave out retired rooms and other kinds', () => {
  const rooms = activeRooms(home(HOME, room('loc-a'), room('loc-b', { status: 'retired' }), { id: 'loc-c', kind: 'spot', parent: 'loc-a' }));
  expect(rooms.map(r => r.id)).toEqual(['loc-a']);
});

test('counts only active records', () => {
  const { records } = home(HOME, room('loc-a', { verification: 'verified' }), room('loc-b', { verification: 'verified', status: 'retired' }));
  expect(countVerified(records, locationsRegistry)).toEqual({ total: 2, verified: 1 });
});

test('"verified" from a source that is not enough does not count', () => {
  const { records } = home(HOME, room('loc-a', { verification: 'verified', source: 'told' }));
  expect(countVerified(records, locationsRegistry)).toEqual({ total: 2, verified: 0 });
});
