import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { startServer } from '../src/commands/serve.js';
import { makeHome } from './helpers.js';

// Served, because every file has its own storage in some browsers.
let server: Awaited<ReturnType<typeof startServer>>;
let browser: Browser;
let page: Page;
let problems: string[];

beforeAll(async () => {
  const root = makeHome({});
  cpSync('example', root, { recursive: true });
  // One problem, for the button in the header.
  const electrical = join(root, 'inventory/electrical.yaml');
  writeFileSync(electrical, readFileSync(electrical, 'utf8').replace('serves: [loc-garden]', 'serves: [loc-gone]'));
  server = await startServer(root, { lan: false, port: 0, log() {} });
  browser = await chromium.launch();
}, 60_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});
beforeEach(async () => {
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(3000);
  problems = [];
  page.on('console', message => { if (message.type() === 'error' && !message.text().includes('404')) problems.push(message.text()); });
  page.on('pageerror', error => problems.push(error.message));
});
afterEach(async () => {
  expect(problems).toEqual([]);
  await page.close();
});

const LIGHT = 'rgb(237, 242, 243)';
const DARK = 'rgb(18, 29, 33)';
const open = (name: string) => page.goto(server.url + name);
const theme = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const menuWidth = () => page.$eval('.menu', e => e.getBoundingClientRect().width);

test('follows the system until a theme is chosen, and keeps the choice on other pages', async () => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open('settings.html');
  expect(await theme()).toBe(DARK);
  await page.getByRole('button', { name: 'Light' }).click();
  expect(await theme()).toBe(LIGHT);
  expect(await page.getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe('true');
  await open('walls.html');
  expect(await theme()).toBe(LIGHT);
  await open('settings.html');
  await page.getByRole('button', { name: 'As the system' }).click();
  expect(await theme()).toBe(DARK);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('collapses the menu to icons and remembers it', async () => {
  await open('index.html');
  expect(await menuWidth()).toBe(232);
  await page.getByRole('button', { name: 'Menu' }).click();
  expect(await menuWidth()).toBe(72);
  expect(await page.$eval('.menu .icon', e => e.getBoundingClientRect().width)).toBe(30);
  await open('walls.html');
  expect(await menuWidth()).toBe(72);
  await page.keyboard.press('Tab'); // the button
  await page.keyboard.press('Tab'); // the name of the home
  await page.keyboard.press('Tab'); // the problems
  await page.keyboard.press('Tab'); // the overview
  expect(await page.$$eval('.menu .label', all => all.map(e => getComputedStyle(e).opacity))).toEqual(['1', '0', '0', '0']);
  expect(await page.getByRole('link', { name: 'Electrical' }).count()).toBe(1);
  await page.getByRole('button', { name: 'Menu' }).click();
  expect(await menuWidth()).toBe(232);
});

test('starts collapsed on a medium screen', async () => {
  await page.setViewportSize({ width: 900, height: 800 });
  await open('index.html');
  expect(await menuWidth()).toBe(72);
});

test('a collapsed menu keeps its names on a phone', async () => {
  await open('index.html');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.setViewportSize({ width: 375, height: 700 });
  expect(await page.getByRole('button', { name: 'Menu' }).count()).toBe(0);
  expect(await menuWidth()).toBe(375);
  expect(await page.$$eval('.menu .label', all => all.map(e => getComputedStyle(e).opacity))).toEqual(['1', '1', '1', '1']);
});

test('works when the browser refuses to store anything', async () => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }));
  await open('settings.html');
  await page.getByRole('button', { name: 'Dark' }).click();
  expect(await theme()).toBe(DARK);
  await page.getByRole('button', { name: 'Menu' }).click();
  expect(await menuWidth()).toBe(72);
});

test('without a script the menu is open and there are no useless buttons', async () => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1000, height: 800 } });
  const plain = await context.newPage();
  await plain.goto(`${server.url}settings.html`);
  expect(await plain.getByRole('button', { name: /Menu|Light|Dark|system/ }).count()).toBe(0);
  expect((await plain.locator('.menu').boundingBox())?.width).toBe(232);
  await context.close();
});

test('Escape and a click elsewhere close the problems', async () => {
  await open('index.html');
  const isOpen = () => page.$eval('.problems', e => (e as HTMLDetailsElement).open);
  await page.locator('.problems summary').click();
  expect(await isOpen()).toBe(true);
  await page.keyboard.press('Escape');
  expect(await isOpen()).toBe(false);
  await page.locator('.problems summary').click();
  await page.locator('h1').click();
  expect(await isOpen()).toBe(false);
});

/** The ratio between two of our colours as WCAG defines it. */
const contrast = (text: string, ground: string) => page.evaluate(([a, b]) => {
  const element = document.body.appendChild(document.createElement('p'));
  element.style.cssText = `color: var(--${a}); background: var(--${b})`;
  const { color, backgroundColor } = getComputedStyle(element);
  element.remove();
  const [light, dark] = [color, backgroundColor].map(value => {
    const [red = 0, green = 0, blue = 0] = (value.match(/[\d.]+/g) ?? []).map(Number).map(c => c / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }).sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}, [text, ground]);

test.each(['light', 'dark'] as const)('text is readable in the %s theme', async colorScheme => {
  await page.emulateMedia({ colorScheme });
  await open('index.html');
  const pairs = [['ink', 'paper'], ['ink', 'ground'], ['quiet', 'paper'], ['quiet', 'ground'], ['quiet', 'chosen-row'], ['accent', 'paper'], ['warn-ink', 'warn-ground'],
    ['warn-ink', 'paper'], ['error-ink', 'error-ground'], ['ink', 'chosen-row'], ['ink', 'tint'], ['ok', 'paper'], ['on-select', 'select']] as const;
  for (const [text, ground] of pairs) expect(await contrast(text, ground), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
});
