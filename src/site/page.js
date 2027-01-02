// What every page can do: collapse the menu, change the theme, close the list of problems, and pass on the chosen room.
(() => {
  const root = document.documentElement;

  /** @param {string} key @param {string} value '' forgets it. */
  function store(key, value) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch { /* The choice then holds for this page only. */ }
  }

  const button = document.querySelector('.menu-button');
  const showMenu = () => button?.setAttribute('aria-expanded', String(root.dataset.menu !== 'collapsed'));
  button?.addEventListener('click', () => {
    root.dataset.menu = root.dataset.menu === 'collapsed' ? 'open' : 'collapsed';
    store('domuspec-menu', root.dataset.menu);
    showMenu();
  });
  showMenu();

  const themes = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('[data-set-theme]')]);
  const showTheme = () => themes.forEach(t => t.setAttribute('aria-pressed', String(t.dataset.setTheme === (root.dataset.theme ?? ''))));
  for (const choice of themes) {
    choice.addEventListener('click', () => {
      const theme = choice.dataset.setTheme ?? '';
      if (theme) root.dataset.theme = theme;
      else delete root.dataset.theme;
      store('domuspec-theme', theme);
      showTheme();
    });
  }
  showTheme();

  const problems = document.querySelector('.problems');
  document.addEventListener('click', event => { if (!problems?.contains(/** @type {Node} */ (event.target))) problems?.removeAttribute('open'); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') problems?.removeAttribute('open'); });

  // A page without a plan passes the room on as it came. With a plan, client.js does it.
  if (!document.getElementById('plan-data') && location.hash.startsWith('#loc-')) {
    for (const link of document.querySelectorAll('.menu a')) link.setAttribute('href', `${link.getAttribute('href')}${location.hash}`);
  }
})();
