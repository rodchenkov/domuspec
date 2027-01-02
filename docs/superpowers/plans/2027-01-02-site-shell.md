# Website Frame Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every page gets the same header, collapsible menu and plan card; the overview tells everything about a chosen room; and
there are settings with a theme.

**Architecture:** The pages stay separate static files. `layout()` writes the shared frame. A small script in the head sets the
theme and the menu before anything is drawn; `frame.js` serves every page; `client.js` connects rooms and items and keeps the
choice in the address. Modules describe a room through a new optional function, and the overview holds all these summaries.

**Tech Stack:** TypeScript, plain CSS and browser JavaScript, vitest, playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2027-01-02-site-shell-design.md`

## Global Constraints

- A page works when its file is opened directly, and loads nothing from the internet. No framework, no new dependency
- Content security policy: `default-src 'none'`, `img-src data:`, and a hash for each script of the page. No inline handlers
- Without the script, everything that is recorded can be read: all floors, rows and summaries are visible. Hide things only
  below the class `js` on `<html>`, which the script in the head sets
- Something unverified never looks verified
- The owner's plan keeps its colours. Files from a home are untrusted: escape with `escapeHtml`, never fail on wrong types
- Icons: `@mdi/svg` 7.4.47, Apache 2.0, only those in use, unchanged: `home`, `wall`, `lightning-bolt`, `cog`, `menu`, `alert`,
  `check`, `close`. The logo and the dashed circle are our own
- The website is in English. System fonts; `font-variant-numeric: tabular-nums` for numbers
- No rooms in the menu, no icon for a user, no search, no "More" in the bar of the phone
- `domuspec status` does not change: it keeps the IDs
- Tests and examples use invented data only; this repository is public
- Windows: run tests from `C:\Dev\...` with a capital drive letter. From `c:\...` every file fails with "Vitest failed to find
  the current suite". Run single files while working; the whole suite takes about 30 s

## Review Focus

- A verified breaker with one unverified circuit: no tick (Task 4)
- The browser refuses `localStorage`: the page works, and theme and menu start as on the first visit (Task 2)
- The address names something unknown, such as `#loc-gone`, `#%` or a breaker on the walls page: nothing is chosen, no error
  (Task 3)
- A home without a plan, or with a floor whose plan cannot be read: the pages work, and the reason is shown (Task 3)
- A long name of the home, a room and a floor on a phone: no sideways scrolling, the problems stay reachable (Task 1, 3)

## Files

| File | Responsibility |
| --- | --- |
| `src/site/icons/*.svg`, `LICENSE.md` | The copied icons, their licence, source and list |
| `src/site/icons.ts` | `icon()`, `LOGO`, `verifiedMark()` |
| `src/site/html.ts` | The document: head, policy, scripts. `escapeHtml`, `sourceMark` stay here |
| `src/site/frame.ts` | Header, problems, menu, title of a page |
| `src/site/plan-card.ts` | Plan card and the data for `client.js`, moved out of `build.ts` |
| `src/site/overview.ts`, `settings.ts` | The content of these two pages |
| `src/site/build.ts` | Loads the home and writes the files |
| `src/site/start.js` | In the head: class `js`, theme, menu |
| `src/site/frame.js` | Every page: menu button, theme buttons, closing the problems, passing on the room |
| `src/site/client.js` | Pages with a plan: choosing |

`scripts/copy-assets.mjs` already copies everything that is not `.ts`.

## Colours

`:root { color-scheme: light dark }` and `light-dark()` for every colour; `[data-theme="light"]` and `[data-theme="dark"]` set
only `color-scheme`.

| Variable | Light | Dark | | Variable | Light | Dark |
| --- | --- | --- | --- | --- | --- | --- |
| `--ink` | `#15282d` | `#e3ecee` | | `--warn-ink` | `#7a4100` | `#ffcf8a` |
| `--quiet` | `#51656b` | `#9fb2b7` | | `--warn-ground` | `#fff1d9` | `#3d2f18` |
| `--line` | `#d5dfe1` | `#31454b` | | `--error-ink` | `#8f1d1d` | `#ffb4ab` |
| `--paper` | `#ffffff` | `#1b2a2f` | | `--error-ground` | `#fdecec` | `#4a1f1f` |
| `--ground` | `#edf2f3` | `#121d21` | | `--ok` | `#257a45` | `#6fd093` |
| `--accent` | `#0b6e75` | `#5fc3ca` | | `--unsure` | `#b06a10` | `#f0ae55` |
| `--tint` | `#dcecee` | `#21444a` | | `--chosen-row` | `#fff4d3` | `#4a3f1e` |

`--select` is `#ffd166` in both, always with the text `#15282d`. Doors `#efe3d3` / `#54452f`, windows `#d8ecf8` / `#24506a`.

---

### Task 1: Icons and the shared frame

**Files:**
- Create: `src/site/icons/` (8 SVG files and `LICENSE.md`), `src/site/icons.ts`, `src/site/frame.ts`, `test/site/frame.test.ts`,
  `test/browser-frame.test.ts`
- Modify: `src/site/html.ts`, `src/site/build.ts`, `src/site/style.css`, `src/core/types.ts`, the three
  `src/modules/*/index.ts`, `test/helpers.ts` (`pipes`), `test/site/build.test.ts`, `package.json`, `package-lock.json`,
  `README.md`

**Interfaces:**
- Produces:

```ts
// icons.ts
export type IconName = 'home' | 'wall' | 'lightning-bolt' | 'cog' | 'menu' | 'alert' | 'check' | 'close';
export function icon(name: IconName): string;        // inline SVG, aria-hidden, fill currentColor, class "icon"
export const LOGO: string;                           // the small floor plan on #0b6e75
export function verifiedMark(verified: boolean): string; // tick or dashed circle, role="img", aria-label "verified" | "not verified"
// types.ts, Module
icon: IconName;                                      // plan 'home', walls 'wall', electrical 'lightning-bolt'
// frame.ts
export interface Entry { file: string; title: string; icon: IconName }
export function frame(page: { homeName: string; current: string; entries: Entry[]; findings: Finding[]; content: string }): string;
export function pageHead(title: string, progress?: Progress): string; // <h1>, and "5 of 20 verified, 2 gaps" that opens the list; gaps: missing.length
export function withNames(home: Home, text: string): string; // every known location ID in the text becomes its name
```

- `layout()` keeps its signature. Classes that later tasks rely on: `.top`, `.menu`, `.problems`, `.page`, `.card`

- [ ] **Step 1: Raise the version.** `npm version 0.4.0 --no-git-tag-version`, and the same version in the command in
  `README.md`. v0.3.0 is tagged, so the first pull request after it raises the version, see `CONTRIBUTING.md`

- [ ] **Step 2: Copy the icons.** `npm pack @mdi/svg@7.4.47 --ignore-scripts` in a temporary folder, copy the 8 files unchanged.
  `LICENSE.md` names Pictogrammers, the address `https://pictogrammers.com`, the version, the list of files and "unchanged",
  and contains the full text of Apache 2.0 from `https://www.apache.org/licenses/LICENSE-2.0.txt`

- [ ] **Step 3: Write the failing tests** in `test/site/frame.test.ts`

```ts
const entries = [{ file: 'index.html', title: 'Overview', icon: 'home' }, { file: 'walls.html', title: 'Walls', icon: 'wall' }] as const;
const finding = (level: 'error' | 'warning') => ({ level, rule: 'r', file: 'a.yaml', id: 'x-1', message: '<broken>' });
const make = (findings: Finding[] = []) => frame({ homeName: 'My <home>', current: 'walls.html', entries: [...entries], findings, content: '' });

test('marks the current page and escapes the name', () => {
  expect(make()).toMatch(/<a href="walls.html"[^>]*aria-current="page"/);
  expect(make().match(/aria-current/g)).toHaveLength(1);
  expect(make()).toContain('My &#60;home&#62;');
});
test('has a button for problems only when there are some, and names both kinds', () => {
  expect(make()).not.toContain('class="problems');
  expect(make([finding('error')])).toContain('1 error<');
  expect(make([finding('error'), finding('error'), finding('warning')])).toContain('2 errors, 1 warning<');
  expect(make([finding('warning')])).toMatch(/class="problems is-warning"/);
  expect(make([finding('error'), finding('warning')])).toMatch(/class="problems is-error"/);
  expect(make([finding('error')])).toContain('&#60;broken&#62;');
});
test('every icon is listed with its licence', () => {
  const files = readdirSync('src/site/icons').filter(f => f.endsWith('.svg'));
  const licence = readFileSync('src/site/icons/LICENSE.md', 'utf8');
  expect(files).toHaveLength(8);
  for (const file of files) expect(licence).toContain(file);
  expect(licence).toContain('Apache License');
});
```

  In `test/site/build.test.ts`: every page contains `href="index.html"`, `href="walls.html"` and `href="electrical.html"`; with
  `walls: absent` no page links to `walls.html`; the walls page of a home with `loc-a` named `Спальня <2>` and without walls in
  it, but with one wall elsewhere, says `Rooms without walls: Спальня &#60;2&#62;` and not `loc-a`.

  In `test/browser-frame.test.ts`, with the name `A very long name of a home that nobody would ever write on a letterbox` and
  one error, at 375 x 700: no sideways scrolling on any page; the problems button is inside the viewport and opens its list;
  the menu is fixed to the bottom of the window. At 1440 x 900, after scrolling down by 1000: `.top` is still at 0.

- [ ] **Step 4: Run them, they fail.** `npx vitest run test/site/frame.test.ts test/browser-frame.test.ts`

- [ ] **Step 5: Implement.** The problems are a `<details class="problems is-error|is-warning">` in the header, so they open
  without a script; inside, keep the headings "Errors in the files: 1" and "Warnings: 1". There is one `<nav class="menu">`:
  a column of 232 px on the left, and at most 760 px wide a fixed bar at the bottom. The header is 60 px high and sticky, with
  `scroll-padding-top` to match. The logo and the name link to `index.html`. The document scrolls, not a part of it. The
  overview comes first, then modules with a page that are in the home. Change the old test "shows errors on the page of a
  module too" only where the markup moved

- [ ] **Step 6: Run** `npx vitest run test/site test/browser-frame.test.ts` and `npm run typecheck`. Both pass

- [ ] **Step 7: Commit** `site: add the shared header and menu`

### Task 2: Settings, theme and the collapsed menu

**Files:**
- Create: `src/site/settings.ts`, `src/site/start.js`, `src/site/frame.js`, `test/browser-settings.test.ts`
- Modify: `src/site/html.ts`, `frame.ts`, `build.ts`, `style.css`, `test/site/build.test.ts`

**Interfaces:**
- Consumes: `frame`, `pageHead`, `icon`
- Produces:

```ts
// html.ts
export function layout(page: { title: string; body: string; scripts?: string[]; data?: unknown }): string;
// settings.ts
export function settingsPage(absent: string[]): string; // titles of the modules that are not in the home
```

- `<html>` has the class `js`, `data-theme="light|dark"` (missing: as the system) and `data-menu="open|collapsed"`
- `localStorage`: `domuspec-theme` is `light` or `dark` and is removed for "as the system"; `domuspec-menu` is `open` or
  `collapsed`
- `frame.js` adds `location.hash` to every link of the menu when it starts with `#loc-`. `client.js` updates them later

- [ ] **Step 1: Write the failing tests** in `test/browser-settings.test.ts`. Serve the built example with
  `startServer(root, { lan: false, port: 0, log() {} })` on a copy of `example`, because storage differs for files

```ts
const theme = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT = 'rgb(237, 242, 243)', DARK = 'rgb(18, 29, 33)';
const menuWidth = () => page.$eval('.menu', e => e.getBoundingClientRect().width);

test('follows the system until a theme is chosen, and keeps the choice on other pages', async () => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open('settings.html');
  expect(await theme()).toBe(DARK);
  await page.getByRole('button', { name: 'Light' }).click();
  expect(await theme()).toBe(LIGHT);
  await open('walls.html');
  expect(await theme()).toBe(LIGHT);
  await open('settings.html');
  await page.getByRole('button', { name: 'As the system' }).click();
  expect(await theme()).toBe(DARK);
});
test('collapses the menu to icons and remembers it', async () => {
  await open('index.html');
  expect(await menuWidth()).toBe(232);
  await page.getByRole('button', { name: 'Menu' }).click();
  expect(await menuWidth()).toBe(72);
  expect(await page.$eval('.menu .icon', e => e.getBoundingClientRect().width)).toBe(30);
  await open('walls.html');
  expect(await menuWidth()).toBe(72);
  const label = page.locator('.menu a[href^="electrical.html"] .label');
  await page.getByRole('link', { name: 'Electrical' }).focus();
  expect(await label.evaluate(e => getComputedStyle(e).opacity)).toBe('1');
});
test('starts collapsed on a medium screen', async () => {
  await page.setViewportSize({ width: 900, height: 800 });
  await open('index.html');
  expect(await menuWidth()).toBe(72);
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
  const context = await browser.newContext({ javaScriptEnabled: false, colorScheme: 'dark' });
  const plain = await context.newPage();
  await plain.goto(`${url}/settings.html`);
  expect(await plain.getByRole('button', { name: /Menu|Light|Dark|system/ }).count()).toBe(0);
  expect((await plain.locator('.menu').boundingBox())?.width).toBe(232);
  await context.close();
});
test.each(['light', 'dark'] as const)('text is readable in the %s theme', async colorScheme => {
  await page.emulateMedia({ colorScheme });
  await open('index.html');
  for (const [text, ground] of [['ink', 'paper'], ['ink', 'ground'], ['quiet', 'paper'], ['quiet', 'ground'], ['accent', 'paper'],
    ['warn-ink', 'warn-ground'], ['error-ink', 'error-ground'], ['ink', 'chosen-row'], ['ink', 'tint']]) {
    expect(await contrast(text, ground), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  }
});
```

  `contrast(a, b)` sets `color: var(--a)` and `background: var(--b)` on a new element, reads the computed RGB values and returns
  the WCAG ratio. In `build.test.ts`: change "lists modules that are not in this home" so that `settings.html` contains
  `Walls, Electrical` under "Not in this home", and the folder holds `index.html`, `mine.txt`, `settings.html`; `settings.html`
  contains `BUILD_LABEL`; the policy has the hash of every `<script>` of a page, except the JSON; the script in the head
  stands before `<style>`.

- [ ] **Step 2: Run them, they fail.** `npx vitest run test/browser-settings.test.ts test/site/build.test.ts`

- [ ] **Step 3: Implement.** `start.js` is the first thing in the head after the policy; every access to `localStorage` is in
  `try`. Without a stored menu it starts collapsed when `matchMedia('(max-width: 1100px)')` matches. Collapsed: 72 px wide,
  icons of 30 px instead of 20, the name beside the icon on `:hover` and `:focus-visible` through opacity, so that screen
  readers always get it. At most 760 px wide there is no menu button and the names are always visible. The settings are the
  last entry, pushed to the bottom of the menu. Theme buttons use `aria-pressed`. The button and the theme buttons are hidden
  without the class `js`. Escape and a click outside close the problems

- [ ] **Step 4: Run** the same files and `npm run typecheck`. Both pass

- [ ] **Step 5: Commit** `site: add settings, a dark theme and a menu that collapses`

### Task 3: The plan card and the choice in the address

**Files:**
- Create: `src/site/plan-card.ts`, `test/browser-choice.test.ts`
- Modify: `src/site/client.js`, `build.ts`, `svg.ts`, `style.css`, `src/core/types.ts`, `src/modules/electrical/index.ts`,
  `src/modules/walls/index.ts`, `test/site/build.test.ts`, `test/site/svg.test.ts`, `test/browser.test.ts`,
  `test/browser-walls.test.ts`

**Interfaces:**
- Produces:

```ts
// types.ts, PlanLink
/** Items inside this one. A chosen room marks this item only when it marks one of them. */
parts?: string[];
/** The one room to which the item belongs. It stays chosen in the next section. */
room?: string;
// plan-card.ts
export interface PlanData { links: Record<string, { shapes: string[]; notes: string[]; parts?: string[]; room?: string }>; names: Record<string, string> }
export function planCard(home: Home, floors: Floor[]): string;
export function planData(home: Home, links: PlanLink[], floors: Floor[]): PlanData; // names: of every shape loc-* on a plan
```

- The data stands in `<script type="application/json" id="plan-data">`, which replaces `plan-links`
- Markup: `button[data-floor]` and `figure[data-floor-of]` with the ID of the floor; `#plan-chosen` is the button with the name
  of the chosen room that clears it; `#plan-note` stays, with `role="status"`
- `[data-about="<room>"]` is a part of a page about one room, hidden unless it is chosen. Task 6 uses it
- `[data-details-of="<item>"]` is visible when that item, or an item inside it, is chosen. Task 4 uses it
- Electrical: devices get `parts` with their own active circuits. Walls: `room` is the room of the wall

- [ ] **Step 1: Write the failing tests** in `test/browser-choice.test.ts`, on the files of the built example

```ts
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
```

  `open` goes to `about:blank` first, so that a change of the hash alone also loads the page. Further tests in the same file:
  - Without JavaScript both floors are visible and there is no floor button
  - On a phone (375 x 700) with the plan and the page scrolled by 1500, the plan card is inside the window; at 375 x 480 it is
    not. With a floor and a room named in 60 letters nothing scrolls sideways

  In `build.test.ts`: a home with one floor has no `data-floor=`; a home without a plan says `There is no plan yet.` on every
  page with a plan card; a floor whose file is broken shows its reason, and the other floor is still there.

- [ ] **Step 2: Run them, they fail.** `npx vitest run test/browser-choice.test.ts test/site/build.test.ts`

- [ ] **Step 3: Implement.**
  - Choose with `history.replaceState`; without a choice the address has no `#`. Also listen to `hashchange`. Compare the raw
    hash with known IDs: never put it into a selector and never decode it
  - A chosen item shows `Rooms of '<name>'` and its notes in `#plan-note`; a chosen room shows `#plan-chosen`
  - A chosen room marks items without `parts` that have its shape, then items with a marked part. So the main switch and an
    RCD are no longer marked for a room; the group in Task 4 says which RCD it is
  - `client.js` gives every shape `loc-*` `tabindex="0"`, `role="button"`, its name as `aria-label`, and `aria-pressed`. The
    root of a plan gets `role="group"` instead of `img`, because an image hides its parts from screen readers
  - Plans lie on a white sheet, in both themes. Keep `addHighlight` as it is
  - The card is sticky below the header. At most 760 px wide it stands above the content, with a plan of at most 210 px; it is
    not sticky when the window is lower than 600 px
  - When a page opens with an item in the address, bring that item into view
  - Remove `roomList` and `data-room`. In the old browser tests click the shape instead of `[data-room]`, and choose the floor
    first where the room is on the upper one. In "a room shows its circuits" expect `circ-bathroom`, `circ-upper-floor-lights`,
    `pd-bathroom`, `pd-upper-floor-lights`. The colours of the highlight must not change

- [ ] **Step 4: Run** `npx vitest run test/browser-choice.test.ts test/browser.test.ts test/browser-walls.test.ts test/site` and
  `npm run typecheck`. Both pass

- [ ] **Step 5: Commit** `site: show one floor and keep the chosen room between sections`

### Task 4: Breakers as rows

**Files:**
- Modify: `src/modules/electrical/page.ts`, `src/core/rules.ts`, `src/site/html.ts`, `src/site/style.css`,
  `test/modules/electrical.test.ts`, `test/browser.test.ts`, `test/site/build.test.ts`

**Interfaces:**
- Consumes: `verifiedMark`, `[data-details-of]`
- Produces:

```ts
// rules.ts, used by sourceMark too
export function isVerified(data: Record<string, unknown>, accepted: Source[]): boolean;
// page.ts
export interface Group { rcd?: RecordEntry; devices: RecordEntry[] }
export function groupsOf(devices: RecordEntry[]): Group[]; // devices of one board, sorted by position
export function isDeviceVerified(device: RecordEntry, circuits: RecordEntry[]): boolean;
```

- [ ] **Step 1: Write the failing tests** in `test/modules/electrical.test.ts`

```ts
const device = (id: string, data = {}) => ({ list: 'protective_devices', file: '', id, data: { kind: 'mcb', status: 'active', ...data } });
const ids = (groups: Group[]) => groups.map(g => [g.rcd?.id, g.devices.map(d => d.id)]);

test('groups devices by the nearest RCD above them, the others first', () => {
  expect(ids(groupsOf([device('pd-main', { kind: 'switch' }), device('pd-rcd', { kind: 'rcd', upstream: 'pd-main' }),
    device('pd-a', { upstream: 'pd-rcd' }), device('pd-b', { upstream: 'pd-a' }), device('pd-loose', { upstream: 'pd-main' })])))
    .toEqual([[undefined, ['pd-main', 'pd-loose']], ['pd-rcd', ['pd-rcd', 'pd-a', 'pd-b']]]);
});
test('a circle, a missing or a malformed upstream does not stop it', () => {
  expect(ids(groupsOf([device('pd-a', { upstream: 'pd-b' }), device('pd-b', { upstream: 'pd-a' }), device('pd-c', { upstream: 'pd-gone' }), device('pd-d', { upstream: 5 })])))
    .toEqual([[undefined, ['pd-a', 'pd-b', 'pd-c', 'pd-d']]]);
});
test('a device is verified only together with all its circuits', () => {
  const sure = { verification: 'verified', source: 'on-site', checked_on: '2027-01-01' };
  const circuit = (data: object) => ({ list: 'circuits', file: '', id: 'circ-a', data: { ...data } });
  expect(isDeviceVerified(device('pd-a', sure), [])).toBe(true);
  expect(isDeviceVerified(device('pd-a', sure), [circuit(sure)])).toBe(true);
  expect(isDeviceVerified(device('pd-a', sure), [circuit(sure), circuit({ ...sure, verification: 'assumed' })])).toBe(false);
  expect(isDeviceVerified(device('pd-a', { ...sure, source: 'told' }), [])).toBe(false);
});
```

  In `test/browser.test.ts`:
  - `pd-kitchen-sockets` opens its details with `Fridge, dishwasher, sockets`, `3 x 2.5 mm²`, `Kitchen, Pantry` and
    `verified: on-site, 2027-01-01`; `aria-expanded` is `true`; another device closes them; a click on `circ-kitchen-sockets`
    keeps them open
  - Without JavaScript the details of every device are visible
  - `pd-reserve` is shown with `(spare)` and is no button

- [ ] **Step 2: Run them, they fail.** `npx vitest run test/modules/electrical.test.ts test/browser.test.ts`

- [ ] **Step 3: Implement.** A row is a button `data-item` over its full width: position, name, rating (`not recorded` if
  unknown), `verifiedMark`. Its details follow in `[data-details-of]`: kind, RCD type, `sourceMark` of the device, then each
  circuit as today, with its own button and `sourceMark`. The heading of a group is the name of the RCD. The first group
  stands directly under the name of the board and its source, without a heading. Below each board one line explains the two
  marks. "Board unknown" and "Circuits without a known breaker" stay, and so does the full warning on top

- [ ] **Step 4: Run** `npx vitest run test/modules/electrical.test.ts test/browser.test.ts test/site` and `npm run typecheck`.
  Both pass

- [ ] **Step 5: Commit** `electrical: show devices as rows, grouped by RCD`

### Task 5: Walls in cards

**Files:**
- Modify: `src/modules/walls/page.ts`, `src/site/style.css`, `test/browser-walls.test.ts`, `test/modules/walls/walls.test.ts`

**Interfaces:**
- Consumes: `verifiedMark`. `data-walls-of` and `data-item` stay as they are

- [ ] **Step 1: Write the failing tests.** In `test/browser-walls.test.ts`:

```ts
test('on a phone the numbers are readable, and only the card scrolls', async () => {
  await page.setViewportSize({ width: 375, height: 700 });
  const sizes = await page.$$eval('.wall-drawing text', all => all.map(t => parseFloat(getComputedStyle(t).fontSize) * (t as SVGTextElement).getScreenCTM()!.a));
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
```

  Add 375 to the widths of "labels do not overlap, and stay inside the card", and measure there against `.drawing` instead of
  the card. In `walls.test.ts`: a wall that is measured but has an assumed opening has the mark `not verified`, and a wall
  from `owner` still says `not verified: owner, 2027-01-01` in words.

- [ ] **Step 2: Run them, they fail.** `npx vitest run test/browser-walls.test.ts test/modules/walls`

- [ ] **Step 3: Implement.** The mark stands beside the name of the wall. It is a tick only when the wall and all its openings
  are verified, as `progress` counts them. Put the drawing into a part that scrolls sideways and give `.drawing` a minimum
  width of 560 px; its letters are 2.7 % of its inner width. The colours of the drawings become variables for both themes

- [ ] **Step 4: Run** the same files and `npm run typecheck`. Both pass

- [ ] **Step 5: Commit** `walls: show the walls in cards that fit a phone`

### Task 6: The overview tells about a room

**Files:**
- Create: `src/site/overview.ts`, `test/browser-overview.test.ts`
- Modify: `src/core/types.ts`, `src/modules/electrical/index.ts` and `page.ts`, `src/modules/walls/index.ts` and `page.ts`,
  `src/site/build.ts`, `src/site/plan-card.ts`, `src/site/style.css`, `test/modules/electrical.test.ts`,
  `test/modules/walls/walls.test.ts`, `test/site/build.test.ts`

**Interfaces:**
- Consumes: `planCard`, `planData`, `[data-about]`, `verifiedMark`, `isDeviceVerified`
- Produces:

```ts
// types.ts, Module
/** HTML about one room on the plan, or '' when nothing is recorded. `places` are the room and what lies in it without a shape. */
roomSummary?(home: Home, room: string, places: string[]): string;
// overview.ts
export function overviewPage(home: Home, present: Module[], floors: Floor[]): string;
// plan-card.ts
export function placesOf(home: Home, shape: string, drawn: Set<string>): string[]; // all active locations that resolveShape() leads to it
```

- [ ] **Step 1: Write the failing tests** in `test/browser-overview.test.ts`, on the built example

```ts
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
  await open('index.html#loc-pantry');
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
```

  The example has no walls in the kitchen, so the pantry has none "recorded there". For that test add a wall for `loc-kitchen`
  to a copy of the example, as `browser-walls.test.ts` does.

  Module tests: a circuit whose `protective_device` is unknown appears in the summary as `breaker not recorded`; retired
  records do not appear; names are escaped. In `build.test.ts`: with `electrical: absent` the overview has no "Breakers";
  without JavaScript all summaries are visible.

- [ ] **Step 2: Run them, they fail.** `npx vitest run test/browser-overview.test.ts test/modules test/site/build.test.ts`

- [ ] **Step 3: Implement.** One `<section data-about="<room>">` for each known location with a shape, with the name of the room
  and a part for each present module that has `roomSummary`: "Breakers", "Walls". An empty summary becomes "Not recorded yet".
  Rows look like those of Task 4, but are links: a breaker to `electrical.html#<device>`, a circuit without one to
  `electrical.html#<circuit>`. Walls list name, size and mark, then "Show the walls". Below 1100 px the plan and the content
  stand below each other. The progress cards are hidden while a room is chosen

- [ ] **Step 4: Run** the same files and `npm run typecheck`. Both pass

- [ ] **Step 5: Commit** `site: show everything about a room on the overview`

### Task 7: Check the whole

**Files:**
- Modify: `README.md`, `test/package.test.ts`

- [ ] **Step 1: The licence is in the package.** In `package.test.ts` add
  `expect(existsSync(join(root, 'node_modules/domuspec/dist/site/icons/LICENSE.md'))).toBe(true);`
- [ ] **Step 2: README.** "What you get" says that the website shows everything about a chosen room. "License" adds: the icons
  are Material Design Icons by Pictogrammers, under Apache 2.0
- [ ] **Step 3: Look at it.** `npm run build`, build the example, and take screenshots of the four pages at 1440 x 900, 900 x 800
  and 390 x 844 in both themes, with and without a chosen room. Compare them with the mockup
  `.superpowers/brainstorm/1670-1798855156/content/classic-v5.html` if it still exists, and with the spec. Show them to the
  owner
- [ ] **Step 4: Run everything.** `npm run typecheck` and `npm test` pass
- [ ] **Step 5: Commit** `docs: describe the new website`
