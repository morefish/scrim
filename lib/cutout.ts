'use client';

// Whether a player's photo is a cut-out: a figure on nothing, as most of PandaScore's are. A cut-out can stand on a page's header
// and out above it; a photo with a background is put in a frame. Read from the picture itself, whose host allows it.

import { useEffect, useState } from 'react';

export type PhotoKind = 'cut' | 'framed' | 'none';
const known = new Map<string, PhotoKind>();

/** From the alpha of a small copy, `n` pixels wide and high: nothing in the two top corners, and a figure that reaches the foot. */
export function photoKind(alpha: ArrayLike<number>, n: number): PhotoKind {
  const at = (x: number, y: number) => alpha[y * n + x];
  if (Math.max(at(0, 0), at(1, 0), at(0, 1), at(n - 1, 0), at(n - 2, 0), at(n - 1, 1)) > 16) return 'framed';
  let solid = 0;
  for (let x = 0; x < n; x++) if (at(x, n - 1) > 128) solid++;
  return solid >= n / 4 ? 'cut' : 'framed';
}

/** Null until the photo has loaded. "none": it could not be. */
export function useCutout(url: string | null): PhotoKind | null {
  const [got, setGot] = useState<{ url: string; kind: PhotoKind } | null>(null);
  useEffect(() => {
    if (!url || known.has(url)) return;
    let here = true;
    const say = (kind: PhotoKind) => { known.set(url, kind); if (here) setGot({ url, kind }); };
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      const n = 24;
      const cv = document.createElement('canvas');
      cv.width = cv.height = n;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      // A very wide or tall picture would not stand well, whatever is around it.
      if (!cx || im.width / im.height > 1.6 || im.width / im.height < 0.45) return say('framed');
      try {
        cx.drawImage(im, 0, 0, n, n);
        const d = cx.getImageData(0, 0, n, n).data;
        say(photoKind(Array.from({ length: n * n }, (_, i) => d[i * 4 + 3]), n));
      } catch { say('framed'); }
    };
    im.onerror = () => say('none');
    im.src = url;
    return () => { here = false; };
  }, [url]);
  if (!url) return 'none';
  return known.get(url) ?? (got?.url === url ? got.kind : null);
}
