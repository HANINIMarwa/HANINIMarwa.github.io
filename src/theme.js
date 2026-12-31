// Light/dark theme. The inline script in index.html sets the initial value;
// this module handles the button, the saved choice and system changes.
const KEY = 'theme';
const PAGE_COLOR = { light: '#fff1e4', dark: '#1e1220' };
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set();

function savedTheme() {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null; // storage can be blocked (private browsing, strict settings)
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // The theme still changes, it is just not remembered.
  }
}

export function getTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** Calls `callback(theme)` on every change. The 3D scene uses this. */
export function onThemeChange(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function apply(theme) {
  const changed = theme !== getTheme();
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = PAGE_COLOR[theme];
  document
    .getElementById('theme-toggle')
    .setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  if (changed) listeners.forEach((callback) => callback(theme));
}

export function initTheme() {
  apply(getTheme());

  document.getElementById('theme-toggle').addEventListener('click', () => {
    const next = getTheme() === 'dark' ? 'light' : 'dark';
    saveTheme(next);
    apply(next);
  });

  // Follow the system until the visitor makes a choice.
  systemDark.addEventListener('change', (event) => {
    if (!savedTheme()) apply(event.matches ? 'dark' : 'light');
  });
}
