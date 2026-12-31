import { initPanels } from './panels.js';
import { initTheme } from './theme.js';
import { projects } from './data/projects.js';

function projectCard({ name, url, description, tools }) {
  const item = document.createElement('li');
  item.className = 'project';

  const title = document.createElement('h3');
  const link = document.createElement('a');
  link.href = url;
  link.textContent = name;
  title.append(link);
  item.append(title);

  const text = document.createElement('p');
  text.textContent = description;
  const toolList = document.createElement('p');
  toolList.className = 'project__tools';
  toolList.textContent = tools;
  item.append(text, toolList);


  const hint = document.createElement('span');
  hint.className = 'project__hint';
  hint.setAttribute('aria-hidden', 'true');
  hint.textContent = 'View on GitHub';
  item.append(hint);
  return item;
}

initTheme();
document.getElementById('project-list').append(...projects.map(projectCard));
initPanels();

// Three.js is loaded after the text, so the page can be read straight away.
const container = document.getElementById('scene');
import('./scene/scene.js')
  .then(({ createScene }) => {
    const view = createScene(container);
    if (import.meta.env.DEV) window.portfolioScene = view; // used for test captures
  })
  .catch((error) => {
    console.warn('3D scene unavailable, showing the avatar instead.', error);
    container.querySelector('canvas')?.remove();
    container.classList.add('scene--fallback');
  });
