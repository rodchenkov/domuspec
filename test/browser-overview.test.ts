import { appendFileSync, cpSync } from 'node:fs';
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
const about = () => page.locator('[data-about]:visible');

test('without a room it shows the progress of every module', async () => {
  await open('index.html');
  expect(await about().count()).toBe(0);
  const text = await page.locator('.page').innerText();
  for (const part of ['Floor plan', '9 of 12 verified', '2 of 4 verified', '5 of 20 verified', 'Rooms without walls: Entrance, Kitchen']) expect(text).toContain(part);
  expect(text).not.toContain('loc-');
});

test('a room shows its breakers and its walls, without the main switch and the RCDs', async () => {
  await open('index.html#loc-living-room');
  const text = await about().innerText();
  for (const part of ['Living room sockets', 'Ground floor lights', 'Wall with the garden door', '4500 x 2600', '~3000 x ~2600']) expect(text).toContain(part);
  for (const part of ['Main switch', 'RCD', 'Kitchen sockets']) expect(text).not.toContain(part);
});

test('a place without a shape counts for the room around it', async () => {
  await open('index.html#loc-utility-room');
  expect(await about().innerText()).toContain('Living room sockets'); // the socket in the meter cabinet
});

test('says what is not recorded, and where the walls of a room in a room are', async () => {
  await open('index.html#loc-study');
  expect(await about().innerText()).toContain('Not recorded yet');
  const root = makeHome({});
  cpSync('example', root, { recursive: true });
  const wall = { id: 'wall-kitchen', room: 'loc-kitchen', length: 2000, height: 2600, openings: [] };
  appendFileSync(join(root, 'inventory/walls.yaml'), `\n${list('walls', wall).replace('walls:\n', '')}`);
  buildSite(root);
  await open('index.html#loc-pantry', join(root, 'site'));
  expect(await about().innerText()).toContain("This room is inside 'Kitchen'.");
});

test('a breaker opens its page, and "Back" returns to the room', async () => {
  await open('index.html#loc-living-room');
  await about().getByRole('link', { name: /Ground floor lights/ }).click();
  expect(page.url()).toMatch(/electrical\.html#pd-ground-floor-lights$/);
  expect(await page.locator('[data-details-of="pd-ground-floor-lights"]').isVisible()).toBe(true);
  await page.goBack();
  expect(await about().innerText()).toContain('Living room');
});

test('"Show the walls" opens the walls of the room', async () => {
  await open('index.html#loc-living-room');
  await about().getByRole('link', { name: 'Show the walls' }).click();
  expect(page.url()).toMatch(/walls\.html#loc-living-room$/);
});

test('the progress of the modules comes back when the choice is cleared', async () => {
  await open('index.html#loc-study');
  expect(await page.locator('.modules').isVisible()).toBe(false);
  await page.locator('#plan-chosen').click();
  expect(await page.locator('.modules').isVisible()).toBe(true);
});

test('explains its marks, and says how to begin', async () => {
  await open('index.html');
  expect(await page.getByText('Choose a room on the plan.').isVisible()).toBe(true);
  await open('index.html#loc-living-room');
  expect(await page.getByText('Choose a room on the plan.').isVisible()).toBe(false);
  expect(await about().locator('.legend').innerText()).toMatch(/verified[\s\S]*not verified/);
  const [room, plan] = await Promise.all([about().boundingBox(), page.locator('.plan-card').boundingBox()]);
  expect(room?.y).toBe(plan?.y);
});

test('without a script the summaries of all rooms are visible', async () => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(pathToFileURL(join(site, 'index.html')).href);
  expect(await plain.locator('[data-about]:visible').count()).toBe(10);
  await context.close();
});
