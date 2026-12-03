# The wall screen

Mikey's bedroom Frameo frame (1280×800, landscape), running `/wall.html` full
screen in Fully Kiosk. It's the first thing he looks at in the morning and the
last thing at night. Page: `public/wall.html`. Server: `/api/wall`,
`/api/wall/meditation` in `src/index.js`. Tests: `test/wall.test.js`,
`test/wall.ui.test.js` (set `WALL_SHOTS=<dir>` for screenshots).

## Decisions that stay (don't undo these without asking him)

- **1962 calendar.** The day comes from Missale Meum (1960 rubrics), with the
  Church's colour of the day as the accent.
- **Real paintings only.** The saint's portrait (Wikipedia) or a public-domain
  painting from the Met. Never a generated image: an invented saint on a holy
  image is the wrong kind of mistake.
- **No bare Gospel reference** ("Matt 13:44-52"). He asked what he'd do with it.
- **No rosary mysteries card.** He knows them. A saved page that had it shows a
  painting instead.
- **His meditation book stays out of the repo.** It's copyrighted and the repo
  is public, so the text lives in KV only (`wall:med:<date>`).
- **Texts are never sent for him.** Opening an unread text only shows it; he
  types and taps Send himself.
- **Old browser.** ES5 only (no arrows, `let`/`const`, template strings, `?.`,
  `??`), flexbox not grid, no `color-mix`, no `backdrop-filter`.
- **Setup lives on the server**, not the frame, so a factory reset loses nothing.

## Look (2026-12-03): a museum wall, not an app

- The home screen is the day's painting **full screen**, drifting very slowly
  (Ken Burns, transform-only). Text sits straight on it over a dark gradient
  tinted with the colour of the day: huge serif clock, date and saint bottom
  left; one quiet line each bottom right (weather and when it rains, the next
  event, unread texts or the nearest countdown).
- **No boxes and no small grey labels** on the home screen. Size and spacing do
  the sorting. It has to read from bed.
- **Nothing cut off, nothing scrolled.** Prayers shrink to fit or split into
  pages. The night prayers come one at a time, each staying as long as it takes
  to pray it, never under 20 seconds.
- Mostly-black pages glow grey on this screen, so the painting covers the day.
  At night the screen is warm and dim (and turned down, if Fully Kiosk's
  JavaScript interface is on).
- Full-screen paintings use the full-size file: the Met's original when it's
  ≤4096 px on its longest side, a 1280 px Wikipedia thumbnail for saints. The
  small copy is always underneath as the fallback.

## The day runs itself

- Starts on the home screen. A tap opens the detailed pages (swiping still
  works); after a few idle minutes (setup: 1/3/5/10) it goes back to the home screen.
- Stopping the alarm opens **morning prayers, one step at a time**: offering →
  his meditation → the day. Finishing is saved (`done.am`) for "N days running".
  Before noon, until he's prayed them, the home screen shows a Morning prayers button.
- 9 PM to 5 AM: the night home screen (candle, night prayers in turn, tomorrow,
  alarm, Goodnight). Goodnight turns it black until 5. At 5 it's back to the
  painting.
- Setup → Home screen turns each part on or off.
