'use client';

// Keeps the follow list in the browser's own storage. No account, nothing sent to a server.
// Every part of the page that reads it updates at once, including other open tabs.

import { useSyncExternalStore } from 'react';
import { NOTHING, parse, type Following } from './following';

/**
 * Switched off for now (Collin, Phase 11, 2026-12-16: "Remove the favoriting feature entirely from the site for now").
 * Every page still asks useFollowing(), which answers an empty list: nothing is put first, and no star is marked.
 * The stars and Follow buttons draw nothing (components/Follow.tsx). A list saved earlier stays in the browser, unread
 * and unchanged. app/layout.tsx still reads it before the first paint, for the Your teams card, which is off too.
 * To bring it back: set this to true, and set FOLLOWING in scripts/browser-check.mjs to true.
 */
export const FOLLOWING = false;

const KEY = 'following';
const listeners = new Set<() => void>();

// The last text read, and what it parsed to. Reading must hand back the same object until the text changes.
let seenText: string | null = null;
let seen: Following = NOTHING;
// Used only when the browser refuses storage (some private modes). The list then lasts until the tab closes.
let memory: string | null = null;
let blocked = false;

function read(): Following {
  if (!FOLLOWING) return NOTHING;
  let text = memory;
  if (!blocked) {
    try { text = localStorage.getItem(KEY); } catch { blocked = true; }
  }
  if (text !== seenText) { seenText = text; seen = parse(text); }
  return seen;
}

// The home page's "Your teams" card is drawn at its final height before the saved list is read, and its first-visit text
// is hidden for someone who follows a team. app/layout.tsx tells the styles how, before anything is drawn: "data-mine" and
// two heights on <html>. This keeps all three true after a follow or an unfollow, so coming back to the home page from
// another page starts right too. The sums are the same as in app/layout.tsx: change both together.
function mark(): void {
  const f = read();
  const n = f.teams.length + f.players.length;
  const root = document.documentElement;
  root.toggleAttribute('data-mine', n > 0);
  if (n) root.style.setProperty('--tph', `${n > 7 ? 439 : n * 65 + 8}px`);
  else root.style.removeProperty('--tph');
  if (!n && f.events.length) root.style.setProperty('--tpe', `${31 + 65 * f.events.length}px`);
  else root.style.removeProperty('--tpe');
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { mark(); onChange(); } };
  listeners.add(onChange);
  window.addEventListener('storage', onStorage);
  mark();
  return () => { listeners.delete(onChange); window.removeEventListener('storage', onStorage); };
}

/** The follow list. Empty on the server and for the first paint, then the saved list. */
export const useFollowing = (): Following => useSyncExternalStore(subscribe, read, () => NOTHING);

/** Changes the follow list and saves it. Pass a function from the current list to the new one. */
export function changeFollowing(change: (now: Following) => Following): void {
  if (!FOLLOWING) return;
  const before = read();
  const after = change(before);
  // A change that hands back the very same list changed nothing: nothing to save, nobody to tell.
  if (after === before) return;
  const text = JSON.stringify(after);
  memory = text;
  if (!blocked) {
    try { localStorage.setItem(KEY, text); } catch { blocked = true; }
  }
  mark();
  for (const fn of listeners) fn();
}
