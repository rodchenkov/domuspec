import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { PlanError, readPlan } from '../../../src/modules/plan/drawio.js';
import { planSvg } from '../../helpers.js';

test('reads rooms saved by draw.io', () => {
  const plan = readPlan(readFileSync('test/fixtures/saved-by-drawio.drawio.svg', 'utf8'));
  expect(plan.shapes).toEqual([
    { id: 'loc-living', layer: 'layer-rooms', width: 4000, height: 5000 }, // wrapped in <object>
    { id: 'loc-hall', layer: 'layer-rooms', width: 7400, height: 5900 },
    { id: 'loc-bedroom', layer: 'layer-rooms', width: 6100, height: 5000 },
  ]);
  expect(plan.pictureIds).toEqual(['loc-living', 'loc-hall', 'loc-bedroom']);
});

test('reads compressed and plain drawings alike', () => {
  const shapes = [{ id: 'loc-a' }, { id: 'loc-b', note: 'Спальня', layer: 'other' }];
  const plain = readPlan(planSvg(shapes)).shapes;
  expect(plain.map(s => [s.id, s.layer])).toEqual([['loc-a', 'layer-rooms'], ['loc-b', 'other']]);
  expect(readPlan(planSvg(shapes, { compressed: true })).shapes).toEqual(plain);
});

test('finds the layer of a shape in a group', () => {
  const svg = planSvg([{ id: 'group' }, { id: 'loc-a', layer: 'group' }]).replace('&lt;mxCell id=&quot;group&quot; parent=&quot;0&quot;/&gt;', '');
  expect(readPlan(svg).shapes.map(s => s.layer)).toEqual(['layer-rooms']);
});

test('ignores shapes that are not locations', () => {
  expect(readPlan(planSvg([{ id: 'wall-1' }])).shapes).toEqual([]);
});

test('rejects an SVG without a drawing, and a file that is no SVG', () => {
  expect(() => readPlan('<svg xmlns="http://www.w3.org/2000/svg"/>')).toThrow(new PlanError('This SVG has no draw.io drawing in it.'));
  expect(() => readPlan('hello')).toThrow(PlanError);
  expect(() => readPlan('')).toThrow(PlanError);
  expect(() => readPlan('<svg content="&lt;mxfile&gt;&lt;diagram&gt;broken&lt;/diagram&gt;&lt;/mxfile&gt;"/>')).toThrow(PlanError);
});
