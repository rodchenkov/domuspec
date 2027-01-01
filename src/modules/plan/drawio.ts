// Reads a plan that draw.io saved. What the file looks like: docs/plan-format.md
import { inflateRawSync } from 'node:zlib';
import { DOMParser, type Document, type Element } from '@xmldom/xmldom';

export interface Shape {
  id: string;
  layer: string;
  /** Millimetres, because one unit of the plan is one millimetre. */
  width: number;
  height: number;
}

export interface PlanFile {
  svg: string;
  /** Shapes of the drawing whose ID is a location. */
  shapes: Shape[];
  /** Location IDs in the picture. */
  pictureIds: string[];
}

export class PlanError extends Error {}

const isLocation = (id: string) => id.startsWith('loc-');

export function readPlan(svg: string): PlanFile {
  const root = parseXml(svg.replace(/^\uFEFF/, '')).documentElement;
  const content = root?.getAttribute('content');
  if (root?.localName !== 'svg' || !content) throw new PlanError('This SVG has no draw.io drawing in it.');
  return {
    svg,
    shapes: readShapes(readDrawing(content)),
    pictureIds: [...new Set(elements(root, 'g').map(g => g.getAttribute('data-cell-id') ?? '').filter(isLocation))],
  };
}

function readDrawing(content: string): Document {
  const file = parseXml(content);
  const diagram = file.getElementsByTagName('diagram')[0];
  if (!diagram || diagram.getElementsByTagName('mxGraphModel')[0]) return file;
  let model: string;
  try {
    model = decodeURIComponent(inflateRawSync(Buffer.from(diagram.textContent ?? '', 'base64')).toString());
  } catch {
    throw new PlanError('The draw.io drawing in this SVG is damaged.');
  }
  return parseXml(model);
}

function readShapes(drawing: Document): Shape[] {
  // A shape with its own data has its ID on a wrapper around the cell.
  const cells = elements(drawing, 'mxCell').map(cell => {
    const wrapper = cell.parentNode as Element | null;
    return { id: cell.getAttribute('id') || wrapper?.getAttribute?.('id') || '', parent: cell.getAttribute('parent') ?? '', cell };
  });
  const parents = new Map(cells.map(c => [c.id, c.parent]));
  const layerOf = (id: string) => {
    let current = id;
    for (let steps = 0; steps < parents.size; steps++) {
      const parent = parents.get(current);
      if (!parent || parent === '0') break;
      current = parent;
    }
    return current;
  };
  return cells.filter(c => isLocation(c.id)).map(({ id, parent, cell }) => {
    const geometry = cell.getElementsByTagName('mxGeometry')[0];
    return { id, layer: layerOf(parent), width: Number(geometry?.getAttribute('width') ?? 0), height: Number(geometry?.getAttribute('height') ?? 0) };
  });
}

export function elements(parent: Document | Element, name: string): Element[] {
  return Array.from(parent.getElementsByTagName(name));
}

export function parseXml(text: string): Document {
  try {
    return new DOMParser({ onError: (level, message) => { if (level !== 'warning') throw new Error(message); } }).parseFromString(text, 'text/xml');
  } catch {
    throw new PlanError('The file is not a valid SVG.');
  }
}
