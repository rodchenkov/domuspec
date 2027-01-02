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
  const plans = /** @type {SVGSVGElement[]} */ ([...document.querySelectorAll('svg.plan')]).map(addHighlight);
  // Only the page of the walls has these. Those of rooms without walls are hidden until their room is selected.
  const sections = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('[data-walls-of]')]);
  const hiddenAtFirst = new Set(sections.filter(s => s.hidden));
  let selected = '';

  /** @param {string} id An item or a location. The same one again clears the selection. */
  function select(id) {
    selected = id === selected ? '' : id;
    const link = links[selected];
    const highlighted = new Set(link ? link.shapes : [selected]);
    const chosen = new Set(link ? [selected] : items.map(i => i.dataset.item ?? '').filter(i => links[i]?.shapes.includes(selected)));

    for (const shape of shapes) shape.classList.toggle('is-highlighted', highlighted.has(shape.getAttribute('data-cell-id') ?? ''));
    for (const draw of plans) draw();
    for (const item of items) mark(item, chosen.has(item.dataset.item ?? ''));
    for (const room of rooms) mark(room, highlighted.has(room.dataset.room ?? ''));
    for (const section of sections) section.hidden = selected ? !isAbout(section, selected) : hiddenAtFirst.has(section);
    const isSilent = selected && chosen.size === 0 && !sections.some(s => isAbout(s, selected));
    note.textContent = link ? link.notes.join(' ') : isSilent ? 'Nothing is recorded for this room.' : '';
  }

  /** @param {HTMLElement} section @param {string} id A room, or a wall in it. */
  function isAbout(section, id) {
    return section.dataset.wallsOf === id || items.some(i => i.dataset.item === id && section.contains(i));
  }

  /**
   * Adds a coloured layer above everything on a plan, so that furniture cannot hide the highlight. Its mask lets the colour
   * through only where a selected room is not covered by another room.
   * @param {SVGSVGElement} plan @param {number} index
   */
  function addHighlight(plan, index) {
    const { x, y, width, height } = plan.viewBox.baseVal;
    /** @param {string} name @param {Record<string, string | number>} attributes */
    const create = (name, attributes) => {
      const element = document.createElementNS('http://www.w3.org/2000/svg', name);
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
      return element;
    };
    const area = { x, y, width, height };
    const mask = create('mask', { id: `highlight-${index}`, maskUnits: 'userSpaceOnUse', ...area });
    plan.append(mask, create('rect', { class: 'highlight', mask: `url(#highlight-${index})`, ...area }));

    const own = shapes.filter(shape => plan.contains(shape));
    return () => mask.replaceChildren(...own.map(shape => {
      const copy = /** @type {Element} */ (shape.cloneNode(true));
      for (const element of [copy, ...copy.querySelectorAll('[data-cell-id]')]) {
        element.removeAttribute('data-cell-id');
        element.classList.remove('is-highlighted');
      }
      let transform = '';
      for (let parent = shape.parentElement; parent && parent !== /** @type {Element} */ (plan); parent = parent.parentElement) {
        transform = `${parent.getAttribute('transform') ?? ''} ${transform}`;
      }
      const group = create('g', { transform: transform.trim(), class: shape.classList.contains('is-highlighted') ? 'is-open' : '' });
      group.append(copy);
      return group;
    }));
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
