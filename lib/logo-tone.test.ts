// The small copy of a picture: PandaScore's only.

import { describe, expect, it } from 'vitest';
import { thumb } from './logo-tone';

describe('thumb', () => {
  it('asks PandaScore for its 200px copy', () => {
    expect(thumb('https://cdn-api.pandascore.co/images/team/image/1669/navi.png')).toBe('https://cdn-api.pandascore.co/images/team/image/1669/thumb_navi.png');
    expect(thumb('https://cdn-api.pandascore.co/images/team/image/1669/thumb_navi.png')).toBe('https://cdn-api.pandascore.co/images/team/image/1669/thumb_navi.png');
  });
  it('leaves any other address as it is: the site\'s own logos, and signed ones', () => {
    expect(thumb('/logos/esl.svg')).toBe('/logos/esl.svg');
    const sgg = 'https://images.start.gg/images/user/1/image-abc.jpg?ehk=x%3D&ehkOptimized=y%3D';
    expect(thumb(sgg)).toBe(sgg);
  });
});
