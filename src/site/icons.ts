import { readFileSync } from 'node:fs';

export type IconName = 'home' | 'wall' | 'lightning-bolt' | 'cog' | 'menu' | 'alert' | 'check' | 'close';

const cache = new Map<IconName, string>();

/** An icon inside the page. It says nothing to a screen reader; the text beside it does. */
export function icon(name: IconName): string {
  let svg = cache.get(name);
  if (svg === undefined) {
    svg = readFileSync(new URL(`./icons/${name}.svg`, import.meta.url), 'utf8').trim()
      .replace(/ id="[^"]*"/, '').replace('<svg ', '<svg class="icon" aria-hidden="true" ');
    cache.set(name, svg);
  }
  return svg;
}

/** A small floor plan. */
export const LOGO = '<svg class="logo" aria-hidden="true" viewBox="0 0 30 30"><rect width="30" height="30" rx="6" fill="#0b6e75"/>'
  + '<path d="M7 7h16v16h-6M12 23H7V7M7 14h8M15 14v3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="square"/></svg>';

/** One line below a list with marks. */
export const legend = () => `<p class="legend">${verifiedMark(true)} verified, with everything in it ${verifiedMark(false)} not verified</p>`;

/** A tick, or a dashed circle for what nobody verified. */
export function verifiedMark(verified: boolean): string {
  const picture = verified ? icon('check') : '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="3.6 2.7"/></svg>';
  return `<span class="sure ${verified ? 'is-verified' : 'is-unverified'}" role="img" aria-label="${verified ? 'verified' : 'not verified'}">${picture}</span>`;
}
