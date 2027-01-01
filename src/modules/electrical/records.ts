import type { Home, RecordEntry } from '../../core/types.js';

export function recordsOf(home: Home, list: 'boards' | 'protective_devices' | 'circuits'): RecordEntry[] {
  return home.records.filter(r => r.list === list);
}
