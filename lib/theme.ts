'use client';

// Dark or light. The choice lives on the <html> element and in the browser's storage.
// A small script in the page head applies the stored choice before the first paint.

import { useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const read = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => 'dark');
}

export function toggleTheme(): void {
  const next: Theme = read() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* storage can be blocked; the switch still works for this visit */ }
  for (const fn of listeners) fn();
}
