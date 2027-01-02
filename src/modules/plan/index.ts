import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { activeRooms, ancestors, isRoot, locationsRegistry } from '../../core/locations.js';
import { countVerified } from '../../core/progress.js';
import { isVerified, sourceProblems } from '../../core/rules.js';
import type { Finding, FloorEntry, Home, Module, Progress, RecordEntry, Source } from '../../core/types.js';
import { type PlanFile, readPlan } from './drawio.js';

export const ROOMS_LAYER = 'layer-rooms';
const SHORTEST_SIDE = 300;
const LONGEST_SIDE = 50_000;
const ACCEPTED_SOURCES: Source[] = ['owner', 'on-site'];

export interface Floor {
  entry: FloorEntry;
  plan?: PlanFile;
  /** Why there is no plan. */
  problem?: string;
}

export function floorEntries(home: Home): FloorEntry[] {
  const settings = home.config.modules.plan;
  return settings && settings !== 'absent' ? (settings.floors as FloorEntry[] | null | undefined) ?? [] : [];
}

export function loadFloors(home: Home): Floor[] {
  return floorEntries(home).map(entry => {
    const path = join(home.root, entry.file);
    if (!existsSync(path)) return { entry, problem: 'The plan does not exist yet.' };
    try {
      return { entry, plan: readPlan(readFileSync(path, 'utf8')) };
    } catch (error) {
      return { entry, problem: (error as Error).message };
    }
  });
}

/** The active rooms whose nearest parent with a plan is this location. */
export function roomsOfFloor(home: Home, location: string): RecordEntry[] {
  return activeRooms(home).filter(room => floorOf(home, room.id) === location);
}

function floorOf(home: Home, id: string): string | undefined {
  const floors = new Set(floorEntries(home).map(f => f.location));
  return ancestors(home, id).find(parent => floors.has(parent));
}

const readable = (home: Home) => !home.unreadable.includes(locationsRegistry.file);

function check(home: Home): Finding[] {
  return loadFloors(home).flatMap(floor => [...checkEntry(home, floor), ...(floor.plan ? checkPlan(home, floor.entry, floor.plan) : [])]);
}

function checkEntry(home: Home, { entry, plan, problem }: Floor): Finding[] {
  const findings: Finding[] = [];
  const report = (rule: string, message: string) => { findings.push({ level: 'error', rule, file: 'home.yaml', message: `Plan of '${entry.location}': ${message}` }); };

  const location = home.records.find(r => r.list === 'locations' && r.id === entry.location);
  if (readable(home) && !(location && (isRoot(location) || location.data.kind === 'floor'))) {
    report('plan-floor', "'location' must be the apartment or house, or a location of kind 'floor'.");
  }
  if (!['verified', 'assumed', 'tbd'].includes(entry.verification)) report('verification', "'verification' must be one of: verified, assumed, tbd.");
  else sourceProblems({ ...entry }, ACCEPTED_SOURCES).forEach(message => report('verification', message));

  if (!plan) {
    const level = existsSync(join(home.root, entry.file)) ? 'error' : 'warning';
    findings.push({ level, rule: 'plan-file', file: entry.file, message: problem ?? '' });
  }
  return findings;
}

function checkPlan(home: Home, entry: FloorEntry, plan: PlanFile): Finding[] {
  const findings: Finding[] = [];
  const report = (level: Finding['level'], rule: string, message: string, id?: string) => {
    findings.push({ level, rule, file: entry.file, ...(id && { id }), message });
  };

  const drawn = new Set(plan.shapes.map(s => s.id));
  const different = [...new Set([...drawn, ...plan.pictureIds])].filter(id => !drawn.has(id) || !plan.pictureIds.includes(id));
  if (different.length > 0) {
    report('error', 'plan-picture', `The picture does not match the drawing (${different.join(', ')}). To fix it, open the file in draw.io and save it.`);
  }
  if (!readable(home)) return findings;

  const locations = new Map(home.records.filter(r => r.list === 'locations').map(r => [r.id, r]));
  for (const shape of plan.shapes) {
    const record = locations.get(shape.id);
    if (!record) {
      report('error', 'plan-room', `The plan has a shape for it, but ${locationsRegistry.file} has no such location.`, shape.id);
    } else if (record.data.kind === 'room') {
      if (shape.layer !== ROOMS_LAYER) report('warning', 'plan-layer', `The shape of a room belongs in the layer '${ROOMS_LAYER}'.`, shape.id);
      const sides = [shape.width, shape.height];
      if (Math.min(...sides) < SHORTEST_SIDE || Math.max(...sides) > LONGEST_SIDE) {
        report('warning', 'plan-scale', `The room is ${shape.width} x ${shape.height} mm. The scale is probably wrong: 1 unit is 1 mm.`, shape.id);
      }
    }
  }
  for (const room of roomsOfFloor(home, entry.location)) {
    if (!drawn.has(room.id)) report('warning', 'plan-room', 'The room has no shape on the plan.', room.id);
  }
  return findings;
}

function progress(home: Home): Progress {
  const floors = loadFloors(home);
  const rooms = activeRooms(home);
  const records = countVerified(rooms, locationsRegistry);
  const total = floors.length + records.total;
  const verified = floors.filter(f => isVerified({ ...f.entry }, ACCEPTED_SOURCES)).length + records.verified;
  if (!readable(home)) return { state: 'in-progress', total, verified, missing: [`${locationsRegistry.file} cannot be read`] };
  if (total === 0) return { state: 'not-started', total, verified, missing: [] };

  const missing: string[] = [];
  const list = (label: string, ids: string[]) => { if (ids.length > 0) missing.push(`${label}: ${ids.join(', ')}`); };
  if (rooms.length === 0) missing.push('No rooms yet');
  list('Rooms on a floor without a plan', rooms.filter(r => !floorOf(home, r.id)).map(r => r.id));
  list('Plans that cannot be shown', floors.filter(f => !f.plan).map(f => f.entry.file));
  list('Rooms without a shape on the plan', floors.flatMap(({ entry, plan }) =>
    plan ? roomsOfFloor(home, entry.location).filter(r => !plan.shapes.some(s => s.id === r.id)).map(r => r.id) : []));

  const state = missing.length > 0 ? 'in-progress' : verified === total ? 'verified' : 'filled';
  return { state, total, verified, missing };
}

export const planModule: Module = {
  id: 'plan',
  title: 'Floor plan',
  icon: 'home',
  registries: [],
  check,
  progress,
  planLinks: () => [],
  guide: fileURLToPath(new URL('./guide.md', import.meta.url)),
};
