'use client';

import { useLayoutEffect } from 'react';

/**
 * The tab title for a page, as the browser keeps it: `document.title` reads back with spaces, tabs and line breaks trimmed
 * and collapsed. The hook below compares against it, so it has to be in that form already. Fixed 2026-12-17: a player
 * named " emptiness死" (a leading space) never matched, and the hook set the title again on every change it made itself,
 * forever, which froze the page.
 */
export function tabTitle(title: string): string {
  return `${title} · Scrim`.replace(/[\t\n\f\r ]+/g, ' ').trim();
}

/**
 * Sets the browser tab's title to "<title> · Scrim" once the page knows what it shows. Null leaves the title alone.
 * The site writes its own plain title a moment after a click from another page, which would undo ours,
 * so the title is put back whenever something changes it.
 * A layout effect, so the watching stops the instant the page is left, before the next page's title is written.
 */
export function useTitle(title: string | null): void {
  useLayoutEffect(() => {
    if (!title) return;
    const wanted = tabTitle(title);
    const apply = () => { if (document.title !== wanted) document.title = wanted; };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [title]);
}
