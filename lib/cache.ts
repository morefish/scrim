// A small in-memory cache for the server.
// While an answer is fresh, every caller gets it. Once it has expired, the first caller loads a new one,
// and everyone who arrives meanwhile waits for that same load. A crowd of visitors never causes a crowd of API calls.
// Nobody is handed an expired answer.

interface Entry {
  until: number;
  value: Promise<unknown>;
}

const entries = new Map<string, Entry>();
const RETRY_AFTER_FAILURE = 10_000;

/**
 * `settled` picks out failures that are answers in their own right, such as "there is no such team".
 * They are kept as long as a good answer, so a wrong number is not asked for again every 10 seconds.
 * `keepFor`, when given, decides from the answer itself how many seconds to keep it, in place of `seconds`:
 * a finished match can be kept for hours, a live one for seconds.
 */
export function remember<T>(key: string, seconds: number, load: () => Promise<T>, settled?: (err: unknown) => boolean, keepFor?: (value: T) => number): Promise<T> {
  const now = Date.now();
  const hit = entries.get(key);
  if (hit && now < hit.until) return hit.value as Promise<T>;

  for (const [k, e] of entries) if (e.until <= now) entries.delete(k);

  const entry: Entry = { until: now + seconds * 1000, value: load() };
  entries.set(key, entry);
  // Any other failed load is remembered for 10 seconds only, so an outage is retried soon but not hammered.
  entry.value.then(
    (value) => { if (keepFor) entry.until = now + keepFor(value as T) * 1000; },
    (err: unknown) => { if (!settled?.(err)) entry.until = Math.min(entry.until, Date.now() + RETRY_AFTER_FAILURE); },
  );
  return entry.value as Promise<T>;
}
