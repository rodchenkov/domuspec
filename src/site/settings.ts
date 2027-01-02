import { BUILD_LABEL } from '../core/version.js';
import { pageHead } from './frame.js';
import { escapeHtml } from './html.js';

const THEMES = [['light', 'Light'], ['dark', 'Dark'], ['', 'As the system']];

/** Nothing here changes the files of the home. `absent` are the titles of the modules that are not in it. */
export function settingsPage(absent: string[]): string {
  return `${pageHead('Settings')}
<div class="settings card">
<section class="theme"><div><h2>Theme</h2><p>It is kept in this browser only.</p></div>
<div class="switch">${THEMES.map(([id, name]) => `<button type="button" data-set-theme="${id}">${name}</button>`).join('')}</div></section>
<section><h2>Not in this home</h2><p>${absent.length > 0 ? absent.map(escapeHtml).join(', ') : 'This home has every module.'}</p></section>
<section><h2>This build</h2><p>${escapeHtml(BUILD_LABEL)}</p></section>
</div>`;
}
