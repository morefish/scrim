import { describe, expect, it } from 'vitest';
import { photoKind } from './cutout';

describe('a player\'s photo', () => {
  const n = 8;
  const draw = (f: (x: number, y: number) => number) => Array.from({ length: n * n }, (_, i) => f(i % n, Math.floor(i / n)));
  it('is a cut-out when its top corners are empty and the figure stands on the lower edge', () => {
    expect(photoKind(draw((x, y) => (y > 3 || (x > 2 && x < 5) ? 255 : 0)), n)).toBe('cut');
  });
  it('is framed when it has a background, or floats', () => {
    expect(photoKind(draw(() => 255), n)).toBe('framed');
    expect(photoKind(draw((x) => (x > 5 ? 255 : 0)), n)).toBe('framed'); // one corner filled
    expect(photoKind(draw((x, y) => (y > 1 && y < 6 && x > 1 ? 255 : 0)), n)).toBe('framed');
  });
});
