// The studio: the reel on top, playing; a tray of ways to wash it underneath. It's
// already a finished video when this opens. Everything here is for changing his mind.
import { h, icon, btn, iconBtn, sheet, toast, tape, buzz, keyboard } from './ui.js';
import { getJob, saveJob, newSpot, pref, setPref, dropVoice } from './store.js';
import { getPlayer, go, shared } from './app.js';
import { TOOLS, toolById } from './tools.js';
import { FORMATS } from './engine.js';
import { TAPES } from './art.js';
import { BEATS } from './audio.js';
import { IDEAS } from './ideas.js';
import { hooksFor, tipFor, teach, NOTES, REVIEWS, KINDS, TOWNS, SPOTS, kindOf, later, sameDay } from './words.js';
import { jobThumb } from './thumb.js';
import { photoMeta } from './photos.js';
import { wakeAudio } from './player.js';
import { clamp, fmtTime } from './util.js';

export default async function studio(page, id) {
  const job = await getJob(id); if (!job) { go('/', true); return null; }
  let gone = false, tab = 'wash', saveT = 0; const R = job.reel; if (!R.beat) R.beat = 'none';
  const P = await getPlayer(); if (gone) return null; const E = P.E; P.muted = pref('mute', false); E.out.classList.remove('fade');
  document.body.classList.add('fixed');

  /* ---- top bar and stage ---- */
  const name = h('span', null, job.title || 'Untitled job');
  const head = h('header', { class: 'bar' }, iconBtn('back', 'Back to your jobs', () => go('/')), h('button', { type: 'button', class: 'title', onclick: details, 'aria-label': 'Job details' }, name, icon('down', 18)), iconBtn('tilt', 'Show the customer', () => go('/show/' + job.id)), btn('Save video', save, { kind: 'red', cls: 'sm' }));
  const big = h('span', { class: 'bigplay', 'aria-hidden': 'true' }, icon('play', 34)), note = h('div', { class: 'note', hidden: true });
  const mute = iconBtn(P.muted ? 'mute' : 'sound', P.muted ? 'Turn sound on' : 'Turn sound off', () => { P.mute(!P.muted); setPref('mute', P.muted); mute.replaceChildren(icon(P.muted ? 'mute' : 'sound')); mute.setAttribute('aria-label', P.muted ? 'Turn sound on' : 'Turn sound off'); if (!P.muted) wakeAudio(); }, 'mute');
  const stage = h('div', { class: 'stage' }, h('div', { class: 'reel', role: 'button', tabindex: '0', 'aria-label': 'Play or pause', onclick: (e) => { if (!e.target.closest('button')) P.toggle(); }, onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); P.toggle(); } } }, E.out, big, mute), note);
  const reelBox = stage.firstChild;

  /* ---- scrubber: the tape that's been laid so far ---- */
  const fill = h('div', { class: 'laid' }), marks = h('div', { class: 'marks' }), time = h('output', { class: 'time' }, '0:00');
  const track = h('div', { class: 'track', role: 'slider', tabindex: '0', 'aria-label': 'Where you are in the video', 'aria-valuemin': '0' }, marks, fill), scrub = h('div', { class: 'scrub' }, track, time);
  let was = false; const at = (e) => { const r = track.getBoundingClientRect(); P.seek(clamp((e.clientX - r.left) / r.width) * E.duration); };
  track.addEventListener('pointerdown', (e) => { was = P.playing; P.pause(); track.setPointerCapture(e.pointerId); at(e); });
  track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) at(e); });
  track.addEventListener('pointerup', () => { if (was) P.play(); });
  track.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.25, ArrowRight: 0.25 }[e.key]; if (d) { e.preventDefault(); P.seek(P.t + d); } });
  P.onframe = (t, d) => { fill.style.transform = `scaleX(${d ? t / d : 0})`; const s = fmtTime(t); if (time.value !== s) { time.value = s; track.setAttribute('aria-valuenow', t.toFixed(1)); track.setAttribute('aria-valuetext', s); } };
  P.onstate = (on) => { reelBox.classList.toggle('paused', !on); };
  const setMarks = () => { const d = E.duration || 1; marks.replaceChildren(...(E.segs || []).map((s) => h('i', { style: { left: `${s.r0 / d * 100}%`, width: `${(s.r1 - s.r0) / d * 100}%` } }))); track.setAttribute('aria-valuemax', d.toFixed(1)); stage.style.setProperty('--ar', E.W / E.H); };

  /* ---- which spot, which tool ----
   * One spot: the tool is the reel's. Several: each can have its own, and `scope` is the one
   * he's changing (null means all of them at once). */
  let scope = null;
  const live = () => job.spots.filter((s) => s.on && s.before && s.after), spotOf = () => (scope && live().find((s) => s.id === scope)) || null, toolOf = (s) => s.tool || R.tool;
  const toolNow = () => { const s = spotOf(); if (s) return toolOf(s); const t = new Set(live().map(toolOf)); return t.size > 1 ? '' : [...t][0] || R.tool; };
  const handy = () => { const s = spotOf(); return (s ? [s] : live()).filter((x) => toolById(toolOf(x)).hand); };
  function pickTool(id) { const s = spotOf(); if (s) s.tool = id; else { job.spots.forEach((x) => { x.tool = null; }); R.tool = id; } R.toolOwn = true; P.retool(job); change({}, 'reveal', s && s.id); warn(); }

  /* ---- changing things ---- */
  const keep = () => { clearTimeout(saveT); saveT = setTimeout(() => { saveT = 0; saveJob(job).catch(() => toast("That change wasn't saved. Your phone may be out of space.")); }, 350); };
  // `show` says which moment the change is about: jump there so he sees it.
  function change(patch, show, spot) {
    Object.assign(R, patch); keep(); P.reel(R); setMarks(); const g = E.segs && (E.segs.find((x) => x.rt.src.spot === spot) || E.segs[0]), z = E.segs && E.segs[E.segs.length - 1]; if (!g) return;
    if (show === 'reveal') { P.t = Math.max(0, g.lay - 0.35); P.pause(); P.play(); }
    else if (show === 'start') { P.pause(); P.seek(Math.min(0.8, g.lay * 0.6)); }
    else if (show === 'after') { P.pause(); P.seek(z.r1 + 0.85); }
    else if (show === 'end') { P.pause(); P.seek(E.duration); }
    else if (show === 'wall') { P.pause(); P.t = E.wall ? E.wall.t0 : z.r1; P.play(); }
    else if (show === 'say') { P.pause(); P.seek(E.caps.length ? E.caps[0].t0 + 0.3 : 0.8); }
  }
  async function reload({ keepTime = true, thumbs = true } = {}) {
    keep(); const ok = await P.load(job, { keep: keepTime }); if (gone) return; setMarks(); warn(); reelBox.hidden = !ok; if (!ok) noteSay('Turn on at least one spot, or add photos.', 'Add photos', () => show('spots')); if (thumbs) { shared.thumbs.key = ''; jobThumb(job).catch(() => {}); } draw();
  }
  function noteSay(t, act, f) { note.hidden = false; note.replaceChildren(h('p', null, t), act ? h('button', { type: 'button', onclick: f }, act) : null); }
  function warn() {
    const s = live().find((x) => x.fit && !x.fit.ok && !/snap|slide|tape/.test(toolOf(x))); note.hidden = true;
    if (s) noteSay(`${s.name ? `The ${s.name.toLowerCase()} photos` : 'These two photos'} don't line up on their own.`, 'Line them up', () => lineUp(s));
  }

  /* ---- the tray ---- */
  const TABS = [['wash', 'Wash'], ['words', 'Words'], ['sound', 'Sound'], ['look', 'Look'], ['spots', 'Photos']];
  const tabs = h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([k, t]) => h('button', { type: 'button', role: 'tab', id: 'tab-' + k, 'aria-controls': 'panel', onclick: () => show(k) }, t)));
  const panel = h('div', { class: 'panel', id: 'panel', role: 'tabpanel' });
  page.append(head, stage, h('div', { class: 'desk' }, scrub, tabs, panel));
  function show(k) { tab = k; draw(); }
  function draw() { [...tabs.children].forEach((b, i) => b.setAttribute('aria-selected', String(TABS[i][0] === tab))); panel.setAttribute('aria-labelledby', 'tab-' + tab); page.classList.toggle('many', live().length > 1); panel.replaceChildren(...[PANELS[tab]()].flat(3).filter(Boolean)); panel.scrollTop = 0; }

  const seg = (label, opts, val, on) => { const g = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label }, opts.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === val), onclick: (e) => { [...g.children].forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget))); on(v); } }, t))); return g; };
  const flip = (label, val, on, sub) => { const b = h('button', { type: 'button', class: 'flip', role: 'switch', 'aria-checked': String(!!val), onclick: () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); on(v); } }, h('span', null, label, sub ? h('small', null, sub) : null), h('i', { 'aria-hidden': 'true' })); return b; };

  const PANELS = {
    wash() {
      const tray = h('div', { class: 'tray', role: 'radiogroup', 'aria-label': 'How it gets clean' }, TOOLS.map((t) => {
        const hold = h('span', { class: 'shot' }), b = h('button', { type: 'button', role: 'radio', class: 'tool', 'data-tool': t.id, 'aria-checked': String(t.id === toolNow()), onclick: () => { if (toolNow() === t.id) { change({}, 'reveal', scope); return; } buzz(8); [...tray.children].forEach((x) => x.setAttribute('aria-checked', String(x === b))); pickTool(t.id); own.hidden = !handy().length; undo.hidden = !mine(); } }, hold, h('span', null, t.short), h('span', { class: 'sr' }, t.name === t.short ? '' : `, ${t.name.toLowerCase()}`)); return b;
      }));
      const mine = () => handy().some((s) => s.hand);
      const own = h('button', { type: 'button', class: 'btn white', hidden: !handy().length, onclick: byHand }, icon('hand'), h('span', null, 'Wash it yourself')), undo = h('button', { type: 'button', class: 'btn quiet', hidden: !mine(), onclick: () => { handy().forEach((s) => { s.hand = null; }); undo.hidden = true; P.retool(job); change({}, 'reveal', scope); } }, 'Use the automatic wash');
      fillTray(tray); requestAnimationFrame(() => { const on = tray.querySelector('[aria-checked=true]'); if (on) tray.scrollLeft = on.offsetLeft - tray.clientWidth / 2 + on.clientWidth / 2; });
      // Pulling tape is right for anything. Once it knows what the photo is of, it can use
      // the tool you'd really use: nobody pressure-washes a leather seat.
      const many = live(); if (scope && !spotOf()) scope = null;
      const which_ = many.length > 1 && h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Which spot to change' }, [null, ...many].map((s) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(scope === (s && s.id)), onclick: () => { scope = s && s.id; buzz(6); draw(); if (s) change({}, 'reveal', s.id); } }, s ? s.name || `Spot ${job.spots.indexOf(s) + 1}` : 'Every spot')));
      const idea = IDEAS.find((x) => x.id === pref('idea', '')), ask = !job.kind && h('div', { class: 'ask' }, h('span', { class: 'lab' }, 'What is it?'), h('div', { class: 'chips' }, [...KINDS, ...(idea ? [idea] : [])].map((x) => h('button', { type: 'button', onclick: () => { job.kind = x.id; keep(); buzz(8); if (!R.hookOwn) R.hook = x.hooks[0]; if (job.spots.length < 2) teach(R, x); P.t = 0; job.spots.forEach((s) => { s.tool = null; }); P.retool(job); change({ tool: x.tool }, 'reveal'); draw(); toast(`${toolById(x.tool).name}, and a caption tip for ${x.name.toLowerCase()}`); } }, x.name))));
      return [ask, which_, tray, h('div', { class: 'line' }, own, undo, seg('Speed', [[0.75, 'Slow'], [1, 'Normal'], [1.35, 'Fast']], R.speed, (v) => change({ speed: v }, 'reveal')))];
    },
    words() {
      const field = (label, key, sugg, at_) => {
        const inp = h('input', { type: 'text', maxlength: '60', value: R[key], id: 'w-' + key, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', placeholder: 'Nothing', oninput: () => change({ [key]: inp.value.trimStart(), [key + 'Own']: true }, at_), onfocus: () => change({}, at_), onkeydown: (e) => { if (e.key === 'Enter') inp.blur(); } });
        const chips = h('div', { class: 'chips' }, sugg.map((s) => h('button', { type: 'button', onclick: () => { inp.value = s; change({ [key]: s, [key + 'Own']: true }, at_); } }, s)));
        return h('div', { class: 'field' }, h('label', { for: 'w-' + key }, label), h('div', { class: 'inp' }, inp, h('button', { type: 'button', class: 'ib', 'aria-label': 'Clear', onclick: () => { inp.value = ''; change({ [key]: '', [key + 'Own']: true }, at_); } }, icon('close', 18))), sugg.length ? chips : null);
      };
      const swatch = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Tape color' }, Object.keys(TAPES).map((c) => h('button', { type: 'button', role: 'radio', 'aria-label': c, 'aria-checked': String(R.tape === c), style: { background: TAPES[c][1] }, onclick: (e) => { [...swatch.children].forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget))); change({ tape: c }, 'start'); shared.thumbs.key = ''; jobThumb(job).catch(() => {}); } })));
      return [field('On the tape at the start', 'hook', hooksFor(job.kind, job.recap), 'start'), tip(), field('After the reveal', 'note', [...facts, ...(job.recap ? NOTES.filter((x) => !/half/.test(x)) : NOTES)], 'after'), rated(), h('div', { class: 'line' }, h('span', { class: 'lab' }, 'Tape color'), swatch), flip('Before and After labels', R.labels, (v) => change({ labels: v }, 'reveal'))];
    },
    sound() {
      const V = R.voice;
      return [h('div', { class: 'voice' }, btn(V ? 'Record it again' : 'Talk over it', talk, { ic: 'mic', kind: 'white' }), V ? [h('span', null, `Your voice is on, ${fmtTime(V.dur)}`), iconBtn('trash', 'Take your voice off', unTalk)] : h('span', { class: 'hint' }, 'Tell them what you did. The tools get quieter while you talk.')),
        flip('Tool sounds', R.sound, (v) => change({ sound: v }, 'reveal'), 'Spray, suction, tape, all in time with the picture'), h('div', { class: 'line' }, h('span', { class: 'lab' }, 'Beat'), seg('Beat', Object.entries(BEATS), R.beat, (v) => change({ beat: v }, 'reveal'))), h('p', { class: 'hint' }, 'Putting a song on it in Instagram? Leave the beat off and keep the tool sounds. They sit nicely under music.')];
    },
    look() {
      const on = job.spots.filter((s) => s.on && s.before && s.after), pick = (t, f) => (!on.length ? toast('Turn on a spot first.') : on.length < 2 ? f(on[0]) : which(t, on, f));
      return [h('div', { class: 'line' }, h('span', { class: 'lab' }, 'Shape'), seg('Shape', Object.entries(FORMATS).map(([k, f]) => [k, f.name]), R.format, (v) => { change({ format: v }, 'reveal'); })),
        btn('Choose what to show', () => pick('Which spot?', aim), { ic: 'frame', kind: 'white', cls: 'wide' }),
        h('div', { class: 'pair' }, btn('Line up photos', () => pick('Line up which spot?', lineUp), { ic: 'align', kind: 'white' }), btn('Blur something', () => pick('Blur on which spot?', blur), { ic: 'blur', kind: 'white' })),
        live().some((s) => toolOf(s) === 'foam') ? flip('Three-color foam', R.tint, (v) => change({ tint: v }, 'reveal')) : null,
        flip('End with both photos and my logo', R.end, (v) => change({ end: v }, v ? 'end' : 'after')), flip('Shine at the end', R.gleam, (v) => change({ gleam: v }, 'after')),
        flip('Match the light', on.every((s) => s.light !== 0), (v) => { on.forEach((s) => { s.light = v ? 1 : 0; s.ver = (s.ver || 0) + 1; }); reload(); }, 'Evens out exposure between the two shots, so what changes is the dirt')];
    },
    spots() {
      const full = job.spots.filter((s) => s.before && s.after);
      return [h('div', { class: 'spots' }, full.map((s, i) => spotRow(s, i, full))), h('div', { class: 'pair' }, btn('Add photos', async () => { const m = await import('./importer.js'); m.usePhotos(job); }, { ic: 'photos', kind: 'white' }), btn('Shoot another', () => go('/shoot/' + job.id), { ic: 'camera', kind: 'white' }))];
    },
  };
  // A real review, taped up on the last screen. His to choose, never to edit.
  function rated() {
    const box = h('div', { class: 'field' }), next = () => { const i = (pref('review', -1) + 1) % REVIEWS.length; setPref('review', i); buzz(8); change({ review: REVIEWS[i], end: true }, 'wall'); paint(); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    const paint = () => { const r = R.end && R.review; box.replaceChildren(h('span', { class: 'lab' }, 'A review on the last screen'), ...(r
      ? [h('figure', { class: 'quote' }, h('span', { class: 'stars', role: 'img', 'aria-label': 'Five stars' }, '\u2605\u2605\u2605\u2605\u2605'), h('blockquote', null, r.text), h('figcaption', null, h('b', null, r.by), r.when), iconBtn('close', 'Take the review off', () => { change({ review: null }, 'end'); paint(); })), h('div', { class: 'chips' }, h('button', { type: 'button', onclick: next }, 'Show a different one'))]
      : [h('div', { class: 'chips' }, h('button', { type: 'button', onclick: next }, 'Add a real Google review'))])); };
    paint(); return box;
  }
  // A tip to read while it washes. With his voice on it, these are the words he's saying.
  function tip() {
    let wait = 0; const put = (v) => { clearTimeout(wait); wait = 0; R.sayOn = true; change({ say: v }, 'say'); };
    const box = h('textarea', { id: 'w-say', rows: '2', maxlength: '260', autocapitalize: 'sentences', placeholder: 'Nothing', oninput: () => { clearTimeout(wait); wait = setTimeout(() => put(box.value.trimStart()), 380); }, onfocus: () => change({}, 'say'), onblur: () => { if (wait) put(box.value.trim()); } }, R.sayOn === false ? '' : R.say || ''), q = tipFor(job);
    return h('div', { class: 'field' }, h('label', { for: 'w-say' }, R.voice ? "What you're saying, on the screen" : 'A tip to read while it washes'), h('div', { class: 'inp' }, box, h('button', { type: 'button', class: 'ib', 'aria-label': 'Clear', onclick: () => { box.value = ''; put(''); } }, icon('close', 18))),
      q ? h('div', { class: 'chips' }, h('button', { type: 'button', onclick: () => { box.value = q.say; put(q.say); buzz(8); } }, q.of ? `Use a tip for ${q.of}` : 'Ask which one is theirs')) : h('p', { class: 'hint' }, "Say what it is in the job's name at the top and I'll suggest one."));
  }
  async function talk() {
    P.pause(); const m = await import('./talk.js'); m.talkOver(job, P, async (out) => {
      if (gone) return; reattach(); if (out) { Object.assign(R, out); keep(); toast('Your voice is on it'); } P.reel({ ...R }); setMarks(); draw(); P.t = 0; P.draw(); if (out) P.play();
    });
  }
  function unTalk() {
    const was = R.voice; R.voice = null; keep(); P.reel(R); setMarks(); draw(); let back = false;
    toast('Your voice is off', { act: 'Undo', onact: () => { back = true; R.voice = was; keep(); P.reel(R); setMarks(); draw(); } }); setTimeout(() => { if (!back) dropVoice(job.id); }, 6500);
  }
  function spotRow(s, i, list) {
    const pic = (k) => { const c = h('span', { class: 'ph' }); photoMeta(s[k]).then((p) => { if (p) { const u = URL.createObjectURL(p.blob); c.style.backgroundImage = `url(${u})`; setTimeout(() => URL.revokeObjectURL(u), 20000); } }).catch(() => {}); return c; };
    const mv = (d) => { const a = job.spots.indexOf(s), b = job.spots.indexOf(list[i + d]); job.spots[a] = list[i + d]; job.spots[b] = s; reload(); };
    const nm = s.name || `Spot ${i + 1}`;
    return h('div', { class: 'spot' + (s.on ? '' : ' off') }, h('button', { type: 'button', class: 'nm', onclick: () => spotSheet(s, i, list), 'aria-label': `Change ${nm}` }, h('span', { class: 'pics' }, pic('before'), pic('after')), h('span', { class: 'txt' }, h('strong', null, nm), h('small', null, !s.on ? 'Left out' : list.length > 1 ? toolById(toolOf(s)).name : 'In the video'))),
      list.length > 1 ? [h('button', { type: 'button', class: 'ib', 'aria-label': `Move ${nm} earlier`, disabled: i === 0, onclick: () => mv(-1) }, icon('up')), h('button', { type: 'button', class: 'ib', 'aria-label': `Move ${nm} later`, disabled: i === list.length - 1, onclick: () => mv(1) }, icon('down'))] : null,
      iconBtn('more', `More for ${nm}`, () => spotSheet(s, i, list)));
  }
  // Everything about one spot. Its name goes on the tape when the reel has more than one.
  function spotSheet(s, i, list) {
    const nm = s.name || `Spot ${i + 1}`, many = live().length > 1, was = s.name;
    const inp = h('input', { type: 'text', id: 'sp-n', value: s.name, maxlength: '24', placeholder: 'Back seat', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter') sh.close(); } });
    const item = (ic, t, f) => h('button', { type: 'button', class: 'item', onclick: async () => { await sh.close(); f(); } }, icon(ic), t);
    const sh = sheet({ title: nm, onclose: () => { const v = inp.value.trim(); if (v === was) return; s.name = v; const p = E.pairs.find((x) => x.src.spot === s.id); if (p && many) p.src.name = v; E.dirty = true; change({}); if (tab === 'spots') draw(); }, body: h('div', null,
      h('div', { class: 'form' }, h('label', { for: 'sp-n' }, many ? 'Name, shown on the tape' : 'Name'), inp, h('div', { class: 'chips slim' }, SPOTS.map(([n]) => h('button', { type: 'button', onclick: () => { inp.value = n; } }, n)))),
      h('div', { class: 'items after' }, s.on ? item('frame', 'Choose what to show', () => aim(s)) : null, item('align', 'Line it up by hand', () => lineUp(s)), item('blur', 'Blur something', () => blur(s)),
        item('swap', 'Swap before and after', async () => { [s.before, s.after] = [s.after, s.before]; s.fit = null; s.hand = null; s.focus = null; s.ver = (s.ver || 0) + 1; toast('Swapped'); const { fitSpot } = await import('./importer.js'); await fitSpot(s); reload(); }),
        list.length > 1 ? item('eye', s.on ? 'Leave it out of the video' : 'Put it back in the video', () => { s.on = !s.on; reload(); }) : null,
        list.length > 1 ? item('trash', 'Remove', () => { const k = job.spots.indexOf(s); job.spots.splice(k, 1); reload(); toast(`Removed ${nm}`, { act: 'Undo', onact: () => { job.spots.splice(k, 0, s); reload(); } }); }) : null)) });
  }
  const which = (title, on, f) => { const s = sheet({ title, body: h('div', { class: 'items' }, on.map((x, i) => h('button', { type: 'button', class: 'item', onclick: async () => { await s.close(); f(x); } }, x.name || `Spot ${i + 1}`))) }); };

  // The tool pictures fill in one at a time between frames, so nothing stutters.
  let filling = 0;
  async function fillTray(tray) {
    const me = ++filling; await shared.thumbs.set(job, scope).catch(() => {}); const first = toolNow(), ids = [...(first ? [first] : []), ...TOOLS.map((t) => t.id).filter((x) => x !== first)];
    for (const k of ids) {
      if (me !== filling || gone) return; const cached = shared.thumbs.cache.has(k); if (!cached) await new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 500 }) : setTimeout(ok, 60)));
      if (me !== filling || gone || !tray.isConnected) return; const c = shared.thumbs.get(k, R), hold = tray.querySelector(`[data-tool=${k}] .shot`); if (c && hold) hold.replaceChildren(c);
    }
  }

  /* ---- other screens ---- */
  async function save() { P.pause(); const m = await import('./save.js'); m.saveSheet(job); }
  function byHand() { const on = handy(); if (on.length < 2) return wash(on[0]); which('Wash which spot?', on, wash); }
  async function wash(s) { P.pause(); const m = await import('./wash.js'); m.washIt(job, s, P, async (pts) => { page.isConnected && reattach(); if (pts) { s.hand = pts; await reload({ thumbs: false }); P.t = 0; P.play(); } else { P.reel(R); setMarks(); } }); }
  const reattach = () => { reelBox.prepend(E.out); };
  async function lineUp(s) { P.pause(); const m = await import('./fix.js'); m.lineUpSheet(s, async (fit) => { s.fit = fit; s.hand = null; s.ver = (s.ver || 0) + 1; await reload(); P.t = 0; P.play(); }); }
  async function aim(s) { const rt = E.pairs.find((x) => x.src.spot === s.id); if (!rt) return; P.pause(); const m = await import('./fix.js'); m.aimSheet(rt, E.W / E.H, async (f) => { s.focus = f; s.hand = null; s.ver = (s.ver || 0) + 1; await reload(); P.t = 0; P.play(); }); }
  async function blur(s) { P.pause(); const m = await import('./fix.js'); m.blurSheet(s, async () => { s.ver = (s.ver || 0) + 1; await reload(); }); }
  function details() {
    const t = h('input', { type: 'text', id: 'd-t', value: job.title, maxlength: '40', placeholder: 'RAV4 cargo mat', autocomplete: 'off' }), pick = (label, list, key, get) => { const g = h('div', { class: 'chips wrap', role: 'radiogroup', 'aria-label': label }, list.map((x) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(job[key] === get(x)), onclick: (e) => { const v = job[key] === get(x) ? '' : get(x); job[key] = v; [...g.children].forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget && !!v))); if (key === 'kind' && v) fromKind(); keep(); } }, x.name || x))); return g; };
    sheet({ title: 'Job details', onclose: () => { job.title = t.value.trim() || job.title; name.textContent = job.title || 'Untitled job'; keep(); if (tab === 'words') draw(); }, body: h('div', { class: 'form' }, h('label', { for: 'd-t' }, 'Name'), t, h('span', { class: 'lab' }, 'What is it?'), pick('What is it?', [...KINDS, ...IDEAS.filter((k) => k.id === job.kind || k.id === pref('idea', ''))], 'kind', (k) => k.id), h('span', { class: 'lab' }, 'Town, for the caption'), pick('Town', TOWNS, 'town', (x) => x)) });
  }
  function fromKind() { const k = kindOf(job.kind); if (!R.hookOwn) R.hook = k.hooks[0]; if (job.spots.length < 2) teach(R, k); if (!R.toolOwn && !job.sample && !job.spots.some((s) => s.tool)) R.tool = k.tool; P.reel(R); setMarks(); if (tab === 'wash') draw(); }

  // Keyboard up: the tray takes the room that's left and the picture shrinks above it.
  const unkey = keyboard(page), vv = window.visualViewport, fit = () => { page.style.setProperty('--h', (vv ? vv.height : innerHeight) + 'px'); if (vv) window.scrollTo(0, 0); };
  if (vv) vv.addEventListener('resize', fit); window.addEventListener('resize', fit); fit();

  // Facts the photos carry themselves: how long the job took, if both times are known.
  let facts = [];
  (async () => { const s = !job.recap && live()[0]; if (!s) return; const [b, a] = await Promise.all([photoMeta(s.before), photoMeta(s.after)]).catch(() => []); if (!b || !a) return; const l = later(b.taken, a.taken); facts = [l, sameDay(b.taken, a.taken) ? 'Same car, same day' : ''].filter(Boolean); if (facts.length && tab === 'words' && !gone) draw(); })();

  const ok = await P.load(job); if (gone) return null; setMarks(); draw(); warn(); reelBox.classList.add('paused');
  if (!ok) { reelBox.hidden = true; noteSay('This job has no finished pair yet. It needs a before and an after of the same spot.', 'Shoot the after', () => go(`/shoot/${job.id}/after`)); } else { P.t = 0; P.draw(); setTimeout(() => { if (!gone && !document.querySelector('.sheet-wrap')) P.play(); }, 220); }
  void tape; void newSpot;
  return () => { gone = true; filling++; unkey(); document.body.classList.remove('fixed'); if (vv) vv.removeEventListener('resize', fit); window.removeEventListener('resize', fit); if (saveT) { clearTimeout(saveT); saveJob(job); } E.out.remove(); };
}
