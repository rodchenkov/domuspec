import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { loadHome } from '../../../src/core/load.js';
import { pieces, wallDrawing } from '../../../src/modules/walls/drawing.js';
import { wallsModule } from '../../../src/modules/walls/index.js';
import { wallsPage } from '../../../src/modules/walls/page.js';
import { wallsOf } from '../../../src/modules/walls/records.js';
import { buildSite } from '../../../src/site/build.js';
import { HOME, list, room, validHome } from '../../helpers.js';

type Data = Record<string, unknown>;
const SURE = { verification: 'verified', source: 'on-site', checked_on: '2027-01-01' };
const GUESS = { verification: 'assumed', source: 'photo', checked_on: '2027-01-01' };
const OPENING = {
  from: 900, to: 3300, bottom: 0, top: 2300,
  fillings: [{ kind: 'door', from: 900, to: 1700, bottom: 0, top: 2300 }, { kind: 'window', from: 1700, to: 3300, bottom: 850, top: 2300 }],
};
const wall = (extra: Data = {}): Data => ({ id: 'wall-a', name: 'Garden wall', room: 'loc-a', length: 4500, height: 2600, openings: [OPENING], ...SURE, ...extra });
const homeWith = (...walls: Data[]) => validHome({
  'inventory/locations.yaml': list('locations', HOME, room('loc-a', { name: 'Living room' }), room('loc-b', { name: 'Study' }), room('loc-inner', { name: 'Kitchen', parent: 'loc-a' })),
  'inventory/walls.yaml': list('walls', ...walls),
});
const load = (...walls: Data[]) => loadHome(homeWith(...walls), [wallsModule]);
const read = (extra?: Data) => {
  const [first] = wallsOf(load(wall(extra)));
  if (!first) throw new Error('no wall');
  return first;
};
const draw = (extra?: Data, longest = 4500) => wallDrawing(read(extra), longest);
const labels = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
const page = (...walls: Data[]) => wallsPage(load(...walls));
const sectionOf = (html: string, id: string) => html.match(new RegExp(`<section[^>]*data-walls-of="${id}"[^>]*>[\\s\\S]*?</section>`))?.[0] ?? '';

test('a wall is cut into pieces at every edge, and the free ones are marked', () => {
  expect(pieces(read())).toEqual([
    { from: 0, to: 900, free: true, verified: true },
    { from: 900, to: 1700, free: false, verified: true },
    { from: 1700, to: 3300, free: false, verified: true },
    { from: 3300, to: 4500, free: true, verified: true },
  ]);
  expect(pieces(read({ openings: [] }))).toEqual([{ from: 0, to: 4500, free: true, verified: true }]);
});

test('a piece is as sure as its edges', () => {
  expect(pieces(read({ openings: [{ ...OPENING, ...GUESS }] })).map(p => p.verified)).toEqual([false, false, false, false]);
  expect(pieces(read({ openings: [{ ...OPENING, fillings: [] }, { from: 4000, to: 4200, bottom: 0, top: 100, ...GUESS }] })).map(p => p.verified))
    .toEqual([true, true, false, false, false]);
  expect(pieces(read({ ...GUESS, openings: [] })).map(p => p.verified)).toEqual([false]);
});

test('there are no pieces when something is unknown', () => {
  expect(pieces(read({ openings: 'TBD' }))).toEqual([]);
  expect(pieces(read({ length: 'TBD' }))).toEqual([]);
  expect(pieces(read({ openings: [{ ...OPENING, from: 'TBD' }] }))).toEqual([]);
});

test('the drawing has the positions, the pieces, the heights and the words', () => {
  const found = labels(draw());
  for (const label of ['0', '900', '1700', '3300', '4500', '800', '1600', '1200', '850', '2300', '2600', 'door', 'window']) expect(found).toContain(label);
  expect(found.filter(label => label === '900')).toHaveLength(2);
  expect(found.join()).not.toContain('~');
});

test('what is not verified has a ~ and another class', () => {
  const svg = draw({ openings: [{ ...OPENING, ...GUESS }] });
  for (const label of ['~900', '~1700', '~3300', '~850', '~2300', '0', '4500', '2600']) expect(labels(svg)).toContain(label);
  expect(labels(svg)).not.toContain('~4500');
  expect(svg).toMatch(/<text[^>]*is-unverified[^>]*>~900</);
  expect(svg).not.toMatch(/<text[^>]*is-unverified[^>]*>4500</);
  expect(labels(draw(GUESS))).toEqual(expect.arrayContaining(['0', '~4500', '~2600']));
});

test('all drawings of a room have the same scale', () => {
  expect(draw()).toContain('style="width:100%"');
  expect(draw({ length: 2250, openings: [] })).toContain('style="width:50%"');
});

test('there is no drawing without the length or the height', () => {
  expect(draw({ length: 'TBD' })).toBe('');
  expect(draw({ height: 'TBD' })).toBe('');
});

test('the drawing has a name, and is not taken for the plan', () => {
  const svg = draw({ name: 'Wall <b>' });
  expect(svg).toMatch(/^<svg[^>]* class="wall-drawing"[^>]*role="img"/);
  expect(svg).toContain('aria-label="Wall &#60;b&#62;, 4500 x 2600"');
});

test('a wall on the page has its sizes, its source and its free pieces', () => {
  const html = page(wall());
  expect(html).toContain('4500 x 2600');
  expect(html).toContain('verified: on-site, 2027-01-01');
  expect(html).toContain('Free wall, without trim: 900, 1200');
  expect(html).toContain('<button type="button" data-item="wall-a" data-name="Garden wall" aria-pressed="false">Garden wall</button>');
  expect(page(wall({ openings: [] }))).not.toContain('without trim');
  expect(page(wall(GUESS))).toContain('~4500 x ~2600');
});

test('says what is not on the drawing', () => {
  expect(page(wall({ openings: 'TBD' }))).toContain('Openings are not recorded.');
  expect(page(wall())).not.toContain('Openings are not recorded.');
  expect(page(wall({ openings: [{ ...OPENING, from: 'TBD', fillings: [] }] }))).toContain('Not on the drawing: opening from ? to 3300, bottom 0, top 2300.');
  expect(page(wall({ openings: [{ ...OPENING, fillings: [{ ...OPENING.fillings[0], to: 'TBD' }] }] }))).toContain('Not on the drawing: door from 900 to ?, bottom 0, top 2300.');
});

test('shows the known sizes as text when there is no drawing', () => {
  const html = page(wall({ length: 'TBD' }));
  expect(html).toContain('length not recorded');
  expect(html).toContain('height 2600');
  expect(html).toContain('Not on the drawing: opening from 900 to 3300, bottom 0, top 2300.');
  expect(html).not.toContain('wall-drawing');
});

test('says why an opening is not sure', () => {
  const html = page(wall({ openings: [{ ...OPENING, ...GUESS, missing: 'Trim hides the edges' }] }));
  expect(html).toContain('not verified: photo, 2027-01-01');
  expect(html).toContain('Unconfirmed: Trim hides the edges');
});

test('an opening that forgot its verification does not look measured', () => {
  const html = page(wall({ openings: [{ ...OPENING, source: 'photo', missing: 'Trim hides the edges' }] }));
  expect(html).toContain('Free wall, without trim: ~900, ~1200');
  expect(html).toContain('not verified: photo');
  expect(html).toContain('Unconfirmed: Trim hides the edges');
});

test.each([
  ['an entry that is not an opening', [{ ...OPENING, to: 1700, fillings: [] }, 'door 3000-3900']],
  ['only such an entry', ['door 3000-3900']],
  ['swapped edges', [{ ...OPENING, from: 3300, to: 900, fillings: [] }]],
  ['a door that is not inside its opening', [{ ...OPENING, fillings: [{ ...OPENING.fillings[0], from: 500 }] }]],
  ['openings that overlap', [OPENING, { ...OPENING, from: 3000, to: 4000, fillings: [] }]],
  ['an opening beyond the wall', [{ ...OPENING, to: 9000 }]],
])('does not call a part of the wall free: %s', (_, openings) => {
  const html = page(wall({ openings }));
  expect(pieces(read({ openings }))).toEqual([]);
  expect(html).not.toContain('Free wall');
  expect(html).toMatch(/The sizes contradict each other\.|Not on the drawing: opening/);
});

test('a drawing without all openings does not look like an empty wall', () => {
  expect(labels(draw({ openings: 'TBD' }))).toContain('openings not recorded');
  expect(draw({ openings: 'TBD' })).toContain('wall-face is-incomplete');
  expect(draw({ openings: [{ ...OPENING, from: 'TBD' }] })).toContain('wall-face is-incomplete');
  expect(draw({ openings: [] })).not.toContain('is-incomplete');
  expect(draw()).not.toContain('is-incomplete');
});

test('a place in a room says where the walls are', () => {
  const root = validHome({
    'inventory/locations.yaml': list('locations', HOME, room('loc-a', { name: 'Living room' }), { id: 'loc-corner', name: 'Kitchen', kind: 'spot', parent: 'loc-a' }),
    'inventory/walls.yaml': list('walls', wall()),
  });
  const corner = sectionOf(wallsPage(loadHome(root, [wallsModule])), 'loc-corner');
  expect(corner).toMatch(/<section[^>]* hidden/);
  expect(corner).toContain('This place is inside &#39;Living room&#39;. Its walls are recorded there.');
});

test('has a section for each room, hidden when it has no walls', () => {
  const html = page(wall());
  expect(sectionOf(html, 'loc-a')).toContain('Garden wall');
  expect(sectionOf(html, 'loc-a')).not.toMatch(/<section[^>]* hidden/);
  expect(sectionOf(html, 'loc-b')).toMatch(/<section[^>]* hidden/);
  expect(sectionOf(html, 'loc-b')).toContain('No walls are recorded for this room.');
  expect(sectionOf(html, 'loc-inner')).toContain('This room is inside &#39;Living room&#39;. Its walls are recorded there.');
  expect(sectionOf(page(wall({ room: 'loc-b' })), 'loc-inner')).toContain('No walls are recorded for this room.');
});

test('a wall in an unknown place is still shown, and a retired one is not', () => {
  for (const place of ['TBD', 'loc-gone']) expect(sectionOf(page(wall({ room: place })), '')).toContain('Garden wall');
  expect(sectionOf(page(wall({ room: 'loc-home' })), 'loc-home')).toContain('Garden wall');
  expect(page(wall({ status: 'retired' }))).not.toContain('Garden wall');
  expect(page(wall({ status: 'planned' }))).toContain('Garden wall (planned)');
});

test('the walls are on a page of their own, also in a home without a plan', () => {
  const root = homeWith(wall({ name: 'Wall <b>' }));
  buildSite(root);
  const html = readFileSync(join(root, 'site/walls.html'), 'utf8');
  expect(html).toContain('class="wall-drawing"');
  expect(html).toContain('Wall &#60;b&#62;');
  expect(html).not.toContain('<b>');
  expect(readFileSync(join(root, 'site/index.html'), 'utf8')).toContain('href="walls.html"');
});

test('wrong types and impossible sizes do not stop the build', () => {
  const broken = [
    wall({ openings: 5, length: {}, name: undefined, room: 7 }),
    wall({ id: 'wall-b', openings: [null, 3, { from: 'x', fillings: 'y' }] }),
    wall({ id: 'wall-c', openings: [{ from: 4000, to: 9000, bottom: 3000, top: 100 }] }),
    wall({ id: 'wall-d', length: 0, height: -5 }),
  ];
  const root = homeWith(...broken);
  expect(buildSite(root).findings.length).toBeGreaterThan(0);
  expect(readFileSync(join(root, 'site/walls.html'), 'utf8').replace(/<script>[\s\S]*?<\/script>/g, '')).not.toMatch(/undefined|NaN/);
});

test('the mark beside a wall speaks for its openings too', () => {
  const sure = { verification: 'verified', source: 'on-site' };
  const guessed = { from: 900, to: 1800, bottom: 0, top: 2000, verification: 'assumed', source: 'owner', checked_on: '2027-01-01' };
  const mark = (html: string) => html.match(/class="sure [^>]*aria-label="([^"]*)"/)?.[1];
  expect(mark(page(wall({ ...sure, openings: [] })))).toBe('verified');
  expect(mark(page(wall({ ...sure, openings: [guessed] })))).toBe('not verified');
  // Not recorded openings: nobody can say that the wall is complete.
  expect(mark(page(wall({ ...sure, openings: undefined })))).toBe('not verified');
  const unsure = page(wall({ verification: 'assumed', source: 'owner' }));
  expect(mark(unsure)).toBe('not verified');
  expect(unsure).toContain('not verified: owner, 2027-01-01');
});

test('a room is summed up by its walls, or by where they are recorded', () => {
  const summary = (room: string, ...walls: Data[]) => wallsModule.roomSummary?.of(load(...walls), room, [room]) ?? '';
  const html = summary('loc-a', wall({ name: 'Wall <b>' }), wall({ id: 'wall-old', name: 'Old', status: 'retired' }), wall({ id: 'wall-c', name: 'Guess', ...GUESS, openings: [] }));
  expect(html).toContain('Wall &#60;b&#62;');
  expect(html).toContain('~4500 x ~2600');
  expect(html).not.toContain('Old');
  expect(html).toContain('href="walls.html#loc-a"');
  expect(summary('loc-inner', wall())).toMatch(/This room is inside .*Living room/);
  expect(summary('loc-b', wall())).toBe('');
});

test.each([
  ['an unknown length', { length: 'TBD' }],
  ['a malformed height', { height: 'high' }],
  ['an opening with an unknown edge', { openings: [{ ...OPENING, to: 'TBD' }] }],
  ['a filling with an unknown edge', { openings: [{ ...OPENING, fillings: [{ kind: 'door', from: 900, to: 'TBD', bottom: 0, top: 2300 }] }] }],
  ['a filling of an unknown kind', { openings: [{ ...OPENING, fillings: [{ ...OPENING.fillings[0], kind: 'TBD' }] }] }],
  ['an opening beyond the wall', { openings: [{ ...OPENING, to: 5000 }] }],
  ['something missing', { missing: 'The height behind the cupboard' }],
  ['something missing in an opening', { openings: [{ ...OPENING, ...SURE, missing: 'The trim' }] }],
])('a wall with %s has no tick and does not count as verified', (_what, extra) => {
  expect(page(wall())).toContain('is-verified" role="img"');
  expect(page(wall(extra))).not.toContain('is-verified" role="img"');
  expect(wallsModule.progress(load(wall(extra))).verified).toBe(0);
});
