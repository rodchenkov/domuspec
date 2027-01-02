import { type Box, isKnown, type Size, type Wall } from './records.js';

interface Place { label: string; box: Box }

/** Whether the wall and everything on it is verified. What is unknown or impossible cannot be, whatever the record says. */
export function isComplete(wall: Wall): boolean {
  return wall.verified && !wall.record.data.missing && wall.length !== undefined && wall.height !== undefined
    && wall.openings !== undefined
    && wall.openings.every(o => o.verified && !o.own?.missing && isKnown(o) && o.fillings.every(f => isKnown(f) && f.kind !== 'TBD'))
    && sizeProblems(wall).length === 0;
}

/** What cannot be true. An unknown size is not compared. */
export function sizeProblems(wall: Wall): string[] {
  const openings = (wall.openings ?? []).map((opening, index) => ({ opening, label: `Opening ${index + 1}`, box: opening as Box }));
  return [
    ...openings.flatMap(({ label, box }) => [
      ...swapped(label, box),
      ...(isAbove(box.to, wall.length) ? [`${named(label, box)} goes beyond the wall, which is ${wall.length} long.`] : []),
      ...(isAbove(box.top, wall.height) ? [`${label} ends at ${box.top}, above the wall, which is ${wall.height} high.`] : []),
    ]),
    ...overlaps(openings),
    ...openings.flatMap(({ opening, label }) => {
      const fillings = opening.fillings.map((filling, index) => ({
        label: `${filling.kind === 'TBD' ? 'Filling' : filling.kind === 'door' ? 'Door' : 'Window'} ${index + 1} of ${label.toLowerCase()}`,
        box: filling as Box,
      }));
      return [...fillings.flatMap(f => [...swapped(f.label, f.box), ...outside(f, opening)]), ...overlaps(fillings)];
    }),
  ];
}

const isAbove = (a: Size, b: Size) => a !== undefined && b !== undefined && a > b;
const isNotBelow = (a: Size, b: Size) => a !== undefined && b !== undefined && a >= b;
const named = (label: string, { from, to }: Box) => `${label} (${from ?? '?'}-${to ?? '?'})`;

function swapped(label: string, { from, to, bottom, top }: Box): string[] {
  return [
    ...(isNotBelow(from, to) ? [`${label}: 'from' (${from}) must be less than 'to' (${to}).`] : []),
    ...(isNotBelow(bottom, top) ? [`${label}: 'bottom' (${bottom}) must be less than 'top' (${top}).`] : []),
  ];
}

function outside({ label, box }: Place, opening: Box): string[] {
  const isOutside = isAbove(opening.from, box.from) || isAbove(box.to, opening.to) || isAbove(opening.bottom, box.bottom) || isAbove(box.top, opening.top);
  return isOutside ? [`${named(label, box)} is not inside the opening.`] : [];
}

/** Boxes may touch. One with an unknown or swapped edge is not compared. */
function overlaps(places: Place[]): string[] {
  const boxes = places.flatMap(({ label, box }) => isKnown(box) && swapped(label, box).length === 0 ? [{ label, box }] : []);
  return boxes.flatMap((a, index) => boxes.slice(index + 1)
    .filter(b => a.box.from < b.box.to && b.box.from < a.box.to && a.box.bottom < b.box.top && b.box.bottom < a.box.top)
    .map(b => `${named(a.label, a.box)} overlaps ${named(b.label, b.box)}.`));
}
