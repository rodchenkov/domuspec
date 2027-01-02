import { fileURLToPath } from 'node:url';
import { countVerified } from '../../core/progress.js';
import { findCycle, recordError } from '../../core/rules.js';
import type { Finding, Home, Module, PlanLink, Progress, RecordEntry } from '../../core/types.js';
import { breakersOf, electricalPage } from './page.js';
import { recordsOf } from './records.js';
import { electricalRegistry } from './schema.js';

const isActive = (record: RecordEntry) => record.data.status === 'active';

/** The active circuits of the device and of everything that it feeds. */
export function circuitsBehind(home: Home, deviceId: string): RecordEntry[] {
  const behind = new Set([deviceId]);
  // A set that grows while it is walked; an ID is visited once, so a cycle ends.
  for (const id of behind) {
    for (const device of recordsOf(home, 'protective_devices')) if (device.data.upstream === id) behind.add(device.id);
  }
  return recordsOf(home, 'circuits').filter(c => isActive(c) && behind.has(String(c.data.protective_device)));
}

function servedBy(circuit: RecordEntry): string[] {
  const { serves } = circuit.data;
  return Array.isArray(serves) ? serves.filter((id): id is string => typeof id === 'string' && id !== 'TBD') : [];
}

function hasUnknownRooms(circuit: RecordEntry): boolean {
  const { serves } = circuit.data;
  return !Array.isArray(serves) || serves.includes('TBD');
}

function planLinks(home: Home): PlanLink[] {
  const locationsOf = (circuits: RecordEntry[]) => [...new Set(circuits.flatMap(servedBy))];
  const link = (itemId: string, locations: string[], note: string | undefined): PlanLink => ({ itemId, locations, ...(note && { note }) });
  return [
    ...recordsOf(home, 'protective_devices').filter(isActive).map(device => {
      const circuits = circuitsBehind(home, device.id);
      const locations = locationsOf(circuits);
      const open = circuits.filter(hasUnknownRooms).length;
      const note = circuits.length === 0 ? 'No circuits are recorded behind this device.'
        : locations.length === 0 ? 'It is not recorded which rooms the circuits behind this device serve.'
          : open > 0 ? `The rooms of ${open} of the ${circuits.length} circuits behind this device are not fully recorded.` : undefined;
      const own = circuits.filter(c => c.data.protective_device === device.id);
      return { ...link(device.id, locations, note), parts: own.map(c => c.id) };
    }),
    ...recordsOf(home, 'circuits').filter(isActive).map(circuit => {
      const locations = locationsOf([circuit]);
      const note = locations.length === 0 ? 'It is not recorded which rooms this circuit serves.'
        : hasUnknownRooms(circuit) ? 'Not all rooms of this circuit are recorded.' : undefined;
      return link(circuit.id, locations, note);
    }),
  ];
}

function check(home: Home): Finding[] {
  const findings = findCycle(home, 'protective_devices', 'upstream');
  const positions = new Map<string, string>();
  for (const device of recordsOf(home, 'protective_devices').filter(isActive)) {
    const { board, position } = device.data;
    if (typeof position !== 'string' || position === 'TBD' || board === 'TBD') continue;
    const key = `${board} ${position}`;
    const other = positions.get(key);
    if (other) findings.push(recordError('electrical-position', device, `Position ${position} of '${board}' is already taken by '${other}'.`));
    else positions.set(key, device.id);
  }
  const retired = new Set(recordsOf(home, 'protective_devices').filter(d => d.data.status === 'retired').map(d => d.id));
  for (const circuit of recordsOf(home, 'circuits').filter(isActive)) {
    const device = String(circuit.data.protective_device);
    if (retired.has(device)) findings.push(recordError('electrical-retired', circuit, `The circuit is active, but its protective device '${device}' is retired.`));
  }
  return findings;
}

function progress(home: Home): Progress {
  const records = electricalRegistry.lists.flatMap(({ name }) => home.records.filter(r => r.list === name && isActive(r)));
  const counts = countVerified(records);
  if (home.unreadable.includes(electricalRegistry.file)) {
    return { state: 'in-progress', ...counts, missing: [`${electricalRegistry.file} cannot be read`] };
  }
  if (counts.total === 0) return { state: 'not-started', ...counts, missing: [] };

  const missing = electricalRegistry.lists.flatMap(({ name, requiredFields }) => {
    const title = name.replaceAll('_', ' ');
    const own = records.filter(r => r.list === name);
    if (own.length === 0) return [`No ${title} yet`];
    return requiredFields.flatMap(field => {
      const unknown = own.filter(r => [r.data[field] ?? 'TBD'].flat().includes('TBD')).length;
      return unknown > 0 ? [`${title}: ${field.replaceAll('_', ' ')} unknown for ${unknown}`] : [];
    });
  });
  const state = missing.length > 0 ? 'in-progress' : counts.verified === counts.total ? 'verified' : 'filled';
  return { state, ...counts, missing };
}

export const electricalModule: Module = {
  id: 'electrical',
  title: 'Electrical',
  icon: 'lightning-bolt',
  registries: [electricalRegistry],
  check,
  progress,
  page: electricalPage,
  planLinks,
  roomSummary: { title: 'Breakers', of: (home, _room, places) => breakersOf(home, places) },
  guide: fileURLToPath(new URL('./guide.md', import.meta.url)),
};
