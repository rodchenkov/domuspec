import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Finding } from '../../src/core/types.js';
import { type Entry, frame, pageHead } from '../../src/site/frame.js';

const entries: Entry[] = [{ file: 'index.html', title: 'Overview', icon: 'home' }, { file: 'walls.html', title: 'Walls', icon: 'wall' }];
const finding = (level: Finding['level']): Finding => ({ level, rule: 'r', file: 'a.yaml', id: 'x-1', message: '<broken>' });
const make = (findings: Finding[] = []) => frame({ homeName: 'My <home>', current: 'walls.html', entries, findings, content: '' });

test('marks the current page and escapes the name', () => {
  expect(make()).toMatch(/<a href="walls.html"[^>]*aria-current="page"/);
  expect(make().match(/aria-current/g)).toHaveLength(1);
  expect(make()).toContain('My &#60;home&#62;');
});

test('has a button for problems only when there are some, and names both kinds', () => {
  expect(make()).not.toContain('class="problems');
  expect(make([finding('error')])).toContain('1 error<');
  expect(make([finding('error'), finding('error'), finding('warning')])).toContain('2 errors, 1 warning<');
  expect(make([finding('warning')])).toMatch(/class="problems is-warning"/);
  expect(make([finding('error'), finding('warning')])).toMatch(/class="problems is-error"/);
  expect(make([finding('error')])).toContain('&#60;broken&#62;');
});

test('the title says how much is verified and what is missing', () => {
  const html = pageHead('Walls', { state: 'in-progress', total: 4, verified: 2, missing: ['<one>', 'two'] });
  expect(html).toMatch(/<h1>Walls<\/h1>[\s\S]*2 of 4 verified, 2 gaps/);
  expect(html).toContain('<li>&#60;one&#62;</li>');
  expect(pageHead('Walls', { state: 'filled', total: 1, verified: 0, missing: [] })).not.toContain('gap');
  expect(pageHead('Walls')).not.toContain('verified');
});

test('every icon is listed with its licence', () => {
  const files = readdirSync('src/site/icons').filter(f => f.endsWith('.svg'));
  const licence = readFileSync('src/site/icons/LICENSE.md', 'utf8');
  expect(files).toHaveLength(8);
  for (const file of files) expect(licence).toContain(file);
  expect(licence).toContain('Apache License');
});
