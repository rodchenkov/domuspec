// Connects the items of a page with the rooms on the plan. One thing is chosen at a time, and the address says which.
(() => {
  const data = document.getElementById('plan-data');
  if (!data) return;

  /** @type {{ links: Record<string, { shapes: string[], notes: string[], parts?: string[], room?: string }>, names: Record<string, string> }} */
  const { links, names } = JSON.parse(data.textContent ?? '');
  /** @param {string} selector */
  const all = selector => /** @type {HTMLElement[]} */ ([...document.querySelectorAll(selector)]);
  const items = all('[data-item]');
  const shapes = [...document.querySelectorAll('.plan [data-cell-id^="loc-"]')];
  const plans = /** @type {SVGSVGElement[]} */ ([...document.querySelectorAll('svg.plan')]).map(addHighlight);
  const floors = all('[data-floor-of]');
  const switches = all('[data-floor]');
  const entries = all('.menu a').map(link => ({ link, page: link.getAttribute('href')?.split('#')[0] ?? '' }));
  const details = all('[data-details-of]');
  const abouts = all('[data-about]');
  // Only the page of the walls has these. Those of rooms without walls are hidden until their room is chosen.
  const sections = all('[data-walls-of]');
  const hiddenAtFirst = new Set(sections.filter(s => s.hidden));
  const note = document.getElementById('plan-note');
  const clear = document.getElementById('plan-chosen');
  let chosen = '';

  /** @param {string} id The address can name anything, also something like "constructor". */
  const linkOf = id => Object.hasOwn(links, id) ? links[id] : undefined;
  /** @param {string} id */
  const isKnown = id => linkOf(id) !== undefined || Object.hasOwn(names, id);
  /** @param {Element} shape */
  const idOf = shape => shape.getAttribute('data-cell-id') ?? '';

  /** @param {string} id An item, a room, or '' for nothing. */
  function show(id) {
    chosen = id;
    const link = linkOf(id);
    const highlighted = new Set(link ? link.shapes : [id]);
    const marked = link ? new Set([id]) : itemsOf(id);

    for (const shape of shapes) {
      shape.classList.toggle('is-highlighted', highlighted.has(idOf(shape)));
      shape.setAttribute('aria-pressed', String(highlighted.has(idOf(shape))));
    }
    for (const draw of plans) draw();
    for (const item of items) {
      const isMarked = marked.has(item.dataset.item ?? '');
      item.classList.toggle('is-selected', isMarked);
      item.setAttribute('aria-pressed', String(isMarked));
    }
    for (const part of details) {
      const isOpen = part.dataset.detailsOf === id || contains(part, id);
      part.classList.toggle('is-shown', isOpen);
      items.find(i => i.dataset.item === part.dataset.detailsOf)?.setAttribute('aria-expanded', String(isOpen));
    }
    for (const about of abouts) about.classList.toggle('is-shown', about.dataset.about === id);
    document.documentElement.classList.toggle('has-choice', id !== '');
    document.documentElement.classList.toggle('has-room', id !== '' && !link);
    for (const section of sections) section.hidden = id ? !isAbout(section, id) : hiddenAtFirst.has(section);

    showFloors(highlighted);
    const isSilent = id && !link && items.length > 0 && marked.size === 0 && !sections.some(s => isAbout(s, id));
    const name = items.find(i => i.dataset.item === id)?.dataset.name ?? id;
    if (note) note.textContent = link ? [link.shapes.length > 0 ? `Rooms of '${name}'.` : '', ...link.notes].filter(Boolean).join(' ') : isSilent ? 'Nothing is recorded for this room itself.' : '';
    if (clear) {
      clear.hidden = !id || link !== undefined;
      clear.textContent = id && !link ? names[id] ?? id : '';
      clear.setAttribute('aria-label', `${clear.textContent}: clear the choice`);
    }
    const room = link ? link.room : id;
    for (const { link: entry, page } of entries) entry.setAttribute('href', room ? `${page}#${room}` : page);
  }

  /** The items that have this room, and those that hold one of them. @param {string} room */
  function itemsOf(room) {
    const own = Object.entries(links).filter(([, link]) => !link.parts && link.shapes.includes(room)).map(([id]) => id);
    return new Set([...own, ...Object.entries(links).filter(([, link]) => link.parts?.some(part => own.includes(part))).map(([id]) => id)]);
  }

  /** @param {HTMLElement} part @param {string} id An item. */
  const contains = (part, id) => items.some(i => i.dataset.item === id && part.contains(i));
  /** @param {HTMLElement} section @param {string} id A room, or a wall in it. */
  const isAbout = (section, id) => section.dataset.wallsOf === id || contains(section, id);

  /** The visible floor stays when it has something chosen. @param {Set<string>} highlighted */
  function showFloors(highlighted) {
    const withChoice = floors.filter(floor => shapes.some(shape => floor.contains(shape) && highlighted.has(idOf(shape))));
    for (const button of switches) {
      const isMarked = withChoice.some(f => f.dataset.floorOf === button.dataset.floor);
      button.classList.toggle('has-chosen', isMarked);
      if (isMarked) button.setAttribute('aria-label', `${button.textContent}, has chosen rooms`);
      else button.removeAttribute('aria-label');
    }
    const visible = floors.find(f => f.classList.contains('is-shown'));
    showFloor((visible && withChoice.includes(visible) ? visible : withChoice[0] ?? visible)?.dataset.floorOf);
  }

  /** @param {string | undefined} id */
  function showFloor(id) {
    for (const floor of floors) floor.classList.toggle('is-shown', floor.dataset.floorOf === id);
    for (const button of switches) button.setAttribute('aria-pressed', String(button.dataset.floor === id));
  }

  /** The same one again clears the choice. @param {string} id */
  function choose(id) {
    show(id === chosen ? '' : id);
    // No new step in the history: "Back" leads to the previous section.
    history.replaceState(null, '', `${location.pathname}${location.search}${chosen ? `#${chosen}` : ''}`);
  }

  function readAddress() {
    const id = location.hash.slice(1);
    show(isKnown(id) ? id : '');
    if (linkOf(id)) items.find(i => i.dataset.item === id)?.scrollIntoView({ block: 'start' });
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
        for (const name of ['tabindex', 'role', 'aria-label', 'aria-pressed']) element.removeAttribute(name);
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

  for (const item of items) {
    item.addEventListener('click', () => {
      choose(item.dataset.item ?? '');
      // Where the plan does not stay in view, showing it would take away what was just opened.
      const card = document.querySelector('.plan-card');
      if (!card || getComputedStyle(card).position !== 'sticky') return;
      (document.querySelector('.plan .is-highlighted') ?? (note?.textContent ? note : null))?.scrollIntoView({ block: 'nearest' });
    });
  }
  for (const shape of shapes) {
    shape.setAttribute('tabindex', '0');
    shape.setAttribute('role', 'button');
    shape.setAttribute('aria-label', names[idOf(shape)] ?? idOf(shape));
    shape.addEventListener('click', () => choose(idOf(shape)));
    shape.addEventListener('keydown', event => {
      const { key } = /** @type {KeyboardEvent} */ (event);
      if (key !== 'Enter' && key !== ' ') return;
      event.preventDefault();
      choose(idOf(shape));
    });
  }
  for (const button of switches) button.addEventListener('click', () => showFloor(button.dataset.floor));
  clear?.addEventListener('click', () => choose(chosen));
  window.addEventListener('hashchange', readAddress);
  readAddress();
})();
