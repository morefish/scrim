import { describe, expect, it } from 'vitest';
import { tabTitle } from './use-title';

// The browser reads `document.title` back with ASCII whitespace trimmed and collapsed (HTML: "strip and collapse ASCII
// whitespace"). useTitle puts its title back whenever it differs, so a title in any other form would be set again forever.
const asTheBrowserReadsIt = (s: string) => s.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');

describe('tabTitle', () => {
  it('adds the site name', () => {
    expect(tabTitle('Team Spirit')).toBe('Team Spirit · Scrim');
  });

  it('is already in the form the browser reads back, whatever spaces the name has', () => {
    // A real player (PandaScore 41089, 2026-12-17): a leading space froze the player page.
    for (const name of [' emptiness死', 'trailing ', 'two  spaces', '\ttab and\nline', '  ', 'NAVI vs  Aurora']) {
      const t = tabTitle(name);
      expect(asTheBrowserReadsIt(t)).toBe(t);
    }
    expect(tabTitle(' emptiness死')).toBe('emptiness死 · Scrim');
  });

  it('leaves other spaces alone, such as a no-break space, as the browser does', () => {
    expect(tabTitle('a b')).toBe('a b · Scrim');
  });
});
