import type { Home, PlanLink } from '../core/types.js';
import type { Floor } from '../modules/plan/index.js';
import { escapeHtml } from './html.js';
import { preparePlanSvg, resolveShape } from './svg.js';

/** What `client.js` needs to connect the items of a page with the rooms on the plan. */
export interface PlanData {
  links: Record<string, { shapes: string[]; notes: string[]; parts?: string[]; room?: string }>;
  /** Of every location with a shape on a plan. */
  names: Record<string, string>;
}

export const nameOf = (home: Home, id: string) => String(home.records.find(r => r.list === 'locations' && r.id === id)?.data.name ?? id);

/** The locations that have a shape on a plan that can be shown. */
export const drawnLocations = (floors: Floor[]) => new Set(floors.flatMap(f => f.plan?.shapes.map(s => s.id) ?? []));

/** The plan with a switch for its floors. Without the script all floors are visible. */
export function planCard(home: Home, floors: Floor[]): string {
  if (floors.length === 0) return '<section class="plan-card card"><h2>Plan</h2><p>There is no plan yet.</p></section>';
  const several = floors.length > 1;
  const buttons = floors.map(({ entry }) =>
    `<button type="button" data-floor="${escapeHtml(entry.location)}" aria-pressed="false">${escapeHtml(nameOf(home, entry.location))}</button>`);
  const pictures = floors.map(({ entry, plan, problem }, index) => {
    const name = nameOf(home, entry.location);
    return `<figure data-floor-of="${escapeHtml(entry.location)}"${index === 0 ? ' class="is-shown"' : ''}><figcaption>${escapeHtml(name)}</figcaption>
${plan ? `<div class="sheet">${preparePlanSvg(plan, `Plan: ${name}`)}</div>` : `<p>${escapeHtml(problem)}</p>`}</figure>`;
  });
  return `<section class="plan-card card${several ? ' has-switch' : ''}"><div class="plan-head"><h2>Plan</h2>${several ? `<div class="switch">${buttons.join('')}</div>` : ''}</div>
${pictures.join('\n')}
<div class="plan-choice"><p class="hint">Choose a room on the plan.</p><button type="button" id="plan-chosen" hidden></button><p id="plan-note" role="status"></p></div></section>`;
}

export function planData(home: Home, links: PlanLink[], floors: Floor[]): PlanData {
  const drawn = drawnLocations(floors);
  return {
    links: Object.fromEntries(links.map(({ itemId, locations, note, parts, room }) => {
      const shapes = new Set<string>();
      const notes = note ? [note] : [];
      const undrawn: string[] = [];
      for (const location of locations) {
        const shape = resolveShape(home, location, drawn);
        if (!shape) undrawn.push(nameOf(home, location));
        else {
          shapes.add(shape);
          if (shape !== location) notes.push(`'${nameOf(home, location)}' is not on the plan; it is in '${nameOf(home, shape)}'.`);
        }
      }
      if (undrawn.length === 1) notes.push(`'${undrawn[0]}' is not on the plan.`);
      if (undrawn.length > 1) notes.push(`${undrawn.length} places are not on the plan: ${undrawn.join(', ')}.`);
      const passedOn = room && resolveShape(home, room, drawn);
      return [itemId, { shapes: [...shapes], notes, ...(parts && { parts }), ...(passedOn && { room: passedOn }) }];
    })),
    names: Object.fromEntries([...drawn].filter(id => id.startsWith('loc-')).map(id => [id, nameOf(home, id)])),
  };
}
