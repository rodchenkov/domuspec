import { fileURLToPath } from 'node:url';
import { activeRooms, ancestors } from '../../core/locations.js';
import { recordError, sourceProblems } from '../../core/rules.js';
import type { Finding, Home, Module, PlanLink, Progress } from '../../core/types.js';
import { wallsOfRoom, wallsPage } from './page.js';
import { isComplete, isKnown, type Wall, wallsOf } from './records.js';
import { ACCEPTED_SOURCES, wallsRegistry } from './schema.js';
import { sizeProblems } from './sizes.js';

const isActive = (wall: Wall) => wall.record.data.status === 'active';

function check(home: Home): Finding[] {
  return wallsOf(home).flatMap(wall => [
    ...openingSourceProblems(wall).map(message => recordError('verification', wall.record, message)),
    ...sizeProblems(wall).map(message => recordError('walls-size', wall.record, message)),
  ]);
}

/** An opening that says nothing about itself is as sure as its wall, and the core checks that one. */
function openingSourceProblems({ openings = [] }: Wall): string[] {
  return openings.flatMap(({ own }, index) => {
    if (!own) return [];
    const problems = own.verification === undefined ? ["'verification' is missing."] : sourceProblems(own, ACCEPTED_SOURCES);
    return problems.map(problem => `Opening ${index + 1}: ${problem}`);
  });
}

function progress(home: Home): Progress {
  const walls = wallsOf(home).filter(isActive);
  const total = walls.length;
  const verified = walls.filter(isComplete).length;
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
    : { itemId: id, locations: [room], room });
}

export const wallsModule: Module = {
  id: 'walls',
  title: 'Walls',
  icon: 'wall',
  registries: [wallsRegistry],
  check,
  progress,
  page: wallsPage,
  planLinks,
  roomSummary: { title: 'Walls', of: wallsOfRoom },
  guide: fileURLToPath(new URL('./guide.md', import.meta.url)),
};
