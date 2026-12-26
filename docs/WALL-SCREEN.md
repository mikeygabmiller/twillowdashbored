# The wall screen (`/wall`)

Mikey's bedroom wall: a Frameo 10.1" photo frame (1280x800, hung sideways)
running Fully Kiosk Browser, pointed at
`https://texting.mikeysdetailingsnohomish.workers.dev/wall`. It is
**personal, not business** (Mikey, 2026-12-03: "the first thing I look at in
the morning"). Read this before changing the page or helping with the frame.

## What's on it, and why

Code: `public/wall.html` (the page, ES5 only: the frame's WebView is old) and
the wall block in `src/index.js` (`/api/wall`, `/api/wall/meditation`).
Tests: `test/wall.test.js`, `test/wall.ui.test.js`, `test/wallprayers.ui.test.js`.

- **Morning:** the feast on the **traditional 1962 calendar, always**
  (Missale Meum), with the saint's portrait (Wikipedia) or, failing that, a
  painting; weather with the sun's path; today's events; countdowns; unread
  texts only (nothing shows when there are none).
- **Pray:** his meditation for the day, a painting, the Morning Offering.
- **Coming up:** two weeks of events, a painting, countdowns, to-do.
- **Night (9 PM to 5 AM):** night prayers, a candle, tomorrow (feast,
  events, weather, alarm). Goodnight turns it black until 5 AM; a tap peeks.
- **Alarm:** set on the frame (gear, Alarm row), one time per weekday,
  bells/chime/beep made in the page, a sunrise glow for 15 minutes before,
  Stop and Snooze. "Test in 1 minute" proves it rings with no tap.
- **Paintings:** the Met's Open Access collection, European Paintings,
  public domain only, titles filtered to sacred subjects, leaning on the
  season. A different one per page per day.
- **It updates itself:** it checks `/api/version` every 10 minutes and
  reloads on a new build. No restart needed after a deploy.

Decisions he made (don't undo without asking):

- 1962 calendar only. No Luminous mysteries, no new-calendar feasts.
- No Gospel reference ("what would I do with it") and no rosary mysteries
  list (he knows them).
- Events: games, jobs, school. His routine (prayers etc.) is kept off: events
  marked free/transparent are dropped, and Setup has a hide list. **Except
  church** (2026-12-05: his Mass and confession times are marked free): a free
  event whose title says Mass, Confession, Adoration, Benediction, Vespers,
  Compline, Holy Hour, Stations of the Cross or Tenebrae shows (`WALL_CHURCH`).
  Only the wall sees free events (`bkFetchCalAll`); booking still treats free
  time as open (`bkFetchCal` filters them out).
- **Three saints to ask for help, morning and night** (2026-12-05, his
  format: "St. Joseph, patron of …, please help me to …"). A step in the
  morning prayers after his meditation, and one of the night prayers on the
  night home screen, before "Into Thy hands". Two lists in `wall.html`
  (`SAINTS_AM`, `SAINTS_PM`), three a day in turn. Only long-held patronages,
  nothing invented. Not on the old Night page card: it shrank every prayer
  there to small print.
- **A week's warning before the typed-in book runs out**: the home screen
  says "Meditation book: N days left · Send Claude photos of the next pages".
  `/api/wall` sends `medThrough`, the last date saved (`wall:medlast`, moved on
  each save).
- He wakes at 5 AM at the earliest.
- Saints get real paintings, not AI images.
- **His meditation book** ("daily meditations for young Catholics", by
  date) is typed in from photos he sends and stored in KV only
  (`wall:med:<date>`, `POST /api/wall/meditation`), **never in this repo**:
  the book is copyrighted and the repo is public.
- Opening an unread text marks it read; a text only sends when he taps Send.

## Look (2026-12-03): a museum wall, not an app

- The home screen is the day's painting **full screen**, drifting very slowly
  (Ken Burns, transform-only). Text sits straight on it over a dark gradient
  tinted with the colour of the day: huge serif clock, date and saint bottom
  left; one quiet line each bottom right (weather and when it rains, the next
  event, unread texts or the nearest countdown).
- **No boxes and no small grey labels** on the home screen. Size and spacing do
  the sorting. It has to read from bed.
- **Nothing cut off, nothing scrolled.** Prayers shrink to fit or split into
  pages. The night prayers come one at a time, at his pace.
- Mostly-black pages glow grey on this screen, so the painting covers the day.
  At night the screen is warm and dim (and turned down, if Fully Kiosk's
  JavaScript interface is on).
- Full-screen paintings use the full-size file: the Met's original when it's
  ≤4096 px on its longest side, a 1280 px Wikipedia thumbnail for saints. The
  small copy is always underneath as the fallback.

## The day runs itself

- Starts on the home screen. A tap opens the detailed pages (swiping still
  works); after a few idle minutes (setup: 1/3/5/10) it goes back to the home screen.
- **Morning prayers wait on the screen** (2026-12-26, his answers: he forgets
  or is rushed; "already on the screen"; about 3 minutes; English). From when
  the screen comes on until noon the first prayer is there, with the time, no
  alarm or tap needed, until he prays them or taps Skip (that day only; the
  home screen keeps a button). Offering → his meditation → three saints → the
  day. Stopping the alarm opens them too.
- **Night prayers are guided** (same day, in place of a timer): Next at his own
  pace on the night home screen. Act of Contrition → St. Michael → Angel of God →
  Visit, we beseech Thee → Our Lady's anthem for the season → three saints →
  Into Thy hands. "Amen, goodnight" counts the night and turns it black until
  5; plain Goodnight only turns it black. **No examen: he was offered it and
  didn't pick it.**
- **Days in a row**, mornings and nights apart (his pick over "days this
  month"). A night counts for the evening before until the screen comes on
  (`eveningOf()`). Kept on the frame (`wall-owed`) until the server has it.
- He passed on: Latin, midday prayers, an intentions list, a guided Rosary, a
  bedtime bell.
- Anthem dates (`anthemFor`): Alma from the Saturday before Advent, Ave Regina
  from the night of Feb 2, Regina Caeli from Holy Saturday night, Salve from the
  Saturday after Pentecost.
- Setup → Home screen turns each part on or off.

The detailed pages above (Morning, Pray, Coming up, Night) are still there: a tap
on the home screen opens them.

- **Past midnight it shows the day he's about to wake up to** (2026-12-24: he's
  often up past 12, and it had skipped to the day after). `ahead()` in
  `wall.html`: from midnight until the screen comes on, "Today", with that
  day's saint, events still to come, weather and alarm.

## Touch (2026-12-24: "hard to navigate, the touchscreen isn't super responsive")

- **A bar of page buttons** along the bottom of the detailed pages: Home, each
  page by name, Goodnight on the night page, the gear. Not on the home screen,
  which stays a painting. It replaced the dots.
- The page reads touches itself: under 50 px of movement is a tap however slow,
  50 px sideways is a swipe at any speed, a second touch within 0.3 s is a
  bounce, and a tap up to 36 px beside a button counts for it. **That last one
  is off in chat and setup**, where a near miss could send a text or delete a
  page.
- A ring shows where the frame felt his finger. No ring means the frame's glass
  missed it, which no change to the page can fix.
- The two-minute refresh waits while a finger is down.

## The frame: how it was set up (2026-12-03)

Done entirely from his **Android phone** in Chrome, with an OTG cable to the
frame: no laptop, no app.

1. Frame: Settings, About, Beta program, **ADB access on**. (The approve
   prompt only appeared after toggling it off and on.)
2. Phone: `app.tangoapp.dev` (web ADB over WebUSB), connect, approve on the
   frame.
3. The APK (`Fully-Kiosk-Browser-v1.61.4.apk`) was uploaded to `/sdcard`
   (the file picker greyed it out, so it was installed from the shell):

   ```bash
   cp /sdcard/Fully-Kiosk-Browser-v1.61.4.apk /data/local/tmp/fully.apk
   pm install /data/local/tmp/fully.apk
   monkey -p de.ozerov.fully 1
   ```

4. In Fully: start URL set to the wall page; he signed in with his dashboard
   password on the frame itself (never typed into a chat or stored here).

### Starting on the wall page after a restart

The first unplug went back to Frameo: **Launch on Boot was never on**. What
fixed it:

```bash
appops set de.ozerov.fully SYSTEM_ALERT_WINDOW allow
monkey -p de.ozerov.fully 1
```

Then in Fully (swipe in from the left edge, Settings): **Device Management,
Launch on Boot: on**. A reboot test landed on the wall page.

**Making Fully the home screen is not possible on this frame.** The HOME
query (`cmd package query-activities -a android.intent.action.MAIN -c
android.intent.category.HOME`) lists only Frameo
(`net.frameo.frame/.ui.activities.AWaitForDeferredInitCompleted`) and
`com.android.settings/.FallbackHome`. The frame runs an older Android: `pm`
has no `list` or `query-activities`, use `cmd package` instead.

### Fully Kiosk settings that matter

- Device Management: **Launch on Boot on**, **Keep Screen On on**.
- Screensaver off.
- Web Content Settings: **autoplay audio/video on** (or the alarm rings
  silently).
- The frame's volume up.

### If it ever boots to Frameo again

1. Frame: Settings, About, Beta program, ADB access on (tap the photo for
   Frameo's menu bar and its gear). Connect with Tango from the phone.
2. Check Fully is still installed: `pm list packages | grep fully`
   (expect `package:de.ozerov.fully`). If not, redo the install above.
3. Run the `appops` and `monkey` lines above, check Launch on Boot, then
   `reboot` and watch.
4. If Frameo still wins: the next step would be disabling Frameo's home
   activity (reversible with `pm enable`). Not tried; walk Mikey through it
   carefully, and record the undo first.
5. Turn ADB access off again afterwards. To reach Frameo's settings while
   Fully is in front: Fully's left-edge menu, Exit (or `am start -a
   android.intent.action.MAIN -c android.intent.category.HOME`).

## Ideas he hasn't decided on

Offered, not built (ask before building any):

1. Fast, abstinence and Holy Day warnings the night before (1962 rules:
   Fridays, Ember Days, vigils).
2. The Angelus at 6 AM, noon and 6 PM, with a bell.
3. A two-line saint blurb under the feast.
   (Offered 2026-12-05 again with fast-day warnings, the Angelus, First
   Friday/Saturday and confession counter, leave-by time, birthdays and a night
   examination; he picked church times, the saints and the book warning.)
4. A photo slideshow page from a Google Photos album.
5. "Leave by" time for the first event, from drive time.
6. Night: the St. Michael prayer, a rotating examination of conscience.
7. First Friday / First Saturday reminders; a "days since confession"
   counter reset by a tap.
8. Birthdays and patron-saint days from his calendar.
