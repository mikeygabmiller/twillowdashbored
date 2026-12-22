// Three ways an ordinary text went wrong, all found on 2026-12-22 by reading
// what had really come through:
//
//   1. A photo he sent with no words never went out. The "never send a blank
//      text" guard didn't know a photo counts as something.
//   2. A customer's plain "Yes" was filed as START, the keyword that turns texts
//      back on. No draft, no booking, and an alert saying they'd opted back in.
//   3. A thumbs-up from an Android phone showed up as a new text quoting him
//      back to himself, and waited on an answer.
//
// The real worker, with KV, Twilio and the alert mail stubbed.
//
//   node test/texting.test.js
import fs from 'fs';

let src = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
src = src.replace(/^export default \{[\s\S]*?^\};$/m, '');

const store = new Map(), sent = [], mail = [];
const kv = {
  async get(k, o) { const v = store.get(k); if (v === undefined) return null; return (o && o.type === 'json') ? JSON.parse(v) : v; },
  async put(k, v) { store.set(k, typeof v === 'string' ? v : '[bytes]'); },
  async delete(k) { store.delete(k); },
  async list({ prefix }) { return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name, metadata: { type: 'image/jpeg' } })) }; },
};
globalThis.fetch = async (u, opts) => {
  const url = String(u);
  if (url.includes('api.twilio.com')) { const p = new URLSearchParams(String(opts.body)); sent.push({ to: p.get('To'), body: p.get('Body'), media: p.getAll('MediaUrl') }); return { ok: true, json: async () => ({ sid: 'SM' + sent.length }) }; }
  if (url.includes('api.resend.com')) { mail.push(JSON.parse(opts.body)); return { ok: true, json: async () => ({ id: 'e1' }) }; }
  return { ok: false, status: 404, text: async () => 'no', json: async () => ({}) };
};
const EX = ['handleInboundSms', 'apiSend', 'sendSms', 'loadThread', 'saveThread', 'loadIndex', 'loadConfig', 'isOptedOut', 'photoKey', 'ensureReplyCheck', 'rowAwaitingReply'];
const M = new Function('__env__', src + '\n; ENV = __env__; return Object.assign({' + EX.join(',') + '}, { __fresh(){ resetInvocationCaches(); } });')({
  MESSAGES: kv, RESEND_API_KEY: 'r', ALERT_EMAIL: 'a@b.c', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't',
  TWILIO_FROM: '+14256007897', MIKEY_PHONE: '+14255559999', PUBLIC_BASE_URL: 'https://texting.example.workers.dev',
});

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const section = (s) => console.log('\n' + s);
const text = (from, body) => ({ url: 'https://texting.example.workers.dev/sms', headers: { get: () => null }, formData: async () => new Map(Object.entries({ From: from, Body: body, NumMedia: '0' })) });
const req = (b) => ({ json: async () => b });
const last = async (phone) => { M.__fresh(); const t = await M.loadThread(phone); return t.messages[t.messages.length - 1]; };
const row = async (phone) => { M.__fresh(); return (await M.loadIndex()).find((r) => r.phone === phone); };

const PHOTO = 'AbCdEf0123456789_-xyzQ', DANA = '+14255550142', RUTH = '+14255550143';
await kv.put(M.photoKey(PHOTO), 'x');

section('A photo with no words goes out');
let r = await (await M.apiSend(req({ phone: DANA, body: '', media: [{ url: '/i/' + PHOTO }] }))).json();
ok('the send says it worked', r.ok === true, r);
ok('one text went to Twilio, carrying the photo', sent.length === 1 && sent[0].media.length === 1 && sent[0].media[0].endsWith('/i/' + PHOTO), sent);
ok('it is in the conversation as sent, not failed', ((await last(DANA)) || {}).status !== 'failed' && ((await last(DANA)).media || []).length === 1, await last(DANA));
let err = '';
try { await M.sendSms(DANA, '   '); } catch (e) { err = e.message; }
ok('nothing at all is still refused', err === 'empty_body', err);
err = '';
try { await M.sendSms(DANA, '', { media: [{ url: 'https://evil.example.com/x.jpg' }] }); } catch (e) { err = e.message; }
ok('and a photo that isn\'t one of ours doesn\'t count as something', err === 'empty_body' && sent.length === 1, { err, sent });

section('"Yes" is an answer');
sent.length = 0;
r = await (await M.apiSend(req({ phone: DANA, body: 'I can do Friday at 1:00 if that works for you?' }))).json();
mail.length = 0;
await M.handleInboundSms(text(DANA, 'Yes'));
let m = await last(DANA);
ok('their yes is an ordinary text', m.body === 'Yes' && !m.kind, m);
ok('and still waits on him', M.rowAwaitingReply(await row(DANA)) === true, await row(DANA));
ok('the alert is about them, not about opting in', mail.length === 1 && !/opted back in/.test(mail[0].subject), mail.map((x) => x.subject));

section('Unless they had stopped the texts');
await M.handleInboundSms(text(RUTH, 'STOP'));
M.__fresh();
ok('STOP still stops them', M.isOptedOut(await M.loadConfig(), RUTH) === true);
mail.length = 0;
await M.handleInboundSms(text(RUTH, 'Yes'));
M.__fresh();
ok('a yes from them turns texts back on, as the carrier does', M.isOptedOut(await M.loadConfig(), RUTH) === false && (await last(RUTH)).kind === 'opt-in', await last(RUTH));
ok('and he is told so', mail.some((x) => /opted back in/.test(x.subject)), mail.map((x) => x.subject));
await M.handleInboundSms(text(DANA, 'START'));
ok('START is START from anyone', (await last(DANA)).kind === 'opt-in', await last(DANA));

section('A thumbs-up from an Android phone sits on his text');
sent.length = 0;
await M.apiSend(req({ phone: DANA, body: 'You\'re all set for Friday at 1:00. See you then.' }));
M.__fresh();
const his = (await M.loadThread(DANA)).messages.slice(-1)[0];
await M.handleInboundSms(text(DANA, ' \u200B👍\u200B to “ You\'re all set for Friday at 1:00. See you then. ” '));
m = await last(DANA);
ok('it is a tapback on that message', m.kind === 'reaction' && m.reactTo === his.id && m.emoji === '👍' && m.reactLabel === 'liked', m);
ok('and nobody is waiting on him because of it', M.rowAwaitingReply(await row(DANA)) === false, await row(DANA));
await M.apiSend(req({ phone: DANA, body: 'It would be $409 for the SUV.' }));
await M.handleInboundSms(text(DANA, ' \u200B👎\u200B to “ It would be $409 for the SUV. ” '));
const rd = await row(DANA);
ok('a thumbs-down does wait on him', M.rowAwaitingReply(rd) === true && (await last(DANA)).reactLabel === 'disliked', rd);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
