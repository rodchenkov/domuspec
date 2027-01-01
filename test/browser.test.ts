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
let problems: string[];

beforeAll(async () => {
  site = mkdtempSync(join(tmpdir(), 'domuspec-site-'));
  buildSite('example', site);
  browser = await chromium.launch();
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

test('a breaker highlights its rooms', async () => {
  await item('pd-kitchen-sockets').click();
  expect(await highlighted()).toEqual(['loc-kitchen', 'loc-pantry']);
  expect(await item('pd-kitchen-sockets').getAttribute('aria-pressed')).toBe('true');
  const fill = await page.$eval('.plan [data-cell-id="loc-kitchen"] path', path => getComputedStyle(path).fill);
  expect(fill).toBe('rgb(255, 209, 102)');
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

test('a room shows its circuits, from the plan and from the list', async () => {
  const expected = ['circ-bathroom', 'circ-upper-floor-lights', 'pd-bathroom', 'pd-main-switch', 'pd-rcd-upper-floor', 'pd-upper-floor-lights'];
  await page.locator('.plan [data-cell-id="loc-bathroom"]').click({ position: { x: 5, y: 5 } });
  expect(await selected()).toEqual(expected);
  expect(await highlighted()).toEqual(['loc-bathroom']);
  await page.locator('[data-room="loc-bathroom"]').click();
  expect(await selected()).toEqual([]);
  await page.locator('[data-room="loc-bathroom"]').click();
  expect(await selected()).toEqual(expected);
});

test('a name on the plan selects its room', async () => {
  // Forced, because the click is meant for the room under the name.
  await page.locator('.plan text', { hasText: 'Bedroom' }).click({ force: true });
  expect(await highlighted()).toEqual(['loc-bedroom']);
});

test('a device with nothing behind it says so', async () => {
  await item('pd-surge-protection').click();
  expect(await highlighted()).toEqual([]);
  expect(await note()).toBe('No circuits are recorded behind this device.');
});

test('works with the keyboard', async () => {
  await item('pd-main-switch').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  expect(await selected()).toEqual(['pd-rcd-ground-floor']);
  expect(await highlighted()).toContain('loc-kitchen');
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
