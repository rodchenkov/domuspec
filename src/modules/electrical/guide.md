# Electrical: guide for the AI assistant

The result is a list of the electrical board, and for each breaker the rooms that it switches. It helps to find the right
breaker and to talk to an electrician. It is not a basis for electrical work.

## Safety first

- **Never ask anyone to remove a cover, open a socket or touch a wire.** Everything here can be seen with the covers closed.
- Work on the installation belongs to an electrician. Say so when a question goes beyond reading labels and pressing levers.
- If the person mentions heat, a burning smell, noise or damage at the board, stop and tell them to call an electrician.

## 1. The board

Ask where the electrical board is, and whether there is a second one. A cabinet is a location of kind `spot`.

## 2. Photos

Ask for photos of the board with the door open and **the covers closed**, sharp enough to read the labels, and of the list of
circuits if there is one. Read from them: the position, the kind, the rating such as `B16`, the manufacturer. What you
cannot read for certain is `TBD`. The source is `photo`.

An RCD has a test button, often marked `T`, and a value such as `30 mA`. An RCBO has both the test button and a
rating such as `B16`. If you are not sure which one it is, write `TBD`.

## 3. Devices, by position

Record every device in `protective_devices`, from left to right and from top to bottom. Quote the position. `kind` is `mcb`
(breaker), `rcd`, `rcbo`, `switch` (main switch) or `spd` (surge protection).

`upstream` is the device that feeds this one. Leave it out unless a document or an electrician says so. The order in a row
suggests it, but does not prove it: if the person wants to record it anyway, say so in `missing`.

## 4. Circuits

Ask for each breaker what it switches and which rooms that is. Labels are often old or wrong, so they are `assumed` with
the source `photo` or `told`. The cable is almost always `TBD`, unless a document names it.

Write everything to `inventory/electrical.yaml`:

```yaml
boards:
  - id: board-main
    name: Main board
    location: loc-hall
    status: active
    verification: assumed
    source: owner
    checked_on: 2027-01-01

protective_devices:
  - id: pd-rcd-sockets
    name: Sockets RCD
    board: board-main
    position: "1"
    kind: rcd
    rating: 40 A, 30 mA
    status: active
    verification: assumed
    source: photo
    checked_on: 2027-01-01
  - id: pd-kitchen-sockets
    name: Kitchen sockets
    board: board-main
    position: "2"
    kind: mcb
    rating: B16
    upstream: pd-rcd-sockets
    status: active
    verification: assumed
    source: photo
    checked_on: 2027-01-01
    missing: That the RCD beside it feeds this breaker

circuits:
  - id: circ-kitchen-sockets
    name: Kitchen sockets
    protective_device: pd-kitchen-sockets
    serves: [loc-kitchen]
    loads: Sockets, fridge
    cable: TBD
    status: active
    verification: assumed
    source: told
    checked_on: 2027-01-01
```

Show the result with `npx domuspec serve`: selecting a breaker highlights its rooms. The person quickly sees what is wrong.

## 5. Verifying a circuit

Only a test in the home makes a device or circuit `verified`, with the source `on-site`. The person switches one breaker off
and looks at what stopped working. Before that, tell them to:

- make sure that nobody depends on a medical device, and that nobody is in the lift or on a ladder;
- shut down computers and servers properly;
- think of the freezer, the alarm, and heating or pumps that must not stay off;
- do it in daylight, one breaker at a time, and switch it on again before the next one.

They do not have to do all of it at once. Record only what they tested. A breaker that does not stay on, or an RCD that does
not trip with its test button, is a case for an electrician.

## Filled and verified

The module is filled when there is at least one board, one device and one circuit, and no required field is `TBD`. Do not
guess a cable to get there: an honest `TBD` is worth more.
