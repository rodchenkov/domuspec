import { appendFileSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { buildSite } from '../src/site/build.js';
import { list, makeHome } from './helpers.js';

// The example, a narrow wall beside its longest one, and a wall of the room around the pantry.
const narrow = (id: string, room: string) => ({
  id, room, name: id, length: 1000, height: 2600,
  openings: [{ from: 80, to: 920, bottom: 0, top: 2550, fillings: [{ kind: 'door', from: 80, to: 920, bottom: 0, top: 2500 }] }],
});
let url: string;
let browser: Browser;
let page: Page;
let problems: string[];

beforeAll(async () => {
  const root = makeHome({});
  cpSync('example', root, { recursive: true });
  const more = list('walls', narrow('wall-narrow', 'loc-living-room'), narrow('wall-kitchen', 'loc-kitchen'));
  appendFileSync(join(root, 'inventory/walls.yaml'), `\n${more.replace('walls:\n', '')}`);
  expect(buildSite(root).findings).toEqual([]);
  url = pathToFileURL(join(root, 'site/walls.html')).href;
  browser = await chromium.launch();
}, 60_000);
afterAll(async () => { await browser?.close(); });
beforeEach(async () => {
  page = await browser.newPage();
  problems = [];
  page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', error => problems.push(error.message));
  page.on('request', request => { if (!request.url().startsWith('file:')) problems.push(request.url()); });
  await page.goto(url);
});
afterEach(async () => {
  expect(problems).toEqual([]);
  await page.close();
});

const visible = () => page.$$eval('[data-walls-of]', all => all.filter(s => (s as HTMLElement).offsetParent !== null).map(s => s.getAttribute('data-walls-of')).sort());
const highlighted = () => page.$$eval('.plan .is-highlighted', shapes => shapes.map(s => s.getAttribute('data-cell-id')));
const note = () => page.textContent('#plan-note');
/** Near the lower left corner: the upper one of the living room belongs to the entrance. */
const room = (id: string) => ({
  click: async () => {
    const shape = page.locator(`.plan [data-cell-id="${id}"]`);
    await shape.click({ position: { x: 5, y: ((await shape.boundingBox())?.height ?? 0) - 5 } });
  },
});

test('a selected room shows only its own walls, and a second click shows all again', async () => {
  expect(await visible()).toEqual(['loc-kitchen', 'loc-living-room']);
  await room('loc-living-room').click();
  expect(await visible()).toEqual(['loc-living-room']);
  expect(await page.locator('.wall-drawing:visible').count()).toBe(5);
  expect(await highlighted()).toEqual(['loc-living-room']);
  await room('loc-living-room').click();
  expect(await visible()).toEqual(['loc-kitchen', 'loc-living-room']);
});

test('the plan selects a room too', async () => {
  await page.locator('.plan [data-cell-id="loc-kitchen"]').click({ position: { x: 5, y: 5 } });
  expect(await visible()).toEqual(['loc-kitchen']);
});

test('a room without walls says so, or says where they are', async () => {
  await room('loc-pantry').click();
  expect(await visible()).toEqual(['loc-pantry']);
  expect(await page.textContent('[data-walls-of="loc-pantry"]')).toContain("This room is inside 'Kitchen'. Its walls are recorded there.");
  expect(await note()).toBe('');
  await page.locator('[data-floor]', { hasText: 'Upper floor' }).click();
  await room('loc-study').click();
  expect(await page.textContent('[data-walls-of="loc-study"]')).toContain('No walls are recorded for this room.');
  expect(await note()).toBe('');
});

test('a selected wall highlights its room and keeps the other walls of the room', async () => {
  await page.locator('[data-item="wall-living-room-tv"]').click();
  expect(await highlighted()).toEqual(['loc-living-room']);
  expect(await visible()).toEqual(['loc-living-room']);
  expect(await page.locator('[data-item="wall-living-room-garden"]').isVisible()).toBe(true);
});

test.each([1440, 900, 375])('labels do not overlap, and stay inside the card, at %i px', async width => {
  await page.setViewportSize({ width, height: 900 });
  const faults = await page.$$eval('.wall .drawing', cards => cards.flatMap(card => {
    const frame = card.getBoundingClientRect();
    const texts = [...card.querySelectorAll('.wall-drawing text')].map(t => ({ text: t.textContent, box: t.getBoundingClientRect() }));
    return texts.flatMap((a, i) => [
      ...(a.box.left < frame.left || a.box.right > frame.right ? [`${a.text} is outside`] : []),
      ...texts.slice(i + 1).filter(b => a.box.left < b.box.right - 0.5 && b.box.left < a.box.right - 0.5 && a.box.top < b.box.bottom - 4 && b.box.top < a.box.bottom - 4)
        .map(b => `${a.text} and ${b.text}`),
    ]);
  }));
  expect(faults).toEqual([]);
});

test.each([1280, 1440])('on a screen of %i px every drawing fits its card', async width => {
  await page.setViewportSize({ width, height: 900 });
  expect(await page.$$eval('.wall-scroll', all => all.filter(e => e.scrollWidth > e.clientWidth).length)).toBe(0);
});

test('on a phone the numbers are readable, and only the card scrolls', async () => {
  await page.setViewportSize({ width: 375, height: 700 });
  const sizes = await page.$$eval('.wall-drawing text', all => all.filter(t => t.getBoundingClientRect().width > 0)
    .map(t => {
      const { a = 0, b = 0, c = 0, d = 0 } = (t as SVGTextElement).getScreenCTM() ?? {};
      return parseFloat(getComputedStyle(t).fontSize) * Math.sqrt(Math.abs(a * d - b * c)); // also for a turned word
    }));
  expect(sizes.length).toBeGreaterThan(20);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
