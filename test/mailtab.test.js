// The Email tab's server half (2026-12-10): each Gmail account is its own
// Apps Script, and the Worker only passes the tab's requests through. What
// matters: the key and link that open a mailbox never go back to the page,
// the helper's PIN can't reach mail at all, only the tab's own actions pass,
// and adding an account proves the script answers before it's saved.
//
//   node test/mailtab.test.js
let pass = 0, fail = 0;
function ok(cond, name, x) { if (cond) { pass++; } else { fail++; console.log('  ✗ ' + name, x !== undefined ? JSON.stringify(x) : ''); } }

const store = new Map();
const KV = {
  async get(k, o) { const v = store.has(k) ? store.get(k) : null; if (v == null) return null; return o && (o.type === 'json' || o === 'json') ? JSON.parse(v) : v; },
  async put(k, v) { store.set(k, typeof v === 'string' ? v : JSON.stringify(v)); },
  async delete(k) { store.delete(k); },
  async list(o) { const p = (o && o.prefix) || ''; return { keys: [...store.keys()].filter((k) => k.startsWith(p)).map((name) => ({ name })), list_complete: true }; },
};
const sent = [];
let reply = (b) => ({ ok: true });
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith('https://script.google.com/')) {
    const b = JSON.parse(init.body); sent.push({ url: u, body: b });
    return new Response(JSON.stringify(reply(b)), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return new Response('{}', { status: 200 });
};
const ENV = { DASHBOARD_PASSWORD: '7777', TWILIO_AUTH_TOKEN: 'x', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_FROM: '+14255550000', MIKEY_PHONE: '+14255550001', MESSAGES: KV };
const worker = (await import('../src/index.js')).default;
async function call(method, path, body, auth = 'Bearer 7777', cookie) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.0.1' };
  if (auth) headers.Authorization = auth;
  if (cookie) headers.Cookie = cookie;
  const res = await worker.fetch(new Request('https://dash.test' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), ENV, { waitUntil() {} });
  let data = null; const txt = await res.text(); try { data = JSON.parse(txt); } catch { data = txt; }
  return { status: res.status, data, headers: res.headers };
}
const URL1 = 'https://script.google.com/macros/s/AAA111/exec';
const URL2 = 'https://script.google.com/macros/s/BBB222/exec';

console.log('\nSetup hands over the script with a key in it');
const g1 = await call('GET', '/api/mail/setup');
ok(g1.data.ok && Array.isArray(g1.data.accounts) && g1.data.accounts.length === 0, 'no accounts to start');
const key1 = (g1.data.script.match(/var KEY = '([^']+)'/) || [])[1];
ok(key1 && key1.length >= 30, 'the script carries a long key');
ok(!/__KEY__/.test(g1.data.script), 'the placeholder is filled');
ok((await call('GET', '/api/mail/setup')).data.script.includes(key1), 'reloading mid-setup gives the same key');

console.log('\nAdding an account pings it first');
ok(!(await call('POST', '/api/mail/setup', { op: 'add', url: 'https://evil.example/exec' })).data.ok, 'only a script.google.com web app link is taken');
reply = () => ({ ok: false, error: 'wrong key' });
const bad = await call('POST', '/api/mail/setup', { op: 'add', url: URL1 });
ok(!bad.data.ok && /old key/.test(bad.data.error), 'a script with the wrong key is refused, in plain words', bad.data);
reply = (b) => b.op === 'ping' ? { ok: true, email: '' } : { ok: true };
const blank = await call('POST', '/api/mail/setup', { op: 'add', url: URL1, label: 'Work' });
ok(blank.data.ok && blank.data.account.email === '' && blank.data.account.label === 'Work', 'a mailbox that can\'t name its address is still added, under the name he typed', blank.data);
await call('POST', '/api/mail/setup', { op: 'remove', id: blank.data.account.id });
const key1b = ((await call('GET', '/api/mail/setup')).data.script.match(/var KEY = '([^']+)'/) || [])[1];
reply = (b) => b.op === 'ping' ? { ok: false, error: 'Exception: You do not have permission' } : { ok: true };
const perm = await call('POST', '/api/mail/setup', { op: 'add', url: URL1 });
ok(!perm.data.ok && /answered with an error: Exception: You do not have permission/.test(perm.data.error), 'the script\'s own error is shown', perm.data);
reply = (b) => b.op === 'ping' ? { ok: b.key === key1b, email: 'Mikeysdetailing4u@gmail.com' } : { ok: true };
const add = await call('POST', '/api/mail/setup', { op: 'add', url: URL1, label: 'Work' });
ok(add.data.ok && add.data.account.email === 'mikeysdetailing4u@gmail.com' && add.data.account.label === 'Work', 'added with its address and tab name', add.data);
ok(sent.slice(-1)[0].body.op === 'ping' && sent.slice(-1)[0].body.key === key1b, 'the ping carried the key');
const acc1 = add.data.account.id;
const g2 = await call('GET', '/api/mail/setup');
const key2 = (g2.data.script.match(/var KEY = '([^']+)'/) || [])[1];
ok(key2 && key2 !== key1b && key1b !== key1, 'the next account gets a new key');
ok(!JSON.stringify(g2.data.accounts).includes(key1b) && !JSON.stringify(g2.data.accounts).includes('AAA111'), 'the page never gets a key or a script link back');
reply = (b) => b.op === 'ping' ? { ok: b.key === key2, email: 'me.personal@gmail.com' } : { ok: true };
const add2 = await call('POST', '/api/mail/setup', { op: 'add', url: URL2 });
ok(add2.data.ok && add2.data.accounts.length === 2 && add2.data.account.label === 'me.personal@gmail.com', 'a second account, named by its address when no name is given');

console.log('\nThe tab talks to the right mailbox, with that mailbox\'s key');
reply = (b) => ({ ok: true, threads: [{ id: 't1' }], echo: b.op });
const l = await call('POST', '/api/mail', { acct: acc1, op: 'list', box: 'primary' });
ok(l.data.ok && l.data.threads[0].id === 't1' && l.data.acct === acc1, 'list passes through', l.data);
ok(sent.slice(-1)[0].url === URL1 && sent.slice(-1)[0].body.key === key1b && sent.slice(-1)[0].body.box === 'primary', 'to account one\'s script with account one\'s key');
await call('POST', '/api/mail', { acct: add2.data.account.id, op: 'count', key: 'forged' });
ok(sent.slice(-1)[0].url === URL2 && sent.slice(-1)[0].body.key === key2, 'a key sent from the page is ignored');
ok((await call('POST', '/api/mail', { acct: acc1, op: 'ping' })).status === 400, 'an action the tab doesn\'t use is refused (ping)');
ok((await call('POST', '/api/mail', { acct: acc1, op: 'attachment' })).status === 400, 'attachments only through their own route');
ok((await call('POST', '/api/mail', { acct: 'nope', op: 'list' })).status === 404, 'an unknown account is refused');

console.log('\nAttachments come back as files that can\'t run on the dashboard');
reply = () => ({ ok: true, name: 'evil.html', type: 'text/html', data: Buffer.from('<script>alert(1)</script>').toString('base64') });
const att = await call('GET', `/api/mail/att?acct=${acc1}&msg=m1&i=0`);
ok(att.headers.get('Content-Type') === 'application/octet-stream' && /^attachment/.test(att.headers.get('Content-Disposition')), 'an HTML file is a download, never a page', [att.headers.get('Content-Type'), att.headers.get('Content-Disposition')]);
ok(/sandbox/.test(att.headers.get('Content-Security-Policy') || ''), 'and sandboxed anyway');
reply = () => ({ ok: true, name: 'quote.pdf', type: 'application/pdf', data: Buffer.from('%PDF').toString('base64') });
const pdf = await call('GET', `/api/mail/att?acct=${acc1}&msg=m1&i=0`);
ok(pdf.headers.get('Content-Type') === 'application/pdf' && /^inline/.test(pdf.headers.get('Content-Disposition')) && pdf.data === '%PDF', 'a PDF opens in the browser');

console.log('\nOnly Mikey');
ok((await call('POST', '/api/mail', { acct: acc1, op: 'list' }, '')).status === 401, 'no login, no mail');
ENV.HELPER_PASSWORD = '2468';
{
  const { createHash } = await import('crypto');
  const tok = createHash('sha256').update('mkd2:helper:2468:x').digest('hex');
  const who = await call('GET', '/api/whoami', null, '', 'mkd_auth=' + tok);
  ok(who.data && who.data.role === 'helper', 'the helper cookie is a real helper login (sanity)', who.data);
  ok((await call('POST', '/api/mail', { acct: acc1, op: 'list' }, '', 'mkd_auth=' + tok)).status === 403, 'the helper PIN can\'t read mail');
  ok((await call('GET', '/api/mail/setup', null, '', 'mkd_auth=' + tok)).status === 403, 'or see the accounts');
}
delete ENV.HELPER_PASSWORD;
ok((await call('GET', '/api/mail/setup', null, 'Bearer 1111')).status === 401, 'a wrong PIN, no mail');

console.log('\nRename and remove');
const rn = await call('POST', '/api/mail/setup', { op: 'rename', id: acc1, label: 'Business' });
ok(rn.data.ok && rn.data.accounts.find((a) => a.id === acc1).label === 'Business', 'renamed');
const rm = await call('POST', '/api/mail/setup', { op: 'remove', id: acc1 });
ok(rm.data.ok && rm.data.accounts.length === 1, 'removed');
ok((await call('POST', '/api/mail', { acct: acc1, op: 'list' })).status === 404, 'a removed account answers nothing');

console.log('\nThe script itself');
{
  const fs = await import('fs');
  const src = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const i = src.indexOf('const MAIL_SCRIPT = `'), j = src.indexOf('`;', i);
  const txt = eval(src.slice(i + 19, j + 2));
  let parses = true; try { new Function(txt); } catch { parses = false; }
  ok(parses, 'the Apps Script parses');
  ok(!/Session\./.test(txt), 'it needs no permission but Gmail (asking Session for the address failed on an updated script)');
  ok(/getHeader\('Delivered-To'\)/.test(txt), 'it reads its address off the mail');
  ok(/if \(d\.key !== KEY\) return out\(\{ ok: false, error: 'wrong key' \}\)/.test(txt), 'it checks the key before anything else');
  ok(/sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"/.test(fs.readFileSync(new URL('../public/app/mail.js', import.meta.url), 'utf8')), 'the email frame\'s sandbox has no allow-scripts');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
