// The Email tab on /voice (Mikey, 2026-12-10): his Gmail accounts drawn like
// the Gmail Android app, every action going to Gmail through that account's
// own script. These checks hold what he asked for: the tab sits beside Calls,
// Messages and Voicemail; he can switch accounts or see them all together;
// rows look like his screenshots (letter, sender, time, subject, snippet,
// star, chip, Promotions on top); a thread has Archive, Delete, Mark unread,
// Reply and Forward; compose has From, To, Subject. And the safety half: an
// email is drawn in a sandbox where no script runs.
import { chromium } from 'playwright-core';
import fs from 'fs';

const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8');
const now = Date.now();
const M = 60000, H = 60 * M, D = 24 * H;

const ACCOUNTS = [
  { id: 'a1', label: 'Work', email: 'mikeysdetailing4u@gmail.com' },
  { id: 'a2', label: 'Personal', email: 'mikey.personal@gmail.com' },
];
const LISTS = {
  a1: [
    { id: 't1', subject: 'Kevin ceramic is not tomorrow', people: ['Muse'], email: 'muse@example.com', count: 1, snippet: 'Hey Mike, it is Muse', date: now - 5 * M, unread: true, starred: false, important: true, inbox: true, labels: [] },
    { id: 't2', subject: 'Customer texts', people: ['Chase', 'me'], email: 'chase@example.com', count: 2, snippet: 'Awesome, great info', date: now - 2 * D, unread: false, starred: true, important: false, inbox: true, labels: ['Business'] },
  ],
  a2: [
    { id: 'p1', subject: 'Dinner Saturday?', people: ['Mom'], email: 'mom@example.com', count: 1, snippet: 'Are you coming', date: now - H, unread: true, starred: false, important: false, inbox: true, labels: [] },
  ],
};
const THREAD = {
  id: 't1', subject: 'Kevin ceramic is not tomorrow', inbox: true, trash: false, spam: false, important: true, labels: [],
  messages: [
    { id: 'm0', from: 'Mikey <mikeysdetailing4u@gmail.com>', to: 'Muse <muse@example.com>', cc: '', date: now - 2 * H, subject: 'Kevin ceramic', html: '<div>Is Kevin tomorrow?</div>', mine: true, atts: [] },
    { id: 'm1', from: 'Muse <muse@example.com>', to: 'mikeysdetailing4u@gmail.com', cc: 'Kevin <kevin@example.com>', replyTo: '', date: now - 5 * M, subject: 'Re: Kevin ceramic',
      html: '<p id="hello">Hey Mike, it is Muse. No dry window.</p><script>parent.document.title="HACKED"</script><img src="x" onerror="parent.document.title=\'HACKED2\'">',
      unread: true, mine: false, atts: [{ i: 0, name: 'forecast.pdf', type: 'application/pdf', size: 120000 }] },
  ],
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const section = (s) => console.log('\n' + s);

async function open(viewport, { accounts = ACCOUNTS, path = '/voice' } = {}) {
  const ctx = await browser.newContext({ viewport, colorScheme: 'dark' });
  const page = await ctx.newPage();
  const errs = [], mail = [], setup = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|fonts\.g|sw\.js|Content Security Policy|ERR_|404|Blocked script execution in 'about:srcdoc'/.test(m.text())) errs.push('CONSOLE: ' + m.text()); });
  await page.route('**/*', async (route) => {
    const req = route.request();
    const u = new URL(req.url()); const p = u.pathname;
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (/fonts\.(googleapis|gstatic)/.test(u.host)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (p === '/voice') return route.fulfill({ status: 200, contentType: 'text/html', body: read('voice.html') });
    if (p.startsWith('/app/')) return route.fulfill({ status: 200, contentType: p.endsWith('.css') ? 'text/css' : 'application/javascript', body: read(p.slice(1)) });
    if (p === '/api/mail/setup') {
      if (req.method() === 'POST') { const b = JSON.parse(req.postData()); setup.push(b); return json({ ok: true, account: { id: 'a3', label: b.label, email: 'new@gmail.com' }, accounts: accounts.concat([{ id: 'a3', label: b.label, email: 'new@gmail.com' }]) }); }
      return json({ ok: true, accounts, script: 'var KEY = "k";' });
    }
    if (p === '/api/mail') {
      const b = JSON.parse(req.postData()); mail.push(b);
      if (b.op === 'list') return json({ ok: true, acct: b.acct, threads: b.box === 'primary' || b.box === 'all' ? (LISTS[b.acct] || []).filter((t) => !b.q || /ceramic/.test(b.q) && t.id === 't1') : [], more: false,
        promo: b.box === 'primary' && b.acct === 'a1' ? { from: 'Bricks & Minifigs', subject: 'BAM December', unread: 4 } : undefined });
      if (b.op === 'count') return json({ ok: true, unread: b.acct === 'a1' ? 3 : 1 });
      if (b.op === 'thread') return json(Object.assign({ ok: true }, THREAD));
      if (b.op === 'contacts') return json({ ok: true, contacts: [{ email: 'peter@example.com', name: 'Peter Miller' }] });
      if (b.op === 'labels') return json({ ok: true, labels: ['Business'] });
      return json({ ok: true, sent: true, n: 1 });
    }
    if (p === '/api/threads') return json({ ok: true, threads: [] });
    if (p === '/api/calls') return json({ ok: true, calls: [], seenTs: 0 });
    if (p.startsWith('/api/')) return json({ ok: true });
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  await page.goto('https://texting.test' + path);
  await page.waitForTimeout(500);
  return { ctx, page, errs, mail, setup };
}

section('Phone: the Email tab beside the others');
{
  const { ctx, page, errs, mail } = await open({ width: 390, height: 844 });
  ok('Email is the fourth tab', (await page.locator('.gv-bnav .nv').allInnerTexts()).map((s) => s.replace(/\d+/g, '').trim()).join() === 'Calls,Messages,Voicemail,Email');
  await page.waitForTimeout(1500);
  ok('the red count on the tab adds up every account\'s unread', (await page.locator('.gv-bnav [data-bdg="email"]').innerText()) === '4');
  await page.locator('.gv-bnav [data-nav="email"]').click();
  await page.waitForTimeout(500);
  ok('the search bar says Search in mail', (await page.locator('#mq').getAttribute('placeholder')) === 'Search in mail');
  ok('the button is a Compose pill', /Compose/.test(await page.locator('#fab').innerText()) && (await page.locator('#fab').getAttribute('aria-label')) === 'Compose');
  const chips = await page.locator('[data-acct]').allInnerTexts();
  ok('account chips: All inboxes, Work, Personal', chips.map((s) => s.replace(/\d+/g, '').trim()).join() === 'All inboxes,Work,Personal', chips);
  const list = await page.locator('#list').innerText();
  ok('All inboxes holds both accounts, newest first', list.indexOf('Kevin ceramic') < list.indexOf('Dinner Saturday') && list.indexOf('Dinner Saturday') < list.indexOf('Customer texts'), list);
  ok('each row in All inboxes says which account it is from', (await page.locator('[data-mt="a2:p1"] .gm-chip').innerText()) === 'Personal');
  ok('Promotions sits on top of Primary with the newest sender', /Promotions[\s\S]*Bricks & Minifigs · BAM December/.test(list));
  ok('an unread row is bold', await page.locator('[data-mt="a1:t1"]').evaluate((r) => r.classList.contains('unread')));
  ok('a starred row shows its star filled', await page.locator('[data-mt="a1:t2"] .st').evaluate((b) => b.classList.contains('on')));
  ok('a conversation shows its count', /Chase, me\s*2/.test(await page.locator('[data-mt="a1:t2"] .l1').innerText()));
  ok('the letter circle is the sender\'s first letter', (await page.locator('[data-mt="a1:t1"] .gm-av').innerText()) === 'M');

  await page.locator('[data-acct="a2"]').click();
  await page.waitForTimeout(400);
  const one = await page.locator('#list').innerText();
  ok('tapping Personal shows only that account', /Dinner Saturday/.test(one) && !/Kevin ceramic/.test(one));
  ok('and asks Gmail for that account only', mail.filter((b) => b.op === 'list').slice(-1)[0].acct === 'a2');
  await page.locator('[data-acct="all"]').click();
  await page.waitForTimeout(400);

  // Star from the list goes to Gmail.
  await page.locator('[data-mt="a1:t1"] [data-star]').click();
  await page.waitForTimeout(300);
  ok('the star goes to Gmail', mail.some((b) => b.op === 'act' && b.a === 'star' && b.ids[0] === 't1' && b.acct === 'a1'));

  // Open a thread.
  await page.locator('[data-mt="a1:t1"] .gm-m').click();
  await page.waitForTimeout(700);
  ok('opening asks for the thread and marks it read', mail.some((b) => b.op === 'thread' && b.id === 't1' && b.markRead === true));
  const box = await page.locator('#pane').boundingBox();
  ok('the email slides over the whole screen', box && box.x === 0 && box.width === 390, box);
  ok('Archive, Delete, Mark unread up top', (await page.locator('#pane [data-ta="archive"]').count()) === 1 && (await page.locator('#pane [data-ta="trash"]').count()) === 1 && (await page.locator('#pane [data-ta="unread"]').count()) === 1);
  ok('the subject is big at the top with an Inbox chip', /Kevin ceramic is not tomorrow/.test(await page.locator('.gm-subj').innerText()) && /Inbox/.test(await page.locator('.gm-subj').innerText()));
  ok('the older email is folded, the newest open', await page.locator('.gm-msg').nth(0).evaluate((m) => m.classList.contains('shut')) && !(await page.locator('.gm-msg').nth(1).evaluate((m) => m.classList.contains('shut'))));
  ok('his own email shows as "me"', /me/.test(await page.locator('.gm-msg').nth(0).locator('.r1 b').innerText()));
  const fr = page.frameLocator('.gm-msg >> nth=1 >> iframe.gm-body');
  ok('the email body is drawn', /No dry window/.test(await fr.locator('#hello').innerText()));
  await page.waitForTimeout(300);
  ok('no script in an email runs (sandbox)', (await page.title()) !== 'HACKED' && (await page.title()) !== 'HACKED2', await page.title());
  ok('the frame has no allow-scripts', !/allow-scripts/.test(await page.locator('iframe.gm-body').nth(1).getAttribute('sandbox')));
  ok('the frame grows to the email\'s height', (await page.locator('iframe.gm-body').nth(1).evaluate((f) => f.offsetHeight)) > 30);
  ok('the attachment is a link to the file', /\/api\/mail\/att\?acct=a1&msg=m1&i=0/.test(await page.locator('.gm-att').getAttribute('href')) && /forecast\.pdf/.test(await page.locator('.gm-att').innerText()));
  ok('Reply, Reply all (there is a Cc) and Forward pills', (await page.locator('.gm-acts .gm-pill').allInnerTexts()).map((s) => s.trim()).join() === 'Reply,Reply all,Forward');
  await page.locator('.gm-msg').nth(1).locator('.to').click();
  ok('"to me" opens the details', /Kevin <kevin@example.com>/.test(await page.locator('#gmDet1').innerText()));

  // Reply.
  await page.locator('.gm-acts [data-cmp="reply"]').click();
  await page.waitForTimeout(300);
  ok('a reply goes to the sender, shown not typed', /Muse <muse@example.com>/.test(await page.locator('#cmpToFixed').innerText()));
  ok('the subject is Re:', (await page.locator('#cmpSubj').inputValue()) === 'Re: Kevin ceramic');
  await page.locator('#cmpBody').fill('Thanks, I will tell Kevin.');
  await page.locator('#cmpSend').click();
  await page.waitForTimeout(500);
  const sent = mail.find((b) => b.op === 'send');
  ok('send answers that email in Gmail, from that account', sent && sent.mode === 'reply' && sent.msg === 'm1' && sent.acct === 'a1' && sent.body === 'Thanks, I will tell Kevin.', sent);
  ok('it says Sent', /Sent/.test(await page.locator('#snack').innerText()));

  // Archive from the thread: back to the list, row gone, Undo offered.
  await page.waitForTimeout(400);
  await page.locator('#pane [data-ta="archive"]').click();
  await page.waitForTimeout(500);
  ok('archive goes to Gmail', mail.some((b) => b.op === 'act' && b.a === 'archive' && b.ids[0] === 't1'));
  ok('the email closes and leaves the list', !(await page.evaluate(() => document.getElementById('gv').classList.contains('open'))) && (await page.locator('[data-mt="a1:t1"]').count()) === 0);
  ok('with Undo', /Archived/.test(await page.locator('#snack').innerText()) && /Undo/.test(await page.locator('#snack').innerText()));
  await page.locator('#snackAct').click();
  await page.waitForTimeout(400);
  ok('Undo moves it back to the inbox', mail.some((b) => b.op === 'act' && b.a === 'inbox' && b.ids[0] === 't1'));

  // Compose.
  await page.locator('#fab').click();
  await page.waitForTimeout(300);
  ok('compose has From with every account', (await page.locator('#cmpFrom option').allInnerTexts()).join() === 'mikeysdetailing4u@gmail.com,mikey.personal@gmail.com');
  await page.locator('#cmpTo').focus();
  await page.waitForTimeout(400);
  ok('To suggests people he has written to', /Peter Miller/.test(await page.locator('#cmpSugs').innerText()));
  await page.locator('[data-sug="peter@example.com"]').click();
  ok('tapping a suggestion fills it in', /peter@example\.com/.test(await page.locator('#cmpTo').inputValue()));
  await page.locator('#cmpFrom').selectOption('a2');
  await page.locator('#cmpSubj').fill('Hello');
  await page.locator('#cmpBody').fill('Hi Peter');
  await page.locator('#cmpSend').click();
  await page.waitForTimeout(500);
  const nw = mail.filter((b) => b.op === 'send').slice(-1)[0];
  ok('a new email goes from the account picked in From', nw.mode === 'new' && nw.acct === 'a2' && /peter@example\.com/.test(nw.to) && nw.subject === 'Hello', nw);

  // Search.
  await page.locator('#mq').fill('ceramic');
  await page.waitForTimeout(900);
  ok('search asks Gmail across all mail', mail.some((b) => b.op === 'list' && b.q === 'ceramic' && b.box === 'all'));
  ok('the list says what it searched', /Results for "ceramic"/.test(await page.locator('#list').innerText()));

  // Selecting.
  await page.locator('#mq').fill('');
  await page.waitForTimeout(900);
  await page.locator('[data-pick="a2:p1"]').click();
  ok('tapping the letter picks the row', /1 selected/.test(await page.locator('.gm-selbar').innerText()));
  await page.locator('[data-sela="trash"]').click();
  await page.waitForTimeout(400);
  ok('Delete on the picked rows goes to Gmail', mail.some((b) => b.op === 'act' && b.a === 'trash' && b.acct === 'a2' && b.ids[0] === 'p1'));

  // Back to texts.
  await page.locator('.gv-bnav [data-nav="messages"]').click();
  await page.waitForTimeout(300);
  ok('back on Messages, the search and button are Voice\'s again', (await page.locator('#mq').getAttribute('placeholder')) === 'Search Google Voice' && (await page.locator('#fab').getAttribute('aria-label')) === 'Send message');
  ok('no errors on the page', errs.length === 0, errs);
  await ctx.close();
}

section('No accounts yet: the setup steps');
{
  const { ctx, page, errs, setup } = await open({ width: 1280, height: 800 }, { accounts: [], path: '/voice?mail=1' });
  ok('?mail=1 opens the Email tab', await page.locator('.gv-rail [data-nav="email"]').evaluate((b) => b.classList.contains('on')));
  ok('the list offers to add a Gmail account', /Add a Gmail account/.test(await page.locator('#list').innerText()));
  await page.locator('#gmSetup').click();
  await page.waitForTimeout(300);
  const steps = await page.locator('#pane').innerText();
  ok('the steps say Execute as Me and Who has access Anyone', /Execute as: Me/.test(steps) && /Who has access: Anyone/.test(steps));
  await page.locator('#gmUrl').fill('https://script.google.com/macros/s/ABC/exec');
  await page.locator('#gmLabel').fill('School');
  await page.locator('#gmAdd').click();
  await page.waitForTimeout(500);
  ok('adding sends the link and the tab name', setup.some((b) => b.op === 'add' && b.url === 'https://script.google.com/macros/s/ABC/exec' && b.label === 'School'));
  ok('no errors on the page', errs.length === 0, errs);
  await ctx.close();
}

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
