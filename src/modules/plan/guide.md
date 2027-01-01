# Floor plan: guide for the AI assistant

The result is a plan with every room in its place and with its size, so that the other modules can point to rooms. It does not
have to be exact on the first evening. Ask one question at a time, in the person's language.

## 1. Floors

Ask how many floors the home has. An apartment on one floor needs nothing here: its plan belongs to `loc-home`. A house
with several floors gets one location of kind `floor` per floor, with the parent `loc-home`, and one plan for each.

## 2. What already exists

Ask for a plan from the developer, the architect or a listing: a picture or a PDF. If there is none, ask the person to walk
through the home in words: which rooms there are, which ones are next to each other, and how long the walls are. Steps are
good enough: about 75 cm each.

## 3. Rooms

List the rooms and let the person confirm the list before you go on. Include balconies, halls and storage rooms. Older plans
often differ from the home: ask what was rebuilt.

Add them to `inventory/locations.yaml`. An ID is English, lowercase and never changes; the name is in any language. A room
that is open to another one, such as a kitchen in a living room, may have that room as its parent.

```yaml
  - id: loc-hall
    name: Hall
    kind: room
    parent: loc-home
    status: active
    verification: assumed
    source: owner
    checked_on: 2027-01-01
  - id: loc-kitchen
    name: Kitchen
    kind: room
    parent: loc-home
    status: active
    verification: assumed
    source: owner
    checked_on: 2027-01-01
```

Kinds are `apartment` or `house` for the home itself, `floor`, `room`, `spot` for a place in a room such as a cabinet, and
`outdoor` for a garden or a place outside. Use today's date in `checked_on`. Sources, from strong to weak:

| `source` | Meaning |
| --- | --- |
| `on-site` | Seen or measured in the home |
| `system` | Read from a running system |
| `owner` | The person said so |
| `photo` | Read from a picture or a drawing |
| `told` | From somebody else |

## 4. The floor in home.yaml

One entry per floor. Sizes that you read from a picture are `assumed` with the source `photo`; sizes that the person told you
are `assumed` with the source `owner`.

```yaml
modules:
  plan:
    floors:
      - location: loc-home
        file: plan/home.drawio.svg
        verification: assumed
        source: photo
        checked_on: 2027-01-01
```

## 5. The first draft

Write a temporary file `rooms.yaml` with the corners of every room in **millimetres**, to the right and down from the upper
left corner of the home. Go around each room in order. Rooms that share a wall share its coordinates.

```yaml
floor: loc-home
rooms:
  - location: loc-hall
    corners: [[0, 0], [2000, 0], [2000, 5000], [0, 5000]]
  - location: loc-kitchen
    corners: [[2000, 0], [6000, 0], [6000, 3000], [4000, 3000], [4000, 5000], [2000, 5000]]
```

Run `npx domuspec plan draft rooms.yaml`, then `npx domuspec check`, and show the person the plan with `npx domuspec serve`.
Correct `rooms.yaml` from what they say, and repeat with `--force`. Delete `rooms.yaml` at the end.

## 6. Afterwards, the drawing belongs to the person

They can edit the file in draw.io, for example with the extension *Draw.io Integration* in VS Code. One unit is one
millimetre. To move one corner of a room that is not a rectangle, they use *Edit Polygon* in its context menu.

**After the first change in draw.io, never run `plan draft` for this file again, and never edit it as text.** The first
would delete their work, the second would make the picture differ from the drawing. Ask them to make the change instead.

A new room needs a shape in the layer *Rooms* whose ID is the location ID: select the shape, press `Ctrl+M`, then `Ctrl`
and double click on the ID.

## Filled and verified

The plan is filled when every active room has a shape. It is verified when every room and every floor is `verified` with the
source `owner` or `on-site`. For the floor, suggest measuring one wall in each direction and comparing it with the plan. Set
`verified` only when the person says that it is right.
