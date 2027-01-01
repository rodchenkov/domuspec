// Writes the first version of a plan in the form that draw.io saves, see docs/plan-format.md.
// Afterwards the file belongs to the person who edits it in draw.io.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { ancestors } from '../../core/locations.js';
import { HomeError, type Home } from '../../core/types.js';
import { isMapping, readYaml } from '../../core/yaml.js';
import { escapeXml } from '../../core/xml.js';
import { floorEntries, ROOMS_LAYER } from './index.js';

/** Millimetres, to the right and down. */
export type Corner = [number, number];

interface Room { id: string; name: string; corners: Corner[] }

const LINE = 40;
const FONT = 250;
const MARGIN = 500;
const LABEL = { width: 2400, height: 400 };
const LOOK = `fillColor=#f5f5f5;strokeColor=#555555;strokeWidth=${LINE};html=0;`;

export function createPlanSvg(rooms: Room[]): string {
  const shapes = rooms.map(room => ({ ...room, box: boxOf(room.corners), label: labelPoint(room.corners) }));
  const all = shapes.length > 0 ? boxOf(rooms.flatMap(r => r.corners)) : { x: 0, y: 0, width: 10_000, height: 8_000 };

  const roomCells = shapes.map(({ id, corners, box }) => {
    const points = corners.map(([x, y]) => [(x - box.x) / box.width, (y - box.y) / box.height]);
    const shape = isRectangle(corners, box) ? 'rounded=0;' : `shape=mxgraph.basic.polygon;polyCoords=${JSON.stringify(points)};polyline=0;`;
    return cell(id, ROOMS_LAYER, shape + LOOK, '', box);
  });
  const nameCells = shapes.map(({ id, name, label: [x, y] }) => cell(`name-${id.slice(4)}`, 'layer-names',
    `text;html=0;align=center;verticalAlign=middle;fontSize=${FONT};`, name,
    { x: x - LABEL.width / 2, y: y - LABEL.height / 2, ...LABEL }));
  const layer = (id: string, name: string) => `<mxCell id="${id}" parent="0" value="${name}"/>`;
  const drawing = '<mxfile compressed="false"><diagram id="plan" name="Plan">'
    + '<mxGraphModel grid="1" gridSize="100" guides="1" tooltips="1" connect="0" arrows="0" fold="1" page="0" pageScale="1" background="#ffffff" math="0" shadow="0">'
    + `<root><mxCell id="0"/>${layer(ROOMS_LAYER, 'Rooms')}${roomCells.join('')}${layer('layer-names', 'Names')}${nameCells.join('')}</root>`
    + '</mxGraphModel></diagram></mxfile>';

  const group = (id: string, content: string) => `<g data-cell-id="${id}">${content}</g>`;
  const roomPicture = shapes.map(({ id, corners }) => group(id,
    `<path d="M ${corners.map(([x, y]) => `${x} ${y}`).join(' L ')} Z" fill="#f5f5f5" stroke="#555555" stroke-width="${LINE}"/>`));
  const namePicture = shapes.map(({ id, name, label: [x, y] }) => group(`name-${id.slice(4)}`,
    `<text x="${x}" y="${y + FONT / 3}" font-family="Helvetica" font-size="${FONT}" text-anchor="middle">${escapeXml(name)}</text>`));

  const [width, height] = [all.width + 2 * MARGIN, all.height + 2 * MARGIN];
  return `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${width}px" height="${height}px" `
    + `viewBox="${all.x - MARGIN} ${all.y - MARGIN} ${width} ${height}" content="${escapeXml(drawing)}">`
    + group('0', group(ROOMS_LAYER, roomPicture.join('')) + group('layer-names', namePicture.join(''))) + '</svg>\n';
}

interface Box { x: number; y: number; width: number; height: number }

function cell(id: string, parent: string, style: string, value: string, { x, y, width, height }: Box): string {
  return `<mxCell id="${id}" parent="${parent}" style="${escapeXml(style)}" value="${escapeXml(value)}" vertex="1">`
    + `<mxGeometry x="${x}" y="${y}" width="${width}" height="${height}" as="geometry"/></mxCell>`;
}

function boxOf(corners: Corner[]): Box {
  const xs = corners.map(c => c[0]);
  const ys = corners.map(c => c[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function isRectangle(corners: Corner[], box: Box): boolean {
  const atCorner = corners.every(([x, y]) => (x === box.x || x === box.x + box.width) && (y === box.y || y === box.y + box.height));
  return corners.length === 4 && atCorner && new Set(corners.map(String)).size === 4;
}

/** The point inside the room that is farthest from its walls, so that the name of an L-shaped room is in it. */
function labelPoint(corners: Corner[]): Corner {
  const box = boxOf(corners);
  let best: Corner = [box.x + box.width / 2, box.y + box.height / 2];
  let room = isInside(best, corners) ? distanceToWalls(best, corners) : 0;
  for (let i = 1; i < 20; i++) {
    for (let j = 1; j < 20; j++) {
      const point: Corner = [Math.round(box.x + (box.width * i) / 20), Math.round(box.y + (box.height * j) / 20)];
      const distance = isInside(point, corners) ? distanceToWalls(point, corners) : 0;
      if (distance > room) [best, room] = [point, distance];
    }
  }
  return best;
}

function walls(corners: Corner[]): [Corner, Corner][] {
  return corners.map((corner, i) => [corner, corners[(i + 1) % corners.length] ?? corner]);
}

function isInside([x, y]: Corner, corners: Corner[]): boolean {
  return walls(corners).filter(([[ax, ay], [bx, by]]) => ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax).length % 2 === 1;
}

function distanceToWalls([x, y]: Corner, corners: Corner[]): number {
  return Math.min(...walls(corners).map(([[ax, ay], [bx, by]]) => {
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  }));
}

/** Creates the plan that home.yaml names for the floor of the input file. Returns its path in the home. */
export function draftPlan(home: Home, inputFile: string, force: boolean): string {
  const fail = (message: string): never => {
    throw new HomeError([{ level: 'error', rule: 'plan-draft', file: basename(inputFile), message }]);
  };
  let input: Record<string, unknown> = {};
  try {
    input = readYaml(inputFile);
  } catch (error) {
    fail(`Cannot read ${inputFile}: ${(error as Error).message}`);
  }

  if (typeof input.floor !== 'string') fail("'floor' is missing. It is the location of the floor, such as 'loc-home'.");
  const entry = floorEntries(home).find(f => f.location === input.floor)
    ?? fail(`home.yaml has no plan for the floor '${input.floor}'. Add it to 'floors' of the module 'plan' first.`);
  if (!Array.isArray(input.rooms) || input.rooms.length === 0) fail("'rooms' is missing or empty.");

  const rooms: Room[] = [];
  for (const item of input.rooms as unknown[]) {
    const { location, corners } = isMapping(item) ? item : {};
    const record = home.records.find(r => r.list === 'locations' && r.id === location && r.data.kind === 'room')
      ?? fail(`'${location}' is not a room in inventory/locations.yaml.`);
    if (rooms.some(r => r.id === record.id)) fail(`'${record.id}' is there twice.`);
    if (!isCorners(corners)) return fail(`'corners' of '${record.id}' must be at least three points around an area, such as [[0, 0], [3000, 0], [3000, 4000]].`);
    rooms.push({ id: record.id, name: String(record.data.name), corners });
  }
  // A room inside another one is drawn later, and so above it.
  rooms.sort((a, b) => ancestors(home, a.id).length - ancestors(home, b.id).length);

  const path = join(home.root, entry.file);
  if (existsSync(path) && !force) fail(`${entry.file} already exists. Edit it in draw.io, or replace it with --force.`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, createPlanSvg(rooms));
  return entry.file;
}

function isCorners(value: unknown): value is Corner[] {
  if (!Array.isArray(value) || value.length < 3) return false;
  if (!value.every(c => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite))) return false;
  const box = boxOf(value as Corner[]);
  return box.width > 0 && box.height > 0;
}
