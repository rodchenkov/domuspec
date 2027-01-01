// Connects the items of a module with the rooms on the plan. One thing is selected at a time.
(() => {
  const data = document.getElementById('plan-links');
  const status = document.getElementById('plan-note');
  if (!data || !status) return;
  const note = status;

  /** @type {Record<string, { shapes: string[], notes: string[] }>} */
  const links = JSON.parse(data.textContent ?? '{}');
  const items = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('[data-item]')]);
  const rooms = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('[data-room]')]);
  const shapes = [...document.querySelectorAll('.plan [data-cell-id^="loc-"]')];
  let selected = '';

  /** @param {string} id An item or a location. The same one again clears the selection. */
  function select(id) {
    selected = id === selected ? '' : id;
    const link = links[selected];
    const highlighted = new Set(link ? link.shapes : [selected]);
    const chosen = new Set(link ? [selected] : items.map(i => i.dataset.item ?? '').filter(i => links[i]?.shapes.includes(selected)));

    for (const shape of shapes) shape.classList.toggle('is-highlighted', highlighted.has(shape.getAttribute('data-cell-id') ?? ''));
    for (const item of items) mark(item, chosen.has(item.dataset.item ?? ''));
    for (const room of rooms) mark(room, highlighted.has(room.dataset.room ?? ''));
    note.textContent = link ? link.notes.join(' ') : selected && chosen.size === 0 ? 'Nothing is recorded for this room.' : '';
  }

  /** @param {HTMLElement} button @param {boolean} on */
  function mark(button, on) {
    button.classList.toggle('is-selected', on);
    button.setAttribute('aria-pressed', String(on));
  }

  for (const button of [...items, ...rooms]) {
    button.addEventListener('click', () => {
      select(button.dataset.item ?? button.dataset.room ?? '');
      (document.querySelector('.plan .is-highlighted') ?? (note.textContent ? note : null))?.scrollIntoView({ block: 'nearest' });
    });
  }
  for (const shape of shapes) shape.addEventListener('click', () => select(shape.getAttribute('data-cell-id') ?? ''));
})();
