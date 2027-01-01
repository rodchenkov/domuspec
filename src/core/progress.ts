import type { RecordEntry } from './types.js';

/** Counts active records only. */
export function countVerified(records: RecordEntry[]): { total: number; verified: number } {
  const active = records.filter(r => r.data.status === 'active');
  return { total: active.length, verified: active.filter(r => r.data.verification === 'verified').length };
}
