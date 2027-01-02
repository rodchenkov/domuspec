import { escapeHtml } from '../../site/html.js';
import { isKnown, type KnownBox, type Opening, type Size, type Wall } from './records.js';
import { sizeProblems } from './sizes.js';

/** A part of a wall between two edges, from left to right. */
export interface Piece { from: number; to: number; free: boolean; verified: boolean }

interface Mark { at: number; verified: boolean }

/** A number as it is shown. What nobody measured has a `~`. */
export const shown = (value: Size, verified: boolean) => value === undefined ? '?' : `${verified ? '' : '~'}${value}`;

/** Between all known edges, from 0 to the length. Empty when one of them is unknown, or when the sizes contradict each other. */
export function pieces(wall: Wall): Piece[] {
  if (wall.length === undefined || !wall.openings?.every(isKnown) || sizeProblems(wall).length > 0) return [];
  const openings = wall.openings;
  const marks = positions(wall, wall.length);
  return marks.slice(1).flatMap((end, index) => {
    const start = marks[index];
    if (!start) return [];
    const free = !openings.some(o => isKnown(o) && o.from < end.at && o.to > start.at);
    return [{ from: start.at, to: end.at, free, verified: start.verified && end.verified }];
  });
}

/** Every opening and filling that can be drawn, and whether its sizes were measured. */
function knownBoxes(openings: Opening[] = []): { box: KnownBox; verified: boolean }[] {
  return openings.filter(isKnown).flatMap(opening => [opening, ...opening.fillings.filter(isKnown)].map(box => ({ box, verified: opening.verified })));
}

function positions(wall: Wall, length: number): Mark[] {
  const edges = knownBoxes(wall.openings).flatMap(({ box, verified }) => [box.from, box.to].map(at => ({ at, verified })));
  return merge([{ at: 0, verified: true }, { at: length, verified: wall.verified }], edges.filter(e => e.at < length));
}

function heights(wall: Wall, height: number): Mark[] {
  const edges = knownBoxes(wall.openings).flatMap(({ box, verified }) => [box.bottom, box.top].map(at => ({ at, verified })));
  return merge([{ at: height, verified: wall.verified }], edges.filter(e => e.at > 0 && e.at < height));
}

/** In order, each place once. A place is sure when everything that ends there is; the ends of the wall speak for themselves. */
function merge(ends: Mark[], edges: Mark[]): Mark[] {
  const marks = new Map(ends.map(end => [end.at, end.verified]));
  const fixed = new Set(marks.keys());
  for (const { at, verified } of edges) if (!fixed.has(at)) marks.set(at, (marks.get(at) ?? true) && verified);
  return [...marks].map(([at, verified]) => ({ at, verified })).sort((a, b) => a.at - b.at);
}

interface Label { x: number; text: string; verified: boolean }

/** SVG, or '' without length or height. `longest` is the longest wall of the room, for the common scale. */
export function wallDrawing(wall: Wall, longest: number): string {
  const { length, height } = wall;
  if (length === undefined || height === undefined) return '';
  // The units are millimetres. The letters depend on the longest wall, so they are equally large in every drawing of a room.
  const font = Math.max(longest, length) * 0.027;
  const line = font * 1.3;
  const top = line;
  const floor = top + height;
  const y = (value: number) => floor - value;
  const classes = (name: string, verified: boolean) => `class="${name}${verified ? '' : ' is-unverified'}"`;

  const rect = (name: string, box: KnownBox, verified: boolean) =>
    `<rect ${classes(name, verified)} x="${box.from}" y="${y(box.top)}" width="${Math.max(box.to - box.from, 0)}" height="${Math.max(box.top - box.bottom, 0)}"/>`;
  const openings = (wall.openings ?? []).filter(isKnown).map(opening => rect('opening', opening, opening.verified)
    + opening.fillings.filter(isKnown).map(filling => rect(filling.kind === 'TBD' ? 'filling' : filling.kind, filling, opening.verified)
      + word(filling.kind === 'TBD' ? '?' : filling.kind, filling, opening.verified)).join(''));

  function word(text: string, box: KnownBox, verified: boolean): string {
    const x = (box.from + box.to) / 2;
    const middle = y((box.bottom + box.top) / 2);
    const turn = widthOf(text, font) > box.to - box.from ? ` transform="rotate(-90 ${x} ${middle})"` : '';
    return `<text ${classes('word', verified)} x="${x}" y="${middle}" dy=".35em" text-anchor="middle"${turn}>${text}</text>`;
  }

  const face = { from: 0, to: length, bottom: 0, top: height };
  const isComplete = wall.openings?.every(o => isKnown(o) && o.fillings.every(isKnown));
  const marks = positions(wall, length);
  const below = rows(marks.map(({ at, verified }) => ({ x: at, text: shown(at, verified), verified })), floor + line, font);
  const chain = floor + line * (below.count + 0.5);
  const parts = pieces(wall);
  const sizes = rows(parts.map(({ from, to, verified }) => ({ x: (from + to) / 2, text: shown(to - from, verified), verified })), chain + line, font);
  const ticks = parts.length === 0 ? '' : `<path class="chain" d="M0 ${chain}H${length}${marks.map(({ at }) => `M${at} ${chain - font / 3}v${font / 1.5}`).join('')}"/>`;

  // From the floor upwards: a height that would touch the one below it moves up.
  let last = Infinity;
  const side = heights(wall, height).map(({ at, verified }) => {
    last = Math.min(y(at), last - line);
    return `<text ${classes('size', verified)} x="${length + font / 2}" y="${last}" dy=".35em">${shown(at, verified)}</text>`;
  });
  const start = Math.min(0, last - line);
  const end = parts.length === 0 ? floor + line * below.count : chain + line * sizes.count;

  return `<svg xmlns="http://www.w3.org/2000/svg" class="wall-drawing" viewBox="0 ${start} ${length} ${end + font / 2 - start}" role="img"`
    + ` aria-label="${escapeHtml(`${wall.name}, ${shown(length, wall.verified)} x ${shown(height, wall.verified)}`)}"`
    + ` font-size="${font}" style="width:${Number((length / Math.max(longest, length) * 100).toFixed(2))}%">`
    + rect(`wall-face${isComplete ? '' : ' is-incomplete'}`, face, wall.verified)
    + (wall.openings ? '' : word('openings not recorded', face, false))
    + openings.join('') + below.svg + ticks + sizes.svg + side.join('') + '</svg>';
}

/** Generous, so that it also holds for a wide font. */
const widthOf = (text: string, font: number) => text.length * font * 0.65;

/** Labels from left to right. One that would touch another moves to the next row with a free place. */
function rows(labels: Label[], first: number, font: number): { svg: string; count: number } {
  const ends: number[] = [];
  const svg = labels.map(({ x, text, verified }) => {
    const half = widthOf(text, font) / 2;
    const free = ends.findIndex(end => end <= x - half);
    const row = free === -1 ? ends.length : free;
    ends[row] = x + half + font * 0.3;
    return `<text class="size${verified ? '' : ' is-unverified'}" x="${x}" y="${first + row * font * 1.3}" text-anchor="middle">${text}</text>`;
  });
  return { svg: svg.join(''), count: ends.length };
}
