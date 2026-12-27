// The move into a match page and back (Phase 12, step 4; Collin, 2026-12-26: "I also like the animation when transitioning to the
// match page"). The row or card that was pressed grows into the page's header: its logos, names and score travel to their new places.
// "All matches" shrinks the header back into it.
//
// It moves the page's own elements, never pictures of the page: view transitions showed a squashed page on Collin's screen
// (Phase 9d, Motion.tsx). On the way back the element that shrinks is a copy of the header, laid over the scores.
// With less motion asked for, or when anything is missing, the page simply changes.

import type { Match } from '../lib/types';

interface Box { x: number; y: number; h: number; font: number }
interface Boxes { left: number; right: number; x: number; y: number; h: number; parts: Record<string, Box | undefined> }

// The same seven things in a row (components/MatchRow.tsx, Mini.tsx), the featured card (LiveSection.tsx) and the header (MatchView.tsx).
const PARTS: Record<string, string> = {
  logoA: '.la .lg, .wa .lg', nameA: '.na > span:first-child, .wa :is(h2, h3)', scoreA: '.sa, .big:not(.time) b:first-of-type',
  dash: '.d, .big .dash', time: '.time, .big.time',
  scoreB: '.sb, .big:not(.time) b:last-of-type', nameB: '.nb > span:first-child, .wb :is(h2, h3)', logoB: '.lb .lg, .wb .lg',
};

let pressed: { m: Match; from: Boxes } | null = null; // until the match page has opened
let leaving: { id: number; ghost: HTMLElement | null } | null = null; // until the scores have opened
let homeY: number | null = null; // how far down the scores were when a match was opened from them

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function measure(card: Element): Boxes {
  const parts: Boxes['parts'] = {};
  for (const [part, where] of Object.entries(PARTS)) {
    const el = card.querySelector(where);
    const b = el?.getBoundingClientRect();
    if (el && b?.width) parts[part] = { x: b.left + b.width / 2, y: b.top + b.height / 2, h: b.height, font: parseFloat(getComputedStyle(el).fontSize) };
  }
  const b = card.getBoundingClientRect();
  return { left: b.left, right: b.right, x: b.left + b.width / 2, y: b.top + b.height / 2, h: b.height, parts };
}

/** Plays `head` from the place and size of the small one, or back to it. */
function morph(head: HTMLElement, small: Boxes, back: boolean): Animation[] {
  const big = measure(head);
  const how: KeyframeAnimationOptions = {
    duration: back ? 400 : 520, easing: back ? 'cubic-bezier(.5,0,.15,1)' : 'cubic-bezier(.3,.9,.2,1)', fill: 'both', direction: back ? 'reverse' : 'normal',
  };
  const all: Animation[] = [];
  const run = (el: Element | null, frames: Keyframe[]) => { if (el) all.push(el.animate(frames, how)); };
  const px = (n: number) => `${Math.max(0, n).toFixed(1)}px`;
  const dy = small.y - big.y;
  const cut = px((big.h - small.h) / 2);
  run(head, [
    { transform: `translateY(${dy}px)`, clipPath: `inset(${cut} ${px(big.right - small.right)} ${cut} ${px(small.left - big.left)} round 12px)` },
    { transform: 'none', clipPath: 'inset(0px 0px 0px 0px round 20px)' },
  ]);
  // The two colours meet where they met in the row.
  run(head.querySelector('.halves'), [{ transform: `translateX(${small.x - big.x}px)` }, { transform: 'none' }]);
  // On a phone a row has a team a line, and the header has them side by side: they would cross, so they change places by fading.
  const { nameA, nameB } = small.parts;
  const stacked = !!nameA && !!nameB && Math.abs(nameA.y - nameB.y) > 8;
  for (const [part, where] of Object.entries(PARTS)) {
    const el = head.querySelector(where);
    const [a, b] = [small.parts[part], big.parts[part]];
    if (!el || !b) continue;
    if (stacked || !a) run(el, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 0, transform: 'scale(.8)', offset: 0.25 }, { opacity: 1, transform: 'none' }]);
    else run(el, [{ transform: `translate(${a.x - b.x}px,${a.y - b.y - dy}px) scale(${part.startsWith('logo') || part === 'dash' ? a.h / b.h : a.font / b.font})` }, { transform: 'none' }]);
  }
  for (const el of head.querySelectorAll('.late')) run(el, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }]);
  return all;
}

/** A match was pressed in a list. Its place is noted, and the match itself, so its page can open at once. */
export function press(m: Match, link: Element): void {
  if (window.location.pathname === '/') homeY = window.scrollY;
  const card = link.closest('[data-match]');
  pressed = card ? { m, from: measure(card) } : null;
}

/** Whether a pressed match is about to grow into its page (into any page, with no `id`). Nothing changes by asking. */
export const grows = (id?: number): boolean => !!pressed && (id === undefined || pressed.m.id === id);

/** The match that was pressed: its page shows this copy while its own loads. */
export const pressedMatch = (id: number): Match | undefined => (pressed?.m.id === id ? pressed.m : undefined);

/** The match page has been drawn: its header grows out of what was pressed. */
export function growInto(head: HTMLElement): void {
  const from = pressed?.from;
  pressed = null;
  if (!from || calm()) return;
  window.scrollTo(0, 0); // the places were measured on the screen, and the new page starts at its top
  // Taken off at the end, so the header's own styles rule again.
  for (const a of morph(head, from, false)) a.onfinish = () => a.cancel();
}

/** "All matches" was pressed. A copy of the header stays where it is until the scores are there to shrink into. */
export function leave(id: number, head: HTMLElement | null): void {
  leaving?.ghost?.remove();
  leaving = { id, ghost: null };
  const at = head?.getBoundingClientRect();
  if (!head || !at || at.bottom < 60 || calm()) return;
  const ghost = head.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('data-match');
  ghost.classList.remove('open');
  ghost.classList.add('ghost');
  ghost.inert = true;
  Object.assign(ghost.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` });
  document.body.append(ghost);
  leaving.ghost = ghost;
  setTimeout(() => ghost.remove(), 5000); // whatever happens
}

/** Whether a header is on its way back to the scores. */
export const returns = (): boolean => !!leaving?.ghost;

/**
 * The scores have been drawn after "All matches": they go back to where they were scrolled to, and the header shrinks into its row.
 * The page may take a moment to have its rows, so it is looked for on each frame, for up to 0.7 seconds.
 */
export function shrinkBack(): void {
  if (!leaving) return;
  const { id, ghost } = leaving;
  const y = homeY ?? 0;
  const end = performance.now() + 700;
  window.scrollTo(0, y);
  const look = () => {
    const waiting = !!document.querySelector('.home .skel') && performance.now() < end;
    if (waiting) { requestAnimationFrame(look); return; }
    leaving = null;
    window.scrollTo(0, y);
    if (!ghost) return;
    const to = [...document.querySelectorAll<HTMLElement>(`.home [data-match="${id}"]`)].find((el) => {
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.bottom > 60 && b.top < window.innerHeight;
    });
    if (!to) { ghost.animate([{ opacity: 1 }, { opacity: 0 }], 160).onfinish = () => ghost.remove(); return; }
    const [first] = morph(ghost, measure(to), true);
    to.style.visibility = 'hidden';
    const done = () => { to.style.visibility = ''; ghost.remove(); };
    first.onfinish = done;
    setTimeout(done, 700);
  };
  requestAnimationFrame(look);
}
