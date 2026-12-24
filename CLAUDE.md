# Working in this repo

## Ship your own work — don't wait to be asked

When a change is finished, **merge it**. Don't open a PR and stop for approval, and
don't ask "want me to merge?" — that question has a standing answer, and it is yes.

The full move, every time:

1. Work on a feature branch off the **production branch**
   (`claude/qqc-submission-auto-text-cspjc3` — see `DEPLOY.md`, and never off the
   GitHub default branch, which is stale).
2. Bump the build fingerprint in **both** files, kept identical:
   - `src/index.js` → `const BUILD = 'YYYY-MM-DD·label'`
   - `public/index.html` → `var APP_BUILD = 'YYYY-MM-DD·label'`
3. Run **`npm run test:all`** — one command, every suite, ~3 minutes. It runs four
   at a time and re-runs any failure alone before calling it a failure, so a suite
   reported FLAKY passed on its own and a suite reported ✗ really is broken.
   While iterating, filter to what you touched: `node test/run.mjs ui polish peek`.
   Don't go back to `npm test` + `npm run test:ui` as two serial commands — that's
   the same work in triple the wall clock.
4. Push, open a PR **into the production branch**, mark it ready, **squash merge it.**
5. Report what shipped, and say plainly whether you could verify it live.

## What "finished" has to mean before you merge

- **Both suites run.** Not "the one I touched" — all of it. `npm run test:all` is
  both, in one go.
- **No new failures.** A test that fails identically on the base branch with your
  changes stashed is pre-existing and doesn't block the merge — but **verify that
  claim by actually stashing and running it**, and name the failure in the PR body.
  Never wave a red test through on the assumption it was already broken.
- **The fingerprint is bumped.** An unbumped build makes the live-verification step
  meaningless, because `/api/version` will read correct while serving old code.
- **A test that depends on the date pins it**: `pinClock()` in `test/clock.mjs`,
  called before the worker loads. Four suites went red on their own at the
  holidays.
- **New behavior has a test.** This app is one 12k-line HTML file and one 12k-line
  worker; the UI suite under `test/*.ui.test.js` is what keeps that honest.

If any of those fail, fix it or leave the PR unmerged and say why. "Tests were
failing so I merged anyway" is never the right call.

## Don't claim it's live when you can't see it

Merging is not shipping. Cloudflare deploys the production branch to the live URL,
and the **only** proof is the live URL itself:
`GET /api/version` matching the fingerprint you just set, or the ☰ footer reading
`✓ live`.

Some sandboxes block that host. If you can't reach it, **say so** — "merged, could
not verify live from here, please check `/api/version`" — and hand over what to look
for. Never substitute "I pushed it", the Worker's `modified_on`, the version list, or
code read back through the Cloudflare MCP. Those all move for preview builds off
non-production branches and say nothing about what the live URL serves.

Also: the dashboard is installed as a PWA. Mention closing and reopening it after a
deploy, or the service worker keeps serving the old cached shell and the change will
look broken.

## Still stop and ask about these

Shipping without approval covers the app's own behavior — screens, flows, styling,
copy, tests, refactors. It does not cover:

- Anything that **sends messages to real customers** on its own — new automatic
  texts, blasts, autopilot cadences, or widening when an existing automation fires.
  Real people get these on real phones.
- **Deleting or rewriting stored data** — threads, money entries, config, KV keys —
  including migrations that aren't reversible.
- **Secrets and billing** — Twilio, Cloudflare, Gemini, Resend keys, or anything that
  changes what an API call costs per use.
- Changing the **production branch** or the deploy wiring itself.

For those, do the work, then stop and lay out what it would do before it runs.

## House style

- **Match the file you're in.** Both big files are dense ES5-ish JS with comments that
  explain *why a decision was made*, not what the line does. Write those comments.
- **Names are the customer's language,** not the schema's: "Waiting on you", "Do not
  text", "On a plan" — not `awaitingReply`, `optedOut`, `plan.every`.
- **The list row is the cheap surface.** `buildIndexSummary()` in `src/index.js` is
  what every board, badge and peek reads. Prefer mirroring a field there over loading
  a thread — and note that reading a thread through `openThreadForRead()` **clears
  unread**, which is a real side effect, not a detail.

## 50/50, the before-and-after reel studio (`/studio/`)

Two job photos in, a finished vertical video out, made on his phone (2026-12-24).
Its own little app in `public/studio/`; the worker, `/voice` and customer texts don't
touch it. Read `docs/STUDIO.md` before changing it. After any change in that folder run
`node scripts/studio-sw.mjs`, or the offline copy goes stale and the test fails.

## The wall screen (`/wall`)

His bedroom photo frame, personal, not business. Before changing
`public/wall.html`, the wall block in `src/index.js`, or helping with the
frame itself, read `docs/WALL-SCREEN.md`: his decisions (1962 calendar
always, no Gospel reference, no mysteries list, the book stays out of the
repo), how the frame was set up from his phone, and how to recover it if it
boots back to Frameo.

## Ceramic coating jobs

Before recommending or ordering a coating, read `docs/CERAMIC-COATING.md`. It holds
what Mikey uses (CarPro CQuartz UK 3.0, DLUX, FlyBy Forte), why, and what was
turned down. A chat once switched him to another brand without knowing the reasons.

## The job close-out (a finished job files itself)

Mikey, 2026-12-22: he never taps "done", so finished jobs left no money, review
ask or rebook behind. `THE JOB CLOSE-OUT` in `src/index.js`, held by
`test/closeout.test.js`. 6 to 8:30 PM Pacific (and 9 AM for a late one) it reads
the day's texts and closes each job: booking done, chat Won, price logged as
owed, and one email with a drafted review text.

- **What closes a job:** his finish text; else an "on my way" text plus the time
  the job takes; else the agreed time passing (his ask). An "on my way" text
  beats the booking's date, because days get moved by text and the booking never
  hears. If the texts talk about another day, it stays open and he's asked once.
- **He answers by replying:** SEND, SKIP, PAID, a price, YES, NO, MOVED, UNDO.
  Any other words are refused and **never reach the customer** (`coReply` runs
  before `runAssist`). `send: ...` sends his own words.
- **Nothing texts a customer until he replies SEND.** The review draft is offered
  for every job, happy or not (Google's rule), once per customer. The rebook
  draft comes at `rebookDays` or their plan's interval, two a day at most.
- `closeout:v1` holds the jobs and what UNDO needs. Its `start` is the day it
  shipped: older jobs are his to look over. `GET /api/closeout?preview=1&since=`
  lists what it would close and writes nothing; `POST /api/closeout` files only
  the ones **he has said yes to**. Off switch: `closeOut: false` in `/api/config`.

## What the texts settled (`tjRead`, `bkWithTexts`)

2026-12-22: he agrees, moves and calls off jobs by text and never taps
Confirm. `tjRead()` in `src/index.js` reads a conversation in order (no AI) for
the day agreed, a day offered, a job called off and the visits made.
`bkWithTexts()` puts that on each open booking as `txt`, which Bookings,
Schedule, the day board, `/voice` info and the heads-up emails to him show.

- **It only reads.** Nothing is confirmed, moved, cancelled, saved or texted.
  Filing finished jobs is the close-out's (`co*`), a separate reader.
- A moved job shows on both days, saying so: a job twice beats a job missing.
- **After changing a rule, re-grade it on his real texts** (read only, never
  committed): 49 right, 1 wrong, 4 silent of 54 visits. Days settled only by
  phone aren't in the texts. Held by `test/booktexts.test.js` and `.ui`.

## Texts that go to customers

**Never send an SMS/text to a customer without first showing Mikey the exact
draft and getting an explicit "send."** This applies to `/api/send`,
`/api/schedule`, and any other route that sends or queues a customer message,
even when Mikey says "text them" or "reach out to them." Show the draft first,
then wait for the go-ahead. (His rule, first added on the stale default branch
in PR #266; repeated here so sessions working on the production branch see it.)

Mikey's rules for any automatic text (2026-10-10):

- **No em dashes**, in the template or in anything dropped into it. His saved
  service name has one ("Full Detail", a dash, "In & Out"), so texts use
  `bkTextService()`, never `bk.serviceName` raw.
- **Plain words he'd type himself.** Not app talk ("see what's coming up",
  "it doesn't expire", "all I need on your end").
- **Leave the door open.** He usually texts customers himself before a job to
  sort out details, so an automatic text shouldn't read like the last word.
  Say he'll probably be in touch, and ask them to reply with anything he
  should know.

**Clear, correct grammar, in every text a customer reads** (Mikey,
2026-11-27: "a special focus on phrasing", "clarity and grammar, proper
grammar and proper sentence phrasing", "especially the longer ones"). Not
only automatic texts: templates, AI drafts, the Polish buttons and the helper
page too. A capital to start every sentence, punctuation to end it, no two
sentences joined with only a comma, no missing words. Longer texts get the
most care: answer first, one idea per sentence, next step last. Casual words
are fine; broken grammar is not. Details: rule 1 and section 3 of
`docs/WRITING-STYLE.md`.

**Sound like him.** Before writing or changing anything a customer reads (a
template, an AI prompt, a draft, a scripted reply), read
`docs/WRITING-STYLE.md`. It is measured from the 664 texts he typed himself
(built 2026-11-24) and holds his decisions on what a stand-in may decide.
Where it disagrees with the dashboard's auto-generated voice fingerprint, the
file wins.

The guide is also **built into every draft** (reply drafts, follow-up drafts,
appointment confirmations, the website quote opener) as `WRITING_STYLE_GUIDE`
in `src/index.js`, a generated copy. After editing `docs/WRITING-STYLE.md`,
run `node scripts/sync-writing-style.mjs`; `test/writingstyle.test.js` fails
until you do. Instant drafts run on Claude Haiku 5.5, and an **hourly drafter**
on Mikey's own Claude plan writes better ones into the same box. Its key opens
two routes and nothing else. Read `docs/HOURLY-DRAFTER.md` before touching
`DRAFTER_ROUTES` or widening what that key can reach.

**The guide is also enforced, not only quoted** (2026-12-01, after the live
counter showed 1 of his last 20 drafts sent word for word). Three pieces in
`src/index.js`, held still by `test/textcheck.test.js`:

- **THE CHECKER** (`textFaults`, `tidyText`): section 3, 6 and 12 of the guide
  as code. A fault only a rewrite can fix (a comma splice, a list, two
  questions, "our team") costs the reply draft its one redo; anything
  mechanical (capitals, end marks, dashes, emoji other than 💪🏼 and 😅,
  "Okay", "ya", a greeting mid-conversation) is fixed for free. Every AI path
  that writes a customer text runs through it; the Polish buttons and email
  replies get its `grammar` mode, which never touches his wording. **Every
  rule must pass the guide's own corrected examples.** If you change a rule
  in `docs/WRITING-STYLE.md`, change the checker and its test with it.
- **THE CLOCK** (`timingContext`, `datedTranscript`): every draft prompt gets
  the date, when each text came in, and whether a greeting belongs. Prompt
  only: the invented-price and invented-time gates read the undated
  `transcript()` on purpose, so a timestamp can never back a made-up time.
- **WHAT HE CHANGES** (`editLessons`): his edit log counted, not summarised by
  a model, into every draft prompt, the hourly drafter's `playbook`, and Train
  AI → "What it learned from your edits". `GET /api/ai/edits` shows the raw log.
- **His Customer Experience Playbook** (the doc he uploaded, 2026-12-01): its
  hard rules are checker faults too, all three spending the redo, and the
  hourly drafter gets `breaks_rule` for them: no promised result (`promise`:
  "completely gone", "like new", "it won't come back"; a hedged "I can't
  guarantee…" is his voice and passes), no "licensed"/"insured" (`claim`), no
  asking for 5 stars (`stars`). Guide section 7.21 holds its tough-jobs
  knowledge, and each `CX_TOPICS` worry carries its question and limit
  (`tip`). Held by `test/cxplaybook.test.js`. **Not adopted, on purpose:** its
  "loose punctuation, sometimes lowercase" voice note (his Nov 27 grammar
  decision wins) and its em dashes. **Overruled by him** (yes/no answers,
  2026-12-02, saved as 39 kept facts in `ai:facts`): he DOES go to Sultan, the
  Clean Club MAY be mentioned, he takes widespread mold and small vomit/urine
  jobs (extra charge), uses ozone, and picks who gets a review ask.

**Make them feel heard, and ask instead of guessing** (Mikey, 2026-12-01: never
"yeah $330" to a customer worried about a moldy car's smell; "a customer
journey worthy of a 5-star review every time"; "if the AI is basically just
guessing something it would need me for, 100% have it ask me"). Guide rule 12
and section 7.20, enforced in `src/index.js`, held by `test/heard.test.js`:

- **`concernsIn` / `concernFault`**: the worries, problems and plans a customer
  mentions (mold, smell, stains, pets, selling, a gift, nerves, a bad last
  detailer). The reply prompt names them, and a draft that never answers one,
  or answers it in one line, spends the reply draft's redo. Narrow on purpose:
  every topic it finds forces the draft to talk about it.
- **Ask first:** a worry with no question mark still goes to `askOwnerChoices`,
  which is told to ask whenever a reply would have to guess what he does about
  a problem. On `/voice` he can tap an answer, **type his own answer**, and tick
  **"Remember this"**.
- **His kept answers** (`ai:facts`, `factsContext`) go into every reply draft,
  the ask-first check (so it never asks the same thing twice), the Coach and
  the hourly drafter's `playbook`, and count as "written down" for the price
  gate. Train AI → "What you've taught it" lists them, adds one, removes one.
- **Train AI → "Practice the tough moments"** (`TRAINER_MOMENTS`,
  `/api/ai/practice`, `/api/ai/practice/judge`): his easiest way to judge it.
  Realistic hard moments run through the real pipeline (ask first, then
  draft); he taps "I'd send this" or "Not right" (+ reasons, + his own
  wording). His wording becomes a voice sample and an edit pair; the verdicts
  never touch the "sent word for word" count, which is about real sends. It
  never saves a conversation or texts anyone.
- "I'd be happy to" and "let me know if you have any questions" are **his**
  (7 and 8 of his 601 typed texts), so they are off the AI-tell list.

## The Google Voice page (`/voice`): start simple, add back only what he uses

Mikey, 2026-11-19: he uses Google Voice for his personal texts and felt the
dashboard's features "got out of hand". `public/voice.html` is his
conversations laid out exactly like Google Voice, and the rule for it is
**nothing Voice doesn't have, except what he says he actually uses.**

- **Added back so far:** Polish (✨ in the message box, with Undo), scheduled
  send (🕒 beside send, the dashboard's quick times plus a picker; scheduled
  texts show outlined with Edit and Cancel), and the address found in the texts
  (a strip under the name: Save, then Directions). Voicemails show in the
  chat as a card with the transcript and a play button (they stay on the
  Voicemail tab too). Second batch, picked off the full list of what was left
  out: photo viewer (full screen), his usual openers (chips over an empty box,
  from `/api/ai/style`), calls in the chat (a recorded call is a card, other
  rings a one-line entry), tapbacks (drawn on the message, same parser as the
  main app), saved drafts (per phone in this browser, "Draft:" on the row) and
  names (the picked-up name gets "Looks right" / "Edit"; no name, "Add a name").
- **Third batch (Mikey, 2026-11-23):** the reply already written. With ☰ >
  AI that runs by itself > "Have a reply already written" on (switched on
  2026-11-23 at his word), the server drafts in his voice when they text and
  the draft goes **straight into the message box**, with one line above it
  ("Drafted for you", X to throw it away). It only fills an empty box, never
  over words he typed (he gets "Use it"), and each draft goes in once. A send
  carries `aiOriginal`/`aiBy` like the main app, so the drafter learns from
  his edits. A "Needs you" question (a fact only he has) shows in the same
  place with its answers as taps. And **ⓘ in the chat header** opens
  conversation info: their website bookings (status, time, car, add-ons,
  price, address, their notes), the quote, and what's on file. Read only.
- **All texting and conversation work goes here now** (Mikey, 2026-11-23:
  "all future changes that affect the texting and conversation screens need
  to go to the voice style screen, that's a normal screen now"). The classic
  conversation screen in `index.html` is the fallback, not where new things
  go. Build a texting change in `voice.html` and test it in
  `test/gvoice.ui.test.js`; only touch the classic screen when the change
  is shared server behavior or he asks. The "add back only what he names"
  rule still holds: him asking for it is the naming.
- **The look is the Google Voice Android app**, from his own screenshots
  (2026-11-23, dark mode): square icon-only button (plus, or the dial pad on
  Calls and Voicemail), no avatar beside their texts, a time header where a
  conversation picks back up ("Tuesday, Jun 23 • 6:29 PM") and one time under
  the newest text, plus and camera inside the box with a round SMS send
  button, a call-back button on every call row, voicemail rows with the length
  on the right, and New message with a To pill, Suggestions and Next. **No
  Contacts tab**, though Voice has one: he said he doesn't need it.
- **Sizes are Voice's, measured** (2026-11-23, off his screenshots: his
  phone is 384 wide). Rows 74 with a 40 picture at 24, search pill 48, square
  button 56, tabs 80, header 64, bubbles 16px on a 24 line with 16 padding and
  88 kept clear on the far side, composer 48. Voice's font (Google Sans) runs
  narrower than Roboto, so text sizes are set so a line holds the same words
  his Voice does; a bubble wraps at the same word. Check a layout change
  side by side against his screenshots before shipping it.
- **Hold to select** (his screenshot, 2026-11-23): hold a row (or right-click)
  and it becomes a card with a check; taps add more; the bar reads
  "N selected" with Archive (Unarchive in Archive) and Undo after. Voice's
  bar also has **Delete; it's left off**: the dashboard has no way to delete
  a conversation, and erasing customer history is his call. Ask before adding
  one. Unread rows carry Voice's blue dot.
- **It's his texting screen** (Mikey, 2026-11-19). `index.html` sends the
  front door and every `?c=` link to `/voice`, and in the main app `setTab
  ("messages")` and `openThread()` go there too. `?waiting=1`, money links and
  `?classic=1` (Voice's "Dashboard" row) stay put. Switch: More > Settings >
  Texting screen, stored per browser as `mkd-voice-home`. Never fires on
  `*.test` / `127.0.0.1`, which is where the other suites load the classic app.
- **Working on a bad signal (2026-12-22).** Not new features, the ones Voice
  has that were missing or broken. Checked in `test/voiceapp.ui.test.js` and
  `test/offline.ui.test.js`:
  - The page opens from the phone's own copy (`VOICE_FILES` in `public/sw.js`,
    one set, swapped whole) with the list and last 15 chats saved in
    `localStorage` (`gv-saved-v1`, `gv-chats-v1`; signing out clears them).
    Drafted replies are never saved there. A new version loads itself when he
    isn't in the middle of something (`renew()`).
  - A text shows the moment he sends it. It carries an id (`cid`) the server
    will not send twice, so "Try again" is always safe. Nothing resends
    itself. Failed ones say why (`WHY`, Twilio's codes).
  - Search looks inside every text (`GET /api/search-texts`, read once per
    search session), archived chats included, and opens on the match.
  - The phone's Back closes a menu, photo or search before leaving (`watch()`,
    Chrome's CloseWatcher). Web addresses, phone numbers and emails in a text are links.
  - Opener chips are his own first lines that fit the moment (`openersNow`).
  - A drafted reply he never touched isn't saved as his draft (`keepDraft`).
- **Add a feature back only when he names it** as one he uses. Don't bring
  dashboard extras over because they'd be handy; that is the bloat he's
  getting away from. When one goes in, list it here and give it a check in
  `test/gvoice.ui.test.js`.
- Opening a chat there marks it read (as Voice does), unlike the classic app's
  peek. `awaitingReply` is separate, so "Waiting on you" still holds.

## The Email tab on `/voice` (his Gmail, in the dashboard)

Mikey, 2026-12-10: "a Gmail copy that I can add what I need to and only need
to have my dashboard open", his Gmail accounts side by side (work and
personal; no school account). It's the fourth tab beside Calls, Messages and
Voicemail, drawn after his Gmail Android screenshots (dark): card rows with a
letter circle, star and label chip, the Promotions row on top of Primary, a
"Compose" pill, a thread with Archive / Delete / Mark unread and Reply /
Forward pills, compose with From / To / Subject. Same rule as the rest of
`/voice`: **everyday Gmail first, then only the extras he names.**

- **How it reaches Gmail:** one Apps Script per account (`MAIL_SCRIPT` in
  `src/index.js`), deployed by him as a web app (Execute as Me, Anyone), the
  same pattern as the calendar script. No Google Cloud project, no app review,
  no 7-day token expiry. Each account has its own key; the page never gets a
  key or a script link back (`mailPublic`). Accounts live in `mail:accounts`.
  Nothing else about his mail is stored: every list and thread is read from
  Gmail on the spot, so the tab and his phone's Gmail always agree.
- **Routes:** `GET/POST /api/mail/setup` (script, add, rename, remove),
  `POST /api/mail` (only `MAIL_OPS`: list, thread, send, act, labels, count,
  contacts), `GET /api/mail/att` (attachments; anything but images, PDF, text,
  audio and video is a download, never a page). Owner only: not on the helper,
  drafter or updates lists. Claude sessions sign in as owner, so they can read
  it too; say so if he asks who can.
- **Front end:** `public/app/mail.js`, handed voice.html's helpers. voice.html
  only routes to it (`S.view === "email"`, `?mail=1`, `&mt=acct:thread`).
- **Emails are someone else's web page.** Bodies draw in a sandboxed iframe with
  no `allow-scripts` and a CSP that blocks scripts; the folded-email preview
  uses `DOMParser` because a detached `<div>` loads images and runs
  `onerror` on the dashboard itself (caught by `test/gmail.ui.test.js`).
  Remote images do load (Gmail proxies them; this doesn't), which tells a
  sender he opened it.
- **Limits:** Gmail lets a script send to about 100 recipients a day; each
  list is a second or two because it's a live trip to Gmail. Not built yet:
  Gmail's own drafts (a new email's draft is kept on the phone), snooze,
  scheduled send, smart replies, inline (cid) images in signatures.
- Tests: `test/gmail.ui.test.js`, `test/mailtab.test.js`.
