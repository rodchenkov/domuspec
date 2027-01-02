import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sourceProblems } from '../core/rules.js';
import type { Source } from '../core/types.js';
import { BUILD_LABEL } from '../core/version.js';
import { escapeXml } from '../core/xml.js';

export const escapeHtml = escapeXml;

const START = readFileSync(new URL('./start.js', import.meta.url), 'utf8');
const PAGE = readFileSync(new URL('./page.js', import.meta.url), 'utf8');
const STYLE = readFileSync(new URL('./style.css', import.meta.url), 'utf8');

/** A whole page. Style and script are inside it, so that the file also works when it is opened directly. */
export function layout({ title, body, scripts = [], data }: { title: string; body: string; scripts?: string[]; data?: unknown }): string {
  const hashes = [START, PAGE, ...scripts].map(script => `'sha256-${createHash('sha256').update(script).digest('base64')}'`).join(' ');
  // "<" cannot appear in the data, so the data cannot end its block.
  const json = JSON.stringify(data ?? {}).replaceAll('<', '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src ${hashes}">
<script>${START}</script>
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
${body}
<footer>${escapeHtml(BUILD_LABEL)}</footer>
${data ? `<script type="application/json" id="plan-links">${json}</script>\n` : ''}${[...scripts, PAGE].map(script => `<script>${script}</script>`).join('\n')}
</body>
</html>
`;
}

/** Says how sure a record is, and how we know. "Verified" needs a source that is accepted for it. */
export function sourceMark(data: Record<string, unknown>, accepted: Source[]): string {
  const { verification, source, checked_on: checkedOn, missing } = data;
  const isVerified = verification === 'verified' && sourceProblems(data, accepted).length === 0;
  const origin = `${source ?? 'no source'}, ${checkedOn ?? 'no date'}`;
  const text = isVerified ? `verified: ${origin}` : verification === 'tbd' ? 'not known yet' : `not verified: ${origin}`;
  return `<p class="mark ${isVerified ? 'is-verified' : 'is-unverified'}">${escapeHtml(text)}</p>`
    + (missing ? `<p class="mark is-unverified">Unconfirmed: ${escapeHtml(missing)}</p>` : '');
}
