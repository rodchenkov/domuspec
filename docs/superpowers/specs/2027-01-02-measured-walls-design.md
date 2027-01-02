# Measured walls: design

Issue #15. The owner approved the prototype on 2027-01-02. The points under "Calls made while writing" were added afterwards.

## Why

In a shop, the owner has to decide whether a thing fits: does a 65" TV, about 145 cm wide, go on this wall? For that they need
a drawing of the wall with sizes that were measured with a tape.

**This would be a failure:** a guessed size that looks measured.

## What is recorded

One record is one wall as it is seen from inside a room. Each room has its own records, so a door between two rooms is
recorded in both. The numbers are invented:

```yaml
walls:
  - id: wall-living-room-garden
    name: Wall with the garden door
    room: loc-living-room
    length: 4500
    height: 2600
    openings:
      - from: 900
        to: 3300
        bottom: 0
        top: 2300
        fillings:
          - { kind: door, from: 900, to: 1700, bottom: 0, top: 2300 }
          - { kind: window, from: 1700, to: 3300, bottom: 850, top: 2300 }
    status: active
    verification: verified
    source: on-site
    checked_on: 2027-01-02
```

- Sizes are whole millimetres. Positions run from the left corner, heights from the finished floor
- Walls are measured from finished surface to finished surface. `height` is the smallest of several measurements
- An opening is the structural opening, without trim. It holds doors and windows, also both. Without `fillings` it is a
  passage
- The length is measured separately. The pieces between the openings are calculated, not recorded
- A kitchen inside a living room has no walls of its own. They are recorded for the living room

The records are in `inventory/walls.yaml`. `locations.yaml` does not change: it says which rooms there are, and `room` refers
to it by ID. Every module has its own file, as electrical does.

## The website

A page "Walls" beside the plan. Selecting a room, on the plan or in the list, shows the walls of that room.

```text
Wall with the garden door · 4500 x 2600 · on-site, 2027-01-02
┌────────────────────────────────┐ 2600
│      ┌──────┬───────────┐      │ 2300
│      │ door │  window   │      │
│      │      ├───────────┘      │ 850
└──────┴──────┴──────────────────┘
0     900   1700        3300   4500
   900   800     1600      1200
```

What is not verified is grey and has a `~`. Free pieces beside an opening are marked "without trim".

## `check`

It looks only at the record itself: an opening is inside its wall, a door or window is inside its opening, `from` is less than
`to`, `bottom` is less than `top`, and neither openings nor fillings overlap.

## Calls made while writing

- `length`, `height` and every position can be `TBD`. A drawing needs the length and the height; without them the page shows
  the known sizes as text
- An opening can have its own `verification`, `source` and `checked_on`, because its edge is often hidden behind trim.
  Without them, those of the wall apply
- Only `on-site` is enough for `verified`
- `status` names the rooms that have no walls yet. Rooms inside another room are not named
- All drawings of a room have the same scale, so that its walls can be compared
- The module is called `walls`, the IDs start with `wall-`, and it comes after the floor plan

## Approaches

| Option | Trade-off | Verdict |
| --- | --- | --- |
| A wall for each room, without a link to the plan | Smallest, and enough for the drawing. Only the name says which wall it is | **Chosen by the owner** |
| A wall as a body with two sides, linked to a shape in draw.io | Highlights the wall, and can be compared with the plan. Every wall on the plan needs an ID | Postponed |
| A wall found by its place in the outline of the room | Nothing to draw. Breaks when a corner is added | Rejected |

## Not now

- Walls with thickness, their link to the plan, and the comparison with it: #18
- IDs of openings, doors and windows, and zones as their own kind of location: #18
- Sizes of zones: #17
- Furniture, sockets and lighting: #15

## Left to the builder

The exact look of the drawing, how the room filter works in `client.js`, the wording of messages, and invented walls for
`example/`. The guide of the module explains how to measure.
