// Tiny hash router so every report page has a shareable link (e.g. #/overview?course=ISYS2101).
import { useSyncExternalStore } from 'react';

function parse() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [page, query = ''] = raw.split('?');
  const params = Object.fromEntries(new URLSearchParams(query));
  return { page: page || '', params };
}

let current = parse();
const listeners = new Set();
window.addEventListener('hashchange', () => {
  current = parse();
  listeners.forEach((l) => l());
  window.scrollTo({ top: 0 });
});

export function navigate(page, params = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '')).toString();
  window.location.hash = `/${page}${q ? `?${q}` : ''}`;
}

export function useRoute() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => current);
}
