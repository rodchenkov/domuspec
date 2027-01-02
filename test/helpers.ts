import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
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
  icon: 'wall',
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

export interface TestShape { id: string; width?: number; height?: number; layer?: string; note?: string }

const xml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** A plan in the form that draw.io saves, see docs/plan-format.md. */
export function planSvg(shapes: TestShape[], options: { compressed?: boolean; pictureIds?: string[] } = {}): string {
  const layers = [...new Set(['layer-rooms', ...shapes.map(s => s.layer ?? 'layer-rooms')])];
  const cells = shapes.map(({ id, width = 3000, height = 4000, layer = 'layer-rooms', note }) => {
    const cell = (attributes: string) => `<mxCell ${attributes}parent="${layer}" style="html=0;" vertex="1"><mxGeometry width="${width}" height="${height}" as="geometry"/></mxCell>`;
    return note ? `<object label="" note="${note}" id="${id}">${cell('')}</object>` : cell(`id="${id}" `);
  });
  const model = `<mxGraphModel><root><mxCell id="0"/>${layers.map(l => `<mxCell id="${l}" parent="0"/>`).join('')}${cells.join('')}</root></mxGraphModel>`;
  const diagram = options.compressed ? deflateRawSync(encodeURIComponent(model)).toString('base64') : model;
  const picture = (options.pictureIds ?? shapes.map(s => s.id)).map(id => `<g data-cell-id="${id}"><rect width="3000" height="4000"/></g>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9000 9000" content="${xml(`<mxfile><diagram>${diagram}</diagram></mxfile>`)}"><g data-cell-id="0">${picture.join('')}</g></svg>`;
}
