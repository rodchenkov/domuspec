import { utimesSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { startServer } from '../../src/commands/serve.js';
import { BUILD_LABEL } from '../../src/core/version.js';
import { HOME, list, planSvg, room, validHome } from '../helpers.js';

const PLAN = 'drawings/home.drawio.svg';
const files = {
  'home.yaml': `format: 1\nname: Served home\nmodules: { plan: { floors: [{ location: loc-home, file: ${PLAN}, verification: assumed, source: owner, checked_on: 2027-01-01 }] } }\n`,
  'inventory/locations.yaml': list('locations', HOME, room('loc-a', { name: 'Old name' })),
  [PLAN]: planSvg([{ id: 'loc-a' }]),
};
let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function serve(lan = false) {
  const root = validHome(files);
  const log: string[] = [];
  const server = await startServer(root, { lan, port: 0, log: line => log.push(line) });
  close = server.close;
  return { root, log, url: server.url };
}
/**
 * Writes the file until the server has noticed it: on macOS the watcher starts in the background and can miss a change
 * made right after the start. Each try waits longer than the quiet time of the server, so writing again does not hold up the rebuild.
 */
async function change(path: string, content: string, noticed: () => unknown) {
  await vi.waitFor(async () => {
    writeFileSync(path, content);
    await vi.waitFor(noticed, { timeout: 1000, interval: 50 });
  }, { timeout: 4500, interval: 50 });
}
/** A raw request: fetch would tidy up the path before sending it. */
function get(url: string, path: string, host?: string): Promise<{ status: number; body: string }> {
  const { port } = new URL(url);
  return new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port, path, ...(host && { headers: { host } }) }, response => {
      let body = '';
      response.on('data', chunk => { body += chunk; }).on('end', () => resolve({ status: response.statusCode ?? 0, body }));
    }).on('error', reject).end();
  });
}

test('listens only on this computer by default', async () => {
  const { url, log } = await serve();
  expect(new URL(url).hostname).toBe('127.0.0.1');
  expect(log.join()).not.toContain('Everyone in this network');
  expect((await get(url, '/')).body).toContain('Served home');
  expect((await get(url, '/electrical.html')).status).toBe(200);
});

test('says first which build is running', async () => {
  const { log } = await serve();
  expect(log[0]).toBe(BUILD_LABEL);
});

test('a foreign host name is refused, so that other websites cannot read the site', async () => {
  const { url } = await serve();
  expect((await get(url, '/', 'evil.example')).status).toBe(403);
  expect((await get(url, '/', `localhost:${new URL(url).port}`)).status).toBe(200);
});

test('--lan says who can see the site', async () => {
  const { url, log } = await serve(true);
  expect(log.join('\n')).toContain('Everyone in this network can open the site.');
  expect((await get(url, '/', 'my-laptop.local')).status).toBe(200);
});

test('serves only the pages of the site', async () => {
  const { root, url } = await serve();
  writeFileSync(join(root, 'site/private.txt'), 'mine');
  for (const path of ['/../home.yaml', '/%2e%2e/home.yaml', '/..%5chome.yaml', '/home.yaml', '/private.txt', '/%', '/inventory/locations.yaml']) {
    expect((await get(url, path)).status, path).toBe(404);
  }
});

test.each([
  ['a registry', 'inventory/locations.yaml', list('locations', HOME, room('loc-a', { name: 'New name' })), 'New name'],
  ['a plan outside plan/', PLAN, planSvg([{ id: 'loc-a' }, { id: 'loc-new' }]), 'loc-new'],
])('rebuilds when %s changes', async (_, file, content, expected) => {
  const { root, url } = await serve();
  const page = file === PLAN ? '/' : '/electrical.html';
  expect((await get(url, page)).body).not.toContain(expected);
  await change(join(root, file), content, async () => expect((await get(url, page)).body).toContain(expected));
});

test('its own output does not cause a rebuild', async () => {
  const { root, log } = await serve();
  await new Promise(resolve => setTimeout(resolve, 600));
  const before = log.length;
  writeFileSync(join(root, 'site/other.html'), 'x');
  await new Promise(resolve => setTimeout(resolve, 600));
  expect(log.length).toBe(before);
});

// Windows reports a folder on its own, sometimes half a second after a file was written into it.
// Not on macOS: a touched new folder causes a rebuild there, which is needless but does no harm.
test.skipIf(process.platform === 'darwin')('a folder without a changed file does not cause a rebuild', async () => {
  const { root, log } = await serve();
  await new Promise(resolve => setTimeout(resolve, 600));
  const before = log.length;
  utimesSync(join(root, 'drawings'), new Date(), new Date());
  await new Promise(resolve => setTimeout(resolve, 600));
  expect(log.length).toBe(before);
});

test('keeps the last site while home.yaml is broken, and recovers', async () => {
  const { root, url, log } = await serve();
  await change(join(root, 'home.yaml'), 'format: [\n', () => expect(log.join('\n')).toContain('home.yaml'));
  expect((await get(url, '/')).body).toContain('Served home');
  writeFileSync(join(root, 'home.yaml'), files['home.yaml'].replace('Served home', 'Repaired home'));
  await vi.waitFor(async () => expect((await get(url, '/')).body).toContain('Repaired home'), { timeout: 4000, interval: 50 });
});
