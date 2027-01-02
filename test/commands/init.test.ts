import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { init } from '../../src/commands/init.js';
import { loadHome } from '../../src/core/load.js';
import { checkHome } from '../../src/core/rules.js';
import { modules } from '../../src/modules/index.js';
import { readPlan } from '../../src/modules/plan/drawio.js';
import { makeHome } from '../helpers.js';

const FILES = ['.gitignore', 'AGENTS.md', 'CLAUDE.md', 'home.yaml', 'inventory/locations.yaml', 'package.json', 'plan/template.drawio.svg'];
const version = JSON.parse(readFileSync('package.json', 'utf8')).version as string;

test('a new home passes the check and nothing is started', () => {
  const root = makeHome({});
  expect(init(root, 'house', '2027-01-01')).toEqual({ created: FILES, kept: [] });
  const home = loadHome(root, modules);
  expect(checkHome(home, modules)).toEqual([]);
  expect(modules.map(m => m.progress(home).state)).toEqual(['not-started', 'not-started', 'not-started']);
  expect(home.records[0]).toMatchObject({ id: 'loc-home', data: { kind: 'house', source: 'owner', checked_on: '2027-01-01' } });
  expect(readPlan(readFileSync(join(root, 'plan/template.drawio.svg'), 'utf8')).shapes).toEqual([]);
});

test('never overwrites', () => {
  const root = makeHome({ 'AGENTS.md': 'my rules', 'inventory/locations.yaml': 'locations: []\n' });
  const { created, kept } = init(root, 'apartment', '2027-01-01');
  expect(kept).toEqual(['AGENTS.md', 'inventory/locations.yaml']);
  expect(created).not.toContain('AGENTS.md');
  expect(readFileSync(join(root, 'AGENTS.md'), 'utf8')).toBe('my rules');
});

test('pins the exact version of the tool, from its repository', () => {
  const root = makeHome({});
  init(root, 'apartment', '2027-01-01');
  const created = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  expect(created).toMatchObject({ private: true, devDependencies: { domuspec: `github:rodchenkov/domuspec#v${version}` } });
});

test('keeps the site and the dependencies out of Git', () => {
  const root = makeHome({});
  init(root, 'apartment', '2027-01-01');
  expect(readFileSync(join(root, '.gitignore'), 'utf8').split('\n')).toEqual(expect.arrayContaining(['/site/', 'node_modules/']));
});

test('leaves rules for AI assistants', () => {
  const root = makeHome({});
  init(root, 'apartment', '2027-01-01');
  const rules = readFileSync(join(root, 'AGENTS.md'), 'utf8').replaceAll('\n  ', ' ');
  for (const rule of [
    'Run `npx domuspec status` to see what comes next, and `npx domuspec guide <module>` before filling in a module.',
    'Ask the person. Never invent a value; write `TBD`.',
    'Set `verified` only with an accepted source. Never claim `owner` or `on-site` unless the person said so.',
    'Never ask for or write a secret. Keep the repository private.',
    'Run `npx domuspec check` after every change.',
    'This repository holds private facts about a home. Never publish it.',
  ]) expect(rules).toContain(rule);
  expect(readFileSync(join(root, 'CLAUDE.md'), 'utf8').trim()).toBe('@AGENTS.md');
  expect(existsSync(join(root, 'site'))).toBe(false);
  expect(readdirSync(root)).not.toContain('example');
});
