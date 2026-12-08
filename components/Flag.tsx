// A player's country, as its flag (Collin, 2026-12-08: "anywhere it states what country they're from, can we have a flag icon instead").
// The drawings are flag-icons (MIT, github.com/lipis/flag-icons). Its styles are imported here, so only the pages that show
// a flag (player, team, match) load them; the home page does not. Flag emoji are not used: Windows shows them as two letters.

import 'flag-icons/css/flag-icons.min.css';
import { flagOf } from '../lib/page-rules';

/** The flag for a two-letter country code, named on hover and for screen readers. Nothing when there is no flag for it. */
export function Flag({ code }: { code: string | null | undefined }) {
  const f = flagOf(code);
  return f ? <i className={`flag fi fi-${f.code}`} role="img" aria-label={f.name} title={f.name} /> : null;
}
