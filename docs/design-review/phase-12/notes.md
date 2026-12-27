# Scrim, Phase 12: the refined look (drawings Collin went through, 2026-12-26)

`shots/` has every page as drawn, desktop (1440px) and phone (390px): home, match, event, playoffs, team, player. `source/` is what the
drawings were built from (`Motion.html` holds the page and all its motion, the `P.*` files the event, team and player pages): not a page that
opens by itself, but the place to read exact sizes, colours and timings. `fonts/` has Scrim Figures, the numerals cut from the logo's S, and
`font.py`, which makes them (it needs Python's `fonttools` and `shapely`, not installed in the project).

The live copy, with the motion, is a private canvas: https://claude.ai/artifact/EBhDb5At6kZQk6njTmkCJh.

Matches, teams and players in them are real, from the saved answers in `fixtures/pandascore/`. The playoffs' results are made up.
The plan is in `PROGRESS.md`, "Phase 12 plan".
