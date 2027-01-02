import type { Home, RecordEntry } from '../../core/types.js';
import { escapeHtml, sourceMark } from '../../site/html.js';
import { recordsOf } from './records.js';
import { electricalRegistry } from './schema.js';

const KINDS: Record<string, string> = { mcb: 'Breaker', rcd: 'RCD', rcbo: 'RCBO', switch: 'Main switch', spd: 'Surge protection', TBD: 'Kind unknown' };

export function electricalPage(home: Home): string {
  const shown = (record: RecordEntry) => record.data.status !== 'retired';
  const devices = recordsOf(home, 'protective_devices').filter(shown)
    .sort((a, b) => String(a.data.position).localeCompare(String(b.data.position), 'en', { numeric: true }));
  const circuits = recordsOf(home, 'circuits').filter(shown);
  const boards = recordsOf(home, 'boards').filter(shown);

  const onBoards = boards.map(board => `<section class="board"><h2>${escapeHtml(board.data.name)}</h2>
${markOf(board)}
${deviceList(home, devices.filter(d => d.data.board === board.id), circuits)}</section>`);
  const known = new Set(boards.map(b => b.id));
  const elsewhere = devices.filter(d => !known.has(String(d.data.board)));
  const loose = circuits.filter(c => !devices.some(d => d.id === c.data.protective_device));
  return `<p class="caution"><strong>Do not rely on this page for electrical work.</strong> Most of it was written down, not measured.</p>
${onBoards.join('\n')}
${elsewhere.length > 0 ? `<section class="board"><h2>Board unknown</h2>${deviceList(home, elsewhere, circuits)}</section>` : ''}
${loose.length > 0 ? `<section class="board"><h2>Circuits without a known breaker</h2><ul class="circuits">${loose.map(c => circuitItem(home, c)).join('')}</ul></section>` : ''}`;
}

function deviceList(home: Home, devices: RecordEntry[], circuits: RecordEntry[]): string {
  const items = devices.map(device => {
    const { position, kind, rating, rcd_type: rcdType } = device.data;
    const own = circuits.filter(c => c.data.protective_device === device.id);
    const facts = [KINDS[String(kind ?? 'TBD')] ?? kind, known('rating', rating), rcdType && known('type', rcdType, 'type ')].filter(Boolean).map(escapeHtml).join(' · ');
    return `<li class="device"><span class="position">${escapeHtml(isUnknown(position) ? '?' : position)}</span><div>
${nameOf(device)}<p class="facts">${facts}</p>${markOf(device)}
${own.length > 0 ? `<ul class="circuits">${own.map(c => circuitItem(home, c)).join('')}</ul>` : ''}</div></li>`;
  });
  return `<ul class="devices">${items.join('\n')}</ul>`;
}

function circuitItem(home: Home, circuit: RecordEntry): string {
  const { serves, loads, cable } = circuit.data;
  const names = [serves ?? 'TBD'].flat().map(id => id === 'TBD' ? 'not recorded' : home.records.find(r => r.list === 'locations' && r.id === id)?.data.name ?? id);
  return `<li>${nameOf(circuit)}<p class="facts">${escapeHtml(known('loads', loads))} · ${escapeHtml(known('cable', cable, 'cable '))}</p>
<p class="facts">Rooms: ${names.map(escapeHtml).join(', ')}</p>${markOf(circuit)}</li>`;
}

/** Only active items can be selected, because only they have a link to the plan. */
function nameOf({ id, data }: RecordEntry): string {
  const name = escapeHtml(data.name ?? id);
  if (data.status === 'active') return `<button type="button" data-item="${escapeHtml(id)}" data-name="${name}" aria-pressed="false">${name}</button>`;
  return `<span class="inactive">${name} (${escapeHtml(data.status)})</span>`;
}

const isUnknown = (value: unknown) => value === undefined || value === null || value === 'TBD';

function known(field: string, value: unknown, prefix = ''): string {
  return isUnknown(value) ? `${field} not recorded` : `${prefix}${value}`;
}

function markOf(record: RecordEntry): string {
  return sourceMark(record.data, electricalRegistry.lists.find(l => l.name === record.list)?.acceptedSources ?? []);
}
