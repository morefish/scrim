// A team's colour as the site paints it (Phase 12): whole areas, with white text on them.
// Only the hue comes from the logo. Lightness and strength are ours, so every team is as loud as the next one
// and white text always reads on it (4.5 to 1 or more: lib/team-color.test.ts checks every hue).
//
// Where the hue comes from: `lib/team-hues.json`, a saved list the server adds to each team (`Competitor.hue`), so the big
// card opens in the right colours at once. scripts/team-hues.mjs makes it. A team that is not on it is measured from its
// logo once that is on the page (lib/logo-tone.ts), and stays grey until then.

/** The hue of a colour, in degrees, 0 to 359, on the OKLCH wheel. Null for a colour with no real hue. */
export function hueOf(r: number, g: number, b: number): number | null {
  const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  if (Math.hypot(x, y) < 0.03) return null;
  return Math.round((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Lightness, strength and hue of a colour, as OKLCH takes them. */
export type Shade = readonly [l: number, c: number, h: number];

const between = (h: number, a: number, b: number) => h > a && h < b;

/** One team's colour. Yellows and greens sit a little lighter, or they turn to mud; teals are held back, or they glow. */
export function shade(hue: number | null): Shade {
  if (hue === null) return [0.53, 0, 0];
  // At this lightness a yellow turns olive. It is painted as the amber beside it (Natus Vincere, as drawn).
  if (between(hue, 86, 118)) return [0.555, 0.115, 86];
  const c = hue < 50 || hue > 340 ? 0.17 : between(hue, 60, 130) ? 0.115 : between(hue, 150, 235) ? 0.09 : 0.14;
  return [between(hue, 60, 130) ? 0.555 : 0.5, c, hue];
}

/** Two hues this close read as one colour. */
const NEAR = 26;

/** The colours of the two sides of a match. Two teams of nearly the same colour are told apart by lightness: the second goes dark. */
export function pair(a: number | null, b: number | null): [Shade, Shade] {
  if (a === null && b === null) return [shade(null), [0.42, 0, 0]];
  const [x, y] = [shade(a), shade(b)];
  if (a !== null && b !== null) {
    // As painted, not as read: all yellows are painted one amber.
    const gap = Math.abs(x[2] - y[2]);
    if (Math.min(gap, 360 - gap) < NEAR) return [x, [0.36, 0.065, y[2]]];
  }
  return [x, y];
}

export const css = ([l, c, h]: Shade): string => `oklch(${l} ${c} ${h})`;
