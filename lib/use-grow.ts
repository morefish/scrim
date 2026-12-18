'use client';

import { useCallback, useState } from 'react';

/**
 * A long list that grows as its end scrolls near, in place of a "Show all" button (Collin, 2026-12-17).
 * Gives how many rows to draw, and a ref for an empty element put after the last drawn row while rows are left.
 * Rows join `step` at a time while that element is within `ahead` pixels below the screen, so they are drawn before
 * they are seen and nothing on the screen moves. Each new ref watches afresh: a browser reports a watched element
 * once at the start, so the list keeps growing for as long as its end stays near.
 */
export function useGrow(total: number, first: number, step = 10, ahead = 600): [number, (el: Element | null) => (() => void) | undefined] {
  const [count, setCount] = useState(first);
  const end = useCallback(
    (el: Element | null) => {
      if (!el) return undefined;
      const watch = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setCount((c) => c + step); }, { rootMargin: `0px 0px ${ahead}px 0px` });
      watch.observe(el);
      return () => watch.disconnect();
    },
    // A new ref after each growth, so the end is looked at again where it now is.
    [count, step, ahead],
  );
  return [Math.min(count, total), end];
}
