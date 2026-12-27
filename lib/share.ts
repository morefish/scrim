/**
 * Lets Vercel's network keep a route's good answer for some seconds, so visitors share it (Phase 12, speed). Before, every request
 * went through to our server, and each copy of the server asked PandaScore for itself. A browser itself keeps nothing.
 * Give it to good answers only: a failure must be asked again. With `stale`, an answer that much older is still handed out while a new one is made:
 * for lists that change slowly, never for scores.
 *
 * A score must change on screen within 60 seconds of the source (docs/BRIEF.md): the server keeps the live list 20 seconds
 * (`fetchRunning`), this 10, and the page asks every 30.
 */
export const shared = (seconds: number, stale = 0): { headers: Record<string, string> } => ({
  headers: { 'Cache-Control': `public, max-age=0, s-maxage=${seconds}${stale ? `, stale-while-revalidate=${stale}` : ''}` },
});
