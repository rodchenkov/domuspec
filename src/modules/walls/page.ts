import { activeRooms, ancestors, isRoot } from '../../core/locations.js';
import type { Home } from '../../core/types.js';
import { escapeHtml, sourceMark } from '../../site/html.js';
import { verifiedMark } from '../../site/icons.js';
import { pieces, shown, wallDrawing } from './drawing.js';
import { type Box, isKnown, type Wall, wallsOf } from './records.js';
import { ACCEPTED_SOURCES } from './schema.js';
import { isComplete } from './sizes.js';
import { sizeProblems } from './sizes.js';

export function wallsPage(home: Home): string {
  const names = namesOf(home);
  const walls = wallsOf(home);
  // A place in a room can be on the plan too, so it can be selected.
  const places = home.records.filter(r => r.list === 'locations' && r.data.status === 'active' && !isRoot(r) && r.data.kind !== 'floor');
  const rooms = new Set([...places.map(r => r.id), ...walls.map(w => w.room).filter(id => names.has(id))]);
  const sections = [...rooms].map(id => {
    const own = walls.filter(w => w.room === id);
    return section(id, names.get(id) ?? id, own.length > 0 ? wallList(own) : `<p>${escapeHtml(whyEmpty(home, walls, names, id))}</p>`, own.length === 0);
  });
  const elsewhere = walls.filter(w => !rooms.has(w.room));
  if (elsewhere.length > 0) sections.push(section('', 'Room unknown', wallList(elsewhere), false));
  return sections.join('\n');
}

/** The browser script shows a hidden section when its room is selected. */
function section(id: string, title: string, content: string, hidden: boolean): string {
  return `<section class="walls" data-walls-of="${escapeHtml(id)}"${hidden ? ' hidden' : ''}><h2>${escapeHtml(title)}</h2>
${content}</section>`;
}

/** Names and sizes only. The drawings are on the page of the walls. */
export function wallsOfRoom(home: Home, room: string, places: string[]): string {
  const walls = wallsOf(home);
  const own = walls.filter(w => places.includes(w.room));
  if (own.length === 0) {
    const around = roomAround(home, walls, room);
    return around ? `<p class="summary-note">${escapeHtml(whyEmpty(home, walls, namesOf(home), room))}</p>` : '';
  }
  const rows = own.map(wall => `<li class="row is-wall"><span class="row-name">${escapeHtml(wall.name)}</span>
<span class="value">${shown(wall.length, wall.verified)} x ${shown(wall.height, wall.verified)}</span>${verifiedMark(isComplete(wall))}</li>`);
  return `<ul class="rows">${rows.join('\n')}</ul><p class="summary-note"><a href="walls.html#${escapeHtml(room)}">Show the walls</a></p>`;
}

const namesOf = (home: Home) => new Map(home.records.filter(r => r.list === 'locations').map(r => [r.id, String(r.data.name ?? r.id)]));

/** The room around this one, when the walls are recorded there. */
const roomAround = (home: Home, walls: Wall[], room: string) =>
  ancestors(home, room).slice(1).find(id => walls.some(w => w.room === id) && activeRooms(home).some(r => r.id === id));

function whyEmpty(home: Home, walls: Wall[], names: Map<string, string>, room: string): string {
  const around = roomAround(home, walls, room);
  const place = activeRooms(home).some(r => r.id === room) ? 'room' : 'place';
  return around ? `This ${place} is inside '${names.get(around)}'. Its walls are recorded there.` : `No walls are recorded for this ${place}.`;
}

function wallList(walls: Wall[]): string {
  const longest = Math.max(...walls.map(w => w.length ?? 0));
  return walls.map(wall => wallArticle(wall, longest)).join('\n');
}

function wallArticle(wall: Wall, longest: number): string {
  const { length, height, verified, openings, record } = wall;
  const size = length !== undefined && height !== undefined ? `${shown(length, verified)} x ${shown(height, verified)}`
    : [length === undefined ? 'length not recorded' : `length ${shown(length, verified)}`,
      height === undefined ? 'height not recorded' : `height ${shown(height, verified)}`].join(' · ');
  const drawing = wallDrawing(wall, longest);
  const notes = [freeWall(wall), sizeProblems(wall).length > 0 && 'The sizes contradict each other.', ...(openings ? missingBoxes(wall, drawing !== '') : ['Openings are not recorded.'])].filter(note => typeof note === 'string' && note !== '');
  const unsure = (openings ?? []).flatMap(({ own }, index) =>
    own ? [`<div class="opening-mark"><p class="facts">Opening ${index + 1}</p>${sourceMark(own, ACCEPTED_SOURCES)}</div>`] : []);
  return `<article class="wall card"><div class="wall-name">${nameOf(wall)}${verifiedMark(isComplete(wall))}</div>
<p class="facts">${size}</p>${sourceMark(record.data, ACCEPTED_SOURCES)}
${drawing && `<div class="wall-scroll"><div class="drawing">${drawing}</div></div>`}
${notes.map(note => `<p class="facts">${escapeHtml(note)}</p>`).join('')}${unsure.join('')}</article>`;
}

/** The trim around an opening is not recorded, so less wall is free than the number says. */
function freeWall(wall: Wall): string {
  const free = wall.openings?.length ? pieces(wall).filter(p => p.free) : [];
  return free.length > 0 ? `Free wall, without trim: ${free.map(p => shown(p.to - p.from, p.verified)).join(', ')}` : '';
}

function missingBoxes({ openings = [] }: Wall, hasDrawing: boolean): string[] {
  const text = (kind: string, { from, to, bottom, top }: Box) =>
    `Not on the drawing: ${kind} from ${from ?? '?'} to ${to ?? '?'}, bottom ${bottom ?? '?'}, top ${top ?? '?'}.`;
  return openings.flatMap(opening => {
    const isDrawn = hasDrawing && isKnown(opening);
    const fillings = opening.fillings.filter(filling => !isDrawn || !isKnown(filling));
    return [...(isDrawn ? [] : [text('opening', opening)]), ...fillings.map(f => text(f.kind === 'TBD' ? 'door or window' : f.kind, f))];
  });
}

/** Only active walls can be selected, because only they have a link to the plan. */
function nameOf({ id, name, record }: Wall): string {
  const { status } = record.data;
  if (status === 'active') return `<button type="button" data-item="${escapeHtml(id)}" data-name="${escapeHtml(name)}" aria-pressed="false">${escapeHtml(name)}</button>`;
  return `<span class="inactive">${escapeHtml(name)} (${escapeHtml(status)})</span>`;
}
