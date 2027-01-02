import { isRoot } from '../core/locations.js';
import type { Home, Module, Progress } from '../core/types.js';
import type { Floor } from '../modules/plan/index.js';
import { missingList, pageHead, withNames } from './frame.js';
import { escapeHtml } from './html.js';
import { legend } from './icons.js';
import { drawnLocations, nameOf, planCard } from './plan-card.js';
import { resolveShape } from './svg.js';

export const pageName = (module: Module) => `${module.id}.html`;

/** The progress with the names of rooms instead of their IDs. */
export function progressOf(home: Home, module: Module): Progress {
  const progress = module.progress(home);
  return { ...progress, missing: progress.missing.map(text => withNames(home, text)) };
}

/** Beside the plan: how far each module is, or everything about the chosen room. */
export function overviewPage(home: Home, present: Module[], floors: Floor[]): string {
  return `${pageHead('Overview')}
<div class="columns overview">
<div><section class="modules"><ul>${present.map(m => moduleCard(m, progressOf(home, m))).join('\n')}</ul></section>
${[...placesByShape(home, drawnLocations(floors))].map(([room, places]) => aboutRoom(home, present, room, places)).join('\n')}</div>
${planCard(home, floors)}
</div>`;
}

function moduleCard(module: Module, { state, total, verified, missing }: Progress): string {
  const title = escapeHtml(module.title);
  return `<li class="module card"><h2>${module.page ? `<a href="${pageName(module)}">${title}</a>` : title}</h2>
<p><span class="state is-${state}">${state.replace('-', ' ')}</span>${total > 0 ? ` <span class="numbers">${verified} of ${total} verified</span>` : ''}</p>
${missingList(missing)}</li>`;
}

/** Every location with a shape: itself, then the active ones in it that have none. */
function placesByShape(home: Home, drawn: Set<string>): Map<string, string[]> {
  const locations = home.records.filter(r => r.list === 'locations' && !isRoot(r));
  const places = new Map(locations.filter(r => drawn.has(r.id)).map(r => [r.id, [r.id]]));
  for (const { id, data } of locations) {
    const shape = data.status === 'active' ? resolveShape(home, id, drawn) : undefined;
    if (shape && shape !== id) places.get(shape)?.push(id);
  }
  return places;
}

function aboutRoom(home: Home, present: Module[], room: string, places: string[]): string {
  const parts = present.flatMap(({ roomSummary: summary }) =>
    summary ? [`<h3 class="group">${escapeHtml(summary.title)}</h3>\n${summary.of(home, room, places) || '<p class="summary-note">Not recorded yet</p>'}`] : []);
  return `<section class="about card" data-about="${escapeHtml(room)}"><h2>${escapeHtml(nameOf(home, room))}</h2>\n${parts.join('\n')}\n${legend()}</section>`;
}
