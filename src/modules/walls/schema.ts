import { idRef, recordSchema } from '../../core/schema.js';
import type { RegistryDef, Source } from '../../core/types.js';

const text = { type: 'string', minLength: 1 };
/** Whole millimetres, or TBD. */
const size = (minimum: number) => ({ type: ['integer', 'string'], minimum, pattern: '^TBD$' });
const BOX = { from: size(0), to: size(0), bottom: size(0), top: size(0) };
const box = (required: string[], properties: object) => ({
  type: 'object',
  additionalProperties: false,
  required: [...required, ...Object.keys(BOX)],
  properties: { ...BOX, ...properties },
});

export const ACCEPTED_SOURCES: Source[] = ['on-site'];
// `openings` is required, so that "there are none" differs from "nobody wrote it down".
const WALL_FIELDS = ['room', 'length', 'height', 'openings'];

export const wallsRegistry: RegistryDef = {
  file: 'inventory/walls.yaml',
  lists: [{ name: 'walls', prefix: 'wall', references: { room: 'locations' }, acceptedSources: ACCEPTED_SOURCES, requiredFields: WALL_FIELDS }],
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      walls: {
        type: 'array',
        items: recordSchema(WALL_FIELDS, {
          room: idRef,
          length: size(1),
          height: size(1),
          openings: {
            type: ['array', 'string'],
            pattern: '^TBD$',
            items: box([], {
              fillings: { type: 'array', items: box(['kind'], { kind: { enum: ['door', 'window', 'TBD'] } }) },
              verification: { enum: ['verified', 'assumed', 'tbd'] },
              source: { enum: ['on-site', 'system', 'owner', 'photo', 'told'] },
              checked_on: text,
              missing: text,
            }),
          },
        }),
      },
    },
  },
};
