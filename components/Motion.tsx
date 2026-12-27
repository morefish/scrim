'use client';

// The site's motion (Phase 9d; Phase 12, Collin 2026-12-26: "when the pages load and hover states ... and click actions").
// One idea: everything opens from the centre line between the two teams. The animations themselves are in app/globals.css,
// and all of them stop for people who ask for less motion.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { grows, pageOpened, pagePressed, returns } from './grow';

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
  // Not when a pressed match grows into the new page's header, or shrinks back into its row (Phase 12, ./grow.ts): that is the move.
  const [arrive] = useState(() => (shown && !fromHistory ? (back ? (returns() ? undefined : 'in-back') : grows() ? undefined : 'in-fwd') : undefined));
  useEffect(() => { shown = true; back = false; fromHistory = false; pageOpened(); }, []);
  return <main className={arrive}>{children}</main>;
}

/**
 * How a match page arrives, read as it is first drawn: `grow`, from the row or card that was pressed; `open`, from its centre line;
 * or not at all, after the browser's own Back or Forward.
 */
export const arrivalOf = (id: number): 'grow' | 'open' | null => (fromHistory ? null : grows(id) ? 'grow' : 'open');

/** The same for a team, player or event page, by its address. */
export const pageArrival = (href: string): 'grow' | 'open' | null => (fromHistory ? null : pagePressed(href) ? 'grow' : 'open');

/**
 * True while the page opens after a full load: until 2.5 seconds after `ready`, when its matches are in. Not after a page change,
 * and not for what a refresh brings later. What opens reads it once, as it is first drawn.
 */
export function useOpening(ready: boolean): boolean {
  const [opening, setOpening] = useState(() => !shown);
  useEffect(() => {
    if (!opening || !ready) return;
    const t = setTimeout(() => setOpening(false), 2500);
    return () => clearTimeout(t);
  }, [opening, ready]);
  return opening;
}

/**
 * Holds a list's opening until it is scrolled to. Returns the class for the list: `hold` while it waits, then `go`, or nothing
 * when it was drawn without motion (`on` is read once). What waits is hidden by its animation alone, so with less motion, or
 * with no animation at all, everything shows.
 */
export function useArrive(box: RefObject<HTMLElement | null>, on: boolean): '' | 'part hold' | 'part' {
  const [wanted] = useState(on);
  const [here, setHere] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!wanted || here || !el) return;
    const seen = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) setHere(true); }, { rootMargin: '0px 0px -6% 0px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, [box, wanted, here]);
  return wanted ? (here ? 'part' : 'part hold') : '';
}

/** On the big card, which team the mouse is over: that team's logo grows and both step out from the score (`data-lean` in globals.css). */
export const lean = {
  onPointerMove: (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    const b = e.currentTarget.getBoundingClientRect();
    e.currentTarget.dataset.lean = e.clientX < b.left + b.width / 2 ? 'a' : 'b';
  },
  onPointerLeave: (e: PointerEvent<HTMLElement>) => { delete e.currentTarget.dataset.lean; },
};

/**
 * A number in a live score. When it changes, the new number rolls up into the old one's place (`.pop`).
 * `of` names whose score it is (a match and a side): a new `of` is another score, so it shows without rolling.
 */
export function Score({ value, of }: { value: number; of: string }) {
  const [seen, setSeen] = useState({ of, value, was: value, pops: 0 });
  if (seen.of !== of) setSeen({ of, value, was: value, pops: 0 });
  else if (seen.value !== value) setSeen({ of, value, was: seen.value, pops: seen.pops + 1 });
  // A new key each time starts the animation again. They are `<data>` elements, not spans: the score's own styles reach
  // spans inside it (`.big span` is the grey dash between two scores, `.tstat span` the small line under it).
  // The old number is drawn by the style sheet, so it is never read out or copied.
  if (!seen.pops) return <data value={value}>{value}</data>;
  return <data value={value} className="roll" key={seen.pops}><data value={value} className="pop" data-was={seen.was}>{value}</data></data>;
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
export function useGlide(box: RefObject<HTMLElement | null>, watch: string, pressed = '[aria-pressed="true"]'): GlideBox | null {
  const [at, setAt] = useState<GlideBox | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const place = () => {
      const on = el.querySelector<HTMLElement>(`:scope > ${pressed}`);
      setAt((was) => (on ? { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight, go: was !== null } : null));
    };
    place();
    // Fonts arriving, a wider window, or a tab's live count change the sizes.
    const sizes = new ResizeObserver(place);
    sizes.observe(el);
    for (const child of Array.from(el.children)) sizes.observe(child);
    return () => sizes.disconnect();
  }, [box, watch, pressed]);
  return at;
}

/**
 * The marker itself: the dash of the site's mark, under the chosen tab. On its way to another tab it first stretches across to
 * it (its two ends move at different speeds, `data-dir`). The row is marked `glided` while it shows, so the pressed button
 * drops its own. `below`: how far under the button's lower edge it sits.
 */
export function Glide({ at, below = -9 }: { at: GlideBox | null; below?: number }) {
  const from = useRef(0);
  const [dir, setDir] = useState<'on' | 'back'>('on');
  const x = at?.x ?? 0;
  useLayoutEffect(() => { if (x !== from.current) { setDir(x > from.current ? 'on' : 'back'); from.current = x; } }, [x]);
  return at ? <span className={`glide${at.go ? ' go' : ''}`} data-dir={dir} aria-hidden="true" style={{ left: at.x, right: `calc(100% - ${at.x + at.w}px)`, top: at.y + at.h + below }} /> : null;
}
