import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll } from 'vitest';
import { idRef, recordSchema } from '../src/core/schema.js';
import type { Module } from '../src/core/types.js';

const created: string[] = [];
afterAll(() => created.splice(0).forEach(folder => rmSync(folder, { recursive: true, force: true })));

/** Writes the files into a new temporary folder and returns its path. */
export function makeHome(files: Record<string, string>, folder = 'home'): string {
  const base = mkdtempSync(join(tmpdir(), 'domuspec-'));
  created.push(base);
  const root = join(base, folder);
  mkdirSync(root);
  for (const [name, content] of Object.entries(files)) {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return root;
}

export const LOCATIONS = `locations:
  - id: loc-home
    name: Home
    kind: apartment
    status: active
    verification: assumed
    source: owner
    checked_on: 2027-01-01
`;

/** The smallest home without findings. Overrides replace whole files. */
export function validHome(overrides: Record<string, string> = {}, folder?: string): string {
  return makeHome({
    'home.yaml': 'format: 1\nname: Test home\nmodules: {}\n',
    'inventory/locations.yaml': LOCATIONS,
    ...overrides,
  }, folder);
}

/** A small module for tests of the core. */
export const pipes: Module = {
  id: 'pipes',
  title: 'Pipes',
  registries: [{
    file: 'inventory/pipes.yaml',
    lists: [{
      name: 'pipes',
      prefix: 'pipe',
      references: { location: 'locations', from: 'pipes' },
      acceptedSources: ['on-site'],
      requiredFields: ['location'],
    }],
    schema: {
      type: 'object',
      properties: { pipes: { type: 'array', items: recordSchema(['location'], { location: idRef, from: idRef }) } },
    },
  }],
  check: () => [],
  progress: () => ({ state: 'not-started', total: 0, verified: 0, missing: [] }),
  planLinks: () => [],
  guide: '',
};

const COMMON = { status: 'active', verification: 'assumed', source: 'owner', checked_on: '2027-01-01' };

/** YAML of a registry list. Every record gets valid common fields; `undefined` removes one. */
export function list(name: string, ...records: Record<string, unknown>[]): string {
  const lines = records.map(record => {
    const entries = Object.entries({ name: 'A name', ...COMMON, ...record }).filter(([, value]) => value !== undefined);
    return `  - ${JSON.stringify(Object.fromEntries(entries))}\n`;
  });
  return `${name}:\n${lines.join('')}`;
}

export const HOME = { id: 'loc-home', kind: 'apartment' };
export const room = (id: string, extra: Record<string, unknown> = {}) => ({ id, kind: 'room', parent: 'loc-home', ...extra });
