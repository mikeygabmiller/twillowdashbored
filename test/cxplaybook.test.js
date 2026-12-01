// His Customer Experience Playbook, as rules the drafts are held to (2026-12-01).
//
// Mikey uploaded "Mikey's Customer Experience Playbook" and asked whether it was
// useful. The parts that fit his writing guide went in (section 7.21 "The tough
// jobs", rule 8, checklist item 12), and its hard "never say" rules are now
// checked on every draft, not only quoted to the model:
//   - no promised result ("completely gone", "like new", "it won't come back")
//   - no "licensed" or "insured" (his playbook: Mikey answers that himself)
//   - no asking for 5 stars (Google's review policy and the FTC's review rule)
//   - the doc's "delete these on sight" phrases
// Calibrated on his own texts: the hedged way he talks about stains and smells
// ("I can't guarantee how many of the stains I can get out") must pass
// untouched, or the redo would learn to write away from him.
//
//   node test/cxplaybook.test.js
import fs from 'fs';

let src = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
src = src.replace(/^export default \{[\s\S]*?^\};$/m, '');
const EXPORTS = ['textFaults', 'TC_REDO', 'findTell', 'concernsIn', 'concernContext', 'concernFault', 'generateReply', 'TRAINER_MOMENTS', 'WRITING_STYLE_GUIDE'];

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
const codes = (t, o) => M.textFaults(t, o).map((f) => f.code);

// ---------------------------------------------------------------------------
section('A promised result is caught: "Never promise that mold, odor, a stain, smoke smell, or pet hair will come out completely"');
const PROMISES = [
  'Sorry to hear about the mold! It will be completely gone after I steam it.',
  "I'll get all the dog hair out for you.",
  'Your seats will look like new.',
  "I guarantee the smell won't come back.",
  "Once I treat it, the mold won't come back.",
  "Trust me, you'll never know anyone smoked in it.",
  'It will be 100% odor free when I am done.',
  'My steam treatment kills everything.',
  'Satisfaction guaranteed!',
  // Only the clause the phrase sits in counts as a hedge.
  'No worries, it will be completely gone.',
  'I promise it will smell fresh.',
];
for (const t of PROMISES) ok(`caught: ${t}`, codes(t).includes('promise'), M.textFaults(t));

section('…and the way HE says it passes untouched (his own hedged texts)');
const HIS = [
  "Yes, I can do the seats. I can't guarantee how many of the stains I can get out, but I can sure as heck try. What's the year, make, and model?",
  "I can't guarantee how much will come up, but you will definitely see a difference.",
  "I can't guarantee how many of the carpet and seat stains I'll completely remove.",
  "I can't guarantee it'll remove all stains, but I'll go over everything to get what I can out.",
  'Most of it will clean up great, but anything deeper might not come out 100%.',
  'I completely understand if you want to go with someone else.',
  'A brand new CX-50 is the perfect time to get it coated.',
  "If anything does spot up, I'll come back and fix it.",
  'I made sure the dust by the cupholders was completely removed.',
  'Some may be deeper and would fade a lot but not disappear completely.',
  "There's no guarantee with mold if water is still getting in.",
  "I can't promise it won't come back while water is still getting in.",
  "It can improve a lot, but I can't promise the smell will be completely gone.",
  "It won't be 100%, but it will look a lot better.",
  "I doubt it'll be 100%, but I can sure as heck try.",
];
for (const t of HIS) ok(`his: ${t.slice(0, 64)}`, !codes(t).includes('promise'), M.textFaults(t));

section('The guide\'s new examples (sections 7.12, 7.20, 7.21) are clean');
const GUIDE = [
  "Sorry to hear about the mold! I can definitely help with that. I scrub, steam, and disinfect everything it touched. If water is still getting in somewhere, though, it can come back, so do you know if the car is still getting damp anywhere? Send over a few photos too, and I can get you an exact price.",
  'No need to apologize. I see interiors like that every week.',
  "If it's worse than the photos look when I see it in person, I'll tell you before I start and you can decide. I won't just charge more.",
  'Quick heads-up before I go further. I found [what], photo attached. It changes [the time, the price, or the result]. Want me to go ahead, or stick to the original plan?',
  "Hey [Name], how's the Tahoe smelling now that you've driven it a bit?",
];
for (const t of GUIDE) ok(`clean: ${t.slice(0, 64)}`, codes(t).length === 0, M.textFaults(t));
const GUIDE_FLAT = M.WRITING_STYLE_GUIDE.replace(/\s+/g, ' ');
for (const t of GUIDE.slice(0, 4)) ok(`…and in the guide the model reads: ${t.slice(0, 40)}`, GUIDE_FLAT.includes(t.split('. ')[0]));
ok('the guide carries the tough jobs section', /### 7\.21 The tough jobs/.test(M.WRITING_STYLE_GUIDE));
ok('…and no longer tells the model the 5-star ask is merely "safer" without it', !/The safer version drops that phrase/.test(M.WRITING_STYLE_GUIDE));

section('"Licensed" and "insured" are Mikey\'s to say');
ok('"fully licensed and insured"', codes("Yes, I'm fully licensed and insured.").includes('claim'));
ok('"bonded"', codes("I'm bonded too.").includes('claim'));
ok('…saying he will answer it himself is fine', !codes("Mikey will answer that one personally.").includes('claim'));

section('Ask for a review, never for 5 stars');
ok('"a quick 5-star review"', codes('Could you leave me a quick 5-star review on Google?').includes('stars'));
ok('"a five star review"', codes('Would you mind leaving a five star review?').includes('stars'));
ok('…a plain review ask is fine', codes('Would you mind leaving me a quick Google review? It really helps.').length === 0, M.textFaults('Would you mind leaving me a quick Google review? It really helps.'));

section('All three cost the draft its one redo (only a rewrite can fix them)');
ok('promise, claim and stars are redo faults', ['promise', 'claim', 'stars'].every((c) => M.TC_REDO.includes(c)), M.TC_REDO);

// ---------------------------------------------------------------------------
section('The playbook\'s "delete these on sight" phrases are refused');
for (const t of ["I hope you're doing well!", 'Moreover, I can polish it.', 'In conclusion, the price is $249.',
  "It's important to note that coatings need to cure.", 'We value your feedback.', 'Your satisfaction is our top priority.',
  'It is our pleasure to serve you.', 'Per our policy, photos are required.', 'We regret any inconvenience.',
  'We appreciate your patronage.']) {
  ok(`refused: ${t}`, M.findTell(t, {}) !== '', t);
}
ok('his own "apologies for that inconvenience" is not', M.findTell('Apologies for that inconvenience.', {}) === '');
ok('…nor his "I hope your Audi ends up looking great"', M.findTell('I hope your Audi ends up looking great.', {}) === '' && M.findTell('Hope your Mom loves it!', {}) === '');

// ---------------------------------------------------------------------------
section('Each worry brings the playbook\'s question and its honest limit');
const moldCtx = M.concernContext(M.concernsIn('My SUV has mold in the back seats after a window leak.'));
ok('mold: ask whether the car is still getting wet', /WHAT HIS PLAYBOOK SAYS ABOUT THAT/.test(moldCtx) && /still getting wet/.test(moldCtx), moldCtx);
ok('…and never call it mold-free', /never call the car mold-free or safe/.test(moldCtx));
ok('one question at most, and no promised result', /Ask one question at most/.test(moldCtx) && /Never promise a result/.test(moldCtx));
const spillCtx = M.concernContext(M.concernsIn('Spilled a latte on my passenger seat this morning.'));
ok('a spill gets the spill notes, not the mold ones', /how long ago/.test(spillCtx) && /dirt, not dye/.test(spillCtx) && !/getting wet/.test(spillCtx), spillCtx);
ok('smoke: never "you\'ll never know"', /you'll never know/.test(M.concernContext(M.concernsIn('The last owner was a heavy smoker.'))));
ok('pet hair: ask about accidents, never 100%', /accidents/.test(M.concernContext(M.concernsIn('Dog hair everywhere in the back.'))));
ok('bodily fluids: Mikey\'s call', /Mikey's call/.test(M.concernContext(M.concernsIn('My kid got carsick in the back seat.'))));
ok('a plain question gets no notes at all', M.concernContext(M.concernsIn('How much for an interior?')) === '');

// ---------------------------------------------------------------------------
section('Practice: three new tough moments from the playbook');
for (const id of ['musty', 'smellback', 'edge']) {
  const m = M.TRAINER_MOMENTS.find((x) => x.id === id);
  ok(`"${id}" is there, with a label, a name and their text`, m && m.label && m.name && m.text, m);
}
ok('the smell coming back follows his own "finished up" text', (M.TRAINER_MOMENTS.find((x) => x.id === 'smellback').before || [])[0][0] === 'out');
ok('every moment id is unique', new Set(M.TRAINER_MOMENTS.map((m) => m.id)).size === M.TRAINER_MOMENTS.length);

// ---------------------------------------------------------------------------
section('The reply draft, end to end (the model stubbed)');
{
  const th = { phone: '+14255550191', name: 'Dana Fox', messages: [{ dir: 'in', body: 'Hi! My SUV got mold in the back seats after a window leak and it smells really musty. Is that something you can fix?', ts: Date.now() - 4 * 60000 }] };
  calls.length = 0;
  GEM = [
    'Sorry to hear about the mold! I can steam it and it will be completely gone, guaranteed.',
    'Sorry to hear about the mold and the smell! I can steam and disinfect everything it touched. Is the car still getting wet anywhere?',
  ];
  const a = await M.generateReply(th, {}, '');
  const first = JSON.stringify(calls[0] && calls[0].body);
  const last = JSON.stringify(calls[calls.length - 1] && calls[calls.length - 1].body);
  ok('the prompt carries the playbook\'s mold notes', /WHAT HIS PLAYBOOK SAYS ABOUT THAT/.test(first) && /still getting wet/.test(first));
  ok('a promised result costs exactly one redo', calls.length === 2, calls.length);
  ok('…which names the promise and quotes the attempt back', /promises a result no detail can promise/.test(last) && /Your previous attempt was/.test(last));
  ok('…and the honest draft is what he gets', a === 'Sorry to hear about the mold and the smell! I can steam and disinfect everything it touched. Is the car still getting wet anywhere?', a);
}
{
  const th = { phone: '+14255550192', name: 'Ted Basrak', messages: [{ dir: 'in', body: 'Are you licensed and insured?', ts: Date.now() - 3 * 60000 }] };
  calls.length = 0;
  GEM = ["Yes, I'm fully licensed and insured.", "Good question! Mikey will answer that one personally."];
  const b = await M.generateReply(th, {}, '');
  ok('"Yes, I\'m fully licensed and insured" is redone', calls.length === 2 && !/insured/.test(b), [calls.length, b]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
