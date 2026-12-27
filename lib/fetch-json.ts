// Loads JSON from one of our own /api routes, in the browser.

import { takeEarly } from './early';
import type { Match } from './types';

/**
 * `said` is the route's own plain-language message, when it sent one. It is safe to show to a visitor.
 * `status` is the route's answer code: 404 when the thing asked for does not exist.
 */
export class LoadError extends Error {
  constructor(message: string, readonly said: string | null, readonly status = 0) {
    super(message);
    this.name = 'LoadError';
  }
}

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = (await takeEarly(url)) ?? (await fetch(url, { signal }));
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
    throw new LoadError(`${url} answered ${res.status}`, typeof body?.error === 'string' ? body.error : null, res.status);
  }
  return (await res.json()) as T;
}

/** The live list. Every page that shows it shares one copy, asked for again every 30 seconds. */
export const LIVE = {
  queryKey: ['live'],
  queryFn: ({ signal }: { signal: AbortSignal }) => getJson<{ matches: Match[] }>('/api/live', signal),
  refetchInterval: 30_000,
} as const;

/** One match by its number. The match page and the home page both keep it under the key ['match', id]. */
export const loadMatch = (id: number, signal?: AbortSignal): Promise<Match> =>
  getJson<{ match: Match }>(`/api/match/${id}`, signal).then((r) => r.match);
