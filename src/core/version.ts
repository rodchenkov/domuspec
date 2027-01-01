import { readFileSync } from 'node:fs';

/** The version of this tool. */
export const VERSION = (JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }).version;

/** Where a home gets this version from. The package is not on npm. */
export const INSTALL_SOURCE = `github:rodchenkov/domuspec#v${VERSION}`;
