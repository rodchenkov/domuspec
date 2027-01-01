import { idRef, recordSchema } from '../../core/schema.js';
import type { RegistryDef } from '../../core/types.js';

const text = { type: 'string', minLength: 1 };
const records = (required: string[], properties: object) => ({ type: 'array', items: recordSchema(required, properties) });

const BOARD_FIELDS = ['location'];
const DEVICE_FIELDS = ['board', 'position', 'kind', 'rating'];
const CIRCUIT_FIELDS = ['protective_device', 'serves', 'loads', 'cable'];

export const electricalRegistry: RegistryDef = {
  file: 'inventory/electrical.yaml',
  lists: [
    { name: 'boards', prefix: 'board', references: { location: 'locations' }, acceptedSources: ['owner', 'on-site'], requiredFields: BOARD_FIELDS },
    {
      name: 'protective_devices',
      prefix: 'pd',
      references: { board: 'boards', upstream: 'protective_devices' },
      acceptedSources: ['on-site'],
      requiredFields: DEVICE_FIELDS,
    },
    {
      name: 'circuits',
      prefix: 'circ',
      references: { protective_device: 'protective_devices', serves: 'locations' },
      acceptedSources: ['on-site'],
      requiredFields: CIRCUIT_FIELDS,
    },
  ],
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      boards: records(BOARD_FIELDS, { location: idRef }),
      protective_devices: records(DEVICE_FIELDS, {
        board: idRef,
        position: text,
        kind: { enum: ['mcb', 'rcd', 'rcbo', 'switch', 'spd', 'TBD'] },
        rcd_type: { enum: ['AC', 'A', 'F', 'B', 'TBD'] },
        manufacturer: text,
        model: text,
        rating: text,
        upstream: idRef,
      }),
      circuits: records(CIRCUIT_FIELDS, {
        protective_device: idRef,
        serves: { type: ['array', 'string'], minItems: 1, items: idRef, pattern: '^TBD$' },
        loads: text,
        cable: text,
      }),
    },
  },
};
