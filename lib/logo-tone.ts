'use client';

// Reads a logo's pixels in the browser to find two things:
// its main color (for a team with no saved hue), and how dark it is (to flip dark one-color logos on a dark page).
// PandaScore's image host allows this (it sends Access-Control-Allow-Origin: *).

import { useSyncExternalStore } from 'react';

export interface Tone {
  /** The logo's main vivid color, or null for a logo with no real color. */
  color: string | null;
  /** Average brightness, 0 to 1. */
  lum: number;
  /** Share of the logo that is vividly colored, 0 to 1. */
  vivid: number;
  /** True for a logo in one flat colour. On a team's colour it is drawn white, or it would sink into it (`.lg.flat`, Phase 12). */
  flat: boolean;
}

const FLAT: Tone = { color: null, lum: 0.5, vivid: 0, flat: false };
const tones = new Map<string, Tone>();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function put(url: string, tone: Tone): void {
  tones.set(url, tone);
  for (const fn of listeners) fn();
}

/**
 * PandaScore serves a 200px copy of every image under a "thumb_" file name. Any other address is left alone:
 * the site's own logos (`/logos/`) have no small copy, and signed addresses (start.gg's) are refused once changed.
 */
export function thumb(url: string): string {
  if (!/^https:\/\/cdn(-api)?\.pandascore\.co\//.test(url)) return url;
  const i = url.lastIndexOf('/');
  return url.slice(i + 1).startsWith('thumb_') ? url : `${url.slice(0, i + 1)}thumb_${url.slice(i + 1)}`;
}

function measure(im: HTMLImageElement): Tone {
  const n = 40;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  if (!cx) return FLAT;
  const r = Math.min(n / im.width, n / im.height);
  cx.drawImage(im, (n - im.width * r) / 2, (n - im.height * r) / 2, im.width * r, im.height * r);
  const d = cx.getImageData(0, 0, n, n).data;
  const bins = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  let lum = 0, count = 0, vivid = 0;
  const seen: number[] = [];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 140) continue;
    const R = d[i], G = d[i + 1], B = d[i + 2];
    const mx = Math.max(R, G, B), dl = mx - Math.min(R, G, B);
    lum += (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255;
    count++;
    if (d[i + 3] > 240) seen.push(R, G, B);
    if (!mx || dl / mx < 0.35 || mx < 80) continue;
    vivid++;
    const hue = ((mx === R ? ((G - B) / dl) % 6 : mx === G ? (B - R) / dl + 2 : (R - G) / dl + 4) * 60 + 360) % 360;
    const bin = bins[Math.floor(hue / 15) % 24];
    const w = (dl / mx) * (mx / 255);
    bin.w += w; bin.r += R * w; bin.g += G * w; bin.b += B * w;
  }
  if (!count) return FLAT;
  const top = bins.reduce((a, b) => (b.w > a.w ? b : a));
  let color: string | null = null;
  if (top.w && vivid / count > 0.04) {
    const rgb = [top.r / top.w, top.g / top.w, top.b / top.w];
    const lift = Math.max(1, 190 / Math.max(...rgb));
    color = `rgb(${rgb.map((v) => Math.min(255, Math.round(v * lift))).join(' ')})`;
  }
  // One flat colour: nearly every solid pixel is close to the average one, and the logo is a shape, not a filled square.
  const px = seen.length / 3;
  const mid = [0, 1, 2].map((k) => seen.reduce((sum, v, i) => (i % 3 === k ? sum + v : sum), 0) / px);
  let near = 0;
  for (let i = 0; i < seen.length; i += 3) if (Math.max(Math.abs(seen[i] - mid[0]), Math.abs(seen[i + 1] - mid[1]), Math.abs(seen[i + 2] - mid[2])) < 34) near++;
  return { color, lum: lum / count, vivid: vivid / count, flat: px > 40 && near / px > 0.93 && count < n * n * 0.8 };
}

/** Measures a logo from an image that is already on the page, so it is not downloaded twice. */
export function record(url: string, img: HTMLImageElement): void {
  if (tones.has(url)) return;
  try { put(url, measure(img)); } catch { put(url, FLAT); }
}

/**
 * The measured tone of a logo, or null until it is known: `record` is called by the image on the page. Nothing is downloaded for it.
 */
export function useTone(url: string | null | undefined): Tone | null {
  return useSyncExternalStore(subscribe, () => (url ? tones.get(url) ?? null : null), () => null);
}

/** On the dark page (the only one since 2026-12-16): "inv" flips a dark one-color logo to light. "plate" puts a very dark logo on a light tile. */
export function fit(tone: Tone | null): '' | 'inv' | 'plate' {
  if (!tone) return '';
  if (tone.vivid < 0.12 && tone.lum < 0.32) return 'inv';
  return tone.lum < 0.2 ? 'plate' : '';
}
