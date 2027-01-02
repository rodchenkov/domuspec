import { ancestors } from '../../core/locations.js';
import { acceptedFor } from '../../core/progress.js';
import { isVerified } from '../../core/rules.js';
import type { Home, RecordEntry } from '../../core/types.js';
import { escapeHtml, sourceMark } from '../../site/html.js';
import { legend, verifiedMark } from '../../site/icons.js';
import { lacks, recordsOf } from './records.js';
import { electricalRegistry } from './schema.js';

const KINDS: Record<string, string> = { mcb: 'Breaker', rcd: 'RCD', rcbo: 'RCBO', switch: 'Main switch', spd: 'Surge protection', TBD: 'Kind unknown' };

const shown = (record: RecordEntry) => record.data.status !== 'retired';
const shownDevices = (home: Home) => recordsOf(home, 'protective_devices').filter(shown)
  .sort((a, b) => String(a.data.position).localeCompare(String(b.data.position), 'en', { numeric: true }));

export function electricalPage(home: Home): string {
  const devices = shownDevices(home);
  const circuits = recordsOf(home, 'circuits').filter(shown);
  const boards = recordsOf(home, 'boards').filter(shown);

  const onBoards = boards.map(board => `<section class="board card"><h2>${escapeHtml(board.data.name)}</h2>
${markOf(board)}
${deviceList(home, devices.filter(d => d.data.board === board.id), circuits)}</section>`);
  const known = new Set(boards.map(b => b.id));
  const elsewhere = devices.filter(d => !known.has(String(d.data.board)));
  const loose = circuits.filter(c => !devices.some(d => d.id === c.data.protective_device));
  return `<p class="caution"><strong>Do not rely on this page for electrical work.</strong> Most of it was written down, not measured.</p>
${onBoards.join('\n')}
${elsewhere.length > 0 ? `<section class="board card"><h2>Board unknown</h2>${deviceList(home, elsewhere, circuits)}</section>` : ''}
${loose.length > 0 ? `<section class="board card"><h2>Circuits without a known breaker</h2><ul class="circuits details">${loose.map(c => circuitItem(home, c)).join('')}</ul></section>` : ''}
${devices.length > 0 ? legend() : ''}`;
}

/**
 * The breakers whose own circuits serve one of the places. What is above them would stand in every room.
 * A circuit recorded for the floor or the home around the room may serve it too, so it is listed with that place.
 */
export function breakersOf(home: Home, room: string, places: string[]): string {
  const circuits = recordsOf(home, 'circuits').filter(shown);
  const around = ancestors(home, room).filter(id => !places.includes(id));
  const serving = (ids: string[]) => circuits.filter(c => c.data.status === 'active' && [c.data.serves].flat().some(id => ids.includes(String(id))));
  const own = serving(places);
  const here = [...own, ...serving(around).filter(c => !own.includes(c))];
  /** The nearest place around the room that the circuits are recorded for, unless one of them is for the room itself. */
  const wider = (some: RecordEntry[]) => some.some(c => own.includes(c)) ? undefined : around.find(id => some.some(c => [c.data.serves].flat().includes(id)));
  const row = (id: string, name: unknown, position: unknown, value: string, isSure: boolean, place?: string) =>
    `<li><a class="row" href="electrical.html#${escapeHtml(id)}"><span class="position">${escapeHtml(isUnknown(position) ? '?' : position)}</span>
<span class="row-name">${escapeHtml(name)}${place ? ` <small>recorded for '${escapeHtml(locationName(home, place))}'</small>` : ''}</span><span class="value">${escapeHtml(value)}</span>${verifiedMark(isSure)}</a></li>`;

  const devices = shownDevices(home).filter(d => d.data.status === 'active');
  const known = new Set(devices.map(d => d.id));
  const rows = [
    ...devices.filter(d => here.some(c => c.data.protective_device === d.id)).map(d => row(d.id, d.data.name ?? d.id, d.data.position,
      isUnknown(d.data.rating) ? 'not recorded' : String(d.data.rating), isDeviceVerified(d, circuits.filter(c => c.data.protective_device === d.id)), wider(here.filter(c => c.data.protective_device === d.id)))),
    ...here.filter(c => !known.has(String(c.data.protective_device))).map(c => row(c.id, c.data.name ?? c.id, undefined, 'breaker not recorded', false, wider([c]))),
  ];
  return rows.length > 0 ? `<ul class="rows">${rows.join('\n')}</ul>` : '';
}

/** Devices of a board behind the same RCD. The RCD is one of them. */
export interface Group { rcd?: RecordEntry; devices: RecordEntry[] }

/** Keeps the order of the devices. Those without an RCD above them come first; that says nothing about their protection. */
export function groupsOf(devices: RecordEntry[]): Group[] {
  const byId = new Map(devices.map(d => [d.id, d]));
  const rcdOf = (device: RecordEntry): RecordEntry | undefined => {
    const seen = new Set<RecordEntry>();
    let current: RecordEntry | undefined = device;
    while (current && current.data.kind !== 'rcd' && !seen.has(current)) {
      seen.add(current);
      current = byId.get(String(current.data.upstream));
    }
    return current?.data.kind === 'rcd' ? current : undefined;
  };
  const groups = new Map<RecordEntry | undefined, RecordEntry[]>([[undefined, []]]);
  for (const device of devices) {
    const rcd = rcdOf(device);
    groups.set(rcd, [...groups.get(rcd) ?? [], device]);
  }
  return [...groups].filter(([, own]) => own.length > 0).map(([rcd, own]) => ({ ...(rcd && { rcd }), devices: own }));
}

/** A tick on a row speaks for everything that opens with it. What is unknown cannot be verified, whatever the record says. */
export function isDeviceVerified(device: RecordEntry, circuits: RecordEntry[]): boolean {
  return [device, ...circuits].every(record => {
    const required = electricalRegistry.lists.find(l => l.name === record.list)?.requiredFields ?? [];
    return isVerified(record.data, sourcesOf(record)) && !record.data.missing && !required.some(field => lacks(record, field));
  });
}

function deviceList(home: Home, devices: RecordEntry[], circuits: RecordEntry[]): string {
  return groupsOf(devices).map(({ rcd, devices: own }) => `${rcd ? `<h3 class="group">${escapeHtml(rcd.data.name ?? rcd.id)}</h3>` : ''}
<ul class="rows">${own.map(d => deviceRow(home, d, circuits.filter(c => c.data.protective_device === d.id))).join('\n')}</ul>`).join('\n');
}

function deviceRow(home: Home, device: RecordEntry, circuits: RecordEntry[]): string {
  const { id, data: { name, position, kind, rating, rcd_type: rcdType, status } } = device;
  const title = escapeHtml(name ?? id);
  const cells = `<span class="position">${escapeHtml(isUnknown(position) ? '?' : position)}</span><span class="row-name">${title}${status === 'active' ? '' : ` (${escapeHtml(status)})`}</span>
<span class="value">${escapeHtml(isUnknown(rating) ? 'not recorded' : rating)}</span>${verifiedMark(isDeviceVerified(device, circuits))}`;
  const facts = [KINDS[String(kind ?? 'TBD')] ?? kind, known('rating', rating), rcdType && known('type', rcdType, 'type ')].filter(Boolean).map(escapeHtml).join(' · ');
  const details = `<p class="facts">${facts}</p>${markOf(device)}
${circuits.length > 0 ? `<ul class="circuits">${circuits.map(c => circuitItem(home, c)).join('')}</ul>` : ''}`;
  // Only active devices can be chosen, because only they have a link to the plan.
  return status === 'active'
    ? `<li><button type="button" class="row" data-item="${escapeHtml(id)}" data-name="${title}" aria-pressed="false">${cells}</button>
<div class="details" data-details-of="${escapeHtml(id)}">${details}</div></li>`
    : `<li><div class="row inactive">${cells}</div><div class="details">${details}</div></li>`;
}

function circuitItem(home: Home, circuit: RecordEntry): string {
  const { serves, loads, cable } = circuit.data;
  const names = [serves ?? 'TBD'].flat().map(id => id === 'TBD' ? 'not recorded' : locationName(home, id));
  return `<li>${nameOf(circuit)}<p class="facts">${escapeHtml(known('loads', loads))} · ${escapeHtml(known('cable', cable, 'cable '))}</p>
<p class="facts">Rooms: ${names.map(escapeHtml).join(', ')}</p>${markOf(circuit)}</li>`;
}

const locationName = (home: Home, id: unknown) => home.records.find(r => r.list === 'locations' && r.id === id)?.data.name ?? id;

/** Only active circuits can be chosen, because only they have a link to the plan. */
function nameOf({ id, data }: RecordEntry): string {
  const name = escapeHtml(data.name ?? id);
  if (data.status === 'active') return `<button type="button" data-item="${escapeHtml(id)}" data-name="${name}" aria-pressed="false">${name}</button>`;
  return `<span class="inactive">${name} (${escapeHtml(data.status)})</span>`;
}

const isUnknown = (value: unknown) => value === undefined || value === null || value === 'TBD';

function known(field: string, value: unknown, prefix = ''): string {
  return isUnknown(value) ? `${field} not recorded` : `${prefix}${value}`;
}

const sourcesOf = (record: RecordEntry) => acceptedFor(record, electricalRegistry);
const markOf = (record: RecordEntry) => sourceMark(record.data, sourcesOf(record));
