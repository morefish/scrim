// The class-name helper shadcn/ui's components import (Phase 11, 2026-12-17): joins class names and, when two Tailwind
// classes set the same thing, keeps the last. From the `cn` package (MIT, by shadcn's team), as shadcn's manual install gives it.
export { cn } from 'cn';

/**
 * The small tags of the Phase 11 look, shared by the home page's live cards and the match page: the live tag (with its dot)
 * and the game tag (with its tile). The elements keep their old names (`livetag`, `tag`); these override the old rules.
 */
export const LIVE_BADGE = 'h-auto gap-1.5 rounded-md bg-live/15 px-2 py-0.5 text-xs font-semibold normal-case tracking-normal text-live';
export const GAME_BADGE = 'h-auto gap-1.5 rounded-md border border-border bg-background/50 px-2 py-0.5 text-xs font-medium shadow-none whitespace-nowrap [&_.gi]:[--g:16px]';
