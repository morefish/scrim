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

export const SunIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" strokeWidth="2" aria-hidden="true" {...line}>
    <circle cx="12" cy="12" r="4.2" />
    <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
  </svg>
);

export const MoonIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" strokeWidth="2" aria-hidden="true" {...line}><path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2z" /></svg>
);
