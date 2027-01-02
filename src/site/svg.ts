import { type Element, XMLSerializer } from '@xmldom/xmldom';
import { ancestors } from '../core/locations.js';
import type { Home } from '../core/types.js';
import { elements, parseXml, type PlanFile } from '../modules/plan/drawio.js';

const FORBIDDEN = ['script', 'iframe', 'object', 'embed', 'foreignObject', 'animate', 'set'];

/** The picture of a plan, ready to stand inside a page: nothing in it runs or loads anything. */
export function preparePlanSvg(plan: PlanFile, label: string): string {
  const root = parseXml(plan.svg.replace(/^\uFEFF/, '')).documentElement;
  if (!root) return '';
  for (const element of FORBIDDEN.flatMap(name => elements(root, name))) element.parentNode?.removeChild(element);
  for (const style of elements(root, 'style')) if (/@import|url\(/i.test(style.textContent ?? '')) style.parentNode?.removeChild(style);
  for (const element of [root, ...elements(root, '*')]) cleanAttributes(element);

  for (const name of ['content', 'width', 'height', 'host']) root.removeAttribute(name);
  root.setAttribute('class', 'plan');
  // Not an image: that would hide the rooms in it from a screen reader.
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', label);
  return new XMLSerializer().serializeToString(root);
}

function cleanAttributes(element: Element): void {
  for (const { name, value } of Array.from(element.attributes)) {
    const link = name === 'href' || name.endsWith(':href');
    const outside = link ? !/^(#|data:image\/)/i.test(value.trim()) : /url\(\s*['"]?\s*(?!['"]?#)/i.test(value);
    if (/^on/i.test(name) || outside) element.removeAttribute(name);
  }
}

/** The location itself, or its nearest parent that has a shape. */
export function resolveShape(home: Home, location: string, shapes: Set<string>): string | undefined {
  if (shapes.has(location)) return location;
  return ancestors(home, location).find(id => shapes.has(id));
}
