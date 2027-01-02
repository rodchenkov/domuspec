import { isVerified } from '../../core/rules.js';
import type { Home, RecordEntry } from '../../core/types.js';
import { isMapping } from '../../core/yaml.js';
import { ACCEPTED_SOURCES } from './schema.js';

/** Millimetres. Undefined when it is TBD, left out or malformed. */
export type Size = number | undefined;

/** `from` and `to` are measured from the left corner of the wall, `bottom` and `top` from the finished floor. */
export interface Box { from: Size; to: Size; bottom: Size; top: Size }
export type KnownBox = { [side in keyof Box]: number };

export interface Filling extends Box { kind: 'door' | 'window' | 'TBD' }

export interface Opening extends Box {
  fillings: Filling[];
  verified: boolean;
  /** Its data, when it says itself how sure it is. Otherwise it is as sure as its wall. */
  own: Record<string, unknown> | undefined;
}

export interface Wall {
  id: string;
  name: string;
  room: string;
  length: Size;
  height: Size;
  /** Undefined when nobody wrote them down. An empty list means that there are none. */
  openings: Opening[] | undefined;
  /** Whether the length and the height were measured. An opening says it for itself. */
  verified: boolean;
  record: RecordEntry;
}

/** The walls in the order of the file, without retired ones. Malformed values count as unknown. */
export function wallsOf(home: Home): Wall[] {
  return home.records.filter(r => r.list === 'walls' && r.data.status !== 'retired').map(record => {
    const { name, room, length, height, openings } = record.data;
    const verified = isSure(record.data);
    return {
      id: record.id,
      name: String(name ?? record.id),
      room: typeof room === 'string' ? room : 'TBD',
      length: size(length) || undefined,
      height: size(height) || undefined,
      openings: Array.isArray(openings) ? openings.map(data => readOpening(mapping(data), verified)) : undefined,
      verified,
      record,
    };
  });
}

function readOpening(data: Record<string, unknown>, wallVerified: boolean): Opening {
  const fillings = data.fillings === undefined ? [] : [data.fillings].flat().map(mapping);
  const own = ['verification', 'source', 'checked_on', 'missing'].some(field => data[field] !== undefined) ? data : undefined;
  return {
    ...readBox(data),
    fillings: fillings.map(filling => ({ ...readBox(filling), kind: filling.kind === 'door' || filling.kind === 'window' ? filling.kind : 'TBD' })),
    verified: own ? isSure(own) : wallVerified,
    own,
  };
}

/** The wall and everything on it. Without recorded openings nobody can say that. */
export const isComplete = (wall: Wall) => wall.verified && (wall.openings?.every(o => o.verified) ?? false);

export function isKnown<T extends Box>(box: T): box is T & KnownBox {
  return [box.from, box.to, box.bottom, box.top].every(value => value !== undefined);
}

/** Something malformed stays in its list, with unknown sizes, so that its place does not look empty. */
const mapping = (value: unknown): Record<string, unknown> => isMapping(value) ? value : {};
const readBox = ({ from, to, bottom, top }: Record<string, unknown>): Box => ({ from: size(from), to: size(to), bottom: size(bottom), top: size(top) });
const size = (value: unknown): Size => Number.isInteger(value) && (value as number) >= 0 ? value as number : undefined;
const isSure = (data: Record<string, unknown>) => isVerified(data, ACCEPTED_SOURCES);
