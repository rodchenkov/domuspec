import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll } from 'vitest';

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
