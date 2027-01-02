import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020, type ErrorObject } from 'ajv/dist/2020.js';
import { isRoot } from './locations.js';
import type { Finding, Home, ListDef, Module, RecordEntry, RegistryDef, Source } from './types.js';
import { isMapping } from './yaml.js';

const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });

/** Everything that was found while loading, by the core and by the modules that this home has. */
export function checkHome(home: Home, modules: Module[], today = new Date()): Finding[] {
  return [
    ...home.findings,
    ...home.registries.flatMap(registry => checkSchema(home, registry)),
    ...checkIds(home),
    ...checkReferences(home),
    ...checkSources(home, today),
    ...checkHierarchy(home),
    ...checkDocs(home),
    ...modules.filter(m => home.config.modules[m.id] !== 'absent').flatMap(m => m.check(home)),
  ];
}

export function recordError(rule: string, record: RecordEntry, message: string): Finding {
  return { level: 'error', rule, file: record.file, id: record.id, message };
}

function checkSchema(home: Home, registry: RegistryDef): Finding[] {
  const document = home.documents[registry.file];
  if (!document || ajv.validate(registry.schema, document)) return [];
  return (ajv.errors ?? []).map(error => {
    const [list = '', index, ...field] = error.instancePath.split('/').slice(1);
    const items = document[list];
    const item: unknown = Array.isArray(items) && index !== undefined ? items[Number(index)] : undefined;
    const id = isMapping(item) && typeof item.id === 'string' ? item.id : undefined;
    const message = describe(error, field.join('/') || list, index !== undefined);
    const place = index !== undefined && id === undefined ? `${list}, record ${Number(index) + 1}: ` : '';
    return { level: 'error', rule: 'schema', file: registry.file, ...(id !== undefined && { id }), message: place + message };
  });
}

function describe(error: ErrorObject, field: string, inRecord: boolean): string {
  const { params } = error;
  switch (error.keyword) {
    case 'required': return `'${params.missingProperty}' is missing.`;
    case 'additionalProperties':
      return `'${params.additionalProperty}' is not a ${inRecord ? 'field of this record' : 'list of this file'}.`;
    case 'enum': return `'${field}' must be one of: ${params.allowedValues.join(', ')}.`;
    case 'pattern': return `'${field}' has the wrong form.`;
    default: return `'${field}' ${error.message}.`;
  }
}

function listDefs(home: Home): Map<string, ListDef> {
  return new Map(home.registries.flatMap(r => r.lists.map(list => [list.name, list] as const)));
}

function checkIds(home: Home): Finding[] {
  const findings: Finding[] = [];
  const lists = listDefs(home);
  const seen = new Set<string>();
  for (const record of home.records) {
    if (!/^[a-z]+-[a-z0-9]/.test(record.id)) continue; // a schema error
    const prefix = lists.get(record.list)?.prefix;
    if (seen.has(record.id)) findings.push(recordError('id', record, 'The ID is used twice. IDs are unique across all files.'));
    seen.add(record.id);
    if (!record.id.startsWith(`${prefix}-`)) {
      findings.push(recordError('id', record, `IDs in '${record.list}' must start with '${prefix}-'.`));
    }
    if (/^[a-z]+-example/.test(record.id)) {
      findings.push(recordError('id', record, "IDs that start with 'example' are reserved for documentation."));
    }
  }
  return findings;
}

function checkReferences(home: Home): Finding[] {
  const findings: Finding[] = [];
  const lists = listDefs(home);
  const known = new Set(home.records.map(r => `${r.list}/${r.id}`));
  const unreadable = new Set(home.registries.filter(r => home.unreadable.includes(r.file)).flatMap(r => r.lists.map(l => l.name)));
  for (const record of home.records) {
    for (const [field, target] of Object.entries(lists.get(record.list)?.references ?? {})) {
      if (unreadable.has(target)) continue;
      for (const id of [record.data[field]].flat()) {
        if (typeof id !== 'string' || id === 'TBD' || known.has(`${target}/${id}`)) continue;
        findings.push(recordError('reference', record, `'${field}' refers to '${id}', which is not in '${target}'.`));
      }
    }
  }
  return findings;
}

function checkSources(home: Home, today: Date): Finding[] {
  const lists = listDefs(home);
  return home.records.flatMap(record => sourceProblems(record.data, lists.get(record.list)?.acceptedSources ?? [], today)
    .map(message => recordError('verification', record, message)));
}

/** Checks `verification`, `source`, `checked_on` and `missing` of a record or of a floor in home.yaml. */
export function sourceProblems(data: Record<string, unknown>, accepted: Source[], today = new Date()): string[] {
  const problems: string[] = [];
  const { verification, source, checked_on: checkedOn } = data;
  if (verification === 'tbd') {
    if (!data.missing) problems.push("'missing' is required when 'verification' is 'tbd'.");
  } else {
    for (const field of ['source', 'checked_on']) {
      if (!data[field]) problems.push(`'${field}' is required unless 'verification' is 'tbd'.`);
    }
  }
  if (verification === 'verified' && source && !accepted.includes(source as Source)) {
    problems.push(`The source '${source}' is not enough for 'verified'. It needs: ${accepted.join(' or ')}.`);
  }
  if (checkedOn) {
    // The date at home can be one day ahead of UTC.
    const latest = new Date(today.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (!isDate(checkedOn)) problems.push("'checked_on' must be a date, YYYY-MM-DD.");
    else if (checkedOn > latest) problems.push("'checked_on' is in the future.");
  }
  return problems;
}

/** "Verified" needs a source that is accepted for it. */
export function isVerified(data: Record<string, unknown>, accepted: Source[]): boolean {
  return data.verification === 'verified' && sourceProblems(data, accepted).length === 0;
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function checkHierarchy(home: Home): Finding[] {
  const findings: Finding[] = [];
  const locations = home.records.filter(r => r.list === 'locations' && r.data.status !== 'retired');
  const byId = new Map(locations.map(r => [r.id, r]));
  let root: RecordEntry | undefined;
  for (const record of locations) {
    const { kind, parent } = record.data;
    if (isRoot(record)) {
      if (root) findings.push(recordError('hierarchy', record, `A home has one root, and '${root.id}' already is it.`));
      root ??= record;
      if (parent) findings.push(recordError('hierarchy', record, "The root must not have a 'parent'."));
    } else if (!parent) {
      findings.push(recordError('hierarchy', record, "'parent' is missing. Use TBD if it is unknown."));
    } else if (kind === 'floor' || kind === 'outdoor') {
      const above = byId.get(String(parent));
      if (above && !isRoot(above)) findings.push(recordError('hierarchy', record, `The parent of a location of kind '${kind}' must be the apartment or house.`));
    }
  }
  return [...findings, ...findCycle(home, 'locations', 'parent')];
}

/** Reports every record that is reached again by following the field. */
export function findCycle(home: Home, list: string, field: string): Finding[] {
  const records = home.records.filter(r => r.list === list && r.id);
  const next = new Map(records.map(r => [r.id, r.data[field]]));
  return records.flatMap(record => {
    const path: string[] = [];
    let current: unknown = record.id;
    while (typeof current === 'string' && next.has(current) && !path.includes(current)) {
      path.push(current);
      current = next.get(current);
    }
    return current === record.id ? [recordError('hierarchy', record, `'${field}' goes in a circle: ${[...path, current].join(' -> ')}.`)] : [];
  });
}

function checkDocs(home: Home): Finding[] {
  return home.records
    .filter(({ data }) => typeof data.doc === 'string' && !existsSync(join(home.root, data.doc)))
    .map(record => recordError('doc-path', record, `'doc' points to '${record.data.doc}', which does not exist.`));
}
