import { describe, expect, it } from 'vitest';
import { css, hueOf, pair, shade, type Shade } from './team-color';

/** OKLCH to linear sRGB, each channel cut to what a screen can show. */
function screen([L, C, H]: Shade): number[] {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.min(1, Math.max(0, v)));
}
const withWhite = (s: Shade) => { const [r, g, b] = screen(s); return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05); };
const HUES = Array.from({ length: 360 }, (_, h) => h);

describe('team colours', () => {
  it('white text reads on every one of them', () => {
    for (const h of [null, ...HUES]) expect(withWhite(shade(h)), `hue ${h}`).toBeGreaterThanOrEqual(4.5);
  });

  it('white text reads on both sides of any match, and the two sides differ', () => {
    for (const a of [null, ...HUES.filter((h) => h % 5 === 0)]) for (const b of [null, ...HUES.filter((h) => h % 5 === 0)]) {
      const [x, y] = pair(a, b);
      expect(Math.min(withWhite(x), withWhite(y)), `${a} and ${b}`).toBeGreaterThanOrEqual(4.5);
      const [p, q] = [screen(x), screen(y)];
      expect(Math.max(...p.map((v, i) => Math.abs(v - q[i]))), `${a} and ${b} look the same`).toBeGreaterThan(0.045);
    }
  });

  it('tells two teams of one colour apart by lightness, across the end of the wheel too', () => {
    expect(pair(350, 5)[1][0]).toBeLessThan(pair(350, 5)[0][0]);
    expect(pair(185, 175)[1][0]).toBeLessThan(0.4);
    expect(pair(25, 250)[1]).toEqual(shade(250));
  });

  it('reads the hue of a colour, and none from a grey', () => {
    expect(hueOf(255, 0, 0)).toBe(29);
    expect(hueOf(0, 0, 255)).toBe(264);
    expect(hueOf(128, 128, 128)).toBeNull();
    expect(hueOf(255, 255, 255)).toBeNull();
  });

  it('writes a colour the way CSS reads it', () => {
    expect(css(shade(25))).toBe('oklch(0.5 0.17 25)');
  });
});
