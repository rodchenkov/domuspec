import { readFileSync } from 'node:fs';
import { parseDocument } from 'yaml';

export function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Reads a mapping. An empty file is an empty mapping; anything else throws an Error with a message for the user. */
export function readYaml(path: string): Record<string, unknown> {
  const document = parseDocument(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
  if (document.errors[0]) throw new Error(document.errors[0].message.trim());
  const content: unknown = document.toJS();
  if (content === null || content === undefined) return {};
  if (!isMapping(content)) throw new Error('The file must contain fields, such as "name: value".');
  return content;
}
