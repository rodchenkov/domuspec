const text = { type: 'string', minLength: 1 };
const slug = '[a-z0-9]+(-[a-z0-9]+)*';

/** `TBD`, or an ID with the prefix. */
export function ref(prefix: string): object {
  return { type: 'string', pattern: `^(TBD|${prefix}-${slug})$` };
}

/** A record with the common fields and those of its registry. */
export function recordSchema(prefix: string, required: string[], properties: object): object {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'name', 'status', 'verification', ...required],
    properties: {
      id: { type: 'string', pattern: `^[a-z]+-${slug}$` },
      name: text,
      ...properties,
      status: { enum: ['active', 'planned', 'spare', 'retired'] },
      verification: { enum: ['verified', 'assumed', 'tbd'] },
      source: { enum: ['on-site', 'system', 'owner', 'photo', 'told'] },
      checked_on: text,
      missing: text,
      notes: text,
      doc: text,
    },
  };
}
