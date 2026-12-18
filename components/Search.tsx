'use client';

// The search box in the header. It finds teams, players, and events.
// A result opens its page, and can be followed with one tap.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LoadError, getJson } from '../lib/fetch-json';
import { followsEvent, followsPlayer, followsTeam, toggleEvent, togglePlayer, toggleTeam } from '../lib/following';
import { gameLabel } from '../lib/home';
import type { SearchResults } from '../lib/types';
import { changeFollowing, useFollowing } from '../lib/use-following';
import { FollowChip } from './Follow';
import { GameMark } from './GameMark';
import { SearchIcon } from './icons';
import { Face, Logo } from './Logo';
import { cn } from '../lib/utils';

const game = (name: string | null): string => (name ? gameLabel(name) : '');

export function Search() {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const following = useFollowing();

  const typed = text.replace(/\s+/g, ' ').trim().toLowerCase();
  // What is searched for: what was typed, once typing has paused for 0.7 seconds. Enter searches at once.
  // Every new search costs PandaScore calls, so a short pause between two letters must not send one.
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed), 700);
    return () => clearTimeout(timer);
  }, [typed]);
  const found = useQuery({
    queryKey: ['search', q],
    enabled: q.length >= 2,
    queryFn: ({ signal }) => getJson<SearchResults>(`/api/search?q=${encodeURIComponent(q)}`, signal),
    staleTime: 3_600_000,
    retry: false,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const typing = el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === 'Escape') {
        setOpen(false);
        if (box.current?.contains(el)) {
          // Without this the browser empties a search field on Esc, which counts as typing and would open the box again.
          e.preventDefault();
          input.current?.blur();
        }
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, []);

  const waiting = typed !== q || found.isPending;
  const data = waiting ? undefined : found.data;
  const none = !!data && !data.teams.length && !data.players.length && !data.events.length;
  /** Covers a result row, so a tap anywhere on it opens the page. The Follow button sits above it. */
  const rowLink = (href: string, name: string) => (
    <Link className="mlink" href={href} prefetch={false} aria-label={`Open ${name}`} onClick={() => { setOpen(false); input.current?.blur(); }} />
  );

  return (
    // Phase 11: Tailwind, as the approved drawing. On a phone (under 768px) the box is a search icon at the right of the header,
    // and opens across the header when tapped; Esc folds it back.
    <div
      className={cn('searchbox relative min-w-0 max-w-[420px] flex-1 max-md:static max-md:max-w-none max-md:flex-none', open && 'open max-md:absolute max-md:inset-x-4 max-md:top-2')}
      ref={box}
      // Tabbing out of the box closes the results. A tap that moves focus nowhere does not.
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    >
      {/* A tap on the box opens it again when it was closed with the cursor still in it. */}
      <label
        className={cn(
          'search group flex h-10 cursor-text items-center gap-2.5 rounded-lg border border-input bg-card/60 pl-3.5 pr-2 text-sm text-muted-foreground shadow-xs transition-[border-color,box-shadow] hover:border-ring/40 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 [&>svg]:size-4 [&>svg]:flex-none',
          !open && 'max-md:w-10 max-md:gap-0 max-md:cursor-pointer max-md:justify-center max-md:border-transparent max-md:bg-transparent max-md:p-0 max-md:shadow-none max-md:hover:bg-accent max-md:[&>svg]:size-5',
          open && 'max-md:bg-card',
        )}
        onClick={() => setOpen(true)}
      >
        <SearchIcon />
        <input
          ref={input}
          className={cn('min-w-0 flex-1 border-0 bg-transparent px-0.5 py-px text-foreground outline-none [font:inherit] placeholder:text-muted-foreground max-md:text-base [&::-webkit-search-cancel-button]:hidden', !open && 'max-md:w-0 max-md:flex-none max-md:opacity-0')}
          type="search"
          value={text}
          maxLength={40}
          placeholder="Search teams, players, events"
          aria-label="Search teams, players, events"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => { setText(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === 'Enter') setQ(typed); }}
        />
        <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[11px] leading-none text-muted-foreground group-focus-within:hidden max-md:hidden">/</kbd>
      </label>

      {open && typed.length >= 2 ? (
        <div className="results absolute inset-x-0 top-[calc(100%+8px)] max-h-[min(72vh,640px)] overflow-y-auto rounded-xl border border-border bg-popover pb-2 pt-1.5 text-popover-foreground shadow-lg max-md:max-h-[calc(100dvh-84px)]" role="region" aria-label="Search results" aria-live="polite" aria-busy={waiting}>
          {typed === q && found.isError ? (
            <p className="quiet px-5 pb-2.5 pt-3.5 text-sm text-muted-foreground">{found.error instanceof LoadError && found.error.said ? found.error.said : 'Search is unavailable right now.'}</p>
          ) : !data ? (
            <p className="quiet px-5 pb-2.5 pt-3.5 text-sm text-muted-foreground">Searching…</p>
          ) : none ? (
            <p className="quiet px-5 pb-2.5 pt-3.5 text-sm text-muted-foreground">No team, player, or current event matches “{typed}”.</p>
          ) : (
            // Each new set of results fades up row by row (Phase 9d). The search words in the keys start it again for the next search.
            <>
              {data.teams.length ? <h3 className="res-h px-5 pb-1 pt-3.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">Teams</h3> : null}
              {data.teams.map((t, i) => (
                <div className="trow enter" style={{ '--i': i } as CSSProperties} key={`${q}t${t.id}`} data-team={t.id}>
                  {rowLink(`/team/${t.id}`, [t.name, game(t.game)].filter(Boolean).join(', '))}
                  <Logo of={t} />
                  <span className="tinfo"><b>{t.name}</b><span><GameMark game={t.game} inline />{game(t.game) || 'Team'}</span></span>
                  <FollowChip on={followsTeam(following, t.id)} name={[t.name, game(t.game)].filter(Boolean).join(', ')} onToggle={() => changeFollowing((f) => toggleTeam(f, t))} />
                </div>
              ))}
              {data.players.length ? <h3 className="res-h px-5 pb-1 pt-3.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">Players</h3> : null}
              {data.players.map((p, i) => (
                <div className="trow enter" style={{ '--i': data.teams.length + i } as CSSProperties} key={`${q}p${p.id}`} data-player={p.id}>
                  {rowLink(`/player/${p.id}`, [p.name, game(p.game)].filter(Boolean).join(', '))}
                  <Face photo={p.photo} />
                  <span className="tinfo"><b>{p.name}</b><span>{[p.realName, game(p.game), p.team?.name].filter(Boolean).join(' · ') || 'Player'}</span></span>
                  <FollowChip on={followsPlayer(following, p.id)} name={[p.name, game(p.game)].filter(Boolean).join(', ')} onToggle={() => changeFollowing((f) => togglePlayer(f, p))} />
                </div>
              ))}
              {data.events.length ? <h3 className="res-h px-5 pb-1 pt-3.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">Events</h3> : null}
              {data.events.map((e, i) => (
                <div className="trow enter" style={{ '--i': data.teams.length + data.players.length + i } as CSSProperties} key={`${q}e${e.id}`} data-event={e.id}>
                  {rowLink(`/event/${e.id}`, e.name)}
                  <GameMark game={e.game} />
                  <span className="tinfo"><b><Logo of={{ name: e.league, logo: e.logo }} mini />{e.name}</b><span>{game(e.game) || 'Event'}</span></span>
                  <FollowChip on={followsEvent(following, e.id)} name={e.name} onToggle={() => changeFollowing((f) => toggleEvent(f, e))} />
                </div>
              ))}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
