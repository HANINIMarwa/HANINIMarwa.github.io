// One section open at a time. The address bar is the source of truth:
// "#projects" means the Projects panel is open, no hash means the island.
//
// Opening a panel adds one history entry and switching replaces it, so the
// browser Back button always closes the panel.
const HOME_TITLE = document.title;
const CLICK_TOLERANCE = 6; // pixels; more than that is a drag on the island

const CLOSE_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h3v3H2zM4 4h3v3H4zM6 6h4v4H6zM9 9h3v3H9zM11 11h3v3h-3zM11 2h3v3h-3zM9 4h3v3H9zM4 9h3v3H4zM2 11h3v3H2z"/></svg>';

const listeners = new Set();
let current = null;
let openFromScene = null;

/** Calls `callback(id)` when a section opens, and `callback(null)` back on the island. */
export function onSectionChange(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

/** Opens a section from the 3D scene, as a click on its label would. */
export function openSection(id) {
  openFromScene?.(id);
}

export function getSection() {
  return current;
}

export function initPanels() {
  const panels = new Map([...document.querySelectorAll('.panel')].map((panel) => [panel.id, panel]));
  const triggers = [...document.querySelectorAll('[data-section]')];
  const homeUrl = () => location.pathname + location.search;
  const sectionInUrl = () => {
    const id = location.hash.slice(1);
    return panels.has(id) ? id : null;
  };

  let opener = null; // gets the focus back when the panel closes
  let goingBack = false; // history.back() is not immediate
  let openNext = null;

  function show(id) {
    if (id === current) return;
    const previous = current;
    current = id;

    panels.get(previous)?.classList.remove('is-open');
    document.documentElement.classList.toggle('has-panel', Boolean(id));
    for (const trigger of triggers) {
      const isCurrent = trigger.dataset.section === id;
      if (trigger.matches('button')) trigger.setAttribute('aria-expanded', String(isCurrent));
      else if (isCurrent) trigger.setAttribute('aria-current', 'true');
      else trigger.removeAttribute('aria-current');
    }

    if (id) {
      const panel = panels.get(id);
      panel.classList.add('is-open');
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
      document.title = `${panel.querySelector('h2').textContent} | Marwa HANINI`;
    } else {
      document.title = HOME_TITLE;
      (opener ?? document.querySelector(`.label[data-section="${previous}"]`))?.focus({ preventScroll: true });
      opener = null;
    }
    listeners.forEach((callback) => callback(id));
  }

  function open(id) {
    if (goingBack) {
      openNext = id;
      return;
    }
    if (id === current) return;
    if (current) history.replaceState(history.state, '', `#${id}`);
    else history.pushState({ fromIsland: true }, '', `#${id}`);
    show(id);
  }

  openFromScene = (id) => {
    opener = document.querySelector(`.label[data-section="${id}"]`);
    open(id);
  };

  function close() {
    if (!current) return;
    const cameFromIsland = history.state?.fromIsland;
    show(null);
    if (cameFromIsland) {
      goingBack = true;
      history.back();
    } else {
      history.replaceState(null, '', homeUrl());
    }
  }

  addEventListener('popstate', () => {
    goingBack = false;
    show(sectionInUrl());
    if (openNext) {
      const id = openNext;
      openNext = null;
      open(id);
    }
  });

  for (const trigger of triggers) {
    if (trigger.matches('button')) {
      trigger.setAttribute('aria-expanded', 'false');
      trigger.setAttribute('aria-controls', trigger.dataset.section);
    }
    trigger.addEventListener('click', (event) => {
      // Leave "open in a new tab" to the browser
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      opener = trigger;
      open(trigger.dataset.section);
    });
  }

  for (const [id, panel] of panels) {
    panel.setAttribute('role', 'dialog');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'panel__close';
    button.setAttribute('aria-label', `Close ${panel.querySelector('h2').textContent}`);
    button.innerHTML = CLOSE_ICON;
    button.addEventListener('click', close);
    panels.get(id).prepend(button);
  }

  addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  // A click outside closes, but turning the island does not
  let pressed = null;
  addEventListener('pointerdown', (event) => (pressed = { x: event.clientX, y: event.clientY }), true);
  addEventListener('click', (event) => {
    if (!current || event.target.closest('.panel, .theme-toggle, [data-section]')) return;
    const moved = pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y);
    if (!moved || moved < CLICK_TOLERANCE) close();
  });

  // Shared link such as /#projects: put the island behind it, so Back closes the panel
  const first = sectionInUrl();
  if (first && !history.state?.fromIsland) {
    history.replaceState(null, '', homeUrl());
    history.pushState({ fromIsland: true }, '', `#${first}`);
  }
  show(first);
}
