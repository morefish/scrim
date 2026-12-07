'use client';

// A team or event logo. Handles the three cases the data throws at us:
// a logo that is too dark for a dark page, a team with no logo, and a side that is not decided yet.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { fit, record, thumb, useTone } from '../lib/logo-tone';
import { useTheme } from '../lib/theme';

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

/** `full` asks for the full-size image. Lists use the small copy. */
export function Logo({ of: t, full = false }: { of: LogoSource | null | undefined; full?: boolean }) {
  const theme = useTheme();
  if (!t) return <span className="lg tbd" aria-hidden="true" />;
  const url = theme === 'dark' ? t.logoDark ?? t.logo : t.logo ?? t.logoDark ?? null;
  if (!url) return <span className="lg ini" aria-hidden="true">{initials(t)}</span>;
  return <Picture key={url} url={url} full={full} fallback={initials(t)} />;
}

function Picture({ url, full, fallback }: { url: string; full: boolean; fallback: string }) {
  const theme = useTheme();
  const tone = useTone(url, false);
  // 0: the small copy. 1: the full-size image. 2: no image could be loaded.
  const [step, setStep] = useState(full ? 1 : 0);
  if (step > 1) return <span className="lg ini" aria-hidden="true">{fallback}</span>;
  return (
    <span className={`lg ${fit(tone, theme)}`}>
      <img
        src={step === 0 ? thumb(url) : url}
        crossOrigin="anonymous"
        alt=""
        loading={full ? 'eager' : 'lazy'}
        onLoad={(e) => record(url, e.currentTarget)}
        onError={() => setStep((s) => s + 1)}
      />
    </span>
  );
}

/** A player's photo, or their initials when there is none. Photos are never recolored. */
export function Face({ name, photo }: { name: string; photo: string | null }) {
  const [gone, setGone] = useState(false);
  if (!photo || gone) return <span className="lg ini" aria-hidden="true">{initials({ name, logo: null })}</span>;
  return <span className="lg face"><img src={photo} alt="" loading="lazy" onError={() => setGone(true)} /></span>;
}

/** The logo used to pick a team's color. The light-page logo has the most color in it. */
export const colorSource = (t: LogoSource | null | undefined): string | null => (t ? t.logo ?? t.logoDark ?? null : null);

/** Sets the two team colors that the glow on live cards is drawn with. */
export function useWash(a: LogoSource | null | undefined, b: LogoSource | null | undefined): CSSProperties {
  const one = useTone(colorSource(a));
  const two = useTone(colorSource(b));
  const style: Record<string, string> = {};
  if (one?.color) style['--c1'] = one.color;
  if (two?.color) style['--c2'] = two.color;
  return style as CSSProperties;
}

/**
 * The faint oversized logo behind the featured card. It is decoration, so it is painted on a canvas and not shown as a picture.
 * A browser that times "the biggest thing drawn" counts pictures. It counted this one, which nobody waits for and which
 * arrives late, after the match data. It does not count a canvas.
 */
export function Ghost({ of: t, side }: { of: LogoSource; side: 'g0' | 'g1' }) {
  const src = colorSource(t);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = canvas.current;
      if (!c || !img.naturalWidth) return;
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')?.drawImage(img, 0, 0);
    };
    img.onerror = () => setGone(true);
    img.src = src;
    return () => { img.onload = null; img.onerror = null; };
  }, [src]);
  if (!src || gone) return null;
  return <canvas className={`ghost ${side}`} ref={canvas} aria-hidden="true" />;
}
