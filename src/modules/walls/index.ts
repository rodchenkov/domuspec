import { fileURLToPath } from 'node:url';
import { activeRooms, ancestors } from '../../core/locations.js';
import { recordError, sourceProblems } from '../../core/rules.js';
import type { Finding, Home, Module, PlanLink, Progress } from '../../core/types.js';
import { isMapping } from '../../core/yaml.js';
import { wallsPage } from './page.js';
import { type Box, isKnown, type Size, type Wall, wallsOf } from './records.js';
import { ACCEPTED_SOURCES, wallsRegistry } from './schema.js';

const isActive = (wall: Wall) => wall.record.data.status === 'active';

function check(home: Home): Finding[] {
  return wallsOf(home).flatMap(wall => [
    ...openingSourceProblems(wall).map(message => recordError('verification', wall.record, message)),
    ...sizeProblems(wall).map(message => recordError('walls-size', wall.record, message)),
  ]);
}

/** An opening without its own `verification` is as sure as its wall, and the core checks that one. */
function openingSourceProblems({ record }: Wall): string[] {
  const openings: unknown[] = Array.isArray(record.data.openings) ? record.data.openings : [];
  return openings.flatMap((data, index) => isMapping(data) && data.verification !== undefined
    ? sourceProblems(data, ACCEPTED_SOURCES).map(problem => `Opening ${index + 1}: ${problem}`) : []);
}

interface Place { label: string; box: Box }

function sizeProblems(wall: Wall): string[] {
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

function progress(home: Home): Progress {
  const walls = wallsOf(home).filter(isActive);
  const total = walls.length;
  const verified = walls.filter(w => w.verified && w.openings?.every(o => o.verified)).length;
  if (home.unreadable.includes(wallsRegistry.file)) {
    return { state: 'in-progress', total, verified, missing: [`${wallsRegistry.file} cannot be read`] };
  }
  if (total === 0) return { state: 'not-started', total, verified, missing: [] };

  const missing: string[] = [];
  const bare = roomsWithWalls(home).filter(id => !walls.some(w => w.room === id));
  if (bare.length > 0) missing.push(`Rooms without walls: ${bare.join(', ')}`);
  const count = (what: string, isUnknown: (wall: Wall) => boolean) => {
    const unknown = walls.filter(isUnknown).length;
    if (unknown > 0) missing.push(`${what} unknown for ${unknown}`);
  };
  count('room', w => w.room === 'TBD');
  count('length', w => w.length === undefined);
  count('height', w => w.height === undefined);
  count('openings', w => w.openings === undefined);
  count('sizes of openings', w => w.openings?.some(o => ![o, ...o.fillings].every(isKnown)) ?? false);

  const state = missing.length > 0 ? 'in-progress' : verified === total ? 'verified' : 'filled';
  return { state, total, verified, missing };
}

/** A room inside another one, such as a kitchen in a living room, may have no walls of its own. */
function roomsWithWalls(home: Home): string[] {
  const rooms = new Set(activeRooms(home).map(r => r.id));
  return [...rooms].filter(id => !ancestors(home, id).slice(1).some(parent => rooms.has(parent)));
}

function planLinks(home: Home): PlanLink[] {
  return wallsOf(home).filter(isActive).map(({ id, room }) => room === 'TBD'
    ? { itemId: id, locations: [], note: 'It is not recorded in which room this wall is.' }
    : { itemId: id, locations: [room] });
}

export const wallsModule: Module = {
  id: 'walls',
  title: 'Walls',
  registries: [wallsRegistry],
  check,
  progress,
  page: wallsPage,
  planLinks,
  guide: fileURLToPath(new URL('./guide.md', import.meta.url)),
};
