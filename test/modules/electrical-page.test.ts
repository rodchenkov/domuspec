import { expect, test } from 'vitest';
import { type Group, groupsOf, isDeviceVerified } from '../../src/modules/electrical/page.js';

const device = (id: string, data = {}) => ({ list: 'protective_devices', file: '', id, data: { kind: 'mcb', status: 'active', ...data } });
const ids = (groups: Group[]) => groups.map(g => [g.rcd?.id, g.devices.map(d => d.id)]);

test('groups devices by the nearest RCD above them, the others first', () => {
  expect(ids(groupsOf([device('pd-main', { kind: 'switch' }), device('pd-rcd', { kind: 'rcd', upstream: 'pd-main' }),
    device('pd-a', { upstream: 'pd-rcd' }), device('pd-b', { upstream: 'pd-a' }), device('pd-loose', { upstream: 'pd-main' })])))
    .toEqual([[undefined, ['pd-main', 'pd-loose']], ['pd-rcd', ['pd-rcd', 'pd-a', 'pd-b']]]);
});

test('a circle, a missing or a malformed upstream does not stop it', () => {
  expect(ids(groupsOf([device('pd-a', { upstream: 'pd-b' }), device('pd-b', { upstream: 'pd-a' }), device('pd-c', { upstream: 'pd-gone' }), device('pd-d', { upstream: 5 })])))
    .toEqual([[undefined, ['pd-a', 'pd-b', 'pd-c', 'pd-d']]]);
});

test('a device is verified only together with all its circuits', () => {
  const sure = { verification: 'verified', source: 'on-site', checked_on: '2027-01-01' };
  const circuit = (data: object) => ({ list: 'circuits', file: '', id: 'circ-a', data: { ...data } });
  expect(isDeviceVerified(device('pd-a', sure), [])).toBe(true);
  expect(isDeviceVerified(device('pd-a', sure), [circuit(sure)])).toBe(true);
  expect(isDeviceVerified(device('pd-a', sure), [circuit(sure), circuit({ ...sure, verification: 'assumed' })])).toBe(false);
  expect(isDeviceVerified(device('pd-a', { ...sure, source: 'told' }), [])).toBe(false);
});
