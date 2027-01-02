import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { buildSite } from '../src/site/build.js';
import { makeHome } from './helpers.js';

const NAME = 'A very long name of a home that nobody would ever write on a letterbox';
let site: string;
let browser: Browser;
let page: Page;

beforeAll(async () => {
  const root = makeHome({});
  cpSync('example', root, { recursive: true });
  const replace = (file: string, from: string, to: string) => writeFileSync(join(root, file), readFileSync(join(root, file), 'utf8').replace(from, to));
  replace('home.yaml', 'Example house', NAME);
  replace('inventory/electrical.yaml', 'serves: [loc-garden]', 'serves: [loc-gone]');
  expect(buildSite(root).findings).toHaveLength(1);
  site = join(root, 'site');
  browser = await chromium.launch();
}, 60_000);
afterAll(async () => { await browser?.close(); });
beforeEach(async () => { page = await browser.newPage(); });
afterEach(async () => { await page.close(); });
const open = (name: string) => page.goto(pathToFileURL(join(site, name)).href);

test.each(['index.html', 'walls.html', 'electrical.html'])('%s fits a phone, with its problems and its menu in reach', async name => {
  await page.setViewportSize({ width: 375, height: 700 });
  await open(name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const button = page.locator('.problems summary');
  const box = await button.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true);
  await button.click();
  expect(await page.locator('.problems').getByText('loc-gone').isVisible()).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 500));
  const menu = await page.locator('.menu').boundingBox();
  expect(menu && Math.round(menu.y + menu.height)).toBe(700);
});

test('the header and the menu stay in view', async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open('electrical.html');
  await page.evaluate(() => window.scrollTo(0, 1000));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  expect((await page.locator('.top').boundingBox())?.y).toBe(0);
  expect((await page.locator('.menu').boundingBox())?.y).toBe(60);
  expect((await page.locator('.menu').boundingBox())?.width).toBe(232);
});
