# Walls: guide for the AI assistant

The result is a drawing of each wall with its sizes, so that the person can decide in a shop whether a thing fits. A guessed
size that looks measured is worse than a missing one. Ask in the person's language, one wall at a time. They do not have to
measure the whole home: start with the room where they want to put something.

## 1. Which walls

One record is one wall as it is seen from inside a room, from corner to corner. A door between two rooms is recorded in both
rooms. A kitchen that is open to a living room has no walls of its own: record them for the living room.

Give every wall a name that the person recognises, such as "Wall with the balcony door". The name is the only thing that says
which wall it is.

## 2. Measuring

Tell the person to stand in the room, facing the wall, and to measure with a tape or a laser:

1. **The length**, from corner to corner, in one piece.
2. **The height**, from the finished floor to the ceiling, in several places. Record the smallest.
3. **Each opening**: its left and its right edge, both **from the left corner**, and its bottom and top from the floor. Never
   measure piece by piece: small errors add up.
4. **Doors and windows** in the opening, in the same way.

Everything is measured from finished surface to finished surface, as the wall is now. Write whole millimetres: 4.5 m is `4500`.

An opening is the hole in the wall, without the trim around it. Where trim hides the edge, the size is a guess: give that
opening its own `verification: assumed`, and say in `missing` what is hidden.

## 3. Writing it down

Write everything to `inventory/walls.yaml`:

```yaml
walls:
  - id: wall-hall-entrance
    name: Wall with the front door
    room: loc-hall
    length: 2000
    height: 2600
    openings:
      - from: 500
        to: 1500
        bottom: 0
        top: 2100
        fillings:
          - { kind: door, from: 500, to: 1500, bottom: 0, top: 2100 }
    status: active
    verification: assumed
    source: owner
    checked_on: 2027-01-01
```

- One opening can hold several `fillings`, such as a balcony door with a window beside it. `kind` is `door` or `window`
- An opening without `fillings` is a passage
- `openings: []` says that there are none. If nobody looked, write `openings: TBD`
- Every size can be `TBD`. Do not calculate a missing size from the plan

Run `npx domuspec check`. It finds sizes that cannot be true, such as an opening beyond the end of its wall. Then show the
drawing with `npx domuspec serve`, and let the person compare it with the wall.

## Filled and verified

A wall is `verified` only when the person measured it in the home; the source is `on-site`. Sizes from memory are `assumed`
with the source `owner`, and sizes from a drawing `assumed` with the source `photo`. An opening without its own `verification`
is as sure as its wall.

The module is filled when every room has a wall and no size is `TBD`. A room inside another one does not need any.
