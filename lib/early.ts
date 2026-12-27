// The home page's match lists are asked for by a small script in the page's head, before the site's own scripts have arrived
// (Phase 12, speed). On a slowed phone that is most of a second sooner. `getJson` (./fetch-json.ts) picks the answers up.

declare global {
  interface Window { __early?: Record<string, { at: number; answer: Promise<Response | null> } | undefined> }
}

/**
 * The script. It runs on a full load of the home page only, and asks for exactly the two addresses components/Home.tsx asks for:
 * the live list, and the visitor's own day, from midnight to midnight (`dayRange` in ./format.ts, the same sums: change both together).
 * A request that fails is forgotten, and the page asks again itself.
 */
export const ASK_EARLY = `if(location.pathname==='/')try{var d=new Date,m=function(n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n).toISOString()};window.__early={};['/api/live','/api/matches?from='+m(0)+'&to='+m(1)].forEach(function(u){window.__early[u]={at:Date.now(),answer:fetch(u).catch(function(){return null})}})}catch(e){}`;

const FRESH = 15_000;

/** The early answer for this address, once: a refresh must ask again. Null when there is none, or it has grown old. */
export function takeEarly(url: string): Promise<Response | null> | null {
  const all = typeof window === 'undefined' ? undefined : window.__early;
  const hit = all?.[url];
  if (!all || !hit) return null;
  delete all[url];
  return Date.now() - hit.at < FRESH ? hit.answer : null;
}
