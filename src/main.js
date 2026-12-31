import { initTheme } from './theme.js';
import { projects } from './data/projects.js';

function projectCard({ name, url, description }) {
  const item = document.createElement('li');
  item.className = 'project';

  const title = document.createElement('h3');
  const link = document.createElement('a');
  link.href = url;
  link.textContent = name;
  title.append(link);
  item.append(title);

  if (description) {
    const text = document.createElement('p');
    text.textContent = description;
    item.append(text);
  }

  const hint = document.createElement('span');
  hint.className = 'project__hint';
  hint.setAttribute('aria-hidden', 'true');
  hint.textContent = 'View on GitHub';
  item.append(hint);
  return item;
}

initTheme();
document.getElementById('project-list').append(...projects.map(projectCard));
