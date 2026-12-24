# 50/50: the before-and-after reel studio (`/studio/`)

Two photos of the same spot go in, before and after. The before gets *washed* into the
after on screen by a detailer's own tools, with sound, and it comes out as an MP4 for
Instagram, Facebook, Shorts or texting to the customer. Built overnight Dec 23 to 24,
2026, when Mikey asked for something useful he'd enjoy for months and left the idea open.

**Why this one.** `mikeysite/social/PLAYBOOK.md` says reels reach far more new people
than photo posts, and there were none. The gap was the videos, not the posting.

**The rule it lives by:** he won't push buttons in a dashboard. So two photos in must
give a finished video with nothing else touched. Everything past that is for fun. If a
change adds a step before the video exists, it's the wrong change.

## Where things are

Static files, no build step, no server code, no login. **Everything in `public/studio/` is
on an open web address and this repo is public:** nothing private goes in it.

| File in `public/studio/js/` | What it does |
|---|---|
| `app.js` | the screens and the address after `#` (`/`, `/job/ID`, `/shoot`, `/shoot/ID/after`, `/show/ID`, `/shared`), updates |
| `home.js` `studio.js` `save.js` `show.js` | jobs list, the editor, the finished video and captions, the customer's full-screen view |
| `shoot.js` | the camera: the before shows through, says one thing at a time, takes the after itself |
| `importer.js` `photos.js` `fit.worker.js` `align.js` | open photos, work out pairs and order, line them up, match the light |
| `wash.js` `fix.js` `live.js` | wash it by finger, line up by hand, choose what a wide photo shows, blur a plate, a face or a key, the live sound |
| `recap.js` | one reel out of several jobs: picks the spots, the order and a different tool for each |
| `say.js` `talk.js` | words along the bottom (a tip, or what he's saying) and the screen that records his voice over a reel |
| `engine.js` `shaders.js` `tools.js` `art.js` `gl.js` | the picture. Every frame is worked out from the time alone, so the small preview and the full video match |
| `audio.js` `level.js` `export.js` `player.js` | sound made in code, how loud it comes out, the MP4, playing on screen |
| `words.js` | every hook, tip, caption, town and review. His rules are in the comments |
| `ideas.js` | "One to shoot next" on the home screen: 29 spots, how to shoot each, and its words |
| `store.js` | jobs and photos, kept in the browser on that phone (IndexedDB) |

- **Photos never leave the phone.** That also means a phone reset loses the jobs, and the
  laptop doesn't see them. Saved videos are ordinary files.
- **Sorting a pile** (`pairUp`, `alike`, `splitPicture`) was built against 435 pairs of his own
  job photos, because the first version thought any two car interiors matched. Three things
  decide it: eight minutes or more between the two (two afters in a row look more alike than
  any before and after), the match falling apart when it's nudged, and the big shapes agreeing
  (`sure` in `align.js`). On 14 whole days of his photos it found every pair shot from about
  the same place, plus one wrong one, the two sides of a white truck. Photos with no partner
  are normal and never hold up the video. A side-by-side is known by the hard line near its middle, never by its halves looking
  alike: that cut one ordinary photo in three. If you change any of it, test on real days, not
  on the samples: the samples passed all along.
- **Where the camera looks** (`readPair` and `bestView` in `engine.js`). A tall video shows about
  a third of a wide photo, so it has to pick. What changed is measured half by light and color
  and half by texture (crumbs, mud, hair). On light alone, a sunnier driveway beat the dirty
  wheel next to it. The opening, the last look and the prints use the same pick, and on a wide
  photo the washing ends there, so the big change is the last thing you see. A hard patch of sun
  in one photo and not the other can still fool it, so he can overrule it under Look, "Choose
  what to show" (`spot.focus`).
- **Saving works down a list by itself** (`WAYS` in `export.js`): the phone's video chip at full
  size, its software, then both at 720p, and last, filming the screen. It opens the finished
  file and looks at it (`looksRight`), because a chip can say yes and hand back green. That
  check only says no when it's sure: its first version threw away a good video over one fast
  frame. What worked is where it starts for the next week. The sound falls back the same way.
- **Every reel comes out as loud as the next** (`level.js`): -14 LUFS, the broadcast meter, about
  where Instagram sits. Setting it by the tallest peak made steam four times as loud as tape.
  If you change a sound in `audio.js`, check it on a phone speaker too (nothing under about
  500 Hz): the polisher was all motor hum there and nearly vanished.
- **The foam is its own picture** (`makeFoam` in `gl.js`), made once a visit: soft puffs, creases
  and round bubbles. Foam has almost no lit side, so the shader shades the creases and leaves
  the rest white. Lit from one side it turned into snow, then mountains. It dips and darkens
  where the photo under it does (`form`), so a covered car still looks like a car. Before that
  it was a blank white screen for a full second.
- `lib/` holds two small open source pieces (MP4 writer, AAC encoder); licences beside them.
- **A recap borrows its photos from the jobs it was made of,** so `removeJob` only deletes a
  photo nobody else uses. It names a month only when every photo carries its own date, and
  towns only when every job has one: anything less would be a claim nobody checked.
- **His voice** is `reel.voice` (when it was made, how long, and `marks`: when he was talking).
  The recording sits in the `files` store under the job's id plus `:voice`, so it dies with
  the job. Everything is worked out on the phone: no speech service, no key, no cost. That's
  also the limit: the words on screen are the ones he read or typed, timed to his breaths
  (`speakTimes`), not a transcript. Tested on 30 spoken clips: nine phrases in ten within
  0.2 seconds, the worst half a second off.
- **Words off by default.** A new reel has no tip on it until he taps for one, ideas included:
  with nobody talking, a tip chopped into pieces read as strange (Mikey, 2026-12-24). Every
  `say` in `KINDS` and `IDEAS` is his own posted advice cut short (`GBP-POSTS.md` and
  `posts.cjs` in mikeysite; only moss was written here). Change one and it must still be true.
- **Captions are a few plain sentences** (Mikey, 2026-12-24: the first ones were "strange and
  unnatural"): `line` says what it was and how it came out, `tip` is one thing to try, then
  stop. No lists, no quiz question at the end, no "Same X, before and after."
- **An idea is a kind** (`kindOf` finds both), so naming a spot after one sets its tool, hook,
  tip and caption. `when` is the months it fits. It isn't offered again for about ten months
  after he shoots it. A new idea is one entry in `ideas.js`; the tests hold it to the rules.
- A reel lasts as long as its words. A tip slows the wash a little; his voice never changes
  the picture's speed, because he timed himself to it. When the words run past the wash, the
  tape slides back in for a second look at the before (`looksBack` in `say.js`), so the
  picture never just sits there.
- **The last screen** (`drawWall`) is the prints, his name, and a Google review if he adds one
  (`reel.review`). The screen lasts long enough to read it.
- **Don't trust focus for the keyboard.** Android's Back closes it and leaves the box
  focused; `keyboard()` in `ui.js` watches the space left instead.
- A reel's tool is `reel.tool`; a spot can have its own (`spot.tool`), which wins.
- Reviews in `words.js` are whole and word for word off his reviews page, typos included.
  Never shorten one. The test holds a fingerprint of them, so an edit fails it on purpose.
- **Deleting has an Undo**, so `deleteJob` hides the job first and `sweep` clears it out later.
  "Save photos to phone" is in the job's menu, for when a phone is about to be replaced.
- `samples/print-*.jpg` are the four samples' pictures, drawn by `thumb.js` once and kept, so
  the first open has no grey squares. If a sample changes, make them again.
- `KINDS` in `words.js` decides which tool and tip a kind of spot starts with.

## Design

- **The name** is the trade's own word: a 50/50 is a panel half done, painter's tape down
  the middle.
- **The one bold thing is blue painter's tape** with marker on it: the divider, the labels,
  the hook. Everything else stays quiet.
- **Light, not black.** Dark pages throw him off (the call page and the headlight page both
  went white). Black type, and brand red `#E31924` only on the main thing to tap.
- Barlow for the app (the logo's family), Covered By Your Grace for the marker.

## Changing it

1. After any change in `public/studio/`: `node scripts/studio-sw.mjs` (updates the offline
   file list; `test/studio.test.js` fails until you do), and bump the build label as usual.
2. `node test/run.mjs all studio`. The browser half imports photos, washes one by finger,
   shoots with a pretend camera, talks into a pretend microphone and opens it with no
   signal, in about three minutes.
3. **Look at frames.** `node scripts/studio-render.mjs` makes stills or a full video
   from the command line (`--say tip`, `--voice a.wav`, `--review "Name"`, `--recap`,
   `hidebefore=` and `hideafter=` to blur a plate, `focus=0.7:0.6` to aim it; one time in
   `--stills` gives one full-size frame, good for a cover). A test can't tell you the soap looks like smoke, marble or whipped cream; it did, all three.
4. A phone gets the new version the next time it opens the app on the jobs screen. It never
   swaps while he has a job open.

## What a computer can't prove

A real phone's camera, microphone, tilt, share sheet, encoder speed, installing, and how the sound
sounds out loud. Playwright's Chromium can't write H.264; real Chrome can, and that's what
the video saving was checked in.
