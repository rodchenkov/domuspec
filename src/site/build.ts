import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadHome } from '../core/load.js';
import { checkHome } from '../core/rules.js';
import type { Finding, Home, Module, Progress } from '../core/types.js';
import { modules } from '../modules/index.js';
import { type Floor, loadFloors, roomsOfFloor } from '../modules/plan/index.js';
import { escapeHtml, layout } from './html.js';
import { preparePlanSvg, resolveShape } from './svg.js';

const SCRIPT = readFileSync(new URL('./client.js', import.meta.url), 'utf8');

/** Writes the pages of a home. Throws HomeError when home.yaml cannot be used. */
export function buildSite(root: string, outDir = join(root, 'site')): { findings: Finding[]; files: string[] } {
  const home = loadHome(root, modules);
  const findings = checkHome(home, modules);
  const isPresent = (module: Module) => home.config.modules[module.id] !== 'absent';
  const floors = loadFloors(home);

  const pages = new Map([['index.html', homePage(home, floors, findings, isPresent)]]);
  for (const module of modules) if (module.page && isPresent(module)) pages.set(pageName(module), modulePage(home, module, floors, findings));

  mkdirSync(outDir, { recursive: true });
  for (const [name, content] of pages) writeFileSync(join(outDir, name), content);
  // Only the pages of this tool: the folder may hold something else.
  for (const module of modules) if (!pages.has(pageName(module))) rmSync(join(outDir, pageName(module)), { force: true });
  return { findings, files: [...pages.keys()] };
}

const pageName = (module: Module) => `${module.id}.html`;
const nameOf = (home: Home, id: string) => String(home.records.find(r => r.list === 'locations' && r.id === id)?.data.name ?? id);

function homePage(home: Home, floors: Floor[], findings: Finding[], isPresent: (module: Module) => boolean): string {
  const absent = modules.filter(m => !isPresent(m)).map(m => m.title);
  return layout({
    title: home.config.name,
    body: `<header><h1>${escapeHtml(home.config.name)}</h1></header>
${findingList(findings)}
<main class="columns">
<section class="modules"><h2>Modules</h2>
<ul>${modules.filter(isPresent).map(m => moduleCard(m, m.progress(home))).join('\n')}</ul>
${absent.length > 0 ? `<p class="absent">Not in this home: ${absent.map(escapeHtml).join(', ')}</p>` : ''}</section>
<section class="floors">${planPictures(home, floors) || '<p>There is no plan yet.</p>'}</section>
</main>`,
  });
}

function moduleCard(module: Module, { state, total, verified, missing }: Progress): string {
  const title = escapeHtml(module.title);
  return `<li class="module"><h3>${module.page ? `<a href="${pageName(module)}">${title}</a>` : title}</h3>
<p><span class="state is-${state}">${state.replace('-', ' ')}</span>${total > 0 ? ` <span class="numbers">${verified} of ${total} verified</span>` : ''}</p>
${missing.length > 0 ? `<ul class="missing">${missing.map(m => `<li>${escapeHtml(m)}</li>`).join('')}</ul>` : ''}</li>`;
}

function findingList(findings: Finding[]): string {
  const list = (level: Finding['level'], title: string) => {
    const own = findings.filter(f => f.level === level);
    if (own.length === 0) return '';
    const items = own.map(f => `<li><code>${escapeHtml([f.file, f.id].filter(Boolean).join(' '))}</code> ${escapeHtml(f.message)}</li>`);
    return `<details class="findings is-${level}"${level === 'error' ? ' open' : ''}><summary>${title}: ${own.length}</summary><ul>${items.join('')}</ul></details>`;
  };
  return list('error', 'Errors in the files') + list('warning', 'Warnings');
}

function modulePage(home: Home, module: Module, floors: Floor[], findings: Finding[]): string {
  const { state, missing } = module.progress(home);
  const notes = missing.length > 0 ? `<ul class="missing">${missing.map(m => `<li>${escapeHtml(m)}</li>`).join('')}</ul>` : '';
  return layout({
    title: `${module.title} - ${home.config.name}`,
    body: `<header><p><a href="index.html">${escapeHtml(home.config.name)}</a></p><h1>${escapeHtml(module.title)}</h1></header>
${findingList(findings)}
<main class="columns">
<section class="items">${state === 'not-started' ? '<p>Nothing is recorded yet.</p>' : notes + (module.page?.(home) ?? '')}</section>
<section class="floors"><p id="plan-note" role="status"></p>${planPictures(home, floors)}${roomList(home, floors)}</section>
</main>`,
    script: SCRIPT,
    data: planData(home, module, floors),
  });
}

function planPictures(home: Home, floors: Floor[]): string {
  return floors.map(({ entry, plan, problem }) => {
    const name = nameOf(home, entry.location);
    return `<figure><figcaption>${escapeHtml(name)}</figcaption>
${plan ? preparePlanSvg(plan, `Plan: ${name}`) : `<p>${escapeHtml(problem)}</p>`}</figure>`;
  }).join('\n');
}

/** The same rooms as on the plan, for the keyboard and for small screens. */
function roomList(home: Home, floors: Floor[]): string {
  const rooms = floors.flatMap(({ entry, plan }) => roomsOfFloor(home, entry.location).filter(r => plan?.shapes.some(s => s.id === r.id)));
  if (rooms.length === 0) return '';
  return `<h2>Rooms</h2><ul class="rooms">${rooms.map(({ id }) =>
    `<li><button type="button" data-room="${escapeHtml(id)}" aria-pressed="false">${escapeHtml(nameOf(home, id))}</button></li>`).join('')}</ul>`;
}

function planData(home: Home, module: Module, floors: Floor[]): Record<string, { shapes: string[]; notes: string[] }> {
  const drawn = new Set(floors.flatMap(f => f.plan?.shapes.map(s => s.id) ?? []));
  return Object.fromEntries(module.planLinks(home).map(({ itemId, locations, note }) => {
    const shapes = new Set<string>();
    const notes = note ? [note] : [];
    for (const location of locations) {
      const shape = resolveShape(home, location, drawn);
      if (shape) shapes.add(shape);
      if (shape === location) continue;
      notes.push(`'${nameOf(home, location)}' is not on the plan${shape ? `; it is in '${nameOf(home, shape)}'` : ''}.`);
    }
    return [itemId, { shapes: [...shapes], notes }];
  }));
}
