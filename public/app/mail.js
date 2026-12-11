/* The Email tab on /voice (Mikey, 2026-12-10): "a Gmail copy that I can add
   what I need to and only need to have my dashboard open." His screenshots of
   the Gmail Android app (dark mode, 2026-12-10) are the look: card rows with a
   letter in a coloured circle, the sender, the time, subject and snippet, a
   star and a label chip; the Promotions row on top of Primary; a "Compose"
   pill; a thread with Archive, Delete and Mark unread up top and Reply and
   Forward pills under the last email; and compose with From, To, Subject.

   Same rule as the rest of /voice: the everyday Gmail things first, nothing
   extra until he names it. Every action goes to Gmail itself through that
   account's own script (see MAIL_SCRIPT in src/index.js), so his phone's Gmail
   app always agrees with this tab.

   voice.html owns the frame (rail, list column, pane, bottom tabs, search,
   snackbar); this file only draws into #list and #pane while the Email tab is
   on. It's handed voice.html's helpers as `x`. */
(function(){
"use strict";
window.GVMail = function(x){
var A = x.A, esc = x.esc, el = x.el, ic = x.ic;

// Icons voice.html doesn't have (Material, the set Gmail draws with).
var P = {
  mail:'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 14H4V8l8 5 8-5v10zm-8-7L4 6h16l-8 5z',
  trash:'M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1zM18 7H6v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7z',
  unread:'M22 8.98V18c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2h10.1c-.06.32-.1.66-.1 1 0 1.48.65 2.79 1.67 3.71L12 11 4 6v2l8 5 5.3-3.32c.54.2 1.1.32 1.7.32 1.13 0 2.16-.39 3-1.02zM16 5c0 1.66 1.34 3 3 3s3-1.34 3-3-1.34-3-3-3-3 1.34-3 3z',
  reply:'M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z',
  replyall:'M7 8V5l-7 7 7 7v-3l-4-4 4-4zm6 1V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z',
  fwd:'M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11z',
  star:'M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z',
  starf:'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  attach:'M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5a2.5 2.5 0 0 1 5 0v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5a2.5 2.5 0 0 0 5 0V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z',
  pencil:'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  tag:'M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM13 20.01L4 11V4h7v-.01l9 9-7 7.02zM6.5 5C5.67 5 5 5.67 5 6.5S5.67 8 6.5 8 8 7.33 8 6.5 7.33 5 6.5 5z',
  down:'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
  imp:'M2 18.5l5-6.5-5-6.5h11.5c.6 0 1.1.3 1.4.7L20 12l-5.1 5.8c-.3.4-.8.7-1.4.7H2z',
  file:'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z'
};
function mi(n){ return P[n] ? '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="'+P[n]+'"/></svg>' : ic(n); }

// The folders, in the order the Gmail app's drawer lists them.
var BOXES = [["primary","Primary"],["promotions","Promotions"],["social","Social"],["updates","Updates"],
  ["starred","Starred"],["important","Important"],["sent","Sent"],["all","All mail"],["spam","Spam"],["trash","Trash"]];
function boxName(b){ if (String(b).indexOf("label:") === 0) return b.slice(6); for (var i=0;i<BOXES.length;i++) if (BOXES[i][0] === b) return BOXES[i][1]; return "Inbox"; }

var LS = "gm-state";
var saved = (function(){ try { return JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch(e){ return {}; } })();
var M = {
  accounts: null,          // [{id,label,email}] once loaded
  acct: saved.acct || "all",  // "all" or an account id
  box: "primary", q: "",
  threads: [], promo: null, loading: false, more: {}, starts: {}, err: "",
  labels: {}, contacts: {}, unread: {},
  open: null,              // { acct, id, data }
  sel: {}, selOn: false, gen: 0
};
function persist(){ try { localStorage.setItem(LS, JSON.stringify({ acct: M.acct })); } catch(e){} }
function acctById(id){ var a = M.accounts || []; for (var i=0;i<a.length;i++) if (a[i].id === id) return a[i]; return null; }
function acctLabel(id){ var a = acctById(id); return a ? (a.label || a.email) : ""; }
function call(acct, op, body){ return A.post("/api/mail", Object.assign({ acct: acct, op: op }, body || {})); }
function showing(){ return x.S.view === "email"; }

// ---- dates and names, the Gmail way ----------------------------------------
function when(ts){
  var d = new Date(ts), n = new Date();
  if (d.toDateString() === n.toDateString()) return A.clock(ts);
  if (d.getFullYear() === n.getFullYear()) return d.toLocaleDateString([], { month:"short", day:"numeric" });
  return d.toLocaleDateString([], { month:"numeric", day:"numeric", year:"2-digit" });
}
function longWhen(ts){ var d = new Date(ts); return d.toLocaleDateString([], { weekday:"short", month:"short", day:"numeric", year:"numeric" }) + ", " + A.clock(ts); }
function addrOf(s){ var m = String(s||"").match(/<([^>]+)>/); return (m ? m[1] : String(s||"")).trim().toLowerCase(); }
function nameOf(s){ s = String(s||"").split(",")[0].trim(); var n = s.replace(/<[^>]*>/, "").replace(/"/g, "").trim(); return n || addrOf(s).split("@")[0]; }
function splitAddrs(s){ return String(s||"").split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(function(t){ return t.trim(); }).filter(Boolean); }
// Gmail's letter circles: one colour per sender, picked from the address.
var AVC = ["#f6bf26","#b39ddb","#4fc3f7","#81c784","#ff8a65","#f06292","#7986cb","#4db6ac","#e57373","#aed581"];
function avc(seed){ var h = 0, s = String(seed||""); for (var i=0;i<s.length;i++) h = (h*31 + s.charCodeAt(i)) >>> 0; return AVC[h % AVC.length]; }
function letter(name, seed){ var n = String(name||"?").replace(/^[^A-Za-z0-9]+/, ""); return '<span class="gm-av" style="background:'+avc(seed||name)+'">'+esc((n[0]||"?").toUpperCase())+'</span>'; }
function size(n){ return n > 1048576 ? (n/1048576).toFixed(1)+" MB" : Math.max(1, Math.round(n/1024))+" KB"; }

// ---- accounts ---------------------------------------------------------------
function loadAccounts(){
  return A.api("/api/mail/setup").then(function(d){
    if (!d || !d.ok) { M.accounts = M.accounts || []; M.script = ""; return; }
    M.accounts = d.accounts || []; M.script = d.script || "";
    if (M.acct !== "all" && !acctById(M.acct)) M.acct = "all";
    if (M.accounts.length === 1) M.acct = M.accounts[0].id;
  });
}
function ids(){ return M.acct === "all" ? (M.accounts || []).map(function(a){ return a.id; }) : [M.acct]; }

// ---- the list ---------------------------------------------------------------
function load(more){
  if (!M.accounts || !M.accounts.length) return Promise.resolve();
  var gen = more ? M.gen : ++M.gen;
  var box = M.q ? "all" : M.box;
  if (!more) { M.starts = {}; M.more = {}; M.loading = true; M.err = ""; if (showing()) renderList(); }
  var want = ids().filter(function(id){ return !more || M.more[id]; });
  return Promise.all(want.map(function(id){
    var start = M.starts[id] || 0;
    return call(id, "list", { box: box, q: M.q, start: start, max: 20 }).then(function(d){ return { id: id, d: d, start: start }; });
  })).then(function(rs){
    if (gen !== M.gen) return;   // he switched folder or account while this was on its way
    var got = more ? M.threads.slice() : [], promo = null, errs = [];
    rs.forEach(function(r){
      if (!r.d || !r.d.ok) { errs.push(acctLabel(r.id) + ": " + ((r.d && r.d.error) || "no answer")); return; }
      (r.d.threads || []).forEach(function(t){ t.acct = r.id; got.push(t); });
      M.starts[r.id] = r.start + (r.d.threads || []).length; M.more[r.id] = !!r.d.more;
      if (r.d.promo && (!promo || r.d.promo.unread > promo.unread)) promo = Object.assign({ acct: r.id }, r.d.promo);
    });
    got.sort(function(a,b){ return b.date - a.date; });
    M.threads = got; if (!more) M.promo = box === "primary" && !M.q ? promo : null;
    M.loading = false; M.err = errs.join(" · ");
    if (showing()) renderList();
  });
}
function moreLeft(){ for (var k in M.more) if (M.more[k]) return true; return false; }

function rowHtml(t){
  var key = t.acct + ":" + t.id, picked = !!M.sel[key];
  var who = (t.people && t.people.length ? t.people : ["(no sender)"]).join(", ");
  var chip = M.acct === "all" && (M.accounts||[]).length > 1 ? acctLabel(t.acct)
    : (M.box !== "primary" && M.box !== "promotions" && M.box !== "social" && M.box !== "updates" && t.inbox && !M.q ? "Inbox" : "");
  var open = M.open && M.open.acct === t.acct && M.open.id === t.id;
  return '<div class="gm-row'+(t.unread?' unread':'')+(picked?' picked':'')+(open?' sel':'')+'" role="button" tabindex="0" data-mt="'+esc(key)+'">'+
    '<button class="gm-pick" data-pick="'+esc(key)+'" aria-label="Select">'+(picked ? '<span class="gm-av ok">'+ic("check")+'</span>' : letter(t.people && t.people[0] === "me" && t.people[1] ? t.people[1] : who, t.email))+'</button>'+
    '<span class="gm-m">'+
      '<span class="l1">'+(t.important ? '<span class="imp">'+mi("imp")+'</span>' : '')+'<span class="who">'+esc(who)+'</span>'+(t.count > 1 ? '<span class="n">'+t.count+'</span>' : '')+'<span class="tm">'+esc(when(t.date))+'</span></span>'+
      '<span class="l2">'+esc(t.subject)+'</span>'+
      '<span class="l3"><span class="sn">'+esc(t.snippet)+'</span>'+(chip ? '<span class="gm-chip">'+esc(chip)+'</span>' : '')+
        '<button class="st'+(t.starred?' on':'')+'" data-star="'+esc(key)+'" aria-label="'+(t.starred?'Unstar':'Star')+'">'+mi(t.starred ? "starf" : "star")+'</button></span>'+
    '</span></div>';
}
function headHtml(){
  var acs = M.accounts || [];
  var h = '';
  if (acs.length > 1) h += '<div class="gm-accts" role="tablist">'+
    [["all","All inboxes"]].concat(acs.map(function(a){ return [a.id, a.label || a.email]; })).map(function(a){
      var n = a[0] === "all" ? acs.reduce(function(s, x){ return s + (M.unread[x.id] || 0); }, 0) : (M.unread[a[0]] || 0);
      return '<button role="tab" class="gm-acct'+(M.acct===a[0]?' on':'')+'" data-acct="'+esc(a[0])+'">'+esc(a[1])+(n ? ' <b>'+(n>99?"99+":n)+'</b>' : '')+'</button>';
    }).join('')+'</div>';
  h += '<div class="gm-lh"><button class="gm-box" id="gmBox">'+esc(M.q ? 'Results for "'+M.q+'"' : boxName(M.box))+(M.q ? '' : mi("down"))+'</button>'+
    (M.acct !== "all" && acs.length ? '<span class="gm-me">'+esc(acctById(M.acct) ? acctById(M.acct).email : "")+'</span>' : '')+'</div>';
  if (M.selOn) h = '<div class="gm-selbar"><button class="ib" data-sela="x" aria-label="Done selecting">'+ic("close")+'</button><b>'+Object.keys(M.sel).length+' selected</b><span class="sp"></span>'+
    '<button class="ib" data-sela="'+(M.box === "trash" ? "untrash" : M.box === "spam" ? "notspam" : "archive")+'" aria-label="'+(M.box === "trash" || M.box === "spam" ? "Move to inbox" : "Archive")+'">'+ic(M.box === "trash" || M.box === "spam" ? "unarch" : "archive")+'</button>'+
    '<button class="ib" data-sela="trash" aria-label="Delete">'+mi("trash")+'</button>'+
    '<button class="ib" data-sela="unread" aria-label="Mark as unread">'+mi("unread")+'</button>'+
    '<button class="ib" data-sela="read" aria-label="Mark as read">'+mi("mail")+'</button></div>' + h;
  return h;
}
function renderList(){
  var L = el("list");
  if (!M.accounts) { L.innerHTML = '<div class="gv-empty">Loading…</div>'; return; }
  if (!M.accounts.length) { L.innerHTML = setupHtml(); bindSetup(); return; }
  var h = headHtml();
  if (M.err) h += '<div class="gm-err">'+esc(M.err)+' <button data-retry="1">Try again</button></div>';
  if (M.promo && !M.selOn) h += '<button class="gm-promo" data-box="promotions">'+mi("tag")+'<span><b>Promotions'+(M.promo.unread ? ' <i>'+(M.promo.unread>99?"99+":M.promo.unread)+' new</i>' : '')+'</b>'+
    '<span>'+esc(M.promo.from)+' · '+esc(M.promo.subject)+'</span></span></button>';
  if (M.loading && !M.threads.length) h += '<div class="gv-empty">Loading…</div>';
  else if (!M.threads.length) h += '<div class="gv-empty">'+(M.q ? 'No results' : 'Nothing in '+esc(boxName(M.box)))+'</div>';
  else h += M.threads.map(rowHtml).join('') + (moreLeft() ? '<div class="gm-more" id="gmMore">Loading more…</div>' : '');
  L.innerHTML = h;
  L.classList.add("gm-on");
}

// One listener for everything in the list, added once.
function onListClick(e){
  if (!showing()) return;
  var t = e.target;
  var r = t.closest("[data-retry]"); if (r) return load();
  var a = t.closest("[data-acct]"); if (a) { M.acct = a.dataset.acct; persist(); selExit(true); M.threads = []; M.promo = null; load(); return; }
  if (t.closest("#gmBox")) return boxMenu(t.closest("#gmBox"));
  var b = t.closest("[data-box]"); if (b) { setBox(b.dataset.box); return; }
  var sa = t.closest("[data-sela]"); if (sa) return sa.dataset.sela === "x" ? selExit() : act(Object.keys(M.sel), sa.dataset.sela);
  var st = t.closest("[data-star]"); if (st) { e.stopPropagation(); var th = find(st.dataset.star); return act([st.dataset.star], th && th.starred ? "unstar" : "star"); }
  var pk = t.closest("[data-pick]"); if (pk) { e.stopPropagation(); return selToggle(pk.dataset.pick); }
  var row = t.closest("[data-mt]"); if (!row) return;
  if (M.selOn) return selToggle(row.dataset.mt);
  var k = row.dataset.mt.split(":"); openThread(k[0], k.slice(1).join(":"), true);
}
function onListScroll(){
  if (!showing() || M.loading || !moreLeft()) return;
  var L = el("list"); if (L.scrollTop + L.clientHeight < L.scrollHeight - 300) return;
  M.loading = true; load(true).then(function(){ M.loading = false; });
}
function find(key){ for (var i=0;i<M.threads.length;i++) if (M.threads[i].acct + ":" + M.threads[i].id === key) return M.threads[i]; return null; }
function setBox(b){ M.box = b; M.q = ""; ["q","mq"].forEach(function(id){ var i = el(id); if (i) i.value = ""; }); selExit(true); M.threads = []; M.promo = null; load(); }
function boxMenu(anchor){
  var items = BOXES.map(function(b){ return [(M.box === b[0] ? "✓ " : "") + b[1], function(){ setBox(b[0]); }]; });
  var labs = M.acct === "all" ? [] : (M.labels[M.acct] || []);
  labs.forEach(function(l){ items.push([(M.box === "label:"+l ? "✓ " : "") + l, function(){ setBox("label:" + l); }]); });
  items.push(["Add or remove accounts", setupPane]);
  x.menu(anchor, items);
  if (M.acct !== "all" && !M.labels[M.acct]) call(M.acct, "labels").then(function(d){ if (d && d.ok) M.labels[M.acct] = d.labels || []; });
}

// ---- selecting --------------------------------------------------------------
// Gmail's way: tap the letter to pick a row, then tap more rows.
function selToggle(key){
  if (M.sel[key]) delete M.sel[key]; else M.sel[key] = 1;
  M.selOn = Object.keys(M.sel).length > 0;
  renderList();
}
function selExit(quiet){ M.sel = {}; M.selOn = false; if (!quiet && showing()) renderList(); }

// ---- actions, on Gmail itself ------------------------------------------------
// Done on the list at once and undone if Gmail says no, so a tap never waits on
// the script's second or two.
var GONE = { archive: 1, trash: 1, spam: 1, untrash: 1, notspam: 1, inbox: 1 };
var SAID = { archive:"Archived", trash:"Moved to Trash", spam:"Reported as spam", untrash:"Moved to Inbox", notspam:"Moved to Inbox", inbox:"Moved to Inbox",
  read:"Marked as read", unread:"Marked as unread", star:"", unstar:"", important:"Marked important", unimportant:"Marked not important" };
var UNDO = { archive:"inbox", trash:"untrash", spam:"notspam", untrash:"trash", notspam:"spam", inbox:"archive", read:"unread", unread:"read" };
function act(keys, a, quiet){
  if (!keys.length) return Promise.resolve();
  var by = {}; keys.forEach(function(k){ var p = k.split(":"); (by[p[0]] = by[p[0]] || []).push(p.slice(1).join(":")); });
  var before = M.threads.slice();
  keys.forEach(function(k){
    var t = find(k); if (!t) return;
    if (a === "read") t.unread = false; else if (a === "unread") t.unread = true;
    else if (a === "star") t.starred = true; else if (a === "unstar") t.starred = false;
  });
  if (GONE[a]) M.threads = M.threads.filter(function(t){ return keys.indexOf(t.acct + ":" + t.id) < 0; });
  selExit(true);
  if (showing()) renderList();
  return Promise.all(Object.keys(by).map(function(acct){ return call(acct, "act", { a: a, ids: by[acct] }); })).then(function(rs){
    var bad = rs.filter(function(d){ return !d || !d.ok; });
    if (bad.length) { M.threads = before; if (showing()) renderList(); x.snack((bad[0] && bad[0].error) || "Gmail didn't take that. Try again."); return; }
    if (!quiet && SAID[a]) x.snack(keys.length > 1 ? keys.length + " conversations: " + SAID[a].toLowerCase() : SAID[a],
      UNDO[a] ? "Undo" : "", function(){ act(keys, UNDO[a], true).then(function(){ load(); }); });
    counts();
  });
}

// ---- unread counts (the red number on the Email tab) -------------------------
function counts(){
  if (!M.accounts || !M.accounts.length) return Promise.resolve();
  return Promise.all(M.accounts.map(function(a){
    return call(a.id, "count").then(function(d){ if (d && d.ok) M.unread[a.id] = d.unread || 0; });
  })).then(function(){
    var n = 0; for (var k in M.unread) n += M.unread[k];
    x.setBadge("email", n);
    if (showing() && (M.accounts || []).length > 1 && !M.open) {
      // Only the chips change: redrawing the whole list would jump his scroll.
      document.querySelectorAll("[data-acct]").forEach(function(b){
        var id = b.dataset.acct, c = id === "all" ? n : (M.unread[id] || 0);
        var bb = b.querySelector("b"); if (c && !bb) { bb = document.createElement("b"); b.appendChild(document.createTextNode(" ")); b.appendChild(bb); }
        if (bb) { if (c) bb.textContent = c > 99 ? "99+" : c; else bb.remove(); }
      });
    }
  });
}

// ---- one conversation ---------------------------------------------------------
function openThread(acct, id, doPush){
  M.open = { acct: acct, id: id, data: null };
  if (doPush) x.push({ gv:1, mt:1 }, "?mail=1&mt=" + encodeURIComponent(acct + ":" + id));
  var t = find(acct + ":" + id);
  if (t && t.unread) { t.unread = false; M.unread[acct] = Math.max(0, (M.unread[acct] || 1) - 1); }
  el("pane").innerHTML = '<div class="gv-ph gm-ph"><button class="ib back" id="paneBack" aria-label="Back">'+ic("back")+'</button><span class="sp"></span></div>'+
    '<div class="gm-tl" id="gmTl"><div class="gm-subj">'+esc(t ? t.subject : "")+'</div><div class="gv-empty">Loading…</div></div>';
  bindBack();
  x.showPane(); if (showing()) renderList();
  return call(acct, "thread", { id: id, markRead: true }).then(function(d){
    if (!M.open || M.open.id !== id) return;
    if (!d || !d.ok) { el("gmTl").innerHTML = '<div class="gv-empty">'+esc((d && d.error) || "Couldn't open this email.")+'</div>'; return; }
    M.open.data = d;
    drawThread();
    counts();
  });
}
function bindBack(){ el("paneBack").onclick = function(){ if (history.state && history.state.gv) history.back(); else { blank(); renderList(); } }; }
function drawThread(){
  var o = M.open, d = o.data, msgs = d.messages || [];
  var starred = msgs.some(function(m){ return m.starred; });
  var inTrash = d.trash, inSpam = d.spam;
  el("pane").innerHTML = '<div class="gv-ph gm-ph"><button class="ib back" id="paneBack" aria-label="Back">'+ic("back")+'</button><span class="sp"></span>'+
    (inTrash || inSpam || !d.inbox
      ? '<button class="ib" data-ta="'+(inTrash ? "untrash" : inSpam ? "notspam" : "inbox")+'" aria-label="Move to Inbox" title="Move to Inbox">'+ic("unarch")+'</button>'
      : '<button class="ib" data-ta="archive" aria-label="Archive" title="Archive">'+ic("archive")+'</button>')+
    (inTrash ? '' : '<button class="ib" data-ta="trash" aria-label="Delete" title="Delete">'+mi("trash")+'</button>')+
    '<button class="ib" data-ta="unread" aria-label="Mark as unread" title="Mark as unread">'+mi("unread")+'</button>'+
    '<button class="ib" id="gmMore" aria-label="More options">'+ic("more")+'</button></div>'+
    '<div class="gm-tl" id="gmTl">'+
      '<div class="gm-subj"><span>'+esc(d.subject)+((d.labels||[]).length || d.inbox ? ' ' : '')+(d.important ? '<span class="imp">'+mi("imp")+'</span>' : '')+
        (d.inbox ? '<span class="gm-chip">Inbox</span>' : '')+(d.labels||[]).map(function(l){ return '<span class="gm-chip">'+esc(l)+'</span>'; }).join('')+'</span>'+
        '<button class="ib st'+(starred?' on':'')+'" data-ta="'+(starred ? "unstar" : "star")+'" aria-label="'+(starred ? "Unstar" : "Star")+'">'+mi(starred ? "starf" : "star")+'</button></div>'+
      msgs.map(function(m, i){ return msgHtml(m, i, i === msgs.length - 1 || m.unread); }).join('')+
      '<div class="gm-acts">'+
        '<button class="gm-pill" data-cmp="reply">'+mi("reply")+'Reply</button>'+
        (replyAllWanted() ? '<button class="gm-pill" data-cmp="replyAll">'+mi("replyall")+'Reply all</button>' : '')+
        '<button class="gm-pill" data-cmp="forward">'+mi("fwd")+'Forward</button></div>'+
    '</div>';
  bindBack();
  var P = el("pane");
  P.querySelectorAll("iframe.gm-body").forEach(fitFrame);
  P.onclick = function(e){
    var t = e.target;
    var ta = t.closest("[data-ta]"); if (ta) return threadAct(ta.dataset.ta);
    var c = t.closest("[data-cmp]"); if (c) return compose({ mode: c.dataset.cmp, msg: c.dataset.msg });
    var mm = t.closest("[data-mm]"); if (mm) return msgMenu(mm, +mm.dataset.mm);
    var dt = t.closest("[data-det]"); if (dt) { var dd = el("gmDet" + dt.dataset.det); if (dd) dd.hidden = !dd.hidden; return; }
    var hd = t.closest("[data-exp]"); if (hd) { var w = hd.closest(".gm-msg"); w.classList.toggle("shut"); var f = w.querySelector("iframe.gm-body"); if (f && !f.dataset.fit) fitFrame(f); return; }
    if (t.closest("#gmMore")) return threadMenu(el("gmMore"));
  };
}
// Reply all is only offered when there's someone besides the sender to reply to.
function replyAllWanted(){
  var msgs = M.open.data.messages || [], m = lastFromOther(msgs);
  return splitAddrs(m.to).length + splitAddrs(m.cc).length > 1;
}
function lastFromOther(msgs){ for (var i=msgs.length-1;i>=0;i--) if (!msgs[i].mine) return msgs[i]; return msgs[msgs.length-1]; }
function msgHtml(m, i, openIt){
  var toNames = splitAddrs(m.to).map(function(t){ var a = addrOf(t); var mine = acctById(M.open.acct); return mine && a === mine.email ? "me" : nameOf(t); });
  return '<div class="gm-msg'+(openIt ? '' : ' shut')+'">'+
    '<div class="gm-mh">'+letter(nameOf(m.from), addrOf(m.from))+
      '<div class="gm-mw" data-exp="1"><div class="r1"><b>'+esc(m.mine ? "me" : nameOf(m.from))+'</b><span class="tm">'+esc(when(m.date))+'</span></div>'+
        '<div class="r2 full"><button class="to" data-det="'+i+'">to '+esc(toNames.join(", ") || "(no one)")+mi("down")+'</button></div>'+
        '<div class="r2 peek">'+esc(peek(m.html))+'</div></div>'+
      '<button class="ib" data-cmp="reply" data-msg="'+esc(m.id)+'" aria-label="Reply">'+mi("reply")+'</button>'+
      '<button class="ib" data-mm="'+i+'" aria-label="More options">'+ic("more")+'</button></div>'+
    '<div class="gm-det" id="gmDet'+i+'" hidden>'+
      '<div><span>From</span>'+esc(m.from)+'</div><div><span>To</span>'+esc(m.to)+'</div>'+(m.cc ? '<div><span>Cc</span>'+esc(m.cc)+'</div>' : '')+
      '<div><span>Date</span>'+esc(longWhen(m.date))+'</div></div>'+
    '<iframe class="gm-body" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer" title="Email from '+esc(nameOf(m.from))+'" srcdoc="'+esc(frameDoc(m.html))+'"></iframe>'+
    (m.atts && m.atts.length ? '<div class="gm-atts">'+m.atts.map(function(a){
      return '<a class="gm-att" target="_blank" rel="noopener" href="/api/mail/att?acct='+encodeURIComponent(M.open.acct)+'&msg='+encodeURIComponent(m.id)+'&i='+a.i+'">'+mi("file")+'<span><b>'+esc(a.name)+'</b><i>'+esc(size(a.size))+'</i></span></a>';
    }).join('')+'</div>' : '')+
  '</div>';
}
// The one-line preview of a folded email. DOMParser's document is inert: it
// loads no images and runs no handlers. (A detached <div> does load images, so
// an <img onerror> in an email would run here, on the dashboard. The test
// holds this.)
function peek(html){
  var d = new DOMParser().parseFromString(String(html||""), "text/html");
  d.querySelectorAll("style,script,head,title").forEach(function(n){ n.remove(); });
  return ((d.body && d.body.textContent) || "").replace(/\s+/g, " ").trim().slice(0, 120);
}
// An email is somebody else's web page, so it gets a sandbox: no scripts run
// (the sandbox has no allow-scripts and the page's own rules forbid them
// twice over), links open in a new tab, and it can't touch the dashboard.
// A styled email (a store's, a newsletter) sits on white like it was designed
// for; a plain one from a person follows dark mode, the way the Gmail app does.
function frameDoc(html){
  html = String(html || "");
  var styled = /bgcolor|background(-color)?\s*:|<table/i.test(html);
  var dark = matchMedia && matchMedia("(prefers-color-scheme: dark)").matches && !styled;
  // The frame paints its own page, so a plain email in dark mode has to be
  // given the card's colour itself, or the browser fills it in white.
  var card = dark ? (getComputedStyle(el("gv")).getPropertyValue("--gv-soft").trim() || "#2a2b30") : "#fff";
  return '<!doctype html><html><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https: http: data:; style-src \'unsafe-inline\' https:; font-src https: data:">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="'+(dark ? 'dark' : 'light')+'"><base target="_blank">'+
    '<style>html,body{margin:0;padding:0}body{font:15px/1.45 Roboto,Arial,sans-serif;word-wrap:break-word;overflow-wrap:anywhere;'+
      (dark ? 'color:#e3e3e8;background:'+card+'}html{background:'+card+'}a{color:#a8c7fa}' : 'color:#202124;background:#fff}a{color:#0b57d0}')+
      'img{max-width:100%;height:auto}table{max-width:100%!important}pre{white-space:pre-wrap}blockquote{margin:0 0 0 8px;padding-left:8px;border-left:2px solid #999}'+
      '.gmail_quote{display:none}</style></head><body>'+html+'</body></html>';
}
function fitFrame(f){
  function fit(){
    try { var d = f.contentDocument; if (!d || !d.body) return; f.style.height = Math.min(20000, d.documentElement.scrollHeight) + "px"; f.dataset.fit = 1; } catch(e){}
  }
  f.addEventListener("load", function(){
    fit();
    try {
      var d = f.contentDocument;
      if (window.ResizeObserver) new ResizeObserver(fit).observe(d.body);
      d.querySelectorAll("img").forEach(function(im){ im.addEventListener("load", fit); });
    } catch(e){}
  });
  fit();
}
function threadAct(a){
  var o = M.open; if (!o) return;
  var key = o.acct + ":" + o.id;
  var t = find(key);
  if (!t) M.threads.unshift(t = { acct: o.acct, id: o.id, subject: o.data.subject, people: [], date: Date.now() });
  if (GONE[a] || a === "unread") { close(); }
  act([key], a).then(function(){
    if (a === "star" || a === "unstar") { (o.data.messages || []).forEach(function(m, i, all){ if (a === "unstar") m.starred = false; else if (i === all.length - 1) m.starred = true; }); if (M.open === o) drawThread(); }
  });
}
function threadMenu(anchor){
  var o = M.open, d = o.data;
  var items = [];
  if (!d.spam) items.push(["Report spam", function(){ threadAct("spam"); }]);
  if (d.important) items.push(["Mark not important", function(){ threadAct("unimportant"); }]);
  else items.push(["Mark important", function(){ threadAct("important"); }]);
  var labs = M.labels[o.acct];
  items.push(["Label…", function(){ labelPick(o); }]);
  items.push(["Open in Gmail", function(){ window.open("https://mail.google.com/mail/u/?authuser=" + encodeURIComponent((acctById(o.acct) || {}).email || "") + "#all/" + o.id, "_blank"); }]);
  x.menu(anchor, items);
  if (!labs) call(o.acct, "labels").then(function(r){ if (r && r.ok) M.labels[o.acct] = r.labels || []; });
}
function labelPick(o){
  var have = o.data.labels || [];
  var go = function(labs){
    if (!labs.length) return x.snack("No labels in this account yet. Make them in Gmail.");
    x.menu(el("gmMore"), labs.map(function(l){
      var on = have.indexOf(l) >= 0;
      return [(on ? "✓ " : "") + l, function(){
        call(o.acct, "act", { a: on ? "unlabel" : "label", label: l, ids: [o.id] }).then(function(r){
          if (!r || !r.ok) return x.snack((r && r.error) || "Couldn't change the label");
          if (on) o.data.labels = have.filter(function(z){ return z !== l; }); else o.data.labels = have.concat([l]);
          if (M.open === o) drawThread();
          x.snack(on ? 'Removed "'+l+'"' : 'Labeled "'+l+'"');
        });
      }];
    }));
  };
  if (M.labels[o.acct]) go(M.labels[o.acct]);
  else call(o.acct, "labels").then(function(r){ M.labels[o.acct] = (r && r.labels) || []; go(M.labels[o.acct]); });
}
function msgMenu(anchor, i){
  var m = M.open.data.messages[i];
  x.menu(anchor, [
    ["Reply", function(){ compose({ mode:"reply", msg:m.id }); }],
    ["Reply all", function(){ compose({ mode:"replyAll", msg:m.id }); }],
    ["Forward", function(){ compose({ mode:"forward", msg:m.id }); }]
  ]);
}
function close(){ if (history.state && history.state.gv) history.back(); else { blank(); renderList(); } }

// ---- writing: new email, reply, reply all, forward ---------------------------------
var DRAFT = "gm-draft";
function compose(o){
  o = o || {};
  var acs = M.accounts || []; if (!acs.length) return setupPane();
  var acct = M.open && o.mode ? M.open.acct : (M.acct !== "all" ? M.acct : acs[0].id);
  var to = "", cc = "", subject = "", src = null, saved = null;
  if (o.mode) {
    var msgs = M.open.data.messages || [];
    src = o.msg ? msgs.filter(function(m){ return m.id === o.msg; })[0] : (o.mode === "forward" ? msgs[msgs.length-1] : lastFromOther(msgs));
    src = src || msgs[msgs.length-1];
    var s = src.subject || M.open.data.subject || "";
    if (o.mode === "forward") subject = /^fwd?:/i.test(s) ? s : "Fwd: " + s;
    else {
      subject = /^re:/i.test(s) ? s : "Re: " + s;
      // Who it goes to is Gmail's choice (the script answers the email itself),
      // so it's shown, not typed. His own email answers whoever he wrote to.
      var me = (acctById(acct) || {}).email;
      to = src.mine ? src.to : (src.replyTo || src.from);
      if (o.mode === "replyAll") {
        var rest = splitAddrs(src.to).concat(splitAddrs(src.cc)).filter(function(a){ return addrOf(a) !== me && addrOf(a) !== addrOf(to); });
        if (rest.length) cc = rest.join(", ");
      }
    }
  } else {
    try { saved = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch(e){ saved = null; }
    if (saved) { acct = acctById(saved.acct) ? saved.acct : acct; to = saved.to || ""; cc = saved.cc || ""; subject = saved.subject || ""; }
  }
  var fixedTo = o.mode === "reply" || o.mode === "replyAll";
  var C = { mode: o.mode || "", msg: src && src.id, acct: acct, files: [], sending: false };
  if (!M.open || !o.mode) x.push({ gv:1, mc:1 }, "?mail=1&compose=1");
  el("pane").innerHTML = '<div class="gv-ph gm-ph"><button class="ib back" id="cmpBack" aria-label="Back">'+ic("back")+'</button><span class="sp"></span>'+
      '<label class="ib" aria-label="Attach file" title="Attach file">'+mi("attach")+'<input type="file" id="cmpFile" multiple hidden></label>'+
      '<button class="ib" id="cmpSend" aria-label="Send" title="Send">'+ic("sendo")+'</button></div>'+
    '<div class="gm-cmp">'+
      '<label class="f"><span>From</span><select id="cmpFrom"'+(o.mode ? ' disabled' : '')+'>'+acs.map(function(a){ return '<option value="'+esc(a.id)+'"'+(a.id===acct?' selected':'')+'>'+esc(a.email || a.label)+'</option>'; }).join('')+'</select></label>'+
      '<label class="f"><span>To</span>'+(fixedTo ? '<span class="fixed" id="cmpToFixed">'+esc(to)+'</span>' : '<input id="cmpTo" type="email" multiple autocomplete="off" value="'+esc(to)+'">')+
        '<button class="ib sm" id="cmpCcBtn" type="button" aria-label="Show Cc and Bcc">'+mi("down")+'</button></label>'+
      '<div class="gm-sugs" id="cmpSugs" hidden></div>'+
      '<div id="cmpCcRow"'+(cc ? '' : ' hidden')+'><label class="f"><span>Cc</span><input id="cmpCc" autocomplete="off" value="'+esc(cc)+'"></label>'+
        '<label class="f"><span>Bcc</span><input id="cmpBcc" autocomplete="off"></label></div>'+
      '<label class="f"><input id="cmpSubj" placeholder="Subject" value="'+esc(subject)+'"'+(fixedTo ? ' readonly' : '')+'></label>'+
      '<textarea id="cmpBody" placeholder="Compose email">'+esc(saved ? saved.body || "" : "")+'</textarea>'+
      '<div class="gm-files" id="cmpFiles"></div>'+
      (src ? '<div class="gm-quote">'+(o.mode === "forward" ? 'The email is forwarded below what you write.' : 'On '+esc(longWhen(src.date))+', '+esc(nameOf(src.from))+' wrote: '+esc(peek(src.html)))+'</div>' : '')+
    '</div>';
  x.showPane();
  var body = el("cmpBody");
  setTimeout(function(){ (fixedTo || to ? body : el("cmpTo")).focus(); }, 50);
  function keep(){
    if (C.mode) return;
    var d = { acct: el("cmpFrom").value, to: el("cmpTo").value, cc: (el("cmpCc")||{}).value || "", subject: el("cmpSubj").value, body: body.value };
    try { if (d.to || d.subject || d.body) localStorage.setItem(DRAFT, JSON.stringify(d)); else localStorage.removeItem(DRAFT); } catch(e){}
  }
  ["cmpTo","cmpCc","cmpSubj","cmpBody"].forEach(function(id){ var i = el(id); if (i) i.addEventListener("input", keep); });
  el("cmpFrom").onchange = function(){ C.acct = this.value; keep(); };
  el("cmpCcBtn").onclick = function(){ var r = el("cmpCcRow"); r.hidden = !r.hidden; if (!r.hidden) el("cmpCc").focus(); };
  el("cmpBack").onclick = function(){
    keep();
    if (!C.mode && (el("cmpTo").value || body.value)) x.snack("Saved as a draft on this phone");
    if (history.state && history.state.mc) history.back();
    else if (M.open && M.open.data) drawThread(); else { blank(); renderList(); }
  };
  if (el("cmpTo")) suggest(el("cmpTo"), function(){ return C.acct; });
  el("cmpFile").onchange = function(){
    Array.prototype.forEach.call(this.files, function(f){ C.files.push(f); });
    this.value = ""; drawFiles();
  };
  function drawFiles(){
    el("cmpFiles").innerHTML = C.files.map(function(f, i){ return '<span class="gm-file">'+mi("file")+'<span>'+esc(f.name)+' <i>'+size(f.size)+'</i></span><button class="ib sm" data-rm="'+i+'" aria-label="Remove">'+ic("close")+'</button></span>'; }).join('');
    el("cmpFiles").onclick = function(e){ var r = e.target.closest("[data-rm]"); if (r) { C.files.splice(+r.dataset.rm, 1); drawFiles(); } };
  }
  el("cmpSend").onclick = function(){
    if (C.sending) return;
    var toV = fixedTo ? to : el("cmpTo").value.trim();
    if (!toV) return x.snack("Add at least one recipient");
    if (!fixedTo && !/@/.test(toV)) return x.snack("That doesn't look like an email address");
    var total = C.files.reduce(function(s, f){ return s + f.size; }, 0);
    if (total > 20 * 1048576) return x.snack("Attachments can be 20 MB at most");
    C.sending = true; el("cmpSend").disabled = true; x.snack("Sending…");
    Promise.all(C.files.map(read64)).then(function(files){
      return call(C.acct, "send", { mode: C.mode || "new", msg: C.msg, to: toV, cc: (el("cmpCc")||{}).value || "", bcc: (el("cmpBcc")||{}).value || "",
        subject: el("cmpSubj").value, body: body.value, files: files });
    }).then(function(d){
      C.sending = false; el("cmpSend").disabled = false;
      if (!d || !d.ok) return x.snack((d && d.error) || "Didn't send. Check your connection and try again.");
      if (!C.mode) try { localStorage.removeItem(DRAFT); } catch(e){}
      x.snack("Sent");
      if (C.mode && M.open) { openThread(M.open.acct, M.open.id, false); }
      else if (history.state && history.state.mc) history.back(); else { blank(); renderList(); }
    });
  };
}
function read64(f){
  return new Promise(function(res, rej){
    var r = new FileReader();
    r.onload = function(){ res({ name: f.name, type: f.type || "application/octet-stream", data: String(r.result).split(",")[1] || "" }); };
    r.onerror = rej; r.readAsDataURL(f);
  });
}
// The To box suggests who he's written to from that account, like Gmail's Suggestions.
function suggest(input, acctFn){
  var box = el("cmpSugs");
  function list(){
    var acct = acctFn(), all = M.contacts[acct];
    if (!all) { M.contacts[acct] = []; call(acct, "contacts").then(function(d){ M.contacts[acct] = (d && d.contacts) || []; if (document.activeElement === input) list(); }); return; }
    var parts = input.value.split(","), cur = parts[parts.length-1].trim().toLowerCase();
    var got = all.filter(function(c){ return !cur || c.email.indexOf(cur) >= 0 || c.name.toLowerCase().indexOf(cur) >= 0; }).slice(0, cur ? 6 : 8);
    box.hidden = !got.length;
    box.innerHTML = got.map(function(c){ return '<button type="button" data-sug="'+esc(c.email)+'">'+letter(c.name, c.email)+'<span><b>'+esc(c.name)+'</b><i>'+esc(c.email)+'</i></span></button>'; }).join('');
  }
  input.addEventListener("focus", list); input.addEventListener("input", list);
  input.addEventListener("blur", function(){ setTimeout(function(){ box.hidden = true; }, 200); });
  box.onclick = function(e){
    var b = e.target.closest("[data-sug]"); if (!b) return;
    var parts = input.value.split(","); parts[parts.length-1] = " " + b.dataset.sug;
    input.value = parts.join(",").replace(/^\s+/, "") + ", ";
    input.dispatchEvent(new Event("input")); input.focus();
  };
}

// ---- adding an account ----------------------------------------------------------
// The same steps as the calendar script, written for his phone: copy, paste,
// deploy, paste the link back.
function setupHtml(){
  return '<div class="gm-setup"><div class="gv-blank" style="padding:24px 8px">'+mi("mail")+'</div>'+
    '<h3>Put your Gmail here</h3><p>Each Gmail account gets its own small script that runs inside that account. Add as many accounts as you want; you switch between them at the top.</p>'+
    '<button class="gm-pill on" id="gmSetup">Add a Gmail account</button></div>';
}
function bindSetup(){ var b = el("gmSetup"); if (b) b.onclick = setupPane; }
function setupPane(){
  M.open = null;
  var acs = M.accounts || [];
  el("pane").innerHTML = '<div class="gv-ph gm-ph"><button class="ib back" id="paneBack" aria-label="Back">'+ic("back")+'</button><div class="who"><b>Email accounts</b></div></div>'+
    '<div class="gm-tl gm-steps">'+
      (acs.length ? '<div class="gv-card">'+acs.map(function(a){
        return '<div class="gm-acrow">'+letter(a.label || a.email, a.email)+'<span><b>'+esc(a.label || a.email)+'</b><i>'+esc(a.email)+'</i></span>'+
          '<button class="gm-pill sm" data-ren="'+esc(a.id)+'">Rename</button><button class="gm-pill sm" data-del="'+esc(a.id)+'">Remove</button></div>';
      }).join('')+'</div>' : '')+
      '<div class="gv-card"><h3>Add a Gmail account</h3><ol>'+
        '<li>On a computer is easiest. Sign in to the Gmail account you want to add, then open <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a> (that link starts a new project).</li>'+
        '<li><button class="gm-pill sm" id="gmCopy">Copy the script</button> Delete everything in the editor and paste it in. Click the save icon.</li>'+
        '<li>Click <b>Deploy</b> → <b>New deployment</b>. Click the gear next to "Select type" and pick <b>Web app</b>. Set <b>Execute as: Me</b> and <b>Who has access: Anyone</b>. Click <b>Deploy</b>.</li>'+
        '<li>Google asks for permission: <b>Authorize access</b>, pick the account, then <b>Advanced</b> → <b>Go to … (unsafe)</b> → <b>Allow</b>. It says "unsafe" because it\'s your own script and Google hasn\'t reviewed it; nobody else can run it.</li>'+
        '<li>Copy the <b>Web app URL</b> it shows (it ends in /exec) and paste it here:</li></ol>'+
        '<input class="gm-in" id="gmUrl" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off">'+
        '<input class="gm-in" id="gmLabel" placeholder="Name for the tab (like Work)" maxlength="30" autocomplete="off">'+
        '<button class="gm-pill on" id="gmAdd">Add account</button><div class="gm-msg2" id="gmMsg"></div>'+
        '<p class="gm-note">Every account needs its own copy of the script: copy it again here for the next one, because each copy has its own key. Gmail lets a script send to about 100 people a day.</p></div>'+
    '</div>';
  x.showPane();
  bindBack();
  el("gmCopy").onclick = function(){
    var done = function(){ x.snack("Script copied. Paste it into the editor."); };
    if (navigator.clipboard && M.script) navigator.clipboard.writeText(M.script).then(done, function(){ prompt("Copy this script:", M.script); });
    else prompt("Copy this script:", M.script);
  };
  el("gmAdd").onclick = function(){
    var b = this; b.disabled = true; el("gmMsg").textContent = "Checking with Google…";
    A.post("/api/mail/setup", { op:"add", url: el("gmUrl").value.trim(), label: el("gmLabel").value.trim() }).then(function(d){
      b.disabled = false;
      if (!d || !d.ok) { el("gmMsg").textContent = (d && d.error) || "That didn't work. Check the link and try again."; return; }
      M.accounts = d.accounts || []; M.acct = d.account.id; persist();
      x.snack("Added " + d.account.email);
      loadAccounts().then(function(){ blank(); M.threads = []; load(); counts(); });
    });
  };
  el("pane").onclick = function(e){
    var r = e.target.closest("[data-ren]"), dl = e.target.closest("[data-del]");
    if (r) { var a = acctById(r.dataset.ren); var n = prompt("Name for this account's tab:", a.label || a.email); if (n == null) return;
      A.post("/api/mail/setup", { op:"rename", id:a.id, label:n }).then(function(d){ if (d && d.ok) { M.accounts = d.accounts; setupPane(); renderList(); } }); }
    if (dl) { var b = acctById(dl.dataset.del);
      if (!confirm("Take " + b.email + " out of the dashboard? Nothing in Gmail changes. To cut it off completely, also delete the script in that account.")) return;
      A.post("/api/mail/setup", { op:"remove", id:b.id }).then(function(d){ if (d && d.ok) { M.accounts = d.accounts; delete M.unread[b.id]; if (M.acct === b.id) M.acct = "all"; persist(); setupPane(); M.threads = []; load(); counts(); } }); }
  };
}

function blank(){
  M.open = null;
  el("gv").classList.remove("open");
  el("pane").innerHTML = '<div class="gv-blank"><div>'+mi("mail")+'No conversation selected</div></div>';
  el("pane").onclick = null;
}

// ---- what voice.html calls ------------------------------------------------------
var first = null;
el("list").addEventListener("click", onListClick);
el("list").addEventListener("scroll", onListScroll, { passive: true });
// Hold a row to pick it, the same as the Gmail app and the Messages tab.
(function(){
  var t = 0, sx = 0, sy = 0, held = false;
  el("list").addEventListener("pointerdown", function(e){
    held = false; if (!showing() || e.button !== 0) return;
    var r = e.target.closest("[data-mt]"); if (!r || e.target.closest("[data-star],[data-pick]")) return;
    sx = e.clientX; sy = e.clientY;
    t = setTimeout(function(){ t = 0; held = true; selToggle(r.dataset.mt); }, 500);
  });
  el("list").addEventListener("pointermove", function(e){ if (t && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) { clearTimeout(t); t = 0; } });
  ["pointerup","pointercancel"].forEach(function(k){ el("list").addEventListener(k, function(){ clearTimeout(t); t = 0; }); });
  el("list").addEventListener("click", function(e){ if (held) { held = false; e.stopImmediatePropagation(); } }, true);
  el("list").addEventListener("contextmenu", function(e){ var r = showing() && e.target.closest("[data-mt]"); if (!r) return; e.preventDefault(); if (!held) selToggle(r.dataset.mt); held = false; });
})();
var sT = 0;
var api = {
  show: function(){
    if (!first) first = loadAccounts().then(function(){ return Promise.all([load(), counts()]); });
    else if (Date.now() - (api.lastLoad || 0) > 60000) load();
    api.lastLoad = Date.now();
    renderList();
    return first;
  },
  hide: function(){ el("list").classList.remove("gm-on"); selExit(true); },
  renderList: renderList,
  blank: blank,
  compose: function(){ compose({}); },
  search: function(q){
    clearTimeout(sT);
    sT = setTimeout(function(){ M.q = q.trim(); selExit(true); M.threads = []; load(); }, 600);
  },
  route: function(q){
    var m = q.match(/[?&]mt=([^&#]+)/);
    var go = function(){ if (m) { var k = decodeURIComponent(m[1]).split(":"); openThread(k[0], k.slice(1).join(":"), false); } else if (/[?&]compose=1/.test(q)) compose({}); else { blank(); renderList(); } };
    return (first || api.show()).then(go);
  },
  // The red number on the tab, kept fresh even while he's on Messages.
  counts: function(){ if (!M.accounts) return loadAccounts().then(counts); return counts(); },
  refresh: function(){ if (!M.open && !M.selOn && !M.q) load(); },
  state: M
};
return api;
};
})();
