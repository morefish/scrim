'use client';

import { useQueries } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { loadMatch } from './fetch-json';
import { justEnded } from './home';
import type { Match } from './types';

/** A match that is over does not change again, so its answer is kept. Any other answer is checked again when it is next needed. */
export const keepIfOver = (q: { state: { data?: Match } }): number =>
  q.state.data?.status === 'finished' || q.state.data?.status === 'canceled' ? Infinity : 0;

/**
 * The fresh copy of each match that has just ended.
 * A match leaves the live list at once when it ends. A list that is refreshed less often (`slower`) would go on
 * showing it as live. Each such match is asked for by its number, and once it is over it is not asked for again.
 * `live` is undefined until the live list has loaded.
 */
export function useEnded(live: Match[] | undefined, slower: Match[]): Match[] {
  const [wasLive, setWasLive] = useState<ReadonlySet<number>>(() => new Set());
  useEffect(() => {
    if (live?.some((m) => !wasLive.has(m.id))) setWasLive(new Set([...wasLive, ...live.map((m) => m.id)]));
  }, [live, wasLive]);
  return useQueries({
    queries: (live ? justEnded(live, slower, wasLive) : []).map((id) => ({
      queryKey: ['match', id],
      queryFn: ({ signal }: { signal: AbortSignal }) => loadMatch(id, signal),
      staleTime: keepIfOver,
      retry: false,
    })),
  }).flatMap((q) => (q.data ? [q.data] : []));
}
