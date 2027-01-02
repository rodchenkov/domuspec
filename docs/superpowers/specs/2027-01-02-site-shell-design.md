# The website around the home: design

The owner chose the layout from mockups on 2027-01-02. The points under "Calls made while writing" were added afterwards and
still need the owner's approval.

## Why

The website is built around modules, not around the home. To learn everything about the kitchen, one has to open the walls and
the breakers separately, and the only way between them is the home page. Pages begin with what is missing, and on a phone the
plan of the electrical page comes after all breakers, about 2900 px down.

The owner asked for a good, modern design with a classic layout: a header with a logo and the name of the home, and a menu on
the left.

**This would be a failure:** a cleaner page on which something unverified looks verified.

## Goals

- From every page, every section is one click away
- Choosing a room on the overview shows what every module knows about it
- The chosen room stays chosen in the next section
- The plan is near the top on a phone too

## Not goals

Search, translation, printing, a page for each room, and editing the files of the home in the browser. Also users: there is no
login, so an icon for a user would do nothing. The owner agreed to leave it out for now.

## Constraints

- A page works when its file is opened directly, and loads nothing from the internet
- No framework and no new dependency
- Without the script, everything that is recorded can still be read
- The plan is the owner's drawing from draw.io. Its colours, lines and furniture stay as they are; only the frame, the floor
  switch and the highlight belong to the website

## The frame

```text
Computer
┌───────────────────────────────────────────────────────┐
│ [logo] Example house                       ! 2 errors │
├────────────┬──────────────────────────────────────────┤
│ Overview   │ Electrical   5 of 20 verified, 3 gaps    │
│ Walls      │ ┌─ content ───────┐ ┌─ Plan ── [G] [U] ┐ │
│ Electrical │ │                 │ │                  │ │
│            │ │                 │ │ (Kitchen x)      │ │
│            │ │                 │ │                  │ │
│ Settings   │ └─────────────────┘ └──────────────────┘ │
└────────────┴──────────────────────────────────────────┘

Phone: header, title, plan, content. The sections are in a bar at the bottom of the screen.
```

- **Header:** the logo and the name of the home, which lead to the overview, and the problems in the files. It stays in view.
  The problems open as a list. Without problems there is no button
- **Menu:** the overview and the modules that have a page and are in this home. The current one is marked. At the bottom of the
  menu, apart from them, are the settings, with a gear as their icon. **No rooms in the menu:** the owner rejected that
- **Collapsing the menu:** a button at the left of the header, as in Home Assistant. Collapsed, the menu shows only icons, and
  they are larger than in the open menu. The owner chose this over a menu without a button. The name of a section appears
  beside its icon on hover and on keyboard focus
- **Plan:** the same card in every section, one floor at a time, with a switch. The chosen room is named under it, with a
  button that clears it. The list of rooms is gone. The plan stays in view while the content scrolls

## The sections

**Overview.** Beside the plan: with no room chosen, a card for each module with its progress and what is missing. With a room
chosen, its breakers and its walls. A breaker opens the electrical page with that breaker chosen; "Show the walls" opens the
walls of the room.

**Electrical.** One row for each device: position, name, rating and a mark. Devices behind an RCD are grouped under it. A
chosen row opens and shows its circuits with rooms, loads, cable and source. A chosen room marks its rows. The warning about
electrical work stays on top.

**Walls.** The drawings as they are today, in the new cards. With a room chosen, only its walls.

**Settings.** The theme: light, dark, or as the system. Below it, the modules that are not in this home, and the build number.

**Icons.** Material Design Icons, filled, as in Home Assistant. The owner chose them after seeing three sets side by side.

**Marks.** A tick means verified, a dashed circle means not verified.

## How it is built

- The pages stay separate files: `index.html`, `walls.html`, `electrical.html`, and the new
  `settings.html`. `layout()` writes the shared frame
- The choice is in the address: `walls.html#loc-kitchen`, `electrical.html#pd-kitchen-sockets`. The script puts the chosen
  room into the links of the menu. An unknown ID chooses nothing
- Every module can say what it knows about a room, as a new optional part of `Module`. The overview contains these summaries
  for all rooms on the plan, and the script shows the chosen one. A new module takes part by adding its own summary

## Calls made while writing

Menu:

- The browser remembers whether the menu is collapsed. Where it cannot, for example in some browsers when a file is opened
  directly, the menu starts as on the first visit: open on a wide screen, collapsed on a medium one
- Screen readers always get the names. A phone has the bar at the bottom with names, and no button
- Without the script the menu is open and there is no button

Settings:

- The first theme is "as the system". The browser remembers a choice, with the same limit as for the menu, and the page must
  not flash in the other theme while it loads. Without the script the theme follows the system and there is no choice
- In the dark theme the plan stays on a light sheet, because its colours are the owner's. The drawings of walls belong to the
  website and become dark
- Text and marks must be readable in both themes, with a contrast of at least 4.5:1 for text
- Settings never change the files of the home

Choosing:

- One thing is chosen at a time, as today. A chosen wall passes its room on to the next section; a chosen breaker passes on
  nothing, because it can serve many rooms
- Choosing replaces the address without a new step in the history, so "Back" returns to the previous section with its choice
- A breaker can serve rooms on two floors, and only one floor is visible. The visible floor stays if it has a highlighted
  room, otherwise the plan changes to one that does. The switch marks every floor that has a highlighted room
- Rooms on the plan can be reached with Tab and chosen with Enter or Space, and have a name for screen readers. This replaces
  the list of rooms
- Notes such as "'Garden' is not on the plan" stand where the chosen room is named

Overview:

- It lists the breakers whose own circuits serve the room, or a place in it that is not on the plan. The main switch and the
  RCDs are left out, because they would appear in every room. A circuit without a known breaker is listed as such
- A module with nothing about the room says "Not recorded yet". The pantry says that its walls are recorded for the kitchen,
  as the walls page does

Honesty:

- A device has a tick only when the device and all its circuits are verified. The open row shows the mark of each one
- Marks also have text for screen readers, and the lists explain them in one line. A wall card still shows its source and date,
  and "not verified" in words
- Errors are red, warnings are amber. With both, the button names both. The mockup showed errors in amber

Electrical:

- Devices without an RCD above them stand first, directly under the name of the board, without a claim about protection.
  Groups and rows are in the order of their positions
- Spare devices, unknown boards and circuits without a breaker are still shown, as today

Pages:

- What is missing is a short text beside the title that opens the full list. It names rooms by their names, not their IDs.
  `domuspec status` keeps the IDs, because the assistant needs them
- With one floor there is no switch. A plan that cannot be shown leaves its reason in the card. Without the script, all floors,
  rows and summaries are visible
- On a phone, a wide wall scrolls sideways inside its card, so that its numbers stay readable. The page itself never does
- On a screen that is too low, the plan does not stay in view, because it would cover the content
- The bar on a phone holds five entries, and the settings are one of them. A sixth will need "More"; it is not built now
- "Not in this home" moves from the overview to the settings. The build number also stays at the bottom of every page

Icons:

- Only the icons in use are copied into the project, from `@mdi/svg` 7.4.47, and written into the pages. The set is not a
  dependency. From the comparison: `home`, `wall`, `lightning-bolt`, `cog`, `menu`, `alert`, `check` and `close`
- They stay under Apache 2.0, while DomuSpec is under MIT. A file with the text of the licence, the source and the list of
  copied icons lies beside them and is part of the published package. An icon that is changed is marked as changed
- No logos of companies. The logo of DomuSpec and the dashed circle are drawn for DomuSpec; the set has no such circle
- Every module names its own icon

Look:

- The colours of today, slightly adjusted, and the fonts of the system. The logo is a first sketch: a small floor plan on teal

## Approaches

| Option | Trade-off | Verdict |
| --- | --- | --- |
| Separate pages with a shared frame, the choice in the address | Builds on what exists, and can be read without the script. Each section loads a page | **Chosen by the owner** |
| One page for the whole website | Changes sections at once and holds the plan once. Needs the script, and old addresses stop working | Rejected |
| A framework such as React | New dependencies and a second build, with nothing that the owner would see | Not offered |

Icons: Lucide (ISC) and Tabler Icons (MIT) have thin lines. They lack a floor plan, a radiator and a fuse, which later modules
may need.

Layouts: a full-height menu without a header, and tabs in the header without a menu, were shown and not chosen.

## Left to the builder

Exact sizes, spacing and icons, the widths at which the layout changes, the names in the code, the wording of short texts, and
how the tests are divided. Existing tests that describe the list of rooms or two visible floors change with the design; those
about the highlight, escaping and the content security policy must still hold.
