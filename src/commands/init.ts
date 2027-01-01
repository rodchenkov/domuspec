import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { SUPPORTED_FORMAT } from '../core/config.js';
import { INSTALL_SOURCE } from '../core/version.js';
import { createPlanSvg } from '../modules/plan/draft.js';

const template = (name: string) => readFileSync(new URL(`../templates/${name}`, import.meta.url), 'utf8');

/** Creates the files of a new home. A file that exists stays as it is. */
export function init(root: string, kind: 'apartment' | 'house', today: string): { created: string[]; kept: string[] } {
  const files: Record<string, string> = {
    '.gitignore': '/site/\nnode_modules/\n',
    'AGENTS.md': template('AGENTS.md'),
    'CLAUDE.md': template('CLAUDE.md'),
    'home.yaml': `format: ${SUPPORTED_FORMAT}
name: Home
modules:
  plan:
    floors: []
  # A module that this home does not have:
  # electrical: absent
`,
    'inventory/locations.yaml': `locations:
  - id: loc-home
    name: Home
    kind: ${kind}
    status: active
    verification: assumed
    source: owner
    checked_on: ${today}
`,
    'package.json': `${JSON.stringify({ name: 'my-home', private: true, devDependencies: { domuspec: INSTALL_SOURCE } }, null, 2)}\n`,
    'plan/template.drawio.svg': createPlanSvg([]),
  };
  const names = Object.keys(files);
  const kept = names.filter(name => existsSync(join(root, name)));
  const created = names.filter(name => !kept.includes(name));
  for (const name of created) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), files[name] ?? '');
  }
  return { created, kept };
}
