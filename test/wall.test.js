// The wall screen's server side: /api/wall and /api/wall/meditation.
// The frame on Mikey's bedroom wall reads one call for everything it shows:
// the day on the 1962 calendar (Missale Meum), a picture for the saint
// (Wikipedia), his own events (his secret iCal feed), the weather, his
// meditation for the day (typed in from his book, kept in KV only) and the
// texts he hasn't read. Outside services are faked here.
//
//   node test/wall.test.js
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('  ✗ ' + name); } }

const store = new Map();
const KV = {
  async get(k, o) { const v = store.has(k) ? store.get(k) : null; if (v == null) return null; return o && (o.type === 'json' || o === 'json') ? JSON.parse(v) : v; },
  async put(k, v) { store.set(k, typeof v === 'string' ? v : JSON.stringify(v)); },
  async delete(k) { store.delete(k); },
  async list(o) { const p = (o && o.prefix) || ''; return { keys: [...store.keys()].filter((k) => k.startsWith(p)).sort().map((name) => ({ name })), list_complete: true }; },
};

// Today in Los Angeles, the way the worker works it out.
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const year = today.slice(0, 4);
const ymd = (s) => s.replace(/-/g, '');
const calls = { missal: 0, wiki: 0, proper: 0, ical: 0 };
let wikiStatus = 200;
globalThis.fetch = async (input) => {
  const url = typeof input === 'string' ? input : input.url;
  const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.includes('missalemeum.com/en/api/v5/calendar/')) {
    calls.missal++;
    return J([
      { id: today, title: 'St. Francis Xavier', colors: ['w'], rank: 3, commemorations: [{ title: 'Feria V after I Sunday of Advent' }] },
      { id: 'tomorrow', title: 'Feria', colors: ['v'], rank: 3, commemorations: [] },
    ]);
  }
  if (url.includes('missalemeum.com/en/api/v5/proper/')) {
    calls.proper++;
    return J([{ sections: [{ id: 'Evangelium', body: [['Continuation of the Holy Gospel according to Mark\n*Mark 16:15-18.*\nAt that time...']] }] }]);
  }
  if (url.includes('wikipedia.org')) {
    calls.wiki++;
    if (wikiStatus !== 200) return new Response('slow down', { status: wikiStatus });
    return J({ query: { pages: { 1: { title: 'Francis Xavier', fullurl: 'https://en.wikipedia.org/wiki/Francis_Xavier', thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Xavier.jpg/800px-Xavier.jpg' } } } } });
  }
  if (url.includes('collectionapi.metmuseum.org/public/collection/v1.1/search')) {
    calls.metSearch = (calls.metSearch || 0) + 1;
    return J({ total: 4, objectIDs: [11, 12, 13, 14] });
  }
  if (url.includes('collectionapi.metmuseum.org/public/collection/v1/objects/')) {
    calls.metObj = (calls.metObj || 0) + 1;
    const id = +url.split('/').pop();
    // 11 is still under copyright, 12 has no image: only 13 and 14 can be shown.
    return J({ objectID: id, title: 'Madonna and Child', artistDisplayName: 'Carlo Crivelli', objectDate: 'ca. 1480',
      isPublicDomain: id !== 11, primaryImageSmall: id === 12 ? '' : 'https://images.metmuseum.org/' + id + '.jpg',
      primaryImage: 'https://images.metmuseum.org/original/' + id + '.jpg' });
  }
  // The start of an original file: a JPEG header with its size. 13 is 3000 x
  // 2200 (fine for the frame), 14 is 6000 x 4400 (too much to decode).
  if (url.startsWith('https://images.metmuseum.org/original/')) {
    calls.range = (calls.range || 0) + 1;
    const big = url.endsWith('/14.jpg'), w = big ? 6000 : 3000, h = big ? 4400 : 2200;
    const b = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 4, 0, 0, 0xFF, 0xC0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3]);
    return new Response(b, { status: 206 });
  }
  if (url.includes('open-meteo.com')) {
    // Rain at 60-90% from 2 to 5 PM today; nothing much the rest of the day.
    const hourly = { time: [], precipitation_probability: [] };
    for (let h = 0; h < 24; h++) { hourly.time.push(today + 'T' + String(h).padStart(2, '0') + ':00'); hourly.precipitation_probability.push(h >= 14 && h < 17 ? 60 + (h - 14) * 15 : 10); }
    return J({ current: { temperature_2m: 44.4, weather_code: 61 }, hourly,
      daily: { weather_code: [61, 3, 0], temperature_2m_max: [48, 50, 52], temperature_2m_min: [38, 39, 40], precipitation_probability_max: [80, 20, 0] } });
  }
  if (url.startsWith('https://cal.test/')) {
    calls.ical++;
    const ev = (uid, title, start, end, extra = '') => `BEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${title}\r\nDTSTART;TZID=America/Los_Angeles:${ymd(today)}T${start}00\r\nDTEND;TZID=America/Los_Angeles:${ymd(today)}T${end}00\r\n${extra}END:VEVENT\r\n`;
    return new Response('BEGIN:VCALENDAR\r\n' +
      ev('1', "Maddy's Basketball Game", '1915', '2045') +
      ev('2', 'Altar Serving', '0830', '0915') +
      ev('3', 'Rosary', '2100', '2120') +
      ev('4', 'Morning prayer', '0500', '0515', 'TRANSP:TRANSPARENT\r\n') +
      ev('5', 'Confession', '1530', '1630', 'TRANSP:TRANSPARENT\r\n') +
      ev('6', 'Low Mass at St. Anne', '0700', '0730', 'TRANSP:TRANSPARENT\r\n') +
      ev('7', 'Massage', '1100', '1200', 'TRANSP:TRANSPARENT\r\n') +
      'END:VCALENDAR\r\n', { status: 200 });
  }
  return J({});
};
const BK_KEY = 'bk:config';
const ENV = { DASHBOARD_PASSWORD: '7777', TWILIO_AUTH_TOKEN: 'x', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_FROM: '+14255550000', MIKEY_PHONE: '+14255550001', MESSAGES: KV };
const worker = (await import('../src/index.js')).default;
async function call(method, path, { auth = 'Bearer 7777', body } = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.0.1' };
  if (auth) headers.Authorization = auth;
  const res = await worker.fetch(new Request('https://dash.test' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), ENV, { waitUntil() {} });
  let data = null; try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

console.log('\nSigned out, nothing');
ok((await call('GET', '/api/wall', { auth: '' })).status === 401, 'GET /api/wall needs the owner');
ok((await call('POST', '/api/wall/meditation', { auth: '', body: { date: today, text: 'x' } })).status === 401, 'saving a meditation needs the owner');

console.log('\nFirst open: the personal defaults');
let r = await call('GET', '/api/wall');
ok(r.status === 200 && r.data.ok, 'answers');
const s = r.data.setup;
ok(s.pages.map((p) => p.name).join(',') === 'Morning,Pray,Coming up,Night', 'Morning, Pray, Coming up, Night');
ok(s.pages[0].s[0] === 'feast' && s.pages[0].theme === 'church', 'Morning leads with the feast, in the colour of the day');
ok(s.night.mode === 'page' && s.night.from === '21:00' && s.night.to === '05:00', 'night page from 9 PM to 5 AM');
ok(!JSON.stringify(s.pages).match(/week|requests|money|opening/), 'no business sections by default');

console.log('\nThe feast, 1962 calendar');
const f = r.data.feast;
ok(f && f.title === 'St. Francis Xavier' && f.color === 'white' && f.rank === 3, 'title, colour and class from Missale Meum');
ok(f.gospel === 'Mark 16:15-18', 'the Gospel reference, without its trailing full stop');
ok(f.img && f.img.src === 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Xavier.jpg/800px-Xavier.jpg', "the saint's picture from Wikipedia");
ok(f.img.big === 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Xavier.jpg/1280px-Xavier.jpg', 'and a 1280 px copy of it for the full screen: ' + f.img.big);
ok(f.comm[0] === 'Feria V after I Sunday of Advent', 'commemorations come along');
await call('GET', '/api/wall');
ok(calls.missal === 1 && calls.wiki === 1 && calls.proper === 1, JSON.stringify(calls) + ' ' + 'the year, the picture and the Gospel are fetched once and kept');

console.log('\nNo picture for a day of the season, and a refusal is remembered');
store.clear();
wikiStatus = 429;
await call('GET', '/api/wall');
const before = calls.wiki;
r = await call('GET', '/api/wall');
ok(calls.wiki === before, 'a refused picture lookup is not retried on every refresh');
ok(r.data.feast.title === 'St. Francis Xavier' && !r.data.feast.img, 'the feast still shows without its picture');
wikiStatus = 200;

console.log('\nHis events');
// The booking settings hold the secret iCal link (Bookings → Settings).
await KV.put(BK_KEY, JSON.stringify({ calendar: { enabled: true, icalUrl: 'https://cal.test/basic.ics' } }));
r = await call('GET', '/api/wall');
const todays = (r.data.events && r.data.events[today]) || [];
ok(!todays.some((e) => /Morning prayer|Massage/.test(e.title)), 'events marked free (his routine) are left out: ' + todays.map((e) => e.title).join(', '));
ok(todays.some((e) => e.title === 'Confession' && e.start === '15:30') && todays.some((e) => /Low Mass/.test(e.title)), 'except Mass and confession times, even when marked free');
ok(todays.length === 5, 'five: the game, altar serving, rosary, confession, Mass (' + todays.length + ')');
ok(todays[0].title === 'Low Mass at St. Anne' && todays[1].title === 'Altar Serving' && todays[1].start === '08:30', 'in time order');
await call('POST', '/api/wall', { body: { hide: ['rosary'] } });
r = await call('GET', '/api/wall');
ok(!(r.data.events[today] || []).some((e) => /rosary/i.test(e.title)), 'his hide list keeps matching titles off');
ok(Object.keys(r.data.events).length === 14, 'two weeks ahead for the Coming up page');

console.log('\nA painting every day, from the Met');
const shown = r.data.arts.map((a) => a.src).concat(r.data.feast.art ? [r.data.feast.art.src] : []);
ok(r.data.art && /\/1[34]\.jpg$/.test(r.data.art.src) && r.data.art.artist === 'Carlo Crivelli', 'public domain with an image only');
ok(shown.every((x) => /\/1[34]\.jpg$/.test(x)), 'never one under copyright or without an image');
ok(new Set(shown).size === shown.length, 'the same work is never shown twice in a day: ' + shown.join());
const ms = calls.metSearch;
await call('GET', '/api/wall');
ok(calls.metSearch === ms, 'the pool and the pick are kept, not fetched on every refresh');
ok(r.data.setup.pages[1].s.join() === 'meditation,art,morning', 'Pray has the painting, no rosary');

console.log('\nThe weather');
ok(r.data.weather.now === 44 && r.data.weather.today.pop === 80 && r.data.weather.tomorrow.hi === 50, 'now, today and tomorrow');

const nowH = +new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', hourCycle: 'h23' });
const rain = r.data.weather.rain;
if (nowH < 17) ok(rain && rain.from === (nowH > 14 ? String(nowH).padStart(2, '0') + ':00' : '14:00') && rain.to === '17:00' && rain.pop === 90, 'when it rains today, from the hourly forecast: ' + JSON.stringify(rain));
else ok(rain === null, 'no rain left today after 5 PM');

console.log('\nThe full-size painting for the home screen');
const withBig = [r.data.feast.art].concat(r.data.arts).filter(Boolean);
ok(withBig.some((a) => a.big === 'https://images.metmuseum.org/original/13.jpg'), 'a 3000 px original is offered for the full screen');
ok(withBig.filter((a) => /\/14\.jpg$/.test(a.src)).every((a) => a.big === ''), 'a 6000 px one is not (too much for the frame): the small one stays');

console.log('\nHis meditation book, kept by date in KV');
r = await call('POST', '/api/wall/meditation', { body: { items: [
  { date: today, title: 'A test entry', verse: 'Verse', text: 'One.\n\nTwo.', prayer: 'Amen.' },
  { date: 'not a date', text: 'x' },
  { date: '2099-01-01', text: '' },
] } });
ok(r.data.saved.length === 1 && r.data.saved[0] === today, 'saves good entries, skips a bad date and an empty text');
r = await call('GET', '/api/wall');
ok(r.data.meditation && r.data.meditation.title === 'A test entry', "today's shows on the wall");
r = await call('GET', '/api/wall/meditation');
ok(r.data.dates.join() === today, 'the list of saved dates says how far ahead it goes');

console.log('\nSaving his setup');
r = await call('POST', '/api/wall', { body: {
  pages: [{ name: 'x'.repeat(40), theme: 'nope', s: ['feast', 'feast', 'bogus', 'clock'] }],
  countdowns: [{ name: 'Christmas', date: '2026-12-25' }, { name: 'Bad', date: 'soon' }, { name: '', date: '2026-12-30' }],
  night: { mode: 'weird', from: '25:00', to: '05:30' },
} });
const n = r.data.setup;
ok(n.pages[0].name.length === 24 && n.pages[0].theme === 'church', 'name capped, unknown theme falls back');
ok(n.pages[0].s.join() === 'feast,clock', 'unknown and repeated sections dropped');
ok(n.countdowns.length === 1 && n.countdowns[0].name === 'Christmas', 'only countdowns with a name and a real date');
ok(n.alarm && n.alarm.days.length === 7, 'an alarm is always there');
r = await call('POST', '/api/wall', { body: { alarm: { days: ['', '06:00', '25:00', 'x', '', '', '', '07:00'], sound: 'siren', sunrise: false, snooze: 3 } } });
ok(r.data.setup.alarm.days.join() === ',06:00,,,,,', 'alarm times cleaned, seven days');
ok(r.data.setup.alarm.sound === 'bells' && r.data.setup.alarm.sunrise === false && r.data.setup.alarm.snooze === 9, 'unknown sound and snooze fall back');
ok(n.night.mode === 'page' && n.night.from === '21:00' && n.night.to === '05:30', 'night settings cleaned');

console.log('\nThe home screen and the prayers he finished');
r = await call('GET', '/api/wall');
ok(r.data.setup.flow.glance === true && r.data.setup.flow.idle === 3 && r.data.setup.flow.steps === true, 'the home screen and the prayer steps are on by default');
r = await call('POST', '/api/wall', { body: { flow: { glance: false, idle: 7, steps: 'yes' } } });
ok(r.data.setup.flow.glance === false && r.data.setup.flow.idle === 3 && r.data.setup.flow.steps === true, 'flow cleaned: an odd idle time falls back to 3');
await call('POST', '/api/wall', { body: { finished: { kind: 'am', date: '2026-12-02' } } });
await call('POST', '/api/wall', { body: { finished: { kind: 'am', date: '2026-12-03' } } });
await call('POST', '/api/wall', { body: { finished: { kind: 'am', date: '2026-12-03' } } });
r = await call('POST', '/api/wall', { body: { finished: { kind: 'noon', date: 'soon' } } });
ok(r.data.setup.done.am.join() === '2026-12-02,2026-12-03', 'each finished morning kept once, in order; nonsense ignored: ' + r.data.setup.done.am.join());
r = await call('POST', '/api/wall', { body: { done: { am: ['1999-01-01'] } } });
ok(r.data.setup.done.am.join() === '2026-12-02,2026-12-03', 'the frame cannot overwrite the whole list');
for (let i = 0; i < 70; i++) await call('POST', '/api/wall', { body: { finished: { kind: 'pm', date: new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10) } } });
r = await call('GET', '/api/wall');
ok(r.data.setup.done.pm.length === 70 && r.data.setup.done.pm[69] === '2027-03-11', 'a count past 60 days in a row is not cut short: ' + r.data.setup.done.pm.length);

console.log('\nAn old business setup is ignored, not rewritten');
store.set('wall', JSON.stringify({ pages: [{ name: 'This week', theme: 'huge', s: ['week', 'money'] }], todo: [{ text: 'keep me', done: false }] }));
r = await call('GET', '/api/wall');
ok(r.data.setup.pages[0].name === 'Morning' && r.data.setup.todo[0].text === 'keep me', 'defaults shown, his to-do kept');
ok(JSON.parse(store.get('wall')).pages[0].name === 'This week', 'the stored copy is left alone until he saves');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
