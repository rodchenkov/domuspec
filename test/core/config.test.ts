import { expect, test } from 'vitest';
import { loadConfig } from '../../src/core/config.js';
import { makeHome } from '../helpers.js';

const load = (yaml: string) => loadConfig(makeHome({ 'home.yaml': yaml }), ['plan', 'electrical']);
const messages = (yaml: string) => load(yaml).findings.map(f => f.message);

test('rejects a newer format', () => {
  expect(messages('format: 2\nname: A\nmodules: {}\n'))
    .toEqual(['This home uses format 2, but this tool supports format 1. Update the tool.']);
});

test('rejects an unknown module and names the known ones', () => {
  expect(messages('format: 1\nname: A\nmodules: { gas: {} }\n'))
    .toEqual(["Unknown module 'gas'. Known modules: plan, electrical."]);
});

test('accepts an absent and an empty module', () => {
  const { config, findings } = load('format: 1\nname: A\nmodules: { plan: absent, electrical: {} }\n');
  expect(findings).toEqual([]);
  expect(config?.modules).toEqual({ plan: 'absent', electrical: {} });
});

test('accepts a module that was named without settings, and no modules at all', () => {
  expect(load('format: 1\nname: A\nmodules:\n  plan:\n').config?.modules).toEqual({ plan: {} });
  expect(load('format: 1\nname: A\n').config?.modules).toEqual({});
});

test('reports a missing home.yaml', () => {
  const { config, findings } = loadConfig(makeHome({}), ['plan']);
  expect(config).toBeUndefined();
  expect(findings[0]?.message).toContain("command 'init'");
});

test('reports a home.yaml that is not YAML, or has no format or name', () => {
  expect(load('format: [\n').config).toBeUndefined();
  expect(load('format: [\n').findings).toHaveLength(1);
  expect(messages('name: A\n').join()).toContain('format');
  expect(messages('format: 1\n').join()).toContain('name');
});

test.each(['../other.svg', 'plan/../../other.svg', 'C:/other.svg', '/other.svg'])('rejects the plan file %s outside the home', file => {
  const yaml = `format: 1\nname: A\nmodules:\n  plan:\n    floors:\n      - { location: loc-home, file: '${file}', verification: tbd }\n`;
  expect(messages(yaml).join()).toContain('inside the home');
});

test('rejects a floor without a location', () => {
  expect(messages('format: 1\nname: A\nmodules: { plan: { floors: [{ file: a.svg, verification: tbd }] } }\n').join()).toContain('location');
});
