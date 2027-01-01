import { expect, test } from 'vitest';
import { loadHome } from '../../src/core/load.js';
import { recordSchema, ref } from '../../src/core/schema.js';
import { HomeError, type Module } from '../../src/core/types.js';
import { LOCATIONS, makeHome, validHome } from '../helpers.js';

const pipes: Module = {
  id: 'pipes',
  title: 'Pipes',
  registries: [{
    file: 'inventory/pipes.yaml',
    lists: [{ name: 'pipes', prefix: 'pipe', references: { location: 'locations' }, acceptedSources: ['owner'], requiredFields: ['location'] }],
    schema: { type: 'object', properties: { pipes: { type: 'array', items: recordSchema('pipe', ['location'], { location: ref('loc') }) } } },
  }],
  check: () => [],
  progress: () => ({ state: 'not-started', total: 0, verified: 0, missing: [] }),
  planLinks: () => [],
  guide: '',
};

test('loads locations', () => {
  const home = loadHome(validHome(), []);
  expect(home.records.map(r => [r.list, r.file, r.id])).toEqual([['locations', 'inventory/locations.yaml', 'loc-home']]);
  expect(home.findings).toEqual([]);
});

test('a missing registry file is no error', () => {
  const home = loadHome(makeHome({ 'home.yaml': 'format: 1\nname: A\n' }), [pipes]);
  expect(home.records).toEqual([]);
  expect(home.findings).toEqual([]);
});

test.each(['pipes: []\n', 'pipes:\n', '', '# nothing yet\n'])('%j means no records', content => {
  const home = loadHome(validHome({ 'inventory/pipes.yaml': content }), [pipes]);
  expect(home.records.map(r => r.id)).toEqual(['loc-home']);
  expect(home.findings).toEqual([]);
  expect(home.unreadable).toEqual([]);
});

test.each(['pipes: [\n', 'just text\n', '- a list\n'])('the broken file %j makes only itself unreadable', content => {
  const home = loadHome(validHome({ 'inventory/pipes.yaml': content }), [pipes]);
  expect(home.unreadable).toEqual(['inventory/pipes.yaml']);
  expect(home.findings).toHaveLength(1);
  expect(home.findings[0]).toMatchObject({ level: 'error', rule: 'parse', file: 'inventory/pipes.yaml' });
  expect(home.records.map(r => r.id)).toEqual(['loc-home']);
});

test('keeps dates as text', () => {
  expect(loadHome(validHome(), []).records[0]?.data.checked_on).toBe('2027-01-01');
});

test('reads a file with BOM and CRLF', () => {
  const home = loadHome(validHome({ 'inventory/locations.yaml': '\uFEFF' + LOCATIONS.replaceAll('\n', '\r\n') }), []);
  expect(home.findings).toEqual([]);
  expect(home.records[0]?.data.name).toBe('Home');
});

test('lists files that no present module knows', () => {
  const files = { 'inventory/devices.yaml': 'devices: []\n', 'inventory/pipes.yaml': 'pipes: [\n' };
  expect(loadHome(validHome(files), [pipes]).unchecked).toEqual(['inventory/devices.yaml']);
  const absent = loadHome(validHome({ ...files, 'home.yaml': 'format: 1\nname: A\nmodules: { pipes: absent }\n' }), [pipes]);
  expect(absent.unchecked).toEqual(['inventory/devices.yaml', 'inventory/pipes.yaml']);
  expect(absent.unreadable).toEqual([]);
});

test('works in a folder with spaces and other letters', () => {
  expect(loadHome(validHome({}, 'Мой дом'), []).records).toHaveLength(1);
});

test('throws the findings of a wrong home.yaml', () => {
  const root = makeHome({ 'home.yaml': 'format: 2\nname: A\n' });
  expect(() => loadHome(root, [])).toThrow(HomeError);
});
