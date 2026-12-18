// Events of every size: under way, and coming. The page decides which ones to show.

import { fetchRunningSeries, fetchUpcomingSeries } from './pandascore/client';
import { seriesToEvents } from './pandascore/normalize';
import type { EventSummary } from './types';

export async function getEvents(now: Date = new Date()): Promise<EventSummary[]> {
  return seriesToEvents(await fetchRunningSeries(), now);
}

/** Events still to come. The same list search uses, so Events' Upcoming section costs no call of its own (2026-12-16). */
export async function getUpcomingEvents(now: Date = new Date()): Promise<EventSummary[]> {
  return seriesToEvents(await fetchUpcomingSeries(), now);
}
