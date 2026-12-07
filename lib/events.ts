// Events that are under way, of every size. The page decides which ones to show.

import { fetchRunningSeries } from './pandascore/client';
import { seriesToEvents } from './pandascore/normalize';
import type { EventSummary } from './types';

export async function getEvents(now: Date = new Date()): Promise<EventSummary[]> {
  return seriesToEvents(await fetchRunningSeries(), now);
}
