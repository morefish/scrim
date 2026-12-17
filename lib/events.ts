// Events of every size: under way, coming, and ended. The page decides which ones to show.

import { fetchPastSeries, fetchRunningSeries, fetchUpcomingSeries } from './pandascore/client';
import { pastSeriesToEvents, seriesToEvents } from './pandascore/normalize';
import type { EventSummary } from './types';

export async function getEvents(now: Date = new Date()): Promise<EventSummary[]> {
  return seriesToEvents(await fetchRunningSeries(), now);
}

/** Events still to come. The same list search uses, so the Upcoming tab costs no call of its own (2026-12-16). */
export async function getUpcomingEvents(now: Date = new Date()): Promise<EventSummary[]> {
  return seriesToEvents(await fetchUpcomingSeries(), now);
}

/** Events that have ended, the most recently ended first (2026-12-16). */
export async function getFinishedEvents(): Promise<EventSummary[]> {
  return pastSeriesToEvents(await fetchPastSeries());
}
