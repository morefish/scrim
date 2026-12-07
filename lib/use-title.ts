'use client';

import { useLayoutEffect } from 'react';

/**
 * Sets the browser tab's title to "<title> · Scrim" once the page knows what it shows. Null leaves the title alone.
 * The site writes its own plain title a moment after a click from another page, which would undo ours,
 * so the title is put back whenever something changes it.
 * A layout effect, so the watching stops the instant the page is left, before the next page's title is written.
 */
export function useTitle(title: string | null): void {
  useLayoutEffect(() => {
    if (!title) return;
    const wanted = `${title} · Scrim`;
    const apply = () => { if (document.title !== wanted) document.title = wanted; };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [title]);
}
