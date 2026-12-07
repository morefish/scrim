'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

/**
 * What the visitor chose on the home page. It is kept here, above the pages,
 * so the same game and day are still chosen after a visit to a match page.
 */
export interface View {
  /** The chosen game tab, by the data source's name for the game. Null means all games. */
  game: string | null;
  setGame: (game: string | null) => void;
  /** The chosen schedule day, as "2026-12-06". Null means today, and follows midnight. */
  day: string | null;
  setDay: (day: string | null) => void;
  /** Whether the schedule shows lower tiers. */
  low: boolean;
  setLow: (low: boolean) => void;
  /**
   * The match "Watch live" was pressed for, until its page has opened and started the stream.
   * It is a note in memory, not part of the page address: a copied or typed link can never start a stream by itself.
   */
  watch: { current: number | null };
}

const ViewContext = createContext<View | null>(null);

export function useView(): View {
  const view = useContext(ViewContext);
  if (!view) throw new Error('useView is used outside <Providers>');
  return view;
}

// Data loading for the whole site: timed refresh, refresh when the tab comes back into view,
// and the last good data stays on screen if a refresh fails.
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } }));
  const [game, setGame] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [low, setLow] = useState(false);
  const watch = useRef<number | null>(null);
  const view = useMemo(() => ({ game, setGame, day, setDay, low, setLow, watch }), [game, day, low]);
  return (
    <QueryClientProvider client={client}>
      <ViewContext value={view}>{children}</ViewContext>
    </QueryClientProvider>
  );
}
