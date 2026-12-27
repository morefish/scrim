// The move into a match page and back (Phase 12, step 4; Collin, 2026-12-26: "I also like the animation when transitioning to the
// match page"). The row or card that was pressed grows into the page's header: its logos, names and score travel to their new places.
// "All matches" shrinks the header back into it.
//
// The same for a team, a player and an event (step 5): a pressed row grows into the page's header, its logo or photo and its name
// travelling. The header is drawn at once from what the row knew (`PageStub`), and the rest of the page follows when it is in.
//
// It moves the page's own elements, never pictures of the page: view transitions showed a squashed page on Collin's screen
// (Phase 9d, Motion.tsx). On the way back the element that shrinks is a copy of the header, laid over the scores.
// With less motion asked for, or when anything is missing, the page simply changes.

import type { Competitor, Match } from '../lib/types';

interface Box { x: number; left?: number; y: number; h: number; font: number }
interface Boxes { left: number; right: number; x: number; y: number; h: number; parts: Record<string, Box | undefined> }

// The same seven things in a row (components/MatchRow.tsx, Mini.tsx), the featured card (LiveSection.tsx) and the header (MatchView.tsx).
const PARTS: Record<string, string> = {
  logoA: '.la .lg, .wa .lg', nameA: '.na > span:first-child, .wa :is(h2, h3)', scoreA: '.sa, .big:not(.time) b:first-of-type',
  dash: '.d, .big .dash', time: '.time, .big.time',
  scoreB: '.sb, .big:not(.time) b:last-of-type', nameB: '.nb > span:first-child, .wb :is(h2, h3)', logoB: '.lb .lg, .wb .lg',
};

let pressed: { m: Match; from: Boxes } | null = null; // until the match page has opened
let leaving: { find: string; page: boolean; ghost: HTMLElement | null } | null = null; // until the scores have opened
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

const clear = () => { for (const g of document.querySelectorAll('.ghost')) g.remove(); };

/** A match was pressed in a list. Its place is noted, and the match itself, so its page can open at once. */
export function press(m: Match, link: Element): void {
  if (window.location.pathname === '/') homeY = window.scrollY;
  clear();
  const card = link.closest('[data-match]');
  pressed = card ? { m, from: measure(card) } : null;
}

/** Whether a pressed match is about to grow into its page (into any page, with no `id`). Nothing changes by asking. */
export const grows = (id?: number): boolean => (id === undefined ? !!pressed || !!pressedPage : pressed?.m.id === id);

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

/* ---------- a team, a player, an event ---------- */

/** What a list knows about a page it leads to: enough to draw that page's header before its own data is in. */
export interface PageStub {
  /** The page's address: "/team/1669". */
  href: string;
  name: string;
  /** The team itself, or the player's team. Its colour paints the header. */
  team?: Competitor | null;
  photo?: string | null;
  /** An event's organiser. */
  league?: { name: string; logo: string | null };
}
interface Small { left: number; right: number; y: number; h: number; mark?: Box; name?: Box }

let pressedPage: { to: PageStub; from: Small } | null = null; // until that page has opened

const boxOf = (el: Element | null): Box | undefined => {
  const b = el?.getBoundingClientRect();
  return el && b?.width ? { x: b.left + b.width / 2, left: b.left, y: b.top + b.height / 2, h: b.height, font: parseFloat(getComputedStyle(el).fontSize) } : undefined;
};
function measurePage(card: Element): Small {
  const b = card.getBoundingClientRect();
  return {
    left: b.left, right: b.right, y: b.top + b.height / 2, h: b.height,
    mark: boxOf(card.querySelector('.em, .face, .lg:not(.tbd)')), name: boxOf(card.querySelector('h1, [data-g=name]') ?? card),
  };
}

/** A name or a row that leads to a team, a player or an event was pressed. `[data-grow]` marks the row around a name. */
export function pressPage(to: PageStub, link: Element): void {
  if (window.location.pathname === '/') homeY = window.scrollY;
  clear();
  pressedPage = { to, from: measurePage(link.closest('[data-grow]') ?? link) };
}

/** What was pressed for this page, or nothing. Nothing changes by asking. */
export const pagePressed = (href: string): PageStub | null => (pressedPage?.to.href === href ? pressedPage.to : null);
/** A page has opened: what was pressed no longer matters. */
export const pageOpened = (): void => { pressedPage = null; };

function morphPage(head: HTMLElement, small: Small, back: boolean): Animation[] {
  const b = head.getBoundingClientRect();
  // Measured before anything is set moving: the header's own shift would be counted twice.
  const [mark, name] = [head.querySelector('.em'), head.querySelector('h1')];
  const [markAt, nameAt] = [boxOf(mark), boxOf(name)];
  const how: KeyframeAnimationOptions = {
    duration: back ? 400 : 520, easing: back ? 'cubic-bezier(.5,0,.15,1)' : 'cubic-bezier(.3,.9,.2,1)', fill: 'both', direction: back ? 'reverse' : 'normal',
  };
  const all: Animation[] = [];
  const run = (el: Element | null, frames: Keyframe[]) => { if (el) all.push(el.animate(frames, how)); };
  const px = (n: number) => `${Math.max(0, n).toFixed(1)}px`;
  const dy = small.y - (b.top + b.height / 2);
  const cut = px((b.height - small.h) / 2);
  run(head, [
    { transform: `translateY(${dy}px)`, clipPath: `inset(${cut} ${px(b.right - small.right)} ${cut} ${px(small.left - b.left)} round 12px)` },
    // A player's photo stands out above the card.
    { transform: 'none', clipPath: 'inset(-40px 0px 0px 0px round 20px)' },
  ]);
  const fly = (el: Element | null, a: Box | undefined, z: Box | undefined, dx: number, scale: number, transformOrigin: string) => {
    if (!el || !z) return;
    if (!a) run(el, [{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }]);
    else run(el, [{ transformOrigin, transform: `translate(${dx}px,${a.y - z.y - dy}px) scale(${scale})` }, { transformOrigin, transform: 'none' }]);
  };
  const { mark: m, name: n } = small;
  fly(mark, m, markAt, (m?.x ?? 0) - (markAt?.x ?? 0), (m?.h ?? 1) / (markAt?.h ?? 1), '50% 50%');
  // A name starts at its left in both places; the header's box is as wide as its column.
  fly(name, n, nameAt, (n?.left ?? 0) - (nameAt?.left ?? 0), (n?.font ?? 1) / (nameAt?.font ?? 1), '0 50%');
  for (const el of head.querySelectorAll('.late, .hr > *')) run(el, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }]);
  return all;
}

/** The page has been drawn: its header grows out of the row that was pressed. */
export function growPage(head: HTMLElement): void {
  const from = pressedPage?.from;
  pressedPage = null;
  if (!from || calm()) return;
  window.scrollTo(0, 0);
  for (const a of morphPage(head, from, false)) a.onfinish = () => a.cancel();
}

/* ---------- and back ---------- */

/** "All matches" was pressed. A copy of the header stays where it is until the scores are there to shrink into. */
export const leave = (id: number, head: HTMLElement | null): void => goAway(`.home [data-match="${id}"]`, false, head);
/** The same on an event's page: it shrinks into its row in Events. */
export const leavePage = (href: string, head: HTMLElement | null): void => goAway(`.home [data-to="${href}"]`, true, head);

function goAway(find: string, page: boolean, head: HTMLElement | null): void {
  leaving?.ghost?.remove();
  leaving = { find, page, ghost: null };
  const at = head?.getBoundingClientRect();
  if (!head || !at || at.bottom < 60 || calm()) return;
  const ghost = head.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('data-match');
  ghost.classList.remove('open', 'comes'); // or it would play its opening again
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
  const { find, page, ghost } = leaving;
  const y = homeY ?? 0;
  const end = performance.now() + 700;
  window.scrollTo(0, y);
  const look = () => {
    const waiting = !!document.querySelector('.home .skel') && performance.now() < end;
    if (waiting) { requestAnimationFrame(look); return; }
    leaving = null;
    window.scrollTo(0, y);
    if (!ghost) return;
    const to = [...document.querySelectorAll<HTMLElement>(find)].find((el) => {
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.bottom > 60 && b.top < window.innerHeight;
    });
    if (!to) { ghost.animate([{ opacity: 1 }, { opacity: 0 }], 160).onfinish = () => ghost.remove(); return; }
    const [first] = page ? morphPage(ghost, measurePage(to), true) : morph(ghost, measure(to), true);
    // Unseen, but still there to press: with `visibility` a quick press on it went nowhere (the check found it, 2026-12-27).
    to.style.opacity = '0';
    const done = () => { to.style.opacity = ''; ghost.remove(); };
    first.onfinish = done;
    setTimeout(done, 700);
  };
  requestAnimationFrame(look);
}
