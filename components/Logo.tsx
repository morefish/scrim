'use client';

// A team or event logo. Handles the three cases the data throws at us:
// a logo that is too dark for a dark page, a team with no logo, and a side that is not decided yet.

import { useRef, useState, type CSSProperties } from 'react';
import { fit, record, thumb, useTone } from '../lib/logo-tone';
import { css, hueOf, pair, shade } from '../lib/team-color';
import type { Competitor } from '../lib/types';
import { useNear } from '../lib/use-near';

export interface LogoSource {
  name: string;
  short?: string | null;
  logo: string | null;
  logoDark?: string | null;
}

function initials(t: LogoSource): string {
  const words = String(t.short ?? t.name).replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/);
  const two = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return (two || '?').toUpperCase();
}

/**
 * `full` asks for the full-size image. Lists use the small copy.
 * `mini` is the organiser's small mark before an event's name, where lists show the game's tile big (Collin, 2026-12-09):
 * with no logo it shows nothing, not initials.
 * `under` shows the small copy, which the page before this one had, until the full-size image is here: a logo that travels from a
 * pressed row into the match page's header (grow.ts) is seen from its first step.
 */
export function Logo({ of: t, full = false, mini = false, under = false }: { of: LogoSource | null | undefined; full?: boolean; mini?: boolean; under?: boolean }) {
  if (!t) return mini ? null : <span className="lg tbd" aria-hidden="true" />;
  // The page is always dark (2026-12-16): a logo made for a dark background comes first.
  const url = t.logoDark ?? t.logo;
  if (!url) return mini ? null : <span className="lg ini" aria-hidden="true">{initials(t)}</span>;
  return <Picture key={url} url={url} full={full} mini={mini} under={under} fallback={initials(t)} />;
}

function Picture({ url, full, mini, under, fallback }: { url: string; full: boolean; mini: boolean; under: boolean; fallback: string }) {
  const tone = useTone(url, false);
  // 0: the small copy. 1: the full-size image. 2: no image could be loaded.
  const [step, setStep] = useState(full ? 1 : 0);
  const [waits, setWaits] = useState(under);
  const box = useRef<HTMLSpanElement>(null);
  const near = useNear(box, url, full);
  if (step > 1) return mini ? null : <span className="lg ini" aria-hidden="true">{fallback}</span>;
  return (
    <span ref={box} className={`lg${mini ? ' org' : ''}${tone?.flat ? ' flat' : ''} ${fit(tone)}`}>
      <img
        src={!near ? undefined : step === 0 ? thumb(url) : url}
        crossOrigin="anonymous"
        alt=""
        style={waits && step === 1 ? { background: `url("${thumb(url)}") center / contain no-repeat` } : undefined}
        onLoad={(e) => { setWaits(false); record(url, e.currentTarget); }}
        onError={() => setStep((s) => s + 1)}
      />
    </span>
  );
}

/**
 * A player's photo, or a blank profile picture when there is none or it cannot be loaded (Collin, 2026-12-08; it was their initials).
 * Photos are never recolored. The name is beside it wherever it is shown, so it is hidden from screen readers.
 */
export function Face({ photo }: { photo: string | null }) {
  const [gone, setGone] = useState(false);
  if (!photo || gone) return <span className="lg face blank" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="15.5" r="7.5" /><path d="M6.4 34.67A15 15 0 0 1 33.6 34.67A20 20 0 0 1 6.4 34.67z" /></svg></span>;
  return <span className="lg face"><img src={photo} alt="" loading="lazy" onError={() => setGone(true)} /></span>;
}

/** A player's photo on the team's colour (`--team`). With none, or one that cannot be loaded, the first letter of the name (as drawn, Phase 12). */
export function Portrait({ of: p }: { of: { handle: string; photo: string | null } }) {
  const [gone, setGone] = useState(false);
  return (
    <span className="face" aria-hidden="true">
      {p.photo && !gone ? <img src={p.photo} alt="" loading="lazy" onError={() => setGone(true)} /> : <i>{p.handle.charAt(0).toUpperCase()}</i>}
    </span>
  );
}

/** The logo used to pick a team's color. The light-page logo has the most color in it. */
export const colorSource = (t: LogoSource | null | undefined): string | null => (t ? t.logo ?? t.logoDark ?? null : null);

/**
 * Sets the two team colors that the glow on live cards is drawn with. Working a color out downloads the logo again (to read it).
 * With `fetch` off, only colors already known are used (worked out for Live now): the schedule's live rows ask for none of their own,
 * which doubled the images the home page downloads (Phase 11, 2026-12-17).
 */
export function useWash(a: LogoSource | null | undefined, b: LogoSource | null | undefined, fetch = true): CSSProperties {
  const one = useTone(colorSource(a), fetch);
  const two = useTone(colorSource(b), fetch);
  const style: Record<string, string> = {};
  if (one?.color) style['--c1'] = one.color;
  if (two?.color) style['--c2'] = two.color;
  return style as CSSProperties;
}

/**
 * The two colours a match is painted in (Phase 12, lib/team-color.ts), as `--c1` and `--c2`. The server sends each known team's
 * hue with it. For a team not on that list the colour is read from its logo once that has loaded in the page: nothing is
 * downloaded for it, and it is grey until then.
 */
export function useTeamColors(a: Competitor | null | undefined, b: Competitor | null | undefined): CSSProperties {
  const one = useHue(a);
  const two = useHue(b);
  const [c1, c2] = pair(one, two);
  return { '--c1': css(c1), '--c2': css(c2) } as CSSProperties;
}

/** One team's own colour, for what stands on it alone. */
export const useTeamColor = (c: Competitor | null | undefined): string => css(shade(useHue(c)));

function useHue(c: Competitor | null | undefined): number | null {
  // The same address the logo on the page has (see Logo).
  const tone = useTone(c && c.hue === undefined ? c.logoDark ?? c.logo : null, false);
  if (c?.hue !== undefined) return c.hue;
  const rgb = tone?.color?.match(/\d+/g)?.map(Number);
  return rgb && rgb.length === 3 ? hueOf(rgb[0], rgb[1], rgb[2]) : null;
}
