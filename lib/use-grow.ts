'use client';

import { useCallback, useState } from 'react';

const [FIRST, STEP, AHEAD] = [10, 5, 200];
// How far each list had grown in this tab. A page come back to is as tall as it was left, so it returns to the same place.
const grown = new Map<string, number>();

/**
 * A long list starts with 10 rows, and 5 more join each time its end scrolls near (Collin, 2026-12-28), with no "Show all" button.
 * Gives how many rows to draw, and a ref for an empty element put after the last drawn row while rows are left.
 * Rows join while that element is within 200px below the screen, so they are drawn before they are seen and nothing on the
 * screen moves. Each new ref watches afresh: a browser reports a watched element once at the start, so the list keeps
 * growing for as long as its end stays near.
 * `key` names the list. It is read once: another list needs a component of its own.
 */
export function useGrow(total: number, key: string): [number, (el: Element | null) => (() => void) | undefined] {
  const [count, setCount] = useState(() => grown.get(key) ?? FIRST);
  const end = useCallback(
    (el: Element | null) => {
      if (!el) return undefined;
      const watch = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { grown.set(key, count + STEP); setCount(count + STEP); } }, { rootMargin: `0px 0px ${AHEAD}px 0px` });
      watch.observe(el);
      return () => watch.disconnect();
    },
    [count, key],
  );
  return [Math.min(count, total), end];
}
