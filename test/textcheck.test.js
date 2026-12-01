// How the AI understands the way Mikey talks to customers (2026-12-01).
//
// Mikey asked for the AI's understanding of how he does, and should, talk with
// customers to be pushed as far as it goes. On the live counter that day, of the
// last 20 drafts he sent, 1 went out word for word. Four things changed, and
// this file holds each of them still:
//
//   1. THE CLOCK. Draft prompts now carry the date, the time every text came in,
//      how long the customer has waited, and whether a greeting belongs (his
//      guide's rule 3). The booked appointment is in his time zone, not UTC.
//   2. THE CHECKER. His guide's "before you hit send" list, as code: textFaults()
//      names what is wrong for the one redo, tidyText() fixes what is mechanical.
//      Calibrated on his own guide: its corrected examples must pass untouched.
//   3. WHAT HE CHANGES. His edit log, counted (editLessons), reaches every draft,
//      the hourly drafter included, and his training screen.
//   4. Email replies stop carrying the mail client's line wraps to customers.
//
//   node test/textcheck.test.js
import fs from 'fs';

let src = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
src = src.replace(/^export default \{[\s\S]*?^\};$/m, '');
const EXPORTS = [
  'textFaults', 'tidyText', 'TC_REDO', 'clockParts', 'clockAppt', 'clockAgo', 'datedTranscript', 'replyTiming',
  'greetAllowed', 'morningOfJob', 'timingContext', 'findInventedReplyTime', 'recentTranscript', 'editLessons',
  'editLessonLines', 'editLessonsContext', 'editSim', 'unwrapEmail', 'assistStripQuoted', 'drafterScrub', 'customerContext',
  'generateReply', 'REPLY_STALL', 'WRITING_STYLE_GUIDE', 'styleGuideShort', 'findTell', 'rollUpDraftVerdicts',
];

const store = new Map();
const kv = {
  async get(k, o) { const v = store.get(k); if (v === undefined) return null; return (o && o.type === 'json') ? JSON.parse(v) : v; },
  async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
};
const calls = [];
let GEM = ['Sounds good!'];
globalThis.fetch = async (u, opts) => {
  const url = String(u);
  if (url.includes('generativelanguage')) {
    calls.push({ to: 'gemini', body: JSON.parse(opts.body) });
    const text = GEM.length > 1 ? GEM.shift() : GEM[0];
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }) };
  }
  return { ok: false, status: 404, text: async () => 'no' };
};
const M = new Function('__env__', src + '\n; ENV = __env__; return {' + EXPORTS.join(',') + '};')({
  MESSAGES: kv, GEMINI_API_KEY: 'k', AI_BINDING_OFF: '1',
});

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const section = (s) => console.log('\n' + s);
const TZ = 'America/Los_Angeles';
const MIN = 60000, HOUR = 3600000, DAY = 86400000;
// Tuesday, December 1, 2026, 10:05am in Snohomish (PST, UTC-8).
const NOW = Date.UTC(2026, 11, 1, 18, 5);
const redo = (t, o) => M.textFaults(t, o).filter((f) => M.TC_REDO.includes(f.code)).map((f) => f.code);
const codes = (t, o) => M.textFaults(t, o).map((f) => f.code);

// ---------------------------------------------------------------------------
section('THE CLOCK: his time zone, his way of writing a time');
ok('a 1pm job reads as 1pm, not "21:00"', M.clockAppt(Date.UTC(2026, 11, 3, 21, 0), TZ) === 'Thursday, December 3 at 1pm', M.clockAppt(Date.UTC(2026, 11, 3, 21, 0), TZ));
ok('a 5pm job stays on its own day (it is the 4th in UTC)', M.clockAppt(Date.UTC(2026, 11, 4, 1, 0), TZ) === 'Thursday, December 3 at 5pm', M.clockAppt(Date.UTC(2026, 11, 4, 1, 0), TZ));
ok('minutes show only when there are some', M.clockAppt(Date.UTC(2026, 11, 3, 21, 30), TZ) === 'Thursday, December 3 at 1:30pm');
ok('how long, the way you would say it', M.clockAgo(19 * HOUR) === '19 hours' && M.clockAgo(3 * DAY) === '3 days' && M.clockAgo(4 * MIN) === '4 minutes');
const booked = M.customerContext({ phone: '+1', appointmentAt: Date.UTC(2026, 11, 3, 21, 0) }, null, TZ);
ok('the customer block carries the booking in his time', /Booked: Thursday, December 3 at 1pm/.test(booked) && !/21:00/.test(booked), booked);

const T = (dir, body, ago, extra) => Object.assign({ dir, body, ts: NOW - ago }, extra || {});
const mid = { name: 'Ted Basrak', messages: [T('out', 'Can we shoot for Thursday at 1pm?', 30 * MIN), T('in', 'Yes that works', 10 * MIN)] };
const back = { name: 'Ted Basrak', messages: [T('out', 'I can do Thursday or Friday.', 3 * DAY), T('in', 'Sorry for the wait, Friday works', 19 * HOUR)] };
const cold = { name: 'Dana Fox', messages: [T('in', 'How much for an interior on a 2019 Civic?', 5 * MIN)] };
const late = { name: 'Lynn Park', messages: [T('out', 'Sounds good!', 4 * DAY), T('in', 'Still on for next week?', 30 * HOUR)] };

section('Whether a greeting belongs: his rule 3, worked out instead of guessed');
ok('mid-conversation: no greeting', M.greetAllowed(M.replyTiming(mid, NOW)) === false);
ok('a day or more of quiet: a greeting fits', M.greetAllowed(M.replyTiming(back, NOW)) === true);
ok('someone he has never texted: a greeting fits', M.greetAllowed(M.replyTiming(cold, NOW)) === true);
ok('a tapback is not a message', M.replyTiming({ messages: [T('out', 'Be there in 10.', 30 * MIN), T('in', 'Liked "Be there in 10."', 29 * MIN, { kind: 'reaction' })] }, NOW).lastOutTs > 0);
const morning = { appointmentAt: Date.UTC(2026, 11, 1, 20, 0), messages: [] };
ok('the morning of a job is "Good morning" time', M.morningOfJob(morning, NOW, TZ) === true);
ok('…and not the afternoon of it', M.morningOfJob(morning, Date.UTC(2026, 11, 1, 23, 0), TZ) === false);
ok('…or another day', M.morningOfJob({ appointmentAt: Date.UTC(2026, 11, 3, 20, 0) }, NOW, TZ) === false);

section('The block every draft prompt gets');
const tm = M.timingContext(mid, { tz: TZ }, NOW);
ok('it says what day it is', /Right now it is Tuesday, December 1, 2026, 10:05am\./.test(tm), tm);
ok('and what tomorrow is, with the dates of the week ahead', /tomorrow is Wednesday the 2nd, Thursday the 3rd/.test(tm), tm);
ok('and how long ago they texted', /Their last text came in 10 minutes ago \(today at 9:55am\)/.test(tm), tm);
ok('mid-conversation it says no greeting', /mid-conversation: no greeting/.test(tm));
ok('after a gap it offers his greeting, first name only', /picks the conversation back up after 2 days, so opening with "Hey Ted," fits/.test(M.timingContext(back, { tz: TZ }, NOW)));
ok('waiting over a day: own it in one line first', /waiting 30 hours.*Apologies for the delay/.test(M.timingContext(late, { tz: TZ }, NOW)));
ok('not when they have waited 10 minutes', !/Apologies/.test(tm));
ok('a quote reply never greets by name again', /No greeting line here|no greeting/.test(M.timingContext(back, { tz: TZ }, NOW, { noGreet: true })));
const dt = M.datedTranscript(mid, 40, TZ);
ok('the transcript the model reads is dated, in his time', dt.split('\n')[1] === '[Tue Dec 1, 9:55am] Customer: Yes that works', dt);

section('The dates the clock hands out are dates the gate accepts');
const asked = [ 'Can you do Thursday?' ];
ok('"Thursday the 3rd" when Thursday is the 3rd and they asked for Thursday', M.findInventedReplyTime('I can likely do Thursday the 3rd.', asked, { now: NOW, tz: TZ }) === '');
ok('next Thursday\'s date too', M.findInventedReplyTime('I can likely do Thursday the 10th.', asked, { now: NOW, tz: TZ }) === '');
ok('a wrong date for that weekday is still caught', M.findInventedReplyTime('I can likely do Thursday the 5th.', asked, { now: NOW, tz: TZ }) === '5th');
ok('a weekday nobody named is still caught', M.findInventedReplyTime('I can likely do Friday the 4th.', asked, { now: NOW, tz: TZ }) === '4th');
ok('without the clock the gate behaves exactly as before', M.findInventedReplyTime('I can likely do Thursday the 3rd.', asked) === '3rd');
const stamped = { messages: [T('in', 'What time works for you?', 12 * MIN)] };
ok('a time on a timestamp never backs a made-up time (the gate reads the undated transcript)',
  M.findInventedReplyTime('I can be there at 9:53am.', [M.recentTranscript(stamped)], { now: NOW, tz: TZ }) === '9:53',
  M.findInventedReplyTime('I can be there at 9:53am.', [M.recentTranscript(stamped)], { now: NOW, tz: TZ }));

// ---------------------------------------------------------------------------
section('THE CHECKER: his guide\'s own corrected examples pass untouched');
const GOOD = [
  "I'm running a little behind. The job before you took longer than I thought, so I should be there closer to 2.",
  "Yes, I can do the seats. I can't guarantee how many of the stains I can get out, but I can sure as heck try. What's the year, make, and model?",
  'Works for me. You are on my schedule.',
  'Works for me, and you\'re on my schedule.',
  'Perfect, see you then!',
  'No problem, I can do those same services for $340.',
  'Perfect, thanks for that info! For a Full Detail on your Bronco with a little pet hair removal, it will be $300. If you send over your address or general street area, I can let you know how soon I can come by.',
  "Great! I can likely come by next week. I'll keep you posted when I have a firm day and time.",
  "I'm sorry about that, let me look into it.",
  'Sounds good! It won\'t matter much if the windshield is replaced before or after.',
  'Be there in 10.', 'Ready for you.', 'Great I got you in the calendar 💪🏼', 'Sorry, that was sent twice 😅',
  "Here's that review link: https://g.page/r/abc/review",
  'Hey [Name], it\'s Mikey. We spoke yesterday about getting your Tahoe detailed. Can we shoot for Friday next week?',
  'As long as I can get to the car, I don\'t mind who\'s there.',
  'If you send over your address or general street area, I can let you know how soon I can come by.',
  'Thanks!\n\n-Mikey',
  "Hey Ted! Looking forward to Sat, Dec 5. What time works best for you, morning or afternoon? I'll lock it in. - Mikey",
];
for (const g of GOOD) ok(`clean: ${g.slice(0, 60).replace(/\n/g, ' ')}`, codes(g).length === 0, M.textFaults(g));
ok('tidyText leaves every one of them exactly as written', GOOD.every((g) => M.tidyText(g, { mode: 'draft' }) === g),
  GOOD.filter((g) => M.tidyText(g, { mode: 'draft' }) !== g).map((g) => [g, M.tidyText(g, { mode: 'draft' })]));
// The guide's AI-prompt block is clean too, or it would be teaching what the checker refuses.
ok('the short guide for AI prompts is the guide\'s own section 13', /^HOW MIKEY TEXTS[^\n]*\nYou are texting customers of Mikey's Mobile Detailing as Mikey/.test(M.styleGuideShort()));

section('…and the comma splices the guide itself corrects are caught');
ok('"Works for me, you are on my schedule."', redo('Works for me, you are on my schedule.').includes('splice'));
ok('"You were on top of it, that\'s my bad."', redo("You were on top of it, that's my bad.").includes('splice'));
ok('the guide\'s "typed fast" example', redo("yes I can do the seats, I can't guarantee how many of the stains I can get out but I can sure as heck try whats the year make and model").includes('splice'));
ok('"I\'ll be there around 1, I\'ll text when I\'m close."', redo("I'll be there around 1, I'll text when I'm close.").includes('splice'));
ok('a tag is not a second sentence: "That should work, I think."', !redo('That should work, I think.').includes('splice'));
ok('"Hey Dan, it\'s Mikey." is not a splice', codes("Hey Dan, it's Mikey.").length === 0);

section('Each rule names what is wrong');
ok('a lowercase start', codes('be there in 10.').includes('lowercase'));
ok('no full stop at the end', codes('Be there in 10').includes('end'));
ok('…but his endings that need none are fine', ['Thanks,', 'Talk soon,', 'Wednesday at 1pm and Friday at Noon*', 'Zelle: 425-555-0100', 'Great I got you in the calendar 💪🏼', 'Sounds good :)'].every((t) => !codes(t).includes('end')));
ok('a dash between words', codes('Sounds good - see you then.').includes('dash') && codes('Sounds good — see you then.').includes('dash'));
ok('…but not a time range, a price range or his sign-off', ['Between 9:30-2 works.', 'It runs $200 - $250.', 'See you then. - Mikey'].every((t) => !codes(t).includes('dash')));
ok('a semicolon', codes('I can do Thursday; Friday works too.').includes('semicolon'));
ok('a list of options', redo('Here are two options:\n- Full Detail $369\n- Interior $249').includes('list'));
ok('"Option 1"', redo('Option 1: $369 for the Full Detail.').includes('list'));
ok('an emoji he never uses', codes('Sounds good! 👍').includes('emoji'));
ok('…but 💪🏼 and 😅 are his', !codes('Great I got you in the calendar 💪🏼').includes('emoji') && !codes('Sorry, that was sent twice 😅').includes('emoji'));
ok('"Okay"', codes('Okay, see you then.').includes('okay'));
ok('"ya"', codes('Ready for ya.').includes('ya'));
ok('two questions in one text', redo('Does Thursday work? Or is Friday better?').includes('questions'));
ok('a greeting mid-conversation', codes('Hey Ted, sounds good!', { greetOk: false }).includes('greeting'));
ok('…but not when a greeting fits', !codes('Hey Ted, sounds good!', { greetOk: true }).includes('greeting'));
ok('…and "Good morning" on the morning of a job', !codes('Good morning, ETA is 7:10.', { greetOk: false, morningOk: true }).includes('greeting'));
ok('talking like a company', redo('Our team will get you scheduled.').includes('we') && redo('We offer ceramic coatings.').includes('we'));
ok('…but his "we" (you and me) is fine', !redo('Can we shoot for 1pm?').includes('we'));
ok('a slip with one right answer', codes('Your welcome!').includes('word') && codes('That is more then I thought.').includes('word'));

section('tidyText: the mechanical half, done for free');
const fix = (t, o) => M.tidyText(t, Object.assign({ mode: 'draft' }, o || {}));
ok('capital to start, mark to end', fix('be there in 10') === 'Be there in 10.', fix('be there in 10'));
ok('"Will do" stays a statement', fix('Will do') === 'Will do.', fix('Will do'));
ok('a real question gets a question mark', fix('does thursday at 1pm work') === 'Does Thursday at 1pm work?', fix('does thursday at 1pm work'));
ok('a dash becomes a new sentence', fix('Sounds good - see you then!') === 'Sounds good. See you then!', fix('Sounds good - see you then!'));
ok('…or a comma before a name ("Full Detail, In & Out")', fix('Full Detail - In & Out for $369.') === 'Full Detail, In & Out for $369.', fix('Full Detail - In & Out for $369.'));
ok('his sign-off is not a dash', fix('See you Thursday. - Mikey') === 'See you Thursday. - Mikey');
ok('emoji other than his two are gone', fix('Okay, I can do that 🚗✨') === 'Ok, I can do that.', fix('Okay, I can do that 🚗✨'));
ok('"9 a.m." is "9am"', fix('I can be there at 9 a.m. tomorrow.') === 'I can be there at 9am tomorrow.', fix('I can be there at 9 a.m. tomorrow.'));
ok('a greeting mid-conversation comes off', fix('Hey Ted, sounds good! See you Thursday.', { greetOk: false }) === 'Sounds good! See you Thursday.');
ok('…and stays where it fits', fix('Hey Ted, sounds good! See you Thursday.', { greetOk: true }) === 'Hey Ted, sounds good! See you Thursday.');
ok('links go through untouched', fix("here's that review link: https://g.page/r/abc/review") === "Here's that review link: https://g.page/r/abc/review", fix("here's that review link: https://g.page/r/abc/review"));
const g = (t) => M.tidyText(t, { mode: 'grammar' });
ok('grammar mode: his slips, fixed', g('i dont think thats right') === "I don't think that's right.", g('i dont think thats right'));
ok('…"a interior", "an quote", "Thank\'s"', g('Can I bring you a air freshener') === 'Can I bring you an air freshener?' && g('I can provide an quote.') === 'I can provide a quote.' && g("Thank's for the photos!") === 'Thanks for the photos!');
ok('…"if your free", "more then", "should of"', g('This Friday works, if your free') === "This Friday works, if you're free." && g('It took longer then I thought.') === 'It took longer than I thought.' && g('I should of asked.') === 'I should have asked.');
ok('…"ya" is "you", or "Yeah" opening a sentence', g('Ready for ya') === 'Ready for you.' && g('ya I can do that') === 'Yeah I can do that.');
ok('grammar mode never touches his emoji, dashes or greeting', g('Hey Ted - great 🚗') === 'Hey Ted - great 🚗', g('Hey Ted - great 🚗'));
ok('an address on its own last line gets no full stop', g('i have this address saved\n8408 121st Ave SE') === 'I have this address saved\n8408 121st Ave SE');
ok('"IM" in capitals is not "I\'m"', g('Send me an IM.') === 'Send me an IM.');

// ---------------------------------------------------------------------------
section('The banned phrases from his guide are banned');
for (const t of ['Certainly! I can do that.', 'Absolutely! I can do that.', 'Thank you for your business.', 'Our team will reach out.',
  'What day were you thinking?', 'What day are you looking to get it done?', 'Best regards, Mikey', 'Additionally, I can polish it.',
  'I want to be upfront so there are no surprises.']) {
  ok(`refused: ${t}`, M.findTell(t, {}) !== '', t);
}
ok('his own phrases are not: "Feel free to send over your address"', M.findTell('Feel free to send over your address.', {}) === '');
ok('his own "never say" list still counts', M.findTell('Sounds great, talk soon!', { say: { never: ['talk soon'] } }) === 'talk soon');

// ---------------------------------------------------------------------------
section('WHAT HE CHANGES: his edits, added up');
const pairs = [
  { from: 'Hey Ted, I can definitely get that done for you this week!', to: 'I can get that done this week.' },
  { from: 'Hey Sara, I can definitely fit you in on Thursday!', to: 'I can fit you in Thursday.' },
  { from: 'Hey Joe, I can definitely swing by tomorrow afternoon!', to: 'I can swing by tomorrow afternoon.' },
  { from: 'That sounds great! I can definitely help with that.', to: 'Sounds good, I can help with that.' },
  { from: 'Perfect! Let me know what works best for you.', to: 'Perfect, let me know what works.' },
  { from: 'Awesome! I will reach out with the exact time soon.', to: 'I will shoot you the exact time soon.' },
];
const L = M.editLessons(pairs);
ok('it counts them', L.n === 6);
ok('he shortens most of them', L.shorter >= 5 && L.ratio < 0.8, L);
ok('he took the greeting off every one that had it', L.greetFrom === 3 && L.greetCut === 3, L);
ok('he deletes "definitely"', L.cut.some(([w]) => w === 'definitely'), L.cut);
ok('a name is never reported as a habit', !L.cut.concat(L.added).some(([w]) => /ted|sara|joe/.test(w)), L.cut);
ok('a weekday is never reported as a habit', !L.cut.concat(L.added).some(([w]) => /thursday|tomorrow/.test(w)), L.cut);
const ctx = M.editLessonsContext(L);
ok('it becomes instructions for the model', /WHAT MIKEY CHANGES IN THE AI'S DRAFTS/.test(ctx) && /He made \d of 6 shorter/.test(ctx) && /"definitely"/.test(ctx), ctx);
const yours = M.editLessonLines(L, true);
ok('and plain sentences for his own screen', yours.some((l) => /^You made \d of 6 shorter/.test(l)) && yours.every((l) => !/\bHe\b/.test(l)), yours);
ok('two edits are a mood, not a habit', M.editLessonsContext(M.editLessons(pairs.slice(0, 2))) === '');
ok('a light touch is told apart from a rewrite', M.editSim('I can get that done this week.', 'I can get that done this week!') === 1 && M.editSim('Sounds good!', 'Thursday at 1pm works for me.') < 0.5);
const roll = M.rollUpDraftVerdicts({ rounds: [
  { at: Date.now(), kept: true, by: 'claude' }, { at: Date.now(), kept: false, light: true, by: 'claude' },
  { at: Date.now(), kept: false, by: 'opus' }, { at: Date.now(), kept: false, light: true, by: 'opus' }, { at: Date.now(), kept: false, by: 'claude' },
] }, 30);
ok('the kept count now says how many only needed a word or two', roll.light === 2 && roll.kept === 1 && roll.sent === 5, roll);

// ---------------------------------------------------------------------------
section('Email replies stop carrying the mail client\'s line wraps');
ok('a hard wrap mid-sentence is joined back up',
  M.unwrapEmail('Yep, still works for me. It may have to be closer to 1 depending on how the\nmorning goes but I will give you a heads up if so.') ===
  'Yep, still works for me. It may have to be closer to 1 depending on how the morning goes but I will give you a heads up if so.');
ok('a flowed soft break (trailing space) too', M.unwrapEmail('Thanks for the details, and photos would be perfect! I \nwant to get you an exact price.') ===
  'Thanks for the details, and photos would be perfect! I want to get you an exact price.');
ok('his own short lines stay', M.unwrapEmail('Venmo: Venmo.com/someone\nZelle: 425-555-0100') === 'Venmo: Venmo.com/someone\nZelle: 425-555-0100');
ok('paragraphs stay', M.unwrapEmail('Hey there,\n\nIf you let me know the year, make, and model of your car, I can quote it.') === 'Hey there,\n\nIf you let me know the year, make, and model of your car, I can quote it.');
ok('three blank lines become one', M.unwrapEmail('Payment received!\n\n\n\nLet me know how it turned out!') === 'Payment received!\n\nLet me know how it turned out!');
ok('the strip does it on the way through', M.assistStripQuoted('I can do Thursday at 1 if that works, I will bring the canopy in\ncase it rains.\n\nOn Mon, Dec 1, 2026 Mikeys Dashboard <a@b.c>\nwrote:\n> quoted') ===
  'I can do Thursday at 1 if that works, I will bring the canopy in case it rains.');

section('Contact details are scrubbed out of what the hourly drafter reads');
const scrubbed = M.drafterScrub('Call me at (425) 555-0100 or mike@example.com, I am at 8408 121st Ave SE, see https://g.page/r/x and Venmo.com/someone. It is $300 for a full detail.');
ok('phone, email, address and links are gone', !/555-0100|example\.com|8408|g\.page|Venmo\.com/.test(scrubbed), scrubbed);
ok('a price is not contact detail', /\$300 for a full detail/.test(scrubbed), scrubbed);

// ---------------------------------------------------------------------------
section('The reply draft, end to end (the model stubbed)');
const lastPrompt = () => JSON.stringify(calls[calls.length - 1].body);
{
  // A comma splice is worth one redo, and the redo is shown its own attempt.
  const th = { phone: '+14255550111', name: 'Dana Fox', messages: [T('in', 'Your site said $249 for an interior, is that right for my Civic?', 5 * MIN)] };
  th.messages[0].ts = Date.now() - 5 * MIN;
  calls.length = 0;
  GEM = ['Yes, the interior on your Civic is $249, it takes about 3 hours.', 'Yes, the interior on your Civic is $249. It takes about 3 hours.'];
  const a = await M.generateReply(th, {}, '');
  ok('a comma splice gets exactly one redo', calls.length === 2, calls.length);
  ok('…which names the problem and quotes the attempt back', /joins two sentences with only a comma/.test(lastPrompt()) && /Your previous attempt was/.test(lastPrompt()));
  ok('…and the fixed draft is what he gets', a === 'Yes, the interior on your Civic is $249. It takes about 3 hours.', a);
  ok('the prompt carried the clock', /WHEN THIS IS/.test(JSON.stringify(calls[0].body)) && /Right now it is/.test(JSON.stringify(calls[0].body)));
  ok('…and a dated conversation', /\] Customer: Your site said \$249/.test(JSON.stringify(calls[0].body)));
}
{
  // A capital letter is never worth paying for twice.
  const th = { phone: '+14255550112', name: 'Ted Basrak', messages: [T('out', 'Can we shoot for Thursday at 1pm?', 30 * MIN), T('in', 'Yes that works', 10 * MIN)] };
  th.messages.forEach((m, i) => { m.ts = Date.now() - (i ? 10 : 30) * MIN; });
  calls.length = 0; GEM = ['sounds good, see you thursday'];
  const b = await M.generateReply(th, {}, '');
  ok('a lowercase start and no full stop: no redo', calls.length === 1, calls.length);
  ok('…fixed for free', b === 'Sounds good, see you Thursday.', b);
  calls.length = 0; GEM = ['Hey Ted, sounds good! See you Thursday at 1pm.'];
  const c = await M.generateReply(th, {}, '');
  ok('a greeting mid-conversation comes off without a redo', calls.length === 1 && c === 'Sounds good! See you Thursday at 1pm.', [calls.length, c]);
}
{
  // The model sees timestamps; the time gate never does.
  const th = { phone: '+14255550113', name: 'Kim Lee', messages: [T('in', 'What time works for you tomorrow?', 0)] };
  const at = new Date(th.messages[0].ts = Date.now() - 2 * MIN);
  const stampTime = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ }).replace(' ', '').toLowerCase();
  calls.length = 0; GEM = [`I can be there at ${stampTime}.`, `I can be there at ${stampTime}.`];
  const d = await M.generateReply(th, {}, '');
  ok(`a time copied off a timestamp (${stampTime}) is still a made-up time`, d === M.REPLY_STALL, d);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
