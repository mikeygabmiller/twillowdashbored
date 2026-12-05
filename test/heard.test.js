// Make them feel heard, ask instead of guessing, and practice the tough moments
// (2026-12-01).
//
// Mikey: "the last thing I want is for a customer to tell me about a moldy car
// of his that he's concerned about the smell and I respond 'yeah $330' and
// nothing else". "If there is a time where the AI is basically just guessing
// something it would need me for, 100% have it ask me questions more and give
// the option to write my own answer." And: fine-tune it "using the easiest
// possible method to judge whether it knows exactly what to generate or not".
//
// Held still here:
//   1. A worry the customer mentions is found, put in the prompt, and a draft
//      that ignores it (or answers it in one line) is sent back for its redo.
//   2. His own warm phrases are no longer banned as robot talk.
//   3. A worry with no question mark still reaches "Needs you", his kept
//      answers ("Remember this") reach every draft, and a price he gave in one
//      counts as written down.
//   4. The practice trainer runs the real pipeline, records his verdict, turns
//      his wording into examples, and never touches the "sent word for word" count.
//
//   node test/heard.test.js
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const section = (s) => console.log('\n' + s);

import fs from 'fs';
const SRC = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');

// ---- the whole Worker, with the model stubbed ------------------------------
const store = new Map();
const KV = {
  async get(k, o) { const v = store.has(k) ? store.get(k) : null; if (v == null) return null; return o && (o.type === 'json' || o === 'json') ? JSON.parse(v) : v; },
  async put(k, v) { store.set(k, typeof v === 'string' ? v : JSON.stringify(v)); },
  async delete(k) { store.delete(k); },
  async list(o) { const p = (o && o.prefix) || ''; return { keys: [...store.keys()].filter((k) => k.startsWith(p)).map((name) => ({ name })), list_complete: true }; },
};
const calls = [];
let GEM = [];
let twilio = 0;
globalThis.fetch = async (u, opts) => {
  const url = String(u);
  if (url.includes('generativelanguage')) {
    calls.push(JSON.parse(opts.body));
    const text = GEM.length ? GEM.shift() : 'Sounds good!';
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  if (/twilio\.com/.test(url)) twilio++;
  return new Response('{}', { status: 404 });
};
const ENV = {
  DASHBOARD_PASSWORD: '7777', TWILIO_AUTH_TOKEN: 'x', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_FROM: '+14255550000',
  MIKEY_PHONE: '+14255550001', MESSAGES: KV, GEMINI_API_KEY: 'k', AI_BINDING_OFF: '1', DETECT_DISABLED: '1',
};
const worker = (await import('../src/index.js')).default;
let ip = 0;
async function call(method, path, body) {
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer 7777', 'CF-Connecting-IP': '10.8.0.' + (++ip % 250) };
  const res = await worker.fetch(new Request('https://dash.test' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), ENV, { waitUntil() {} });
  let data = null; try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}
// The same functions, lifted out for the checks that need no HTTP.
let src = SRC.replace(/^export default \{[\s\S]*?^\};$/m, '');
const M = new Function('__env__', src + '\n; ENV = __env__; return { concernsIn, concernsToAnswer, editLessons, editsContextFrom, concernFault, concernContext, theirLastWords, ownerDecisionLikely, findTell, factsContextFrom, TRAINER_MOMENTS, trainerSummary };')({ MESSAGES: KV });

// ---------------------------------------------------------------------------
section('What the customer told him about is found');
const said = (t) => M.concernsIn(t).map((c) => c.k);
ok('mold and the smell', JSON.stringify(said('My SUV got mold in the back and it smells really musty.')) === JSON.stringify(['mold', 'smell']), said('My SUV got mold in the back and it smells really musty.'));
ok('a smoker\'s car', said('The last owner was a heavy smoker').includes('smoke'));
ok('a carsick kid', said('My son got carsick in the back seat').includes('bio'));
ok('dog hair and allergies', said('Two golden retrievers, hair everywhere, my wife has allergies').join() === 'pets,health', said('Two golden retrievers, hair everywhere, my wife has allergies'));
ok('a spill', said('Spilled a whole latte on my passenger seat').includes('stain'));
ok('selling it', said("I'm selling my Accord next week").includes('sell'));
ok('a gift', said('a full detail for his birthday as a surprise').includes('gift'));
ok('the last detailer let them down', said('Last detailer I used left streaks everywhere').includes('past'));
ok('embarrassed about it', said('my car is a disaster lol. Kind of embarrassed').includes('worry'));
ok('swirl marks', said('My black truck has a ton of swirl marks').includes('paint'));
ok('family coming', said('We have family coming into town').includes('event'));
ok('asthma', said('Do you use any harsh chemicals? My son has asthma.').includes('health'));
for (const t of ['Sounds good, see you Thursday!', 'What time works for you?', 'Can I get your address?', "I'll have coffee ready for you",
  'Is there a sale going on?', 'My kids will be home, no problem', 'Thanks so much!']) {
  ok(`nothing to answer in "${t}"`, said(t).length === 0, said(t));
}
const runOf = { messages: [{ dir: 'out', body: 'Sounds good!' }, { dir: 'in', body: 'It got moldy after a leak' }, { dir: 'in', body: 'how much?' }] };
ok('the worry is found in an earlier text of the same run', said(M.theirLastWords(runOf)).includes('mold'));

section('Never "yeah $330" to a moldy car');
const mold = M.concernsIn('My SUV got mold in the back seats and it smells really musty. Kind of worried about it.');
ok('"Yeah, $330." is sent back: it never answers the mold', (M.concernFault('Yeah, $330.', mold) || {}).code === 'unheard', M.concernFault('Yeah, $330.', mold));
ok('…and the redo is told what it missed, in plain words', /the mold and the smell and how they feel about it/.test((M.concernFault('Yeah, $330.', mold) || {}).say || ''));
const good = 'Sorry to hear about the mold! I can definitely help with that. I scrub, steam, and disinfect everything it touched, so the smell doesn\'t keep coming back. Could you send over a few photos of the interior?';
ok('his kind of answer passes', M.concernFault(good, mold) === null, M.concernFault(good, mold));
ok('one line that names it is still too thin', (M.concernFault('I can steam out the mold smell for you, no problem.', mold) || {}).code === 'thin');
ok('no worry, no gate', M.concernFault('Sounds good!', []) === null);
ok('the prompt says what they told him about and his rule', /THEY TOLD YOU ABOUT THE MOLD, THE SMELL/.test(M.concernContext(mold)) && /Never answer a worry with only a price/.test(M.concernContext(mold)));

// Mikey, 2026-12-05: the drafts kept "repeating back" what the customer said.
section('Heard means named in a few words, never their text played back');
ok('the prompt forbids repeating their message back', /Never repeat their message back to them/.test(M.concernContext(mold)));
ok('and no longer asks it to "say back" what they told it', !/Say back what they told you/i.test(M.concernContext(mold)));
const unheardFault = M.concernFault('That one is $330.', mold);
ok('the redo asks for a few words, not a replay', unheardFault && /few words/.test(unheardFault.say) && !/Say that back/.test(unheardFault.say), unheardFault);

section('A worry he already answered is not raised again');
const keys = (t) => M.concernsToAnswer(t).map((c) => c.k);
const answered = { messages: [
  { dir: 'in', body: 'My car has mold in the back seat' },
  { dir: 'out', body: 'Thanks for the info. I can definitely get it cleaned up and disinfected. Could you send a few photos?' },
  { dir: 'in', body: 'Sure, the mold is mostly on the floor. How much?' },
] };
ok('mold, answered two texts ago, is not demanded again', !keys(answered).includes('mold'), keys(answered));
const fresh = { messages: [{ dir: 'out', body: 'Sounds good!' }, { dir: 'in', body: 'It got moldy after a leak' }] };
ok('a worry raised for the first time is still answered', keys(fresh).includes('mold'), keys(fresh));
const ignored = { messages: [
  { dir: 'in', body: 'There is mold in the back seat' },
  { dir: 'out', body: 'Sounds good! What day works for you?' },
  { dir: 'in', body: 'Friday. The mold is pretty bad though' },
] };
ok('a worry he never answered is still owed an answer', keys(ignored).includes('mold'), keys(ignored));
const added = { messages: [
  { dir: 'in', body: 'There is mold in the back seat' },
  { dir: 'out', body: 'I can definitely get it cleaned up and disinfected.' },
  { dir: 'in', body: 'Also the dog hair is everywhere and the mold is still there' },
] };
ok('a new worry in the same text is still raised', keys(added).includes('pets') && !keys(added).includes('mold'), keys(added));

section('A different message is not a lesson about how he edits');
const log = [
  { from: 'Perfect, see you then!', to: 'Be there in 15' },
  { from: 'Could you send over a photo or two of the interior?', to: 'Could you send over a photo or general description of the interior?' },
];
ok('the lessons count only the real correction', M.editLessons(log).n === 1, M.editLessons(log).n);
const ctx = M.editsContextFrom(log, '');
ok('the before-and-after pairs skip the different message', /general description/.test(ctx) && !/Be there in 15/.test(ctx));

section('His own warm phrases are his, not robot talk');
ok('"I would be more than happy to swing by."', M.findTell('I would be more than happy to swing by.', {}) === '');
ok('"I\'d be happy to answer them."', M.findTell("If you have any questions, I'd be happy to answer them.", {}) === '');
ok('"Feel free to let me know if you have any questions!"', M.findTell('Also, feel free to let me know if you have any questions!', {}) === '');
ok('the corporate ones are still out', M.findTell('Happy to assist!', {}) !== '' && M.findTell('Rest assured, I will.', {}) !== '');

section('A worry with no question mark still gets asked about');
ok('"it got moldy and smells awful" goes to the ask-first check', M.ownerDecisionLikely('My car got moldy after a leak and it smells awful', 'general') === true);
ok('"thanks, see you then" still does not', M.ownerDecisionLikely('Thanks, see you then', 'confirm') === false);
ok('kept answers read as facts, never to be asked again', /never ask him again/.test(M.factsContextFrom([{ q: 'Can you treat mold?', a: 'Yes, $50 extra' }])) &&
  /Asked "Can you treat mold\?", he said: Yes, \$50 extra/.test(M.factsContextFrom([{ q: 'Can you treat mold?', a: 'Yes, $50 extra' }])));

// ---------------------------------------------------------------------------
section('A typed answer, kept with "Remember this"');
const P1 = '+14255550201';
const now = Date.now();
store.set('thread:' + P1, JSON.stringify({ phone: P1, name: 'Dana Fox', status: 'new', tags: [], notes: '', unread: 1,
  messages: [{ id: 'a1', dir: 'in', body: 'My SUV got mold in the back after a leak and it smells musty. Can you fix that?', ts: now - 5 * 60000 }],
  needsYou: { question: 'Can you treat mold? Extra cost?', options: ['Yes, $50 extra', 'Need photos first'], ts: now, forTs: now - 5 * 60000 } }));
store.set('threads-index', JSON.stringify([{ phone: P1, name: 'Dana Fox', lastDir: 'in', lastTs: now - 5 * 60000, lastBody: 'mold' }]));
store.set('config', JSON.stringify({ autoAi: { draft: true } }));
calls.length = 0;
GEM = [
  '{"needed": false}',
  'Sorry to hear about the mold! I can definitely help with that. I steam and disinfect everything it touched and treat it with an enzyme spray, so the smell doesn\'t keep coming back. It\'s $50 extra on top of the interior. Could you send over a few photos?',
];
const typed = 'yes, I steam it and use an enzyme spray, $50 extra, cant promise every bit of smell is gone';
const ans = await call('POST', '/api/ai/answer', { phone: P1, choice: typed, remember: true });
ok('his typed answer is accepted and a reply comes back', ans.status === 200 && ans.data.ok && /mold/i.test(ans.data.draft || ''), ans.data);
const facts = JSON.parse(store.get('ai:facts') || '[]');
ok('"Remember this" kept it, with the question it answered', facts.length === 1 && facts[0].q === 'Can you treat mold? Extra cost?' && /enzyme spray, \$50 extra/.test(facts[0].a), facts);
const draftReq = JSON.stringify(calls[calls.length - 1]);
ok('the reply was written from his answer, numbers word for word', /The owner has decided/.test(draftReq) && /\$50 extra/.test(draftReq) && /word for word/.test(draftReq));
ok('a price he gave in a kept answer is not an "invented" price', /\$50 extra/.test(ans.data.draft || ''));

calls.length = 0;
store.set('thread:' + P1, JSON.stringify({ phone: P1, name: 'Dana Fox', status: 'new', tags: [], notes: '', unread: 1,
  messages: [{ id: 'a2', dir: 'in', body: 'Do you deal with musty smells? Ours is moldy in the trunk.', ts: Date.now() - 60000 }] }));
GEM = ['{"needed": false}', 'Sorry to hear about the mold in the trunk! I steam and disinfect everything it touched and use an enzyme spray, so the smell doesn\'t keep coming back. Could you send over a photo?'];
const d2 = await call('POST', '/api/ai/draft', { phone: P1 });
const askReq = JSON.stringify(calls[0] || {});
ok('the next time, the ask-first check already knows his answer', /WHAT MIKEY HAS TOLD YOU/.test(askReq) && /enzyme spray/.test(askReq));
ok('…and so does the draft', /WHAT MIKEY HAS TOLD YOU/.test(JSON.stringify(calls[1] || {})));
ok('…and it says what he does about it', d2.data && /steam and disinfect/.test(d2.data.draft || ''), d2.data);
ok('the ask-first check is told to ask rather than guess', /If you would be guessing at any of that, ASK HIM/.test(askReq));

section('He can see, add and remove what he has taught it');
let f = await call('GET', '/api/ai/facts');
ok('listed', f.data.ok && f.data.facts.length === 1);
f = await call('POST', '/api/ai/facts', { a: "I don't do boats." });
ok('added by hand', f.data.ok && f.data.facts.length === 2 && f.data.facts[0].a === "I don't do boats.");
f = await call('POST', '/api/ai/facts', { remove: f.data.facts[0].id });
ok('removed with one tap', f.data.ok && f.data.facts.length === 1);
ok('an empty one is refused', (await call('POST', '/api/ai/facts', { a: '  ' })).status === 422);

// ---------------------------------------------------------------------------
section('Practice the tough moments: the real pipeline, one tap to judge');
ok('the moments are the ones that decide a review', M.TRAINER_MOMENTS.length >= 15 && ['mold', 'smoke', 'carsick', 'burned', 'cheaper', 'missed'].every((id) => M.TRAINER_MOMENTS.some((m) => m.id === id)));
ok('every worry moment is one the checker recognises', ['mold', 'smoke', 'carsick', 'allergy', 'spill', 'selling', 'gift', 'burned', 'embarrassed', 'swirls', 'deadline', 'asthma', 'missed']
  .every((id) => M.concernsIn(M.TRAINER_MOMENTS.find((m) => m.id === id).text).length > 0));
calls.length = 0;
GEM = ['{"needed": true, "question": "Can you get smoke smell out?", "options": ["Yes, odor treatment", "Need photos first"]}'];
let pr = await call('POST', '/api/ai/practice', { id: 'smoke' });
ok('when it would be guessing, it asks him first, like a real text', pr.data.ok && pr.data.card.ask && pr.data.card.ask.question === 'Can you get smoke smell out?', pr.data);
ok('the card carries the moment, for the screen', pr.data.card.key === 'smoke' && /heavy smoker/.test(pr.data.card.customer));
GEM = ['{"needed": false}', 'Ugh, smoke smell is tough, but I can definitely help. I steam everything and do an odor treatment that gets the smell out of the fabrics. I can\'t promise every trace is gone in one visit, but you will definitely notice a big difference. Could you send over a few photos?'];
pr = await call('POST', '/api/ai/practice', { id: 'smoke', question: 'Can you get smoke smell out?', answer: 'Yes, I steam and do an odor treatment', remember: true });
ok('his answer writes the draft', pr.data.ok && /odor treatment/.test(pr.data.card.ai || '') && pr.data.card.answered === 'Yes, I steam and do an odor treatment', pr.data);
ok('and "Remember this" kept it', JSON.parse(store.get('ai:facts')).some((x) => x.q === 'Can you get smoke smell out?'));
ok('nothing in practice saves a conversation or texts anyone', !store.has('thread:+15555550100') && twilio === 0);
GEM = ['{"needed": false}', 'Yes, I can do that for you!'];
pr = await call('POST', '/api/ai/practice', { text: 'My car smells like wet dog, can you help?' });
ok('"Try my own" runs any text he types', pr.data.ok && pr.data.card.key.startsWith('own:') && pr.data.card.ai, pr.data);
ok('an unknown moment is refused', (await call('POST', '/api/ai/practice', { id: 'nope' })).status === 404);

const keptBefore = store.get('voice:kept') || '';
let j = await call('POST', '/api/ai/practice/judge', { key: 'smoke', label: 'Bought a smoker\'s truck', customer: 'We just bought a used Tahoe and the last owner was a heavy smoker.', ai: 'Yes, I can do that.', verdict: 'off',
  reasons: ['heard', 'short', 'made-up'], mine: 'Ugh, smoke smell is no fun. I steam everything and do an odor treatment, so the smell comes out of the fabrics. Could you send over a few photos?' });
ok('a miss is recorded, with his reasons (unknown ones dropped)', j.data.ok && JSON.parse(store.get('ai:trainer')).byKey.smoke.last === 'off' &&
  JSON.stringify(JSON.parse(store.get('ai:trainer')).byKey.smoke.reasons) === JSON.stringify({ heard: 1, short: 1 }), JSON.parse(store.get('ai:trainer')).byKey.smoke);
const edits = JSON.parse(store.get('ai:edits') || '[]');
ok('his wording becomes a lesson: the pair goes in the edit log', edits[0] && edits[0].src === 'practice' && /odor treatment/.test(edits[0].to));
const voice = store.get('voice:profile') || '';
ok('and an example paired with what the customer said', /odor treatment/.test(voice) && /heavy smoker/.test(voice));
ok('the "sent word for word" count is about real sends, and is untouched', (store.get('voice:kept') || '') === keptBefore);
j = await call('POST', '/api/ai/practice/judge', { key: 'smoke', label: 'x', customer: 'We just bought a used Tahoe and the last owner was a heavy smoker.', ai: 'Smoke smell is tough, but I can definitely help.', verdict: 'good' });
ok('fixed later, the latest verdict is what counts', j.data.practice.good === 1 && j.data.practice.judged === 1, j.data.practice);
ok('a judge with nothing to judge is refused', (await call('POST', '/api/ai/practice/judge', { key: '', customer: '' })).status === 422);
const stats = (await call('GET', '/api/voice/stats')).data;
ok('Train AI gets the practice score, the moments, and what he has taught it',
  stats.practice && stats.practice.moments.length === M.TRAINER_MOMENTS.length && stats.practice.good === 1 && Array.isArray(stats.facts) && stats.reasonLabels && stats.reasonLabels.heard, Object.keys(stats));

// ---------------------------------------------------------------------------
section('The hourly drafter hears it too');
const P2 = '+14255550202';
store.set('thread:' + P2, JSON.stringify({ phone: P2, name: 'Rob Lane', status: 'new', tags: [], notes: '', unread: 1,
  messages: [{ id: 'b1', dir: 'in', body: 'We just bought a used Tahoe and the last owner was a heavy smoker. The smell is pretty bad.', ts: Date.now() - 30 * 60000 }] }));
store.set('threads-index', JSON.stringify([{ phone: P2, name: 'Rob Lane', lastDir: 'in', lastTs: Date.now() - 30 * 60000, lastBody: 'smoker' }]));
const q = (await call('GET', '/api/drafter/queue')).data;
const rob = (q.conversations || [])[0] || {};
ok('its notes on the conversation say what they told him about', /THEY TOLD YOU ABOUT THE SMOKE SMELL\./.test(rob.context || ''), rob.context);
ok('and his kept answers are in its playbook', /WHAT MIKEY HAS TOLD YOU/.test(q.playbook || '') && /odor treatment/.test(q.playbook || ''));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
