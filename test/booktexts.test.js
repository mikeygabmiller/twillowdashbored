// What the texts settled, on the booking list and the day board.
//
// He agrees, moves and calls off jobs by text and never taps Confirm. Until
// 2026-12-22 Bookings said "Not texted yet" about people he'd settled with days
// before, and a job moved to Monday still sat on Saturday. These are made-up
// people having the conversations he has. Nothing here may write or text.
//
//   node test/booktexts.test.js
import fs from 'fs';
import { pinClock } from './clock.mjs';
pinClock('2026-12-22T18:00:00Z');   // a Tuesday morning at his place

let src = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
src = src.replace(/^export default \{[\s\S]*?^\};$/m, '');
const store = new Map(); let writes = 0; const outside = [];
const kv = {
  async get(k, o) { const v = store.get(k); if (v === undefined) return null; return ((typeof o === 'string' ? o : o && o.type) === 'json') ? JSON.parse(v) : v; },
  async put(k, v) { writes++; store.set(k, v); }, async delete() { writes++; },
  async list(o) { return { keys: [...store.keys()].filter((k) => k.startsWith((o && o.prefix) || '')).map((name) => ({ name })), list_complete: true }; },
};
globalThis.fetch = async (u, o) => { outside.push(String(u)); if (/resend/.test(String(u))) { mails.push(JSON.parse(o.body)); return { ok: true, json: async () => ({ id: 'e' }), text: async () => '' }; } return { ok: false, status: 404, text: async () => '', json: async () => ({}) }; };
const mails = [];
const M = new Function('__env__', src + '\n; ENV = __env__; return { tjRead, bkWithTexts, apiBookings, buildDay, dispatchBookingHeadsUps, saveBookings, saveThread, bkLaEpoch, fresh() { resetInvocationCaches(); } };')({ MESSAGES: kv, RESEND_API_KEY: 'r', ALERT_EMAIL: 'owner@example.com' });

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const at = (date, hm) => M.bkLaEpoch(date, hm);
const me = (date, hm, body) => ({ dir: 'out', kind: 'manual', body, ts: at(date, hm) });
const them = (date, hm, body) => ({ dir: 'in', body, ts: at(date, hm) });
let n = 0; const people = [], books = [];
function person(date, slot, messages, more) {
  const phone = '+1425555' + String(100 + n++).padStart(4, '0');
  const b = Object.assign({ id: 'bk' + n, status: 'pending', noText: true, name: 'Test ' + n, phone, date, slot, apptAt: at(date, slot), createdAt: at('2026-12-10', '09:00'), serviceName: 'Full Detail', durationMin: 270, estimate: 369 }, more || {});
  books.push(b); if (messages) people.push({ phone, name: b.name, messages: messages.map((m, i) => Object.assign({ id: 'm' + i }, m)) });
  return b;
}
const quiet = person('2026-12-26', '08:00', []);
const agreed = person('2026-12-30', '13:00', [me('2026-12-11', '10:00', "Hey, it's Mikey. Does Wednesday the 30th at 1 still work for you?"), them('2026-12-11', '10:20', 'Yes that works!')]);
const moved = person('2026-12-26', '13:00', [me('2026-12-11', '10:00', 'I am going to be out of town on the 26th. Would Monday the 28th at 1pm work instead?'), them('2026-12-11', '10:20', 'Sounds good')]);
const off = person('2026-12-29', '13:00', [me('2026-12-11', '10:00', 'You are all set for Tuesday the 29th at 1pm.'), them('2026-12-20', '10:20', 'Something came up, I need to cancel')]);
const done = person('2026-12-18', '13:00', [me('2026-12-11', '10:00', 'You are all set for Friday the 18th at 1pm.'), me('2026-12-18', '12:40', "I'm on my way"), me('2026-12-18', '17:00', 'Just finished up with the Jeep! Your total is $370.')]);
const talking = person('2027-01-06', '13:00', [me('2026-12-11', '10:00', 'Hey, thanks for the photos. How long has the stain been there?')]);
const gone = person('2026-12-17', '13:00', [me('2026-12-11', '10:00', 'Sorry, I had to pass on this one.')], { status: 'declined' });
await M.saveBookings(books);
for (const p of people) await M.saveThread(p);
writes = 0; outside.length = 0; M.fresh();

const list = (await (await M.apiBookings(new URL('https://x.test/api/bookings'))).json()).bookings;
const t = (b) => (list.find((x) => x.id === b.id) || {}).txt || {};
console.log('\nEach booking says where it stands');
ok('nobody texted: says nothing', t(quiet).state === 'new' && !t(quiet).settled, t(quiet));
ok('a yes to the day: agreed', t(agreed).state === 'agreed' && t(agreed).settled && t(agreed).date === '2026-12-30' && t(agreed).hm === '13:00', t(agreed));
ok('a new day agreed: moved, with the day', t(moved).state === 'moved' && t(moved).line === 'Moved by text to Mon, Dec 28 at 1:00 PM', t(moved));
ok('they called it off: says who', t(off).state === 'off' && !t(off).settled && /^They called this off/.test(t(off).line), t(off));
ok('finished, with what he told them', t(done).state === 'done' && /Finished Fri, Dec 18\. You told them \$370\./.test(t(done).line), t(done));
ok('talking, no day yet', t(talking).state === 'texted' && !t(talking).settled, t(talking));
ok('a declined booking is left alone', !list.find((x) => x.id === gone.id).txt);
ok('no em dash in any line', !list.some((b) => b.txt && /—/.test(b.txt.line)));

console.log('\nTwo cars, one conversation');
const two = [Object.assign({}, moved, { id: 'a', date: '2026-12-28', apptAt: at('2026-12-28', '13:00') }), Object.assign({}, moved, { id: 'b', date: '2027-01-16', apptAt: at('2027-01-16', '13:00') })];
const both = await M.bkWithTexts(two, { tz: 'America/Los_Angeles' });
ok('the day goes to the booking nearest it', both[0].txt.state === 'agreed' && both[1].txt.state !== 'moved', both.map((b) => b.txt.state));

console.log('\nThe day board');
const day = async (d) => { M.fresh(); return (await M.buildDay(d)).jobs; };
const mon = (await day('2026-12-28')).filter((j) => j.phone === moved.phone);
ok('a moved job is on the day they agreed', mon.length === 1 && mon[0].slot === '13:00' && !mon[0].pending, mon);
ok('and says what it was booked for', /Booked for Sat, Dec 26 at 1:00 PM/.test(mon[0].blockers[0].text), mon[0] && mon[0].blockers);
const sat = (await day('2026-12-26')).filter((j) => j.phone === moved.phone);
ok('the old day still shows it, saying it moved', sat.length === 1 && /Moved by text to Mon, Dec 28/.test(sat[0].blockers[0].text), sat);
const wed = await day('2026-12-30');
ok('an agreed job no longer says it needs confirming', wed.length === 1 && wed[0].pending === false && !wed[0].blockers.some((b) => b.code === 'texts'), wed);
ok('one nobody answered still does', (await day('2027-01-06'))[0].pending === true);

console.log('\nIt only reads');
ok('nothing written', writes === 0, writes);
ok('nothing sent', !outside.some((u) => /twilio|resend/.test(u)), outside);
ok('the saved bookings carry none of it', !/"txt"/.test([...store.values()].join('')));

console.log('\nThe day-before email to him');
M.fresh(); await M.dispatchBookingHeadsUps(at('2026-12-25', '14:00'));
const mail = (b) => mails.find((m) => m.subject.includes(b.name + '') && m.subject.endsWith(b.name)) || {};
ok('a moved job says it moved, not "tomorrow"', /Moved by text/.test(mail(moved).subject) && /Moved by text to Mon, Dec 28/.test(mail(moved).text) && !/haven't confirmed/.test(mail(moved).text), mail(moved).subject);
ok('one nobody answered still gets the nudge', /haven't confirmed/.test(mail(quiet).text), mails.map((m) => m.subject));
ok('still no text to anyone', !outside.some((u) => /twilio/.test(u)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
