import type { Finding, Home, Progress } from '../core/types.js';
import { escapeHtml } from './html.js';
import { icon, type IconName, LOGO } from './icons.js';

/** A section of the website, as it stands in the menu. */
export interface Entry { file: string; title: string; icon: IconName }

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What is the same on every page: the header, the menu, and the place for the content. */
export function frame({ homeName, current, entries, findings, content }:
{ homeName: string; current: string; entries: Entry[]; findings: Finding[]; content: string }): string {
  const links = entries.map(({ file, title, icon: name }) =>
    `<li><a href="${file}"${file === current ? ' aria-current="page"' : ''}>${icon(name)}<span class="label">${escapeHtml(title)}</span></a></li>`);
  return `<header class="top"><button type="button" class="menu-button" aria-label="Menu">${icon('menu')}</button><a class="brand" href="index.html">${LOGO}<span>${escapeHtml(homeName)}</span></a>${problems(findings)}</header>
<nav class="menu" aria-label="Sections"><ul>${links.join('')}</ul></nav>
<main class="page">${content}</main>`;
}

function problems(findings: Finding[]): string {
  if (findings.length === 0) return '';
  const of = (level: Finding['level']) => findings.filter(f => f.level === level);
  const list = (level: Finding['level'], title: string) => {
    const items = of(level).map(f => `<li><code>${escapeHtml([f.file, f.id].filter(Boolean).join(' '))}</code> ${escapeHtml(f.message)}</li>`);
    return items.length > 0 ? `<h2>${title}: ${items.length}</h2><ul>${items.join('')}</ul>` : '';
  };
  const errors = of('error').length;
  const warnings = of('warning').length;
  const text = [errors && count(errors, 'error'), warnings && count(warnings, 'warning')].filter(Boolean).join(', ');
  return `<details class="problems is-${errors > 0 ? 'error' : 'warning'}"><summary>${icon('alert')}<span>${text}</span></summary>
<div class="problem-list">${list('error', 'Errors in the files')}${list('warning', 'Warnings')}</div></details>`;
}

/** The title of a page. What is missing opens from the numbers beside it. */
export function pageHead(title: string, progress?: Progress): string {
  return `<div class="page-head"><h1>${escapeHtml(title)}</h1>${progress ? progressText(progress) : ''}</div>`;
}

function progressText({ total, verified, missing }: Progress): string {
  const numbers = [total > 0 && `${verified} of ${total} verified`, missing.length > 0 && count(missing.length, 'gap')].filter(Boolean).join(', ');
  if (missing.length === 0) return numbers && `<p class="numbers">${numbers}</p>`;
  return `<details class="gaps"><summary class="numbers">${numbers}</summary>${missingList(missing)}</details>`;
}

export function missingList(missing: string[]): string {
  return missing.length > 0 ? `<ul class="missing">${missing.map(m => `<li>${escapeHtml(m)}</li>`).join('')}</ul>` : '';
}

/** People know a room by its name. The assistant gets the IDs from `domuspec status`. */
export function withNames(home: Home, text: string): string {
  const names = new Map(home.records.filter(r => r.list === 'locations' && typeof r.data.name === 'string').map(r => [r.id, String(r.data.name)]));
  return text.replace(/\bloc-[\w-]+/g, id => names.get(id) ?? id);
}
