// The few icons the page uses, drawn inline so they take the text color.

const line = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M7.5 4.6v14.8L20 12z" /></svg>
);

export const BigPlayIcon = () => (
  <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path fill="currentColor" d="M8.2 4.8v14.4L20 12z" /></svg>
);

export const BackIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" strokeWidth="2.2" aria-hidden="true" {...line}><path d="M14.5 5.5L8 12l6.5 6.5" /></svg>
);

export const OutIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" strokeWidth="2.2" aria-hidden="true" {...line}><path d="M8 16L17 7M9.5 7H17v7.5" /></svg>
);

export const DownIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" strokeWidth="2.4" aria-hidden="true" {...line}><path d="M6 9.5l6 6 6-6" /></svg>
);

/** Filled when `on`, an outline when not. */
export const StarIcon = ({ on = true }: { on?: boolean }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" strokeWidth="2" aria-hidden="true" {...line} fill={on ? 'currentColor' : 'none'}>
    <path d="M12 2.8l2.8 5.8 6.4.9-4.7 4.5 1.2 6.3L12 17.3l-5.7 3 1.2-6.3L2.8 9.5l6.4-.9z" />
  </svg>
);

export const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="19" height="19" strokeWidth="2.2" aria-hidden="true" {...line}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
);

/**
 * The stream sites as icons, in each site's own colour (Collin, 2026-12-16: "just use icons for the sites"). Simple Icons'
 * drawings (CC0, as the game tiles), taken from the approved drawing (docs/design-review/phase-11/build.mjs). A site with no
 * icon here returns null, and the caller writes its name instead.
 */
const SITE: Record<string, { color: string; d: string }> = {
  'twitch.tv': { color: '#9146FF', d: 'M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z' },
  'youtube.com': { color: '#FF0000', d: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z' },
  'kick.com': { color: '#53FC19', d: 'M1.333 0h8v5.333H12V2.667h2.667V0h8v8H20v2.667h-2.667v2.666H20V16h2.667v8h-8v-2.667H12v-2.666H9.333V24h-8Z' },
};
export const SiteIcon = ({ host, className }: { host: string; className?: string }) => {
  const s = SITE[host];
  return s ? <svg className={className} viewBox="0 0 24 24" fill={s.color} aria-hidden="true"><path d={s.d} /></svg> : null;
};
export const hasSiteIcon = (host: string): boolean => host in SITE;
