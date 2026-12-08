'use client';

// Small pieces of motion (Phase 9d, Collin 2026-12-08: "subtle animations ... just to give it a little flare").
// The animations themselves are in app/globals.css, and all of them stop for people who ask for less motion.
// Nothing here moves on the first paint: that is what Lighthouse times, and it would only delay the page.

import { useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';

// Page changes. At first these were view transitions, which animate pictures of the old and new pages. On Collin's
// screen the new page showed squashed for a moment ("a squished version of the page before it loads normally"), never in
// the test browser; a picture of a page this tall is shrunk or cut by some browsers and graphics cards. Now the new page
// itself fades and drifts in, and the old one is simply gone, as before Phase 9d: there is no picture to get wrong.
let shown = false; // a page has been shown in this tab: any later page arrives by a page change, not a first load
let back = false; // the page change under way returns to the scores
let fromHistory = false; // the page change under way is the browser's own Back or Forward: no animation, as before
if (typeof window !== 'undefined') window.addEventListener('popstate', () => { fromHistory = true; });

/** Called by what leads back to the scores ("Scores", the logo, a game tab on another page), so the next page arrives from the left. */
export const goingBack = (): void => { back = true; };

/**
 * A page's main content. After a page change it fades and drifts in: from the right going forward, from the left going
 * back to the scores. The first load does not animate (it is what Lighthouse times), nor do the browser's own Back and
 * Forward. The game tabs sit outside it, so they stay put. CSS: `main.in-fwd`, `main.in-back`.
 */
export function Main({ children }: { children: ReactNode }) {
  // Read once, when this page arrives. (No changes here: React may call this twice while it is being developed.)
  const [arrive] = useState(() => (shown && !fromHistory ? (back ? 'in-back' : 'in-fwd') : undefined));
  useEffect(() => { shown = true; back = false; fromHistory = false; }, []);
  return <main className={arrive}>{children}</main>;
}

/**
 * A number in a live score. When it changes it swells and glows for a moment (`.pop`).
 * `of` names whose score it is (a match and a side): a new `of` is another score, so it shows without a pop.
 */
export function Score({ value, of }: { value: number; of: string }) {
  const [seen, setSeen] = useState({ of, value, pops: 0 });
  if (seen.of !== of) setSeen({ of, value, pops: 0 });
  else if (seen.value !== value) setSeen({ of, value, pops: seen.pops + 1 });
  // A new key each time starts the animation again. It is a `<data>` element, not a span: the score's own styles reach
  // spans inside it (`.big span` is the grey dash between two scores, `.tstat span` the small line under it).
  return <data value={value} className={seen.pops ? 'pop' : undefined} key={seen.pops}>{value}</data>;
}

/**
 * True once `pick` has changed after it was first known. Lists use it to fade in what arrives after the visitor picks
 * another day or game, and never on the first load. `null` means "not known yet" (the visitor's clock, before it runs).
 */
export function useMoved(pick: string | null): boolean {
  const [first, setFirst] = useState(pick);
  const [moved, setMoved] = useState(false);
  if (!moved && pick !== first) {
    if (first === null) setFirst(pick);
    else setMoved(true);
  }
  return moved;
}

/** The style that staggers the `n`th item of a list fading in (`.enter` in globals.css), or nothing. */
export const enterStyle = (on: boolean, n: number): { className?: string; style?: CSSProperties } =>
  on ? { className: 'enter', style: { '--i': n } as CSSProperties } : {};

export interface GlideBox { x: number; y: number; w: number; h: number; go: boolean }

/**
 * Where the highlight behind the pressed button of a row (`aria-pressed="true"`, a direct child of `box`) should sit.
 * Null until it is measured, so the button keeps its own highlight until then. `go` turns the glide on from the second
 * placing, so the first one does not slide in from nowhere. `watch` changes whenever the pressed button or the row may have.
 */
export function useGlide(box: RefObject<HTMLElement | null>, watch: string): GlideBox | null {
  const [at, setAt] = useState<GlideBox | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const place = () => {
      const on = el.querySelector<HTMLElement>(':scope > [aria-pressed="true"]');
      setAt((was) => (on ? { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight, go: was !== null } : null));
    };
    place();
    // Fonts arriving, a wider window, or a tab's live count change the sizes.
    const sizes = new ResizeObserver(place);
    sizes.observe(el);
    for (const child of Array.from(el.children)) sizes.observe(child);
    return () => sizes.disconnect();
  }, [box, watch]);
  return at;
}

/** The highlight itself. The row is marked `glided` while it shows, so the pressed button drops its own highlight. */
export const Glide = ({ at }: { at: GlideBox | null }) =>
  at ? <span className={`glide${at.go ? ' go' : ''}`} aria-hidden="true" style={{ width: at.w, height: at.h, transform: `translate(${at.x}px, ${at.y}px)` }} /> : null;
