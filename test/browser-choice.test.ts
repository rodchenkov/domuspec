import { appendFileSync, cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { buildSite } from '../src/site/build.js';
import { list, makeHome } from './helpers.js';

let site: string;
let browser: Browser;
let page: Page;
let problems: string[];

beforeAll(async () => {
  const root = makeHome({});
  cpSync('example', root, { recursive: true });
  buildSite(root);
  site = join(root, 'site');
  browser = await chromium.launch();
}, 60_000);
afterAll(async () => { await browser?.close(); });
beforeEach(async () => {
  page = await browser.newPage();
  page.setDefaultTimeout(3000);
  problems = [];
  page.on('pageerror', error => problems.push(error.message));
});
afterEach(async () => {
  expect(problems).toEqual([]);
  await page.close();
});

/** Through an empty page, so that another hash alone loads the page again too. */
async function open(name: string, folder = site): Promise<void> {
  const [file = '', hash] = name.split(/(?=#)/);
  await page.goto('about:blank');
  await page.goto(pathToFileURL(join(folder, file)).href + (hash ?? ''));
}
const highlighted = () => page.$$eval('.plan .is-highlighted', shapes => shapes.map(s => s.getAttribute('data-cell-id')).sort());
const room = (id: string) => page.locator(`.plan [data-cell-id="${id}"]`);
const shownFloor = () => page.$$eval('[data-floor-of]', all => all.filter(f => (f as HTMLElement).offsetParent).map(f => f.getAttribute('data-floor-of')));
const hash = () => new URL(page.url()).hash;
const chosen = () => page.locator('#plan-chosen');

test('a chosen room is in the address, and stays chosen in the next section', async () => {
  await open('electrical.html');
  await room('loc-kitchen').click({ position: { x: 5, y: 5 } });
  expect(hash()).toBe('#loc-kitchen');
  await expect.poll(() => chosen().textContent()).toContain('Kitchen');
  await page.getByRole('link', { name: 'Walls' }).click();
  expect(page.url()).toMatch(/walls\.html#loc-kitchen$/);
  expect(await highlighted()).toEqual(['loc-kitchen']);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Electrical' }).click();
  expect(await highlighted()).toEqual(['loc-kitchen']);
});
test('"Back" returns to the previous section, not to the previous choice', async () => {
  await open('electrical.html');
  await room('loc-kitchen').click({ position: { x: 5, y: 5 } });
  await room('loc-entrance').click({ position: { x: 5, y: 5 } });
  await page.getByRole('link', { name: 'Walls' }).click();
  await page.goBack();
  expect(page.url()).toMatch(/electrical\.html#loc-entrance$/);
  expect(await highlighted()).toEqual(['loc-entrance']);
});
test('the button under the plan clears the choice', async () => {
  await open('electrical.html#loc-kitchen');
  await chosen().click();
  expect(await highlighted()).toEqual([]);
  expect(hash()).toBe('');
  expect(await chosen().isVisible()).toBe(false);
});
test('a wall passes on its room, a breaker passes on nothing', async () => {
  await open('walls.html#wall-living-room-tv');
  expect(await page.getAttribute('.menu a[href^="electrical.html"]', 'href')).toBe('electrical.html#loc-living-room');
  await open('electrical.html#pd-kitchen-sockets');
  expect(await page.getAttribute('.menu a[href^="walls.html"]', 'href')).toBe('walls.html');
});
test.each(['#loc-gone', '#%', '#pd-kitchen-sockets', '#loc-"]'])('%s on the walls page chooses nothing', async bad => {
  await open(`walls.html${bad}`);
  expect(await highlighted()).toEqual([]);
  expect(await chosen().isVisible()).toBe(false);
});
test('shows one floor, changes to the chosen rooms, and marks every floor that has some', async () => {
  await open('electrical.html');
  expect(await shownFloor()).toEqual(['loc-ground-floor']);
  await open('electrical.html#pd-bathroom');
  expect(await shownFloor()).toEqual(['loc-upper-floor']);
  await open('electrical.html#pd-main-switch');
  expect(await shownFloor()).toEqual(['loc-ground-floor']);
  expect(await page.$$eval('[data-floor].has-chosen', all => all.length)).toBe(2);
  await page.locator('[data-floor="loc-upper-floor"]').click();
  expect(await shownFloor()).toEqual(['loc-upper-floor']);
});
test('a room can be reached and chosen with the keyboard', async () => {
  await open('walls.html');
  const kitchen = page.getByRole('button', { name: 'Kitchen', exact: true });
  await kitchen.focus();
  await page.keyboard.press('Space');
  expect(await highlighted()).toEqual(['loc-kitchen']);
  expect(await kitchen.getAttribute('aria-pressed')).toBe('true');
  await page.keyboard.press('Enter');
  expect(await highlighted()).toEqual([]);
});

test('names of a built-in kind are no choice', async () => {
  await open('electrical.html#constructor');
  expect(await highlighted()).toEqual([]);
});

test('without a script both floors are visible, and there is no switch', async () => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(pathToFileURL(join(site, 'electrical.html')).href);
  expect(await plain.locator('.plan:visible').count()).toBe(2);
  expect(await plain.locator('figcaption', { hasText: 'Upper floor' }).isVisible()).toBe(true);
  expect(await plain.locator('[data-floor]:visible').count()).toBe(0);
  await context.close();
});

test.each([[700, true], [480, false]])('on a phone %i px high, the plan stays in view: %s', async (height, stays) => {
  await page.setViewportSize({ width: 375, height });
  await open('electrical.html');
  const list = await page.locator('.items').boundingBox();
  const before = await page.locator('.plan-card').boundingBox();
  expect(before && list && before.y < list.y).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 1500));
  const box = await page.locator('.plan-card').boundingBox();
  expect(box && box.y >= 0 && box.y < height).toBe(stays);
});

test.each([[844, 390], [375, 553], [1280, 560]])('on a low screen of %i x %i px an opened breaker stays where it is', async (width, height) => {
  await page.setViewportSize({ width, height });
  await open('electrical.html');
  const row = page.locator('[data-item="pd-bathroom"]');
  await row.evaluate(e => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 80));
  const before = (await row.boundingBox())?.y;
  await row.click();
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  expect((await row.boundingBox())?.y).toBe(before);
});

test('on a phone a breaker for many places that are not on the plan does not hide the list', async () => {
  const root = makeHome({});
  cpSync('example', root, { recursive: true });
  const places = Array.from({ length: 12 }, (_, i) => ({ id: `loc-cellar-${i}`, name: `Cellar room number ${i}`, kind: 'room', parent: 'loc-home' }));
  appendFileSync(join(root, 'inventory/locations.yaml'), `\n${list('locations', ...places).replace('locations:\n', '')}`);
  const file = join(root, 'inventory/electrical.yaml');
  const many = { id: 'circ-cellar', protective_device: 'pd-bathroom', serves: places.map(p => p.id), loads: 'Lights', cable: 'TBD' };
  writeFileSync(file, `${readFileSync(file, 'utf8').trimEnd()}\n${list('circuits', many).replace('circuits:\n', '')}`);
  buildSite(root);
  await page.setViewportSize({ width: 390, height: 664 });
  await open('electrical.html', join(root, 'site'));
  await page.locator('[data-item="pd-bathroom"]').click();
  expect(await page.locator('#plan-note').textContent()).toMatch(/12 places are not on the plan: Cellar room number 0, /);
  expect((await page.locator('.plan-card').boundingBox())?.height).toBeLessThan(380);
});

test('a plan saved for both themes stays light on its sheet', async () => {
  const root = makeHome({});
  cpSync('example', root, { recursive: true });
  const plan = join(root, 'plan', readdirSync(join(root, 'plan')).find(f => f.endsWith('.svg')) ?? '');
  const svg = readFileSync(plan, 'utf8').replace(/<svg([^>]*?) style="[^"]*"/, '<svg$1').replace('<svg', '<svg style="color-scheme: light dark;"');
  writeFileSync(plan, svg);
  buildSite(root);
  await page.emulateMedia({ colorScheme: 'dark' });
  await open('electrical.html', join(root, 'site'));
  expect(await page.$$eval('.plan', all => all.map(p => getComputedStyle(p).colorScheme))).toEqual(['light', 'light']);
});

test('long names of a room and a floor fit a phone', async () => {
  const root = makeHome({});
  cpSync('example', root, { recursive: true });
  const file = join(root, 'inventory/locations.yaml');
  const long = 'A name of sixty letters that nobody would ever want to write';
  writeFileSync(file, readFileSync(file, 'utf8').replace('name: Kitchen', `name: ${long}`).replace('name: Upper floor', `name: ${long.replaceAll(' ', '')}`));
  buildSite(root);
  await page.setViewportSize({ width: 375, height: 700 });
  await open('electrical.html#loc-kitchen', join(root, 'site'));
  expect(await chosen().textContent()).toContain(long);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
