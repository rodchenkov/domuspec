import { expect, test } from 'vitest';
import { loadHome } from '../src/core/load.js';
import { checkHome } from '../src/core/rules.js';
import { modules } from '../src/modules/index.js';

test('the example has no findings and shows different states', () => {
  const home = loadHome('example', modules);
  expect(checkHome(home, modules)).toEqual([]);
  expect(modules.map(m => m.progress(home).state)).toEqual(['filled', 'in-progress', 'in-progress']);
});
