'use client';

import { useEffect, useState } from 'react';

/** The current time. Null on the server and for the first paint, then updated every 30 seconds. */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
