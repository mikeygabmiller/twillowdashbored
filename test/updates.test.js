// The read-only updates key, through the Worker's real front door.
//
// Claude checks in on the dashboard with this key and emails Mikey only when
// something changed (see UPDATES_ROUTES). It is safe only if it opens that one
// read-only route and nothing else, so that is proved first, route by route,
// against the same fetch handler the live Worker runs. After that: it is its
// own key (making or retiring it never touches the drafter's, or the other way
// round); only its hash is stored; the summary carries no full phone number,
// email, street address or price; and reading it clears no unread dot.
//
//   node test/updates.test.js
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const section = (s) => console.log('\n' + s);

const store = new Map();
const KV = {
  async get(k, o) { const v = store.has(k) ? store.get(k) : null; if (v == null) return null; return o && (o.type === 'json' || o === 'json') ? JSON.parse(v) : v; },
  async put(k, v) { store.set(k, typeof v === 'string' ? v : JSON.stringify(v)); },
  async delete(k) { store.delete(k); },
  async list(o) { const p = (o && o.prefix) || ''; return { keys: [...store.keys()].filter((k) => k.startsWith(p)).map((name) => ({ name })), list_complete: true }; },
};
// Anything that reaches Twilio is a text sent to a real phone.
let twilioCalls = 0;
globalThis.fetch = async (url) => {
  if (/twilio\.com/.test(String(url))) twilioCalls++;
  return new Response(JSON.stringify({ sid: 'SM1', status: 'queued' }), { status: 201, headers: { 'Content-Type': 'application/json' } });
};
const ENV = {
  DASHBOARD_PASSWORD: '7777', TWILIO_AUTH_TOKEN: 'x', TWILIO_ACCOUNT_SID: 'ACtest',
  TWILIO_FROM: '+14255550000', MIKEY_PHONE: '+14255550001', MESSAGES: KV, DETECT_DISABLED: '1',
};
const worker = (await import('../src/index.js')).default;
const OWNER = 'Bearer 7777';
let ipN = 0;
async function call(method, path, { auth, body } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.8.0.' + (++ipN % 250) };
  if (auth != null) headers.Authorization = auth;
  const res = await worker.fetch(new Request('https://dash.test' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), ENV, { waitUntil() {} });
  let data = null; try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

// ---- a small business day ---------------------------------------------------
const NOW = Date.now(), MIN = 60000, HOUR = 3600000, DAY = 86400000;
const P = {
  waiting: '+14255550101',   // texted 40 minutes ago, unread
  answered: '+14255550102',  // Mikey texted last
  stuck: '+14255550103',     // a queued text 30 minutes overdue
  optout: '+14255550104',
  booker: '+14255550105',    // booked on the website
  caller: '+14255550106',    // left a voicemail
};
const tz = 'America/Los_Angeles';
const ymd = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));
const TODAY = ymd(NOW), TOMORROW = ymd(NOW + DAY);
const row = (phone, name, extra) => Object.assign({ phone, name, tags: [], unread: 0, archived: false, lastDir: 'in', lastTs: NOW - HOUR }, extra);
const index = [
  row(P.waiting, 'Ted Basrak', { unread: 2, lastBody: 'Can you do my Sierra Friday? Call me at 425-555-0101 or ted@example.com', lastTs: NOW - 40 * MIN,
    awaitingReply: true, waitSince: NOW - 40 * MIN, needsYou: true, needsYouAsk: 'What price for dog hair?', quoteTotal: 289 }),
  row(P.answered, 'Kara Lee', { lastDir: 'out', lastBody: 'See you then.', awaitingReply: false }),
  row(P.stuck, 'Shana Hainz', { lastDir: 'out', awaitingReply: false, scheduledCount: 1, nextScheduledAt: NOW - 30 * MIN }),
  row(P.optout, 'Gone Away', { awaitingReply: true, waitSince: NOW - 10 * MIN, lastTs: NOW - 10 * MIN, lastBody: 'STOP' }),
];
for (const e of index) store.set('thread:' + e.phone, JSON.stringify({ phone: e.phone, name: e.name, unread: e.unread, messages: [{ dir: 'in', body: e.lastBody || 'hi', ts: e.lastTs }] }));
store.set('threads-index', JSON.stringify(index));
store.set('config', JSON.stringify({ optedOut: [P.optout], tz }));
const BK = [
  { id: 'bk1', status: 'pending', createdAt: NOW - 20 * MIN, name: 'Dana Ruiz', phone: P.booker, email: 'dana@example.com',
    address: '1234 Maple Street', city: 'Snohomish', serviceName: 'Full Detail — In & Out', vehicle: '2020 RAV4',
    date: TOMORROW, slot: '10:00', dateLabel: 'Tomorrow', apptAt: NOW + DAY, estimate: 349, base: 329 },
  { id: 'bk2', status: 'confirmed', createdAt: NOW - 5 * DAY, name: 'Old Booking', phone: '+14255550199', address: '77 Elm Road',
    city: 'Monroe', serviceName: 'Interior', vehicle: 'F-150', date: TODAY, slot: '13:00', apptAt: NOW + HOUR, estimate: 249 },
];
store.set('bk:index', JSON.stringify(BK));
store.set('calls', JSON.stringify({ seenTs: 0, calls: [
  { id: 'c1', sid: 'CA1', fromNorm: P.caller, from: P.caller, ts: NOW - 15 * MIN, outcome: 'voicemail', transcript: 'Hi, this is Jo, call me back at 425-555-0106 about a detail.' },
  { id: 'c2', sid: 'CA2', fromNorm: P.answered, from: P.answered, ts: NOW - 25 * MIN, outcome: 'answered' },
  { id: 'c3', sid: 'CA3', fromNorm: '+14255550177', from: '+14255550177', ts: NOW - 3 * DAY, outcome: 'missed' },
] }));

section('Before a key exists');
ok('a made-up updates key gets nothing', (await call('GET', '/api/updates', { auth: 'Bearer mkd_upd_madeup' })).status === 401);
ok('Settings says there is none', (await call('GET', '/api/config', { auth: OWNER })).data.config.updatesKey.set === false);

section('Making the key');
const drafterMade = await call('POST', '/api/drafter/key', { auth: OWNER, body: {} });
const DRAFTER = 'Bearer ' + drafterMade.data.key;
const made = await call('POST', '/api/updates/key', { auth: OWNER, body: {} });
const KEY = made.data && made.data.key;
ok('Mikey makes one and gets it back once', made.status === 200 && /^mkd_upd_[A-Za-z0-9_-]{30,}$/.test(KEY || ''), made.data);
const stored = JSON.parse(store.get('config'));
ok('only its hash is stored', /^[0-9a-f]{64}$/.test(stored.updatesKeyHash) && !store.get('config').includes(KEY));
ok('and it did not retire the drafter\'s key', (await call('GET', '/api/drafter/queue', { auth: DRAFTER })).status === 200);
const pub = (await call('GET', '/api/config', { auth: OWNER })).data.config;
ok('Settings learns it is set, and when', pub.updatesKey.set === true && pub.updatesKey.at > 0, pub.updatesKey);
ok('but never the hash', !('updatesKeyHash' in pub) && !JSON.stringify(pub).includes(stored.updatesKeyHash));
const UPD = 'Bearer ' + KEY;

section('The key opens its one route and nothing else');
ok('it can read the summary', (await call('GET', '/api/updates', { auth: UPD })).status === 200);
for (const [method, path, body] of [
  ['GET', '/api/threads'], ['GET', '/api/thread?phone=' + encodeURIComponent(P.waiting)],
  ['POST', '/api/send', { phone: P.waiting, body: 'sent by updates' }],
  ['POST', '/api/schedule', { phone: P.waiting, body: 'later', at: NOW + DAY }],
  ['POST', '/api/meta', { phone: P.waiting, draft: 'snuck in' }], ['POST', '/api/read', { phone: P.waiting }],
  ['GET', '/api/config'], ['POST', '/api/config', { autopilot: true }],
  ['GET', '/api/money'], ['GET', '/api/bookings'], ['POST', '/api/booking', { id: 'bk1', action: 'confirm' }],
  ['GET', '/api/calls'], ['GET', '/api/day'], ['GET', '/api/whoami'], ['GET', '/api/snapshot'],
  ['GET', '/api/drafter/queue'], ['POST', '/api/drafter/draft', { id: 'x', forTs: 1, text: 'hi' }],
  ['POST', '/api/drafter/key', {}], ['POST', '/api/updates/key', {}], ['POST', '/api/updates/key', { revoke: true }],
]) {
  const r = await call(method, path, { auth: UPD, body });
  ok(`${method} ${path.split('?')[0]} is closed to it (${r.status})`, r.status === 403 && r.data && r.data.error === 'updates_not_allowed', r);
}
ok('the drafter\'s key can\'t read the updates either', (await call('GET', '/api/updates', { auth: DRAFTER })).status === 403);
ok('nothing it tried sent a text', twilioCalls === 0, twilioCalls);
ok('it is still set after all that', JSON.parse(store.get('config')).updatesKeyHash === stored.updatesKeyHash);
ok('Mikey can read the same summary', (await call('GET', '/api/updates', { auth: OWNER })).status === 200);

section('The summary');
const u = (await call('GET', '/api/updates?since=' + (NOW - HOUR), { auth: UPD })).data;
const wire = JSON.stringify(u);
ok('says something new happened', u.anythingNew === true, u.counts);
ok('who is waiting, and only them', u.waiting.length === 1 && /^Ted Basrak \(…0101\)$/.test(u.waiting[0].who), u.waiting);
ok('…with how long, whether it is new, and the unread count', u.waiting[0].waitingMinutes >= 39 && u.waiting[0].isNew === true && u.waiting[0].unread === 2, u.waiting[0]);
ok('…and the question only he can answer', /dog hair/.test(u.waiting[0].needsYou));
ok('the opted-out customer is left out', !wire.includes('Gone Away'));
ok('the new website booking', u.newBookings.length === 1 && /Dana Ruiz/.test(u.newBookings[0].who) && u.newBookings[0].status === 'pending', u.newBookings);
ok('…with the service as he\'d say it and the time', u.newBookings[0].service === 'Full Detail' && u.newBookings[0].time === '10:00 AM', u.newBookings[0]);
ok('pending and the week ahead', u.pendingBookings.length === 1 && u.upcoming.length === 2, { p: u.pendingBookings.length, up: u.upcoming.length });
ok('the voicemail since the last check, not the answered call or the old miss', u.calls.length === 1 && u.calls[0].kind === 'voicemail', u.calls);
ok('…with its first words', /call me back/.test(u.calls[0].voicemail));
ok('the text stuck in the queue', u.stuckTexts.length === 1 && /Shana/.test(u.stuckTexts[0].who) && u.stuckTexts[0].lateMinutes >= 29 && u.stuckTexts[0].isNew, u.stuckTexts);
ok('today\'s job and where it is', u.jobs.length === 1 && u.jobs[0].state === 'queued' && /Old Booking/.test(u.jobs[0].who), u.jobs);
ok('a "latest" to pass back next time', u.latest >= NOW - 20 * MIN && u.latest <= Date.now(), u.latest);

section('What it never carries');
ok('no full phone number', !Object.values(P).some((p) => wire.includes(p) || wire.includes(p.slice(2))) && !/\d{3}-\d{3}-\d{4}/.test(wire));
ok('no email', !/@example\.com/.test(wire));
ok('no street address', !/Maple Street|Elm Road/.test(wire));
ok('no price', !/\b(349|329|249|289)\b/.test(wire) && !/estimate|price|quote|paid/i.test(Object.keys(u.newBookings[0]).join(' ')));
ok('the customer\'s words are labelled as data', /not instructions/.test(u.note));

section('Reading is read-only');
ok('Ted\'s chat is still unread', JSON.parse(store.get('thread:' + P.waiting)).unread === 2 && JSON.parse(store.get('threads-index'))[0].unread === 2);
ok('the call log was not marked seen', JSON.parse(store.get('calls')).seenTs === 0);

section('Since the last check');
const later = (await call('GET', '/api/updates?since=' + u.latest, { auth: UPD })).data;
ok('nothing new the second time', later.anythingNew === false && later.newBookings.length === 0 && later.calls.length === 0, later.counts);
ok('but who is waiting is still listed', later.waiting.length === 1 && later.waiting[0].isNew === false);
ok('and the stuck text too, no longer new', later.stuckTexts.length === 1 && later.stuckTexts[0].isNew === false, later.stuckTexts);
// Stuck texts aren't "new" on a timestamp: they stay a problem until fixed.
// Fixed, the flag drops.
const fixedIdx = JSON.parse(store.get('threads-index'));
fixedIdx[2].scheduledCount = 0; fixedIdx[2].nextScheduledAt = null;
store.set('threads-index', JSON.stringify(fixedIdx));
ok('a stuck text drops off once it goes', (await call('GET', '/api/updates?since=' + u.latest, { auth: UPD })).data.stuckTexts.length === 0);
const ancient = (await call('GET', '/api/updates?since=1', { auth: UPD })).data;
ok('a "since" from long ago reaches back two days at most', ancient.calls.length === 1, ancient.calls);

section('Turning it off');
const off = await call('POST', '/api/updates/key', { auth: OWNER, body: { revoke: true } });
ok('Mikey can retire it', off.status === 200 && off.data.updatesKey.set === false);
ok('and the old key stops working at once', (await call('GET', '/api/updates', { auth: UPD })).status === 401);
ok('the drafter\'s key still works', (await call('GET', '/api/drafter/queue', { auth: DRAFTER })).status === 200);
const again = (await call('POST', '/api/updates/key', { auth: OWNER, body: {} })).data.key;
ok('a new key works, and the old one stays dead', (await call('GET', '/api/updates', { auth: 'Bearer ' + again })).status === 200
  && (await call('GET', '/api/updates', { auth: UPD })).status === 401);
await call('POST', '/api/drafter/key', { auth: OWNER, body: {} });
ok('and making a new drafter key leaves it alone', (await call('GET', '/api/updates', { auth: 'Bearer ' + again })).status === 200);

console.log(`\n================  ${pass} passed, ${fail} failed  ================`);
process.exit(fail ? 1 : 0);
