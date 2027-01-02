// Runs in the head, before anything is drawn, so that the page does not flash in another theme or with another menu.
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  /** @param {string} key A browser can refuse to store anything. */
  const stored = key => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const theme = stored('domuspec-theme');
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  const menu = stored('domuspec-menu');
  root.dataset.menu = menu === 'open' || menu === 'collapsed' ? menu : matchMedia('(max-width: 1100px)').matches ? 'collapsed' : 'open';
})();
