import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadHome } from '../core/load.js';
import { checkHome } from '../core/rules.js';
import type { Finding, Home, Module, Progress } from '../core/types.js';
import { modules } from '../modules/index.js';
import { type Floor, loadFloors, roomsOfFloor } from '../modules/plan/index.js';
import { type Entry, frame, missingList, pageHead, withNames } from './frame.js';
import { escapeHtml, layout } from './html.js';
import { settingsPage } from './settings.js';
import { preparePlanSvg, resolveShape } from './svg.js';

const SCRIPT = readFileSync(new URL('./client.js', import.meta.url), 'utf8');

/** Writes the pages of a home. Throws HomeError when home.yaml cannot be used. */
export function buildSite(root: string, outDir = join(root, 'site')): { findings: Finding[]; files: string[] } {
  const home = loadHome(root, modules);
  const findings = checkHome(home, modules);
  const present = modules.filter(m => home.config.modules[m.id] !== 'absent');
  const floors = loadFloors(home);
  const entries: Entry[] = [
    { file: 'index.html', title: 'Overview', icon: 'home' },
    ...present.filter(m => m.page).map(m => ({ file: pageName(m), title: m.title, icon: m.icon })),
    { file: 'settings.html', title: 'Settings', icon: 'cog' },
  ];
  const framed = (current: string, content: string) => frame({ homeName: home.config.name, current, entries, findings, content });

  const pages = new Map([['index.html', layout({ title: home.config.name, body: framed('index.html', homePage(home, floors, present)) })]]);
  for (const module of present) {
    if (!module.page) continue;
    const name = pageName(module);
    pages.set(name, layout({
      title: `${module.title} - ${home.config.name}`,
      body: framed(name, modulePage(home, module, floors)),
      scripts: [SCRIPT],
      data: planData(home, module, floors),
    }));
  }

  const absent = modules.filter(m => !present.includes(m)).map(m => m.title);
  pages.set('settings.html', layout({ title: `Settings - ${home.config.name}`, body: framed('settings.html', settingsPage(absent)) }));

  mkdirSync(outDir, { recursive: true });
  for (const [name, content] of pages) writeFileSync(join(outDir, name), content);
  // Only the pages of this tool: the folder may hold something else.
  for (const module of modules) if (!pages.has(pageName(module))) rmSync(join(outDir, pageName(module)), { force: true });
  return { findings, files: [...pages.keys()] };
}

const pageName = (module: Module) => `${module.id}.html`;
const nameOf = (home: Home, id: string) => String(home.records.find(r => r.list === 'locations' && r.id === id)?.data.name ?? id);

function homePage(home: Home, floors: Floor[], present: Module[]): string {
  return `${pageHead('Overview')}
<div class="columns">
<section class="modules"><ul>${present.map(m => moduleCard(m, progressOf(home, m))).join('\n')}</ul></section>
<section class="floors">${planPictures(home, floors) || '<p>There is no plan yet.</p>'}</section>
</div>`;
}

const progressOf = (home: Home, module: Module): Progress => {
  const progress = module.progress(home);
  return { ...progress, missing: progress.missing.map(text => withNames(home, text)) };
};

function moduleCard(module: Module, { state, total, verified, missing }: Progress): string {
  const title = escapeHtml(module.title);
  return `<li class="module card"><h2>${module.page ? `<a href="${pageName(module)}">${title}</a>` : title}</h2>
<p><span class="state is-${state}">${state.replace('-', ' ')}</span>${total > 0 ? ` <span class="numbers">${verified} of ${total} verified</span>` : ''}</p>
${missingList(missing)}</li>`;
}

function modulePage(home: Home, module: Module, floors: Floor[]): string {
  const progress = progressOf(home, module);
  return `${pageHead(module.title, progress)}
<div class="columns">
<section class="items">${progress.state === 'not-started' ? '<p>Nothing is recorded yet.</p>' : module.page?.(home) ?? ''}</section>
<section class="floors"><p id="plan-note" role="status"></p>${planPictures(home, floors)}${roomList(home, floors)}</section>
</div>`;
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
