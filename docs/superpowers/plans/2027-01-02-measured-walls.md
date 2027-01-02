# Measured Walls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A page that shows each measured wall of a room as a drawing with its sizes.

**Architecture:** A new module `walls` with its own registry, built like `electrical`. `records.ts` turns the YAML into typed
walls and tolerates malformed data; the check, the progress and the drawing all use it. The drawing is an SVG made during the
build. `client.js` only shows and hides the walls of the selected room.

**Tech Stack:** TypeScript, ajv, vitest, playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2027-01-02-measured-walls-design.md`

## Global Constraints

- File `inventory/walls.yaml`, list `walls`, prefix `wall`, module ID `walls`, title `Walls`, page `walls.html`
- Order of the modules: plan, walls, electrical
- Whole millimetres or `TBD`. Positions from the left corner, heights from the finished floor
- Only `on-site` is accepted for `verified`
- What is not verified is grey (class `is-unverified`) and has a `~` before the number
- `locations.yaml` and the plan do not change. Examples and tests use invented numbers only; this repository is public
- Files from a home are untrusted: escape every text with `escapeHtml`, and never fail to build on wrong types
- Windows: run tests from a path with a capital drive letter, `C:\Dev\...`. From `c:\...` every test file fails with "Vitest
  failed to find the current suite"

## Review Focus

- The sizes of an opening are unknown, or the openings were not recorded: say so, and never show that part as free wall
- A verified wall with an assumed opening: `~` at the edges of the opening only, and the wall does not count as verified
- Narrow pieces, such as 80 mm beside a door: numbers do not overlap
- A kitchen inside the living room is selected: say where its walls are recorded, not "nothing is recorded"
- A room without a shape, or a home without a plan: its walls are still on the page

---

### Task 1: Record and check walls

**Files:**
- Create: `src/modules/walls/schema.ts`, `records.ts`, `index.ts`, `guide.md` (all in `src/modules/walls/`),
  `example/inventory/walls.yaml`, `test/modules/walls/walls.test.ts`
- Modify: `src/modules/index.ts`, `README.md:15`, `test/example.test.ts`, `test/guides.test.ts`, `test/cli.test.ts:91,104`,
  `test/site/build.test.ts` ("lists modules that are not in this home")

**Interfaces:**
- Consumes: `recordSchema`, `idRef`, `sourceProblems`, `recordError`, `countVerified`, `activeRooms`, `ancestors`
- Produces, in `records.ts`:

```ts
export type Size = number | undefined; // undefined: TBD, missing or malformed
export interface Box { from: Size; to: Size; bottom: Size; top: Size }
export interface Filling extends Box { kind: 'door' | 'window' | 'TBD' }
export interface Opening extends Box { fillings: Filling[]; verified: boolean }
export interface Wall {
  id: string; name: string; room: string; length: Size; height: Size;
  openings: Opening[] | undefined; // undefined: not recorded. []: there are none
  verified: boolean; // of the length and the height
  record: RecordEntry;
}
export function wallsOf(home: Home): Wall[]; // without retired ones, in the order of the file
```

- Produces, in `index.ts`: `wallsModule: Module`, with `planLinks` giving `{ itemId: wall.id, locations: [room] }` for active
  walls, and `locations: []` with the note `It is not recorded in which room this wall is.` when `room` is `TBD`

**Schema:** required `room`, `length`, `height`, `openings`. `length` and `height` are an integer from 1 or `TBD`. `openings` is
a list, or `TBD`. An opening requires `from`, `to`, `bottom`, `top` (integer from 0, or `TBD`) and can have `fillings`,
`verification`, `source`, `checked_on`, `missing`. A filling requires `kind` (`door`, `window`, `TBD`) and the same four sizes.
No other fields. `openings` is required so that "there are none" (`[]`) differs from "nobody wrote it down".

- [ ] **Step 1: Write the failing tests** in `walls.test.ts`, with a helper `inspect(...walls)` like the one in
  `electrical.test.ts`. Base wall: length 4500, height 2600, opening 900-3300 x 0-2300 with the door and the window of the spec.
  Findings are compared as `level rule id`:

| Case | Expected |
| --- | --- |
| The base wall; a passage without `fillings`; `openings: []`; every size `TBD` | no findings |
| Door 900-1700 and window 1700-3300 touch | no findings |
| Two openings at the same `from` and `to`, one above the other | no findings |
| `from` equal to or above `to`; `bottom` equal to or above `top` | `error walls-size wall-a` |
| Opening to 4600, or top 2700 | `error walls-size wall-a` |
| Window to 3400, outside its opening | `error walls-size wall-a` |
| Two openings that overlap; two fillings that overlap | `error walls-size wall-a` |
| One of the compared sizes is `TBD` | that comparison is skipped |
| `length: 4500.5`, `length: "4,5 m"`, `from: -1`, `openings` missing | `error schema wall-a` only |
| Wall or opening `verified` with source `owner` | `error verification wall-a` |
| Opening with `verification: assumed` and no source | `error verification wall-a` |
| A wrong size in a retired wall | no findings |

  Progress, with rooms `loc-a`, `loc-b` and `loc-inner` (parent `loc-a`):

| Case | Expected |
| --- | --- |
| No walls | `{ state: 'not-started', total: 0, verified: 0, missing: [] }` |
| A wall in `loc-a` only | `in-progress`, missing `['Rooms without walls: loc-b']` |
| Walls in both, one with `length: TBD` | missing `['length unknown for 1']` |
| Walls in both, one with `openings: TBD` | missing `['openings unknown for 1']` |
| Walls in both, one opening with `from: TBD` | missing `['sizes of openings unknown for 1']` |
| All complete, `assumed` | `filled` |
| All `verified`, one opening `assumed` | `filled`, the wall is not counted in `verified` |
| The file cannot be read | `in-progress`, missing `['inventory/walls.yaml cannot be read']` |

- [ ] **Step 2: Run** `npx vitest run test/modules/walls`. Expected: FAIL, module not found
- [ ] **Step 3: Implement** schema, records, check and progress. An opening is `verified` by its own three fields if it has
  `verification`, otherwise as its wall. Messages name the place by number and sizes, for example
  `Opening 1 (900-4600) goes beyond the wall, which is 4500 long.`
- [ ] **Step 4: Write `guide.md`** for the assistant: what to ask; stand inside the room facing the wall; measure the total
  length corner to corner and the height in several places, and record the smallest; all positions from the left corner, never
  piece by piece; finished surfaces; structural opening, and `assumed` where trim hides the edge; a kitchen inside a room has no
  walls of its own; a door between two rooms is recorded in both; `TBD` instead of a guess. One YAML example, not `verified`, for
  the room `loc-hall` of the plan guide
- [ ] **Step 5: Register the module and fill the example.** `example/inventory/walls.yaml`, all in `loc-living-room`: a
  `verified` wall with door and window in one opening, the same kind of wall with an `assumed` opening, a wall with
  `openings: []`, and a wall with an opening whose `from` is `TBD`. README line: `Today: floor plan, walls and electrical.`
- [ ] **Step 6: Update the old tests.** Example states become `['filled', 'in-progress', 'in-progress']`; the guide test also
  writes `inventory/walls.yaml` from the walls guide; `cli.test.ts` expects `guide walls` as the next step and
  `plan, walls, electrical`; the test about old pages sets `walls: absent` too and expects
  `Not in this home: Walls, Electrical`
- [ ] **Step 7: Run** `npm run typecheck` and the tests (see "Running the tests"). Expected: PASS
- [ ] **Step 8: Commit** `walls: record and check measured walls`

### Task 2: Draw a wall

**Files:**
- Create: `src/modules/walls/drawing.ts`, `src/modules/walls/page.ts`, `test/modules/walls/drawing.test.ts`
- Modify: `src/modules/walls/index.ts` (`page: wallsPage`), `src/site/style.css`, `test/site/build.test.ts`

**Interfaces:**
- Consumes: `Wall`, `Opening`, `wallsOf` from task 1
- Produces:

```ts
export interface Piece { from: number; to: number; free: boolean; verified: boolean }
/** Between all known edges, from 0 to the length. Empty when the length, the openings or an edge of an opening is unknown. */
export function pieces(wall: Wall): Piece[];
/** SVG, or '' without length or height. `longest` is the longest wall of the room, for the common scale. */
export function wallDrawing(wall: Wall, longest: number): string;
export function wallsPage(home: Home): string;
```

- HTML that task 3 relies on: `<section data-walls-of="loc-…">` for every active room, with its walls as
  `<article class="wall">` and the name as `<button data-item="wall-…" aria-pressed="false">` for active walls. A section of a
  room without walls is `hidden`. Walls with an unknown room are in a last section with `data-walls-of=""`

- [ ] **Step 1: Write the failing tests**
  - `pieces` of the base wall: 0-900 free, 900-1700, 1700-3300, 3300-4500 free
  - `pieces` with the opening `assumed` in a `verified` wall: all four unverified, because each has an edge of the opening;
    with `openings: []`: one free, verified piece
  - `pieces` is `[]` for `openings: TBD` and for an opening with `from: TBD`
  - `wallDrawing` has the labels 0, 900, 1700, 3300, 4500 below and 850, 2300, 2600 at the side. Verified wall with an assumed
    opening: `~900` and `4500`, not `~4500`
  - `wallDrawing` returns `''` without length or height, and sets `style="width:50%"` for 2250 of 4500
  - Page: the heading line `4500 x 2600`, `sourceMark` of the record, and `without trim` only when a free piece lies beside an
    opening
  - Page: `Openings are not recorded.` for `openings: TBD`; for an opening with an unknown size
    `Not on the drawing: opening from ? to 3300, bottom 0, top 2300.`
  - Page: a wall without length shows `length not recorded` and its openings as text
  - Page: the section of `loc-inner` says `This room is inside 'A name'. Its walls are recorded there.`, with the name of its
    parent; another room without walls says `No walls are recorded for this room.`
  - Page: a name `<b>` is escaped, and a record with `openings: 5`, `length: {}` does not stop the build
  - In a home without a plan, `walls.html` has the drawing
- [ ] **Step 2: Run** `npx vitest run test/modules/walls test/site`. Expected: FAIL
- [ ] **Step 3: Implement.** The `viewBox` is in millimetres, with a margin for the labels, so one font size fits all walls.
  Below the drawing are two rows: positions, then pieces. A label that would touch the one before it moves to a second line.
  The SVG has `role="img"`, an `aria-label` with the name and the size, and the class `wall-drawing`, never `plan`, because
  `client.js` looks for that one. Door, window and passage differ by more than colour: a door has the word `door`, a window the
  word `window`
- [ ] **Step 4: Run** the same command. Expected: PASS. Then typecheck and all tests
- [ ] **Step 5: Commit** `walls: draw the walls of each room`

### Task 3: Show the walls of the selected room

**Files:**
- Modify: `src/site/client.js` (`select`)
- Create: `test/browser-walls.test.ts`, its own file so that it runs beside `browser.test.ts`

**Interfaces:**
- Consumes: the HTML of task 2
- Rule: without a selection, the sections are as the page was built. With one, a section is visible only if its `data-walls-of`
  is the selected room, or if it contains the selected item. When such a section is visible, `#plan-note` does not say
  `Nothing is recorded for this room.`

- [ ] **Step 1: Write the failing tests**, with the same setup and the same check for console errors as `browser.test.ts`
  - Selecting the living room in the list shows its four walls, highlights it on the plan, and hides other sections
  - Selecting it again shows the page as it was built
  - Selecting the pantry shows where its walls are recorded, and the note is empty
  - Selecting a wall highlights its room and keeps the other walls of the room visible
  - On the page, the boxes of the labels in each drawing do not overlap. Build it from a copy of the example with one more
    wall: length 1000, height 2600, one door from 80 to 920
  - At 375 px, `walls.html` does not scroll sideways
- [ ] **Step 2: Run** `npx vitest run test/browser-walls.test.ts`. Expected: FAIL at the first test
- [ ] **Step 3: Implement** the rule in `select`. Pages without `data-walls-of` behave as before
- [ ] **Step 4: Run** typecheck and all tests. Expected: PASS
- [ ] **Step 5: Look at it.** Build the example, open `walls.html` at laptop width, and compare it with the sketch in the spec
- [ ] **Step 6: Commit** `walls: show the walls of the selected room`

### Task 4: Prepare the version

- [ ] `npm version 0.3.0 --no-git-tag-version`, and the same version in the command in `README.md`. The last release is
  `v0.2.0`, and a new module is something new, see `CONTRIBUTING.md`
- [ ] Run typecheck and all tests. Expected: PASS
- [ ] Commit `repo: raise the version to 0.3.0`
- [ ] Push, pull request and tag only after the owner's go-ahead

## Running the tests

The slow files do not depend on each other. Run these three at the same time, from `C:\...`, and wait for all of them:

```sh
npx vitest run test/package.test.ts
npx vitest run test/browser
npx vitest run --exclude "test/package.test.ts" --exclude "test/browser*.test.ts"
```

## Not in this plan

The measurements of the real home. They go into the private repository, which needs version 0.3.0 to check and show them.
