import { expect, test } from 'vitest';
import { loadHome } from '../../src/core/load.js';
import { readPlan } from '../../src/modules/plan/drawio.js';
import { preparePlanSvg, resolveShape } from '../../src/site/svg.js';
import { HOME, list, planSvg, room, validHome } from '../helpers.js';

test('removes the drawing, scripts, handlers and outside links', () => {
  const svg = planSvg([{ id: 'loc-a' }]).replace('<g data-cell-id="0">', `<g data-cell-id="0" onclick="steal()">
    <script>steal()</script><image href="https://example.com/a.png"/><image href="data:image/png;base64,AA=="/>
    <a href="javascript:steal()"><text>Link</text></a><rect style="fill: url(https://example.com/b.svg)"/><rect fill="url(#local)"/>
    <style>@import "https://example.com/c.css";</style>`);
  const result = preparePlanSvg(readPlan(svg), 'Plan of A');
  for (const bad of ['mxfile', 'content=', 'script', 'steal', 'example.com', 'onclick']) expect(result).not.toContain(bad);
  for (const good of ['data-cell-id="loc-a"', 'data:image/png', 'Link', 'url(#local)', 'viewBox', 'aria-label="Plan of A"', 'role="group"']) expect(result).toContain(good);
});

test('a location without a shape uses its nearest parent', () => {
  const home = loadHome(validHome({
    'inventory/locations.yaml': list('locations', HOME, room('loc-a'), { id: 'loc-board', kind: 'spot', parent: 'loc-a' }, { id: 'loc-garden', kind: 'outdoor', parent: 'loc-home' }),
  }), []);
  const shapes = new Set(['loc-a']);
  expect(resolveShape(home, 'loc-a', shapes)).toBe('loc-a');
  expect(resolveShape(home, 'loc-board', shapes)).toBe('loc-a');
  expect(resolveShape(home, 'loc-garden', shapes)).toBeUndefined();
});

test('a shape is found even when the locations cannot be read', () => {
  const home = loadHome(validHome({ 'inventory/locations.yaml': 'locations: [\n' }), []);
  expect(resolveShape(home, 'loc-a', new Set(['loc-a']))).toBe('loc-a');
});
