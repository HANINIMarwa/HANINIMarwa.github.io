import { getSection, initPanels, onSectionChange, openSection } from './panels.js';
import { initTheme } from './theme.js';
import { projects } from './data/projects.js';

function projectCard({ name, url, description, tools }) {
  const item = document.createElement('li');
  item.className = 'project';

  const title = document.createElement('h3');
  if (url) {
    const link = document.createElement('a');
    link.href = url;
    link.textContent = name;
    title.append(link);
  } else {
    title.textContent = name;
  }
  item.append(title);

  const text = document.createElement('p');
  text.textContent = description;
  const toolList = document.createElement('p');
  toolList.className = 'project__tools';
  toolList.textContent = tools;
  item.append(text, toolList);

  if (url) {
    const hint = document.createElement('span');
    hint.className = 'project__hint';
    hint.setAttribute('aria-hidden', 'true');
    hint.textContent = 'View on GitHub';
    item.append(hint);
  }
  return item;
}

initTheme();
document.getElementById('project-list').append(...projects.map(projectCard));
initPanels();

/** Pointing at a label or menu entry, or reaching it with the keyboard, wakes its object. */
function linkLabels(view) {
  for (const trigger of document.querySelectorAll('[data-section]')) {
    const on = () => view.setHighlight(trigger.dataset.section);
    const off = () => view.setHighlight(null);
    trigger.addEventListener('pointerenter', on);
    trigger.addEventListener('pointerleave', off);
    trigger.addEventListener('focus', () => trigger.matches(':focus-visible') && on());
    trigger.addEventListener('blur', off);
  }
}

// Three.js is loaded after the text, so the page can be read straight away.
const container = document.getElementById('scene');
import('./scene/scene.js')
  .then(({ createScene }) => {
    const view = createScene(container, { onSelect: openSection });
    view.setSection(getSection());
    onSectionChange(view.setSection);
    linkLabels(view);
    if (import.meta.env.DEV) window.portfolioScene = view; // used for test captures
  })
  .catch((error) => {
    console.warn('3D scene unavailable, showing the avatar instead.', error);
    container.querySelector('canvas')?.remove();
    container.classList.add('scene--fallback');
  });
