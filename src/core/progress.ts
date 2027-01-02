import { isVerified } from './rules.js';
import type { RecordEntry, RegistryDef } from './types.js';

/** The sources that are enough for "verified" in the list of this record. */
export const acceptedFor = ({ list }: RecordEntry, { lists }: RegistryDef) => lists.find(l => l.name === list)?.acceptedSources ?? [];

/** Counts active records only. */
export function countVerified(records: RecordEntry[], registry: RegistryDef): { total: number; verified: number } {
  const active = records.filter(r => r.data.status === 'active');
  return { total: active.length, verified: active.filter(r => isVerified(r.data, acceptedFor(r, registry))).length };
}
