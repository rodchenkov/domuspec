import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { buildSite } from '../src/site/build.js';

// The pages are opened as files, as a person would do with a double click.
let site: string;
let browser: Browser;
let page: Page;
/** Decodes screenshots. One for all tests, because opening a page takes long. */
let reader: Page;
let problems: string[];

beforeAll(async () => {
  site = mkdtempSync(join(tmpdir(), 'domuspec-site-'));
  buildSite('example', site);
  browser = await chromium.launch();
  reader = await browser.newPage();
}, 60_000);
afterAll(async () => {
  await browser?.close();
  rmSync(site, { recursive: true, force: true });
});
beforeEach(async () => {
  page = await browser.newPage();
  problems = [];
  page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', error => problems.push(error.message));
  page.on('request', request => { if (!request.url().startsWith('file:')) problems.push(request.url()); });
  await page.goto(pathToFileURL(join(site, 'electrical.html')).href);
});
afterEach(async () => {
  expect(problems).toEqual([]);
  await page.close();
});

const highlighted = () => page.$$eval('.plan .is-highlighted', shapes => shapes.map(s => s.getAttribute('data-cell-id')).sort());
const selected = () => page.$$eval('[data-item].is-selected', items => items.map(i => i.getAttribute('data-item')).sort());
const note = () => page.textContent('#plan-note');
const item = (id: string) => page.locator(`[data-item="${id}"]`);

/** Rooms are chosen on the plan, on the floor that is visible. */
const showFloor = (name: string) => page.locator('[data-floor]', { hasText: name }).click();
const clickRoom = (id: string) => page.locator(`.plan [data-cell-id="${id}"]`).click({ position: { x: 5, y: 5 } });

const SELECTED = [255, 209, 102];

/** The colour that a person sees near the upper left corner of a room, away from its walls and its name. */
async function colorIn(room: string): Promise<number[]> {
  const shape = page.locator(`.plan [data-cell-id="${room}"] path`).first();
  await shape.scrollIntoViewIfNeeded();
  const box = await shape.boundingBox();
  if (!box) throw new Error(`${room} is not visible`);
  const clip = { x: Math.round(box.x + box.width * 0.15), y: Math.round(box.y + box.height * 0.15), width: 1, height: 1 };
  const png = (await page.screenshot({ clip })).toString('base64');
  const color = await reader.evaluate(async data => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const context = document.createElement('canvas').getContext('2d');
    context?.drawImage(image, 0, 0);
    return [...(context?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3);
  }, png);
  return color;
}

function expectColor(actual: number[], expected: number[]): void {
  const close = actual.length === 3 && actual.every((value, i) => Math.abs(value - (expected[i] ?? 0)) <= 2);
  expect(close, `expected ${expected}, got ${actual}`).toBe(true);
}

test('a breaker highlights its rooms', async () => {
  await item('pd-kitchen-sockets').click();
  expect(await highlighted()).toEqual(['loc-kitchen', 'loc-pantry']);
  expect(await item('pd-kitchen-sockets').getAttribute('aria-pressed')).toBe('true');
  expectColor(await colorIn('loc-kitchen'), SELECTED);
});

test('furniture above a room does not hide the highlight', async () => {
  await page.$eval('.plan [data-cell-id="loc-kitchen"]', room => {
    const cabinet = room.cloneNode(true) as Element;
    cabinet.setAttribute('data-cell-id', 'cabinet');
    cabinet.querySelector('path')?.setAttribute('fill', '#cccccc');
    room.closest('svg')?.querySelector('[data-cell-id="layer-names"]')?.before(cabinet);
  });
  expectColor(await colorIn('loc-kitchen'), [204, 204, 204]);
  await item('pd-kitchen-sockets').click();
  expectColor(await colorIn('loc-kitchen'), [204, 167, 82]);
  await item('pd-kitchen-sockets').click();
  expectColor(await colorIn('loc-kitchen'), [204, 204, 204]);
});

test('a room that lies inside the selected one is not highlighted with it', async () => {
  await clickRoom('loc-kitchen');
  expectColor(await colorIn('loc-kitchen'), SELECTED);
  expectColor(await colorIn('loc-pantry'), [245, 245, 245]);
  await clickRoom('loc-pantry');
  expectColor(await colorIn('loc-kitchen'), [245, 245, 245]);
  expectColor(await colorIn('loc-pantry'), SELECTED);
});

test('rooms on both floors of a device are highlighted', async () => {
  await item('pd-main-switch').click();
  expectColor(await colorIn('loc-pantry'), SELECTED);
  await showFloor('Upper floor');
  expectColor(await colorIn('loc-bathroom'), SELECTED);
});

test('the highlight is in the right place when the drawing is scaled', async () => {
  await page.$eval('.plan:has([data-cell-id="loc-kitchen"]) [data-cell-id="0"]', group => group.setAttribute('transform', 'translate(900 700) scale(0.5)'));
  await clickRoom('loc-kitchen');
  expectColor(await colorIn('loc-kitchen'), SELECTED);
});

test('an RCD highlights the rooms of everything behind it, on every floor', async () => {
  await item('pd-rcd-upper-floor').click();
  expect(await highlighted()).toEqual(['loc-bathroom', 'loc-bedroom', 'loc-guest-room', 'loc-landing', 'loc-study']);
  await item('pd-main-switch').click();
  expect(await highlighted()).toHaveLength(10);
});

test('a second click clears the selection', async () => {
  await item('pd-garden').click();
  expect(await note()).toBe("'Garden' is not on the plan.");
  await item('pd-garden').click();
  expect(await highlighted()).toEqual([]);
  expect(await selected()).toEqual([]);
  expect(await note()).toBe('');
});

test('a room shows its circuits and their breakers, and a second click clears it', async () => {
  await showFloor('Upper floor');
  await clickRoom('loc-bathroom');
  expect(await selected()).toEqual(['circ-bathroom', 'circ-upper-floor-lights', 'pd-bathroom', 'pd-upper-floor-lights']);
  expect(await highlighted()).toEqual(['loc-bathroom']);
  await clickRoom('loc-bathroom');
  expect(await selected()).toEqual([]);
});

test('a name on the plan selects its room', async () => {
  await showFloor('Upper floor');
  // Forced, because the click is meant for the room under the name.
  await page.locator('.plan text', { hasText: 'Bedroom' }).click({ force: true });
  expect(await highlighted()).toEqual(['loc-bedroom']);
});

test('a device with nothing behind it says so', async () => {
  await item('pd-surge-protection').click();
  expect(await highlighted()).toEqual([]);
  expect(await note()).toBe("No circuits are recorded behind this device.");
});

test('works with the keyboard', async () => {
  await item('pd-main-switch').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  expect(await selected()).toEqual(['pd-rcd-ground-floor']);
  expect(await highlighted()).toContain('loc-kitchen');
});

test('a chosen breaker opens its details, and a circuit in it keeps them open', async () => {
  const details = page.locator('[data-details-of="pd-kitchen-sockets"]');
  expect(await details.isVisible()).toBe(false);
  await item('pd-kitchen-sockets').click();
  const text = await details.innerText();
  for (const part of ['Fridge, dishwasher, sockets', '3 x 2.5 mm²', 'Kitchen, Pantry', 'verified: on-site, 2027-01-01']) expect(text).toContain(part);
  expect(await item('pd-kitchen-sockets').getAttribute('aria-expanded')).toBe('true');
  await item('circ-kitchen-sockets').click();
  expect(await details.isVisible()).toBe(true);
  expect(await item('pd-kitchen-sockets').getAttribute('aria-expanded')).toBe('true');
  await item('pd-garden').click();
  expect(await details.isVisible()).toBe(false);
  expect(await item('pd-kitchen-sockets').getAttribute('aria-expanded')).toBe('false');
});

test('without a script all details are visible', async () => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(pathToFileURL(join(site, 'electrical.html')).href);
  expect(await plain.locator('[data-details-of]:visible').count()).toBe(11);
  await context.close();
});

test('a row has a tick only when everything in it is verified, and a spare device is no button', async () => {
  const mark = (id: string) => item(id).locator('.sure').getAttribute('aria-label');
  expect(await mark('pd-kitchen-sockets')).toBe('verified');
  expect(await mark('pd-living-room-sockets')).toBe('not verified');
  expect(await page.getByText('Reserve (spare)').isVisible()).toBe(true);
  expect(await item('pd-reserve').count()).toBe(0);
});

test.each(['index.html', 'electrical.html'])('%s does not scroll sideways on a phone', async name => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto(pathToFileURL(join(site, name)).href);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('on a phone the selected rooms are brought into view', async () => {
  await page.setViewportSize({ width: 375, height: 700 });
  await item('pd-bathroom').click();
  await page.waitForFunction(() => {
    const box = document.querySelector('.plan .is-highlighted')?.getBoundingClientRect();
    return box && box.top >= 0 && box.bottom <= window.innerHeight;
  }, undefined, { timeout: 3000 });
});
