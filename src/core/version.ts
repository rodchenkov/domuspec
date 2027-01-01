import { existsSync, readFileSync } from 'node:fs';

/** The version of this tool. */
export const VERSION = (JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }).version;

export interface Build {
  number: string;
  /** ISO 8601. Missing when the source runs without a build, as in the tests. */
  builtAt?: string;
}

const BUILD_FILE = new URL('../build.json', import.meta.url);

/** Which code is running. Read once at the start, so a running server keeps its number when the tool is built again. */
export const BUILD: Build = existsSync(BUILD_FILE) ? JSON.parse(readFileSync(BUILD_FILE, 'utf8')) : { number: `${VERSION}-dev` };

export function labelOf({ number, builtAt }: Build): string {
  if (!builtAt) return `DomuSpec ${number}`;
  const time = new Date(builtAt);
  const two = (n: number) => String(n).padStart(2, '0');
  const day = [time.getFullYear(), two(time.getMonth() + 1), two(time.getDate())].join('-');
  return `DomuSpec ${number}, built ${day} ${two(time.getHours())}:${two(time.getMinutes())}`;
}

export const BUILD_LABEL = labelOf(BUILD);

/** Where a home gets this version from. The package is not on npm. */
export const INSTALL_SOURCE = `github:rodchenkov/domuspec#v${VERSION}`;
