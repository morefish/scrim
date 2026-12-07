'use client';

// "Hide scores": the visitor's choice not to be told results, for watching later.
// The saved choice is the truth. The attribute on <html> is how the styles see it, and how the first paint
// sees it (app/layout.tsx sets it before anything is drawn).

import { useSyncExternalStore } from 'react';

const KEY = 'noscores';
const listeners = new Set<() => void>();

// The choice, once read. Used alone when the browser refuses storage (some private modes): it then lasts until the tab closes.
let on: boolean | null = null;

function load(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return document.documentElement.hasAttribute('data-noscores'); }
}

function read(): boolean {
  if (on === null) on = load();
  return on;
}

const apply = () => document.documentElement.toggleAttribute('data-noscores', read());

function subscribe(onChange: () => void): () => void {
  // Another tab changed the choice: this tab follows at once, so it does not go on showing scores.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    on = load();
    apply();
    onChange();
  };
  listeners.add(onChange);
  window.addEventListener('storage', onStorage);
  // React can rebuild <html> without this attribute (coming back from an error page). The choice puts it back.
  apply();
  return () => { listeners.delete(onChange); window.removeEventListener('storage', onStorage); };
}

/** True when scores and results must not be shown. False on the server; the page holds no score until it runs in the browser. */
export function useHideScores(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}

export function toggleHideScores(): void {
  on = !read();
  try {
    if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY);
  } catch { /* storage can be blocked: the choice still holds for this tab */ }
  apply();
  for (const fn of listeners) fn();
}
