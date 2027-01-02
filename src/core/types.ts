import type { IconName } from '../site/icons.js';

export type Source = 'on-site' | 'system' | 'owner' | 'photo' | 'told';

export interface Finding {
  level: 'error' | 'warning';
  rule: string;
  file: string;
  id?: string;
  message: string;
}

export interface RecordEntry {
  list: string;
  file: string;
  /** Empty when the record has no usable ID; the schema rule reports that. */
  id: string;
  data: Record<string, unknown>;
}

export interface ListDef {
  name: string;
  prefix: string;
  /** Field -> name of the list that the ID in it must belong to. */
  references: Record<string, string>;
  /** Sources that are strong enough for `verification: verified`. */
  acceptedSources: Source[];
  /** Required fields beyond the common ones. */
  requiredFields: string[];
}

export interface RegistryDef {
  /** Path from the root of the home, such as `inventory/locations.yaml`. */
  file: string;
  lists: ListDef[];
  schema: object;
}

export type State = 'absent' | 'not-started' | 'in-progress' | 'filled' | 'verified';

export interface Progress {
  state: State;
  total: number;
  verified: number;
  missing: string[];
}

export interface FloorEntry {
  location: string;
  file: string;
  verification: string;
  source?: Source;
  checked_on?: string;
}

export interface HomeConfig {
  format: number;
  name: string;
  modules: Record<string, 'absent' | Record<string, unknown>>;
}

export interface Home {
  root: string;
  config: HomeConfig;
  records: RecordEntry[];
  /** The registries of the core and of every module that is not absent. */
  registries: RegistryDef[];
  /** Registry file -> its content, for the schema rule. Only files that could be read. */
  documents: Record<string, Record<string, unknown>>;
  /** What was found while loading. */
  findings: Finding[];
  /** Registry files that could not be read. */
  unreadable: string[];
  /** Files in inventory/ that no present module knows. */
  unchecked: string[];
}

/** An item of a module and the locations that belong to it. */
export interface PlanLink {
  itemId: string;
  locations: string[];
  /** Why there are no locations. */
  note?: string;
  /** Items inside this one. A chosen room marks this item only when it marks one of them. */
  parts?: string[];
  /** The one room to which the item belongs. It stays chosen in the next section. */
  room?: string;
}

export interface Module {
  id: string;
  title: string;
  /** Stands beside the title in the menu. */
  icon: IconName;
  registries: RegistryDef[];
  check(home: Home): Finding[];
  /** Never called for a module that is absent. */
  progress(home: Home): Progress;
  /** HTML of the page of this module. */
  page?(home: Home): string;
  planLinks(home: Home): PlanLink[];
  /** What the overview says about one room on the plan. */
  roomSummary?: {
    title: string;
    /** HTML, or '' when nothing is recorded. `places` are the room, and what lies in it without a shape of its own. */
    of(home: Home, room: string, places: string[]): string;
  };
  /** Absolute path of the guide for AI assistants. */
  guide: string;
}

/** The command cannot go on. The message is for the user. */
export class HomeError extends Error {
  constructor(readonly findings: Finding[]) {
    super(findings.map(f => f.message).join('\n'));
    this.name = 'HomeError';
  }
}
