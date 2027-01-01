import { idRef, recordSchema } from './schema.js';
import type { Home, RecordEntry, RegistryDef } from './types.js';

export const locationsRegistry: RegistryDef = {
  file: 'inventory/locations.yaml',
  lists: [{
    name: 'locations',
    prefix: 'loc',
    references: { parent: 'locations' },
    acceptedSources: ['owner', 'on-site'],
    requiredFields: ['kind'],
  }],
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      locations: {
        type: 'array',
        items: recordSchema(['kind'], {
          kind: { enum: ['apartment', 'house', 'floor', 'room', 'spot', 'outdoor', 'TBD'] },
          parent: idRef,
        }),
      },
    },
  },
};

export function isRoot(record: RecordEntry): boolean {
  return record.data.kind === 'apartment' || record.data.kind === 'house';
}

/** The location itself, then its parents as far as they are known. */
export function ancestors(home: Home, id: string): string[] {
  const parents = new Map(home.records.filter(r => r.list === 'locations').map(r => [r.id, r.data.parent]));
  const path: string[] = [];
  let current: unknown = id;
  while (typeof current === 'string' && parents.has(current) && !path.includes(current)) {
    path.push(current);
    current = parents.get(current);
  }
  return path;
}

export function activeRooms(home: Home): RecordEntry[] {
  return home.records.filter(r => r.list === 'locations' && r.data.kind === 'room' && r.data.status === 'active');
}
