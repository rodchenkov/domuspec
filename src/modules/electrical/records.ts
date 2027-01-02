import type { Home, RecordEntry } from '../../core/types.js';

export function recordsOf(home: Home, list: 'boards' | 'protective_devices' | 'circuits'): RecordEntry[] {
  return home.records.filter(r => r.list === list);
}

/** Whether the value is unknown, or a part of it is. */
export const lacks = ({ data }: RecordEntry, field: string) => [data[field] ?? 'TBD'].flat().includes('TBD');
