// THE JOB CLOSE-OUT: a finished job files itself, and nothing reaches a customer
// until he replies SEND. Real worker source, stubbed KV, email and Twilio.
// The finish texts below are worded the way he words them; the people are made up.
import fs from 'fs';

let src = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
src = src.replace(/^export default \{[\s\S]*?^\};$/m, '');
const EXPORTS = ['coIsFinish', 'coIsWeakFinish', 'coEtaMin', 'coTotal', 'coPaidByHim', 'coPaidByThem', 'coParse', 'coJobsFor', 'coLoad', 'coSave',
  'closeoutCron', 'coRunNow', 'handleAssistEmail', 'loadThread', 'saveThread', 'updateIndexEntry', 'loadBookings', 'saveBookings', 'loadMonth', 'saveMonth',
  'bkLaEpoch', 'saveConfig', 'loadConfig', 'assistStripQuoted', 'textFaults', 'coReviewDraft', 'apiCloseout', 'apiCloseoutAdd', 'saveDay', 'loadDay', 'computeFollowupPlan'];

const store = new Map();
const kv = {
  async get(k, o) { const v = store.get(k); if (v === undefined) return null; return ((typeof o === 'string' ? o : o && o.type) === 'json') ? JSON.parse(v) : v; },
  async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
  async list(o) { return { keys: [...store.keys()].filter((k) => k.startsWith((o && o.prefix) || '')).map((name) => ({ name })), list_complete: true }; },
};
const mails = [], sms = [];
let smsFail = false;
globalThis.fetch = async (u, opts) => {
  const url = String(u);
  if (url.includes('api.resend.com') && opts && opts.body) { mails.push(JSON.parse(opts.body)); return { ok: true, json: async () => ({ id: 'e1' }) }; }
  if (url.includes('api.twilio.com')) {
    if (smsFail) return { ok: false, status: 400, text: async () => 'no', json: async () => ({ message: 'unreachable' }) };
    const p = new URLSearchParams(String(opts.body)); sms.push({ to: p.get('To'), body: p.get('Body') }); return { ok: true, json: async () => ({ sid: 'SM1' }), text: async () => '{}' };
  }
  return { ok: false, status: 404, text: async () => 'no', json: async () => ({}) };
};
const RealNow = Date.now; let NOW = 0; Date.now = () => NOW || RealNow();
const M = new Function('__env__', src + '\n; ENV = __env__; return Object.assign({' + EXPORTS.filter((e) => new RegExp('function ' + e + '\\b').test(src)).join(',') +
  '}, {reset(){ resetInvocationCaches(); }});')({
  MESSAGES: kv, RESEND_API_KEY: 'r', ALERT_EMAIL: 'owner@example.com', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: '+14255550000',
  MIKEY_PHONE: '+14255550001', PUBLIC_BASE_URL: 'https://dash.example.com',
});
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const section = (s) => console.log('\n' + s);

section('A finish text, and everything that only looks like one');
for (const t of ['Just finished up with the LX600! Everything went great.', 'Hey Ann, I finished up the Acura about an hour ago. I just got good service.',
  'Hey, I just wrapped up the F450 and the trailer. It went well.', 'I just finished the detail. Would performing payment over Zelle work for you?',
  'Hey, the detail is done, you will definitely notice a big difference.', 'Finished up, your Escalade looks great. Would you like me to shut the garage?',
  'All finished. I sent a Zelle request.', 'All finished up with the Tesla.', 'All finished with the Jeep and it looks amazing! Total is $370.',
  'Finished up with the Civic and locked it up.', 'I finished the Mustang and parked it in the garage, it looks great!']) ok('finish: ' + t.slice(0, 50), M.coIsFinish(t));
for (const t of ['Roof is done.', 'Everything is going great, we should be finished up shortly', 'I can be done by 4. Can we plan for 11am?', 'Almost done, would you like an air freshener?',
  "I'll let him know once I'm done with the truck.", 'That quote does include an interior detail clean and exterior wash', "I've kept looking into ways to get it done despite the weather",
  'I should be done before 11.', 'So I would be finished around 9.', 'Just finished up with my other appointment, be there in 20.', 'I finished the interior, working on the outside now.',
  'What day were you looking to get it done?', 'When I am finished they will be dry.', 'I just finished class, heading your way.', 'Are you all finished with the car?']) ok('not a finish: ' + t.slice(0, 50), !M.coIsFinish(t));
for (const t of ['Ready!', 'Ready for you!', 'Ready for ya 💪🏼', 'All set.', 'Done 💪🏼', 'Total is $290 after tax.', 'I am all set, the Civic looks a lot better.']) ok('soft finish: ' + t, M.coIsWeakFinish(t));
for (const t of ['Roof is done, on to the doors.', 'Are you ready?', 'Ready when you are to pick a day', 'Sounds good']) ok('not a soft finish: ' + t, !M.coIsWeakFinish(t));

section('On his way');
for (const [t, n] of [['Be there in 20min.', 20], ['be there in 10', 10], ['Current ETA is around 7:39', 15], ["I'm on my way, will be there in 23min.", 15], ['Just got here.', 0]]) ok(t, M.coEtaMin(t) >= 0, M.coEtaMin(t));
for (const t of ["I'll let you know my ETA when I am on my way.", "I'll text you when I'm about 10 minutes out", 'Can I be there in 20 minutes?', "I'll be there Saturday"]) ok('no: ' + t, M.coEtaMin(t) < 0, M.coEtaMin(t));

section('Money words');
ok('Total is $370', M.coTotal('Total is $370. You can pay whichever way') === 370);
ok('$480 is the total', M.coTotal('That would be Perfect. $480 is the total.') === 480);
ok('1,250 with a comma', M.coTotal('The total is $1,250') === 1250);
ok('last four digits are not a price', M.coTotal('last 4 digits 6270 if it asks') === 0);
ok('a phone number is not a price', M.coTotal('Send the total to 425-555-0100') === 0, M.coTotal('Send the total to 425-555-0100'));
ok('Received!', M.coPaidByHim('Received!')); ok('payment received', M.coPaidByHim('No problem at all, payment received!'));
ok('not until received', !M.coPaidByHim('Let me know once payment is received')); ok('Just sent!', M.coPaidByThem('Just sent!'));
ok('sent you photos is not payment', !M.coPaidByThem('Scott sent you a list')); ok('will send is not payment', !M.coPaidByThem('I will have her send it'));

section('What he can reply');
const P = (t) => JSON.stringify(M.coParse(t));
ok('SEND', P('SEND') === '{"send":true}'); ok('send, paid 350', P('send, paid 350') === '{"send":true,"paid":true,"amount":350}', P('send, paid 350'));
ok('$1,250', P('$1,250') === '{"amount":1250}'); ok('paid cash', P('paid cash') === '{"paid":true,"method":"cash"}');
ok('a sentence is refused', M.coParse('sounds good send it over tomorrow') === null); ok('no send is refused', M.coParse('no send') === null);
ok('undo paid is refused', M.coParse('undo paid') === null); ok('constructor is refused', M.coParse('constructor') === null);
ok('his own words', M.coParse('send: Thanks again Sam!').words === 'Thanks again Sam!');

// ------------------------------------------------------------------ the day
const PH = '+14255550147', DAY = '2027-01-13';   // a Wednesday
const T = (hm, d = DAY) => M.bkLaEpoch(d, hm);
const msg = (ts, dir, body, kind) => ({ id: 'm' + ts + dir + Math.random(), ts, dir, body, kind: kind || (dir === 'out' ? 'manual' : undefined) });
async function setup({ messages = [], bookings = [], extra = {}, start = T('00:00', '2027-01-01'), cfg = {} } = {}) {
  store.clear(); mails.length = 0; sms.length = 0; smsFail = false; M.reset();
  NOW = T('12:00');
  store.set('config', JSON.stringify(Object.assign({ tz: 'America/Los_Angeles', reviewUrl: 'https://g.page/r/ABC123/review', assistEmail: true }, cfg)));
  await M.coSave({ start, jobs: [] });
  await M.saveBookings(bookings);
  const t = Object.assign(await M.loadThread(PH), { name: 'Sam Rivers', status: 'active', messages }, extra);
  await M.saveThread(t); await M.updateIndexEntry(t); M.reset();
}
const BK = (o = {}) => Object.assign({ id: 'bk1', status: 'pending', phone: PH, name: 'Sam Rivers', serviceName: 'Interior Detail', vehicle: '2018 Wrangler', estimate: 349, date: DAY, slot: '13:00', apptAt: T('13:00'), durationMin: 180, createdAt: T('09:00', '2027-01-08') }, o);
const run = async (hm, d) => { NOW = T(hm, d); M.reset(); return M.closeoutCron(NOW); };
const reply = async (words, over = {}) => {
  M.reset(); const last = mails[mails.length - 1]; mails.length = 0;
  const tag = (last.text.match(/\[ref:[^\]]*\] \[job:[^\]]*\]/) || [''])[0];
  await M.handleAssistEmail(await M.loadConfig(), Object.assign({ from: 'owner@example.com', subject: 'Re: ' + last.subject, body: `${words}\n\n${tag}`, date: NOW }, over), PH, '2');
  await new Promise((r) => setTimeout(r, 5)); M.reset();
  return mails.map((m) => m.text).join('\n');
};
const rec = async () => (await M.coLoad()).jobs[0];
const month = async () => (await M.loadMonth('2027-01')).entries;
const bk1 = async () => (await M.loadBookings())[0];

section('A finish text closes the job, even when the booking says another day');
await setup({ messages: [msg(T('12:04'), 'out', 'be there in 25 minutes'), msg(T('15:59'), 'out', 'All finished up with the Jeep, Sam! It looks a lot better.'), msg(T('17:11'), 'in', 'How much do I owe you?'), msg(T('17:13'), 'out', 'Sounds good. total is $370')],
  bookings: [BK({ date: '2027-01-20', dateLabel: 'Wed, Jan 20', apptAt: T('13:00', '2027-01-20') })], extra: { appointmentAt: T('13:00', '2027-01-20'), scheduled: [{ id: 's1', bkId: 'bk1', body: 'See you tomorrow', sendAt: T('12:00', '2027-01-19') }] } });
ok('nothing before the evening', (await run('17:50')) === 0 && mails.length === 0);
ok('one job closed at six', (await run('18:00')) === 1);
globalThis.__html = mails[0].html;
ok('one email', mails.length === 1, mails.length);
ok('the customer was not texted', sms.length === 0, sms);
ok('booking done', (await bk1()).status === 'done');
let th = await M.loadThread(PH);
ok('won, with a last job', th.status === 'won' && th.lastJob.at === T('15:59'));
ok('its queued reminder is gone', th.scheduled.length === 0); ok('the old date is off the board', !th.appointmentAt);
let e = await month();
ok('$370 logged as owed, off his text', e.length === 1 && e[0].amount === 370 && e[0].owed === 370 && e[0].date === DAY, e);
ok('the email carries the draft and says it is not sent', /not sent yet/.test(mails[0].text) && /Google review/.test(mails[0].text));
ok('and says where the price came from', /\$370 \(the total you texted\)/.test(mails[0].text));
ok('the email says the booking had another date', /Jan 20/.test(mails[0].text));
ok('the review draft passes his own checker', M.textFaults(M.coReviewDraft('Sam Rivers', await M.loadConfig()), {}).length === 0, M.textFaults(M.coReviewDraft('Sam Rivers', await M.loadConfig()), {}));
ok('no dash in anything he reads', !/[\u2014]/.test(mails[0].text.split('\n').slice(1).join('\n')));
ok('never closed twice', (await run('18:10')) === 0 && mails.length === 1 && (await month()).length === 1);
ok('the follow-up engine does not ask for the review again', !M.computeFollowupPlan(Object.assign(th, { messages: th.messages.slice(0, 1) }), T('12:00', '2027-01-16'), await M.loadConfig()));

section('SEND, PAID and a price');
let said = await reply('send, paid 350');
if (process.env.CO_HTML) fs.writeFileSync(process.env.CO_HTML, globalThis.__html || '');
ok('the text went, exactly as drafted', sms.length === 1 && sms[0].to === PH && sms[0].body === 'Thanks again Sam! If you have a minute, a Google review would really help me out: https://g.page/r/ABC123/review', sms);
e = await month(); ok('$350, paid', e.length === 1 && e[0].amount === 350 && !e[0].owed, e);
ok('he is told both', /350, paid/.test(said) && /Sent to Sam/.test(said), said);
said = await reply('SEND'); ok('a second SEND sends nothing', sms.length === 1 && /already sent/.test(said), said);
said = await reply('UNDO'); e = await month();
th = await M.loadThread(PH);
ok('UNDO puts back the booking, the money and the chat', (await bk1()).status === 'pending' && e.length === 0 && th.status === 'active' && !th.lastJob && th.appointmentAt === T('13:00', '2027-01-20'), [await bk1(), e, th.status]);
ok('and its reminder', th.scheduled.length === 1);
ok('undone stays undone', (await run('18:20')) === 0);

section('Words he types at a close-out never reach the customer');
await setup({ messages: [msg(T('15:00'), 'out', 'Finished up with the Civic.')], bookings: [BK()] });
await run('18:00');
said = await reply('that was a rough one, tell him thanks'); ok('refused, nothing sent', sms.length === 0 && /Nothing was sent/.test(said), said);
said = await reply('yes'); ok('YES alone sends nothing', sms.length === 0, sms);
mails.push({ subject: '🏁 Job closed: Sam Rivers (…0147), Wed, Jan 13', text: '' });
said = await reply('looks good man'); ok('no tag in the reply, still not sent on', sms.length === 0 && /Nothing was sent/.test(said), said);
mails.push({ subject: '🏁 Job closed: Sam', text: `[ref:${PH}] [job:${(await rec()).id}]` });
said = await reply('send: Thanks Sam, great meeting you!'); ok('send: goes out in his words', sms.length === 1 && sms[0].body === 'Thanks Sam, great meeting you!', sms);
ok('a job tag is routing, not words', M.assistStripQuoted('SEND\n\n[ref:+14255550147] [job:abc12345]') === 'SEND');

section('A failed send is said out loud and can be retried');
await setup({ messages: [msg(T('15:00'), 'out', 'Finished up with the Civic.')], bookings: [BK()] });
await run('18:00'); smsFail = true; said = await reply('SEND'); ok('told', /did NOT send/.test(said), said);
smsFail = false; said = await reply('SEND'); ok('second try goes', sms.length === 1, sms);

section('No finish text: the time passing closes it');
await setup({ messages: [msg(T('12:50'), 'out', 'Be there in 10')], bookings: [BK()] });
ok('still working at six', (await run('17:00')) === 0 && (await run('18:00')) === 1, mails.length);
ok('says it went by the time', /never saw a finish text/.test(mails[0].text)); ok('quoted price, owed', (await month())[0].owed === 349);
said = await reply('NO'); ok('NO takes it all back and cancels it, no text', (await bk1()).status === 'cancelled' && (await month()).length === 0 && sms.length === 0, [await bk1(), said]);
await setup({ bookings: [BK()] });
ok('not one word that day: still closed by the agreed time', (await run('18:00')) === 1 && (await bk1()).status === 'done');
await setup({ messages: [msg(T('12:50'), 'out', 'Be there in 10')], bookings: [BK({ durationMin: 270 })] });
ok('a long job waits its turn', (await run('18:00')) === 0 && (await run('19:00')) === 1);
await setup({ bookings: [BK({ apptAt: T('16:00'), durationMin: 270 })] });
ok('one that ran past the evening is picked up next morning', (await run('20:30')) === 0 && (await run('09:00', '2027-01-14')) === 1);

section('A job that moved is not a job that happened');
await setup({ messages: [msg(T('10:00', '2027-01-12'), 'out', 'Would Saturday the 16th work for you?'), msg(T('10:05', '2027-01-12'), 'in', 'Sounds good.')], bookings: [BK()] });
ok('left open, no money, no email', (await run('19:00')) === 0 && (await month()).length === 0 && (await bk1()).status === 'pending' && !mails.length);
let t2 = await M.loadThread(PH); t2.messages.push(msg(T('08:00', '2027-01-16'), 'out', 'Be there in 15min.')); t2.lastTs = T('08:00', '2027-01-16'); await M.saveThread(t2); await M.updateIndexEntry(t2);
ok('closed on the day it really happened', (await run('18:00', '2027-01-16')) === 1 && (await rec()).day === '2027-01-16' && (await bk1()).status === 'done', await rec());
await setup({ messages: [msg(T('10:00', '2027-01-12'), 'in', "Let's reschedule for next week or two")], bookings: [BK()] });
await run('19:00'); ok('never turned up again: he is asked, once', (await run('19:00', '2027-01-18')) === 1 && /Did this job happen/.test(mails[0].subject) && (await month()).length === 0 && (await run('19:10', '2027-01-18')) === 0);
said = await reply('PAID'); ok('PAID before YES changes nothing', (await month()).length === 0 && /YES first/.test(said), said);
said = await reply('YES'); ok('YES closes it and shows the text, not sent', (await month()).length === 1 && sms.length === 0 && /not sent yet/.test(said), said);
await setup({ messages: [msg(T('12:42'), 'out', 'Be there in 10'), msg(T('13:20'), 'out', "So sorry, I'm having some severe car issues.")], bookings: [BK()] });
ok('called off at the door: asked, not closed', (await run('18:00')) === 1 && (await rec()).state === 'ask' && (await month()).length === 0);
await setup({ messages: [msg(T('10:00', '2027-01-11'), 'in', 'Is Friday possible?'), msg(T('10:05', '2027-01-11'), 'in', "No that's okay. I'll see you Wednesday.")], bookings: [BK()] });
ok('talked about it, kept the day: closed', (await run('18:00')) === 1 && (await rec()).state === 'closed');

section('Everything else that could go wrong');
await setup({ messages: [msg(T('15:00'), 'out', 'Finished up with the truck.'), msg(T('15:01'), 'out', 'Finished up with the truck.')] });
await run('18:00'); ok('no price anywhere: nothing logged, he is asked for it', (await month()).length === 0 && /No price found/.test(mails[0].text));
said = await reply('300'); ok('a number logs it', (await month())[0].amount === 300 && (await month())[0].owed === 300);
await setup({ messages: [msg(T('15:00'), 'out', 'Finished up with the truck.')], bookings: [BK()] });
await M.saveMonth('2027-01', { entries: [{ id: 'his', date: DAY, ts: T('16:00'), type: 'job', amount: 400, phone: PH }], rec: {} });
await run('18:00'); ok('he logged it himself: never a second entry', (await month()).length === 1 && (await month())[0].amount === 400);
await reply('UNDO'); ok('and UNDO leaves his entry alone', (await month()).length === 1);
await setup({ messages: [msg(T('15:00'), 'out', 'Finished up with the truck.'), msg(T('16:00'), 'out', 'Here is that review link. https://g.page/r/ABC123/review Thanks again!')], bookings: [BK()] });
await run('18:00'); ok('review link already sent: no second ask', !(await rec()).draft && /already sent them the review link/.test(mails[0].text));
await setup({ messages: [msg(T('15:00'), 'out', 'Finished up with the truck.')], bookings: [BK()], cfg: { optOuts: [PH], optedOut: [PH] } });
await run('18:00'); ok('closed once either way', (await M.coLoad()).jobs.length === 1);
await setup({ messages: [msg(T('15:00'), 'out', 'Finished up with the truck.')], bookings: [BK()], start: 0 });
ok('first run ever only draws the line', (await run('18:00')) === 0 && !mails.length && (await M.coLoad()).start > 0 && (await run('18:10')) === 0);
await setup({ messages: [msg(T('15:00'), 'out', 'Finished up with the truck.')], bookings: [BK()], cfg: { closeOut: false } });
ok('switched off means off', (await run('18:00')) === 0);
await setup({ messages: [msg(T('12:55'), 'out', 'Be there in 5 min'), msg(T('15:00'), 'out', 'Ready for you!'), msg(T('07:10', '2027-01-15'), 'out', 'Good morning, ETA is 7:10.')], bookings: [BK()] });
await run('18:00'); ok('back two days later: asked, never logged on its own', (await run('18:00', '2027-01-15')) === 1 && /touch-up or a second car/.test(mails[1].text) && (await month()).length === 1);
said = await reply('NO'); ok('NO leaves the first job alone', (await bk1()).status === 'done' && (await month()).length === 1, said);

section('Three months on');
await setup({ messages: [msg(T('15:00'), 'out', 'Finished up with the Jeep.')], bookings: [BK()] });
await run('18:00'); await reply('skip'); mails.length = 0;
ok('quiet at two months', (await run('18:00', '2027-03-13')) === 0);
ok('a rebook draft at ninety days', (await run('18:00', '2027-04-14')) === 1 && /Time to rebook/.test(mails[0].subject) && /3 months since I detailed your 2018 Wrangler/.test(mails[0].text), mails[0] && mails[0].text);
ok('not sent on its own', sms.length === 0);
said = await reply('SEND'); ok('SEND sends it', sms.length === 1 && /Want me to get you back/.test(sms[0].body), sms);
ok('and only once', (await run('18:10', '2027-04-14')) === 0);

section('The look back over old jobs');
await setup({ messages: [msg(T('15:00', '2027-01-05'), 'out', 'All finished up with the Tesla.'), msg(T('15:03', '2027-01-05'), 'out', 'Total is $200.')] });
NOW = T('12:00'); const before = [...store.entries()].map(String).join();
let pv = await (await M.apiCloseout(new URL('https://x/api/closeout?preview=1&since=2027-01-01'))).json();
ok('finds it, writes nothing', pv.jobs.length === 1 && pv.jobs[0].amount === 200 && [...store.entries()].map(String).join() === before, pv);
let ad = await (await M.apiCloseoutAdd({ json: async () => ({ jobs: [{ phone: PH, day: '2027-01-05', amount: 200, paid: true }] }) })).json();
ok('files the ones he said yes to, with no email and no text', ad.done.length === 1 && (await month())[0].amount === 200 && !(await month())[0].owed && !mails.length && !sms.length, ad);
ad = await (await M.apiCloseoutAdd({ json: async () => ({ jobs: [{ phone: PH, day: '2027-01-05', amount: 200 }] }) })).json();
ok('never twice', ad.done.length === 0 && (await month()).length === 1);

const many = await M.coLoad();
many.jobs = [1, 2, 3, 4, 5].map((i) => ({ id: 'oldjob' + i, phone: '+1425555010' + i, name: 'Old ' + i, day: '2026-09-0' + i, endAt: T('17:00', '2026-09-0' + i), state: 'closed', stage: 'job', service: 'Detail', rebookAt: T('17:00', '2026-12-05') }));
await M.coSave(many); mails.length = 0;
ok('five old ones due at once: two today, two tomorrow', (await run('18:00', '2027-01-20')) === 2 && (await run('18:10', '2027-01-20')) === 0 && (await run('18:00', '2027-01-21')) === 2, mails.length);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
