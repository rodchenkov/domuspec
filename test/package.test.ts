import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { makeHome } from './helpers.js';

test('the packed tool works in an empty folder', () => {
  const root = makeHome({}, 'my home');
  const sh = (command: string, cwd: string) => execSync(command, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  sh(`npm pack --pack-destination "${root}"`, process.cwd());
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  sh(`npm install --prefer-offline --no-audit --no-fund ./domuspec-${version}.tgz`, root);
  sh('npx domuspec init --kind apartment', root);
  expect(sh('npx domuspec check', root)).toContain('0 errors');
  expect(sh('npx domuspec guide electrical', root)).toContain('Electrical');
  sh('npx domuspec build', root);
  expect(existsSync(join(root, 'site/index.html'))).toBe(true);
}, 180_000);
