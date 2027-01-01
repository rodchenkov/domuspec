import { recordSchema, ref } from './schema.js';
import type { RegistryDef } from './types.js';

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
        items: recordSchema('loc', ['kind'], {
          kind: { enum: ['apartment', 'house', 'floor', 'room', 'spot', 'outdoor', 'TBD'] },
          parent: ref('loc'),
        }),
      },
    },
  },
};
