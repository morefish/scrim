'use client';

import { useEffect, useState, type RefObject } from 'react';

// How far outside the screen a picture starts to load. The browser's own lazy loading starts 1,250 to 2,500 pixels away, which on a
// phone was the whole schedule: 41 logos of 200px, over half the page's weight, racing with the first card (Phase 12, speed).
// A wide screen shows more rows and is scrolled in bigger steps, on a faster line: there it starts further away, or logos come late.
const ahead = () => (innerWidth < 768 ? '600px 200px' : '1400px 200px');

const seen = new Set<string>();
const waiting = new Map<Element, () => void>();
let watch: IntersectionObserver | null = null;

/** True once the element is on or near the screen, and from the first frame for a picture (`url`) the page has already asked for. `now` skips the wait. */
export function useNear(box: RefObject<Element | null>, url: string, now = false): boolean {
  const [near, setNear] = useState(() => now || seen.has(url));
  useEffect(() => {
    const el = box.current;
    if (near) { seen.add(url); return; }
    if (!el) return;
    watch ??= new IntersectionObserver((all) => {
      for (const e of all) if (e.isIntersecting) waiting.get(e.target)?.();
    }, { rootMargin: ahead() });
    waiting.set(el, () => setNear(true));
    watch.observe(el);
    return () => { waiting.delete(el); watch?.unobserve(el); };
  }, [box, url, near]);
  return near;
}
