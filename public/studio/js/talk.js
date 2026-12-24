// "Talk over it": the reel plays, he talks, and the picture waits for him to finish. Then
// the tool sounds drop under his voice and the words he read go along the bottom.
import { h, iconBtn, btn, tape, buzz, toast, keyboard } from './ui.js';
import { openVoice } from './audio.js';
import { rememberVoice } from './player.js';
import { keepVoice } from './store.js';
import { talking, readsLike, clean } from './say.js';
import { sayFor } from './words.js';
import { clamp, wait, fmtTime } from './util.js';

const LONGEST = 60;
const kindOfFile = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) || '';

export function talkOver(job, P, back) {
  const R = job.reel; let stream = null, rec = null, parts = [], state = 'idle', raf = 0, ear = null, take = null, t0 = 0, level = 0, run = 0;
  const count = h('div', { class: 't-count', 'aria-live': 'assertive' }), pad = h('div', { class: 'w-pad' }, P.E.out, count), stage = h('div', { class: 'w-stage' }, pad);
  const words = h('textarea', { id: 't-w', maxlength: '260', rows: '4', placeholder: 'Say what it was, what you did, and one thing they can do at home.', autocapitalize: 'sentences', onblur: () => { if (state === 'heard') play(); } }, R.say || sayFor(job));
  const lab = h('label', { for: 't-w' }, 'What to say'), say = h('div', { class: 't-say' }, lab, words), foot = h('div', { class: 'w-foot' }), time = h('output', null, '0:00');
  const el = h('div', { class: 'washer talker', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Talk over it' }, h('header', { class: 'bar' }, iconBtn('close', 'Cancel', () => leave(null)), h('h2', null, 'Talk over it'), h('span', { class: 'ib' })), stage, say, foot);
  document.body.append(el); history.pushState({ talk: 1 }, '');
  const onBack = () => leave(null, true), onKey = (e) => { if (e.key === 'Escape') leave(null); }, onHide = () => { if (document.hidden && (state === 'on' || state === 'count')) { hush(); idle(); } };
  window.addEventListener('popstate', onBack); window.addEventListener('keydown', onKey); document.addEventListener('visibilitychange', onHide);
  const unkey = keyboard(el, () => fit()), vv = window.visualViewport, fit = () => { el.style.height = vv ? vv.height + 'px' : ''; const b = stage.getBoundingClientRect(), a = P.E.W / P.E.H, w = Math.min(b.width, b.height * a); if (w > 0) { pad.style.width = w + 'px'; pad.style.height = w / a + 'px'; } }; if (vv) vv.addEventListener('resize', fit); window.addEventListener('resize', fit);

  /* ---- ready ---- */
  const rb = h('button', { type: 'button', class: 'shutter rec', onclick: () => (state === 'on' ? stop() : start()) });
  function idle() {
    state = 'idle'; run++; lab.textContent = 'What to say'; words.readOnly = false; el.classList.remove('on'); count.replaceChildren(); rb.setAttribute('aria-label', 'Start recording'); rb.disabled = false;
    foot.replaceChildren(h('p', { class: 'hint' }, 'Read it, or say it your own way. Tap, wait for the count, and talk. Tap again when you finish.'), h('div', { class: 't-keys' }, h('span'), rb, h('span')));
    P.pause(); P.reel({ ...R, live: true, voice: null }); P.seek(0); fit();
  }

  /* ---- recording ---- */
  async function start() {
    if (state !== 'idle' && state !== 'heard') return; if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') return sorry('none');
    words.blur(); state = 'count'; const me = ++run; rb.disabled = true; P.pause(); parts = [];
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) { return sorry(/NotAllowed|Security/.test(e.name) ? 'denied' : 'none'); }
    if (me !== run) return hush();
    P.reel({ ...R, live: true, voice: null }); P.seek(0); words.readOnly = true; el.classList.add('on'); foot.replaceChildren(h('div', { class: 't-keys' }, time, rb, h('span', { class: 'hint' }, 'Tap to finish'))); time.value = '0:00'; fit();
    for (const n of ['3', '2', '1']) { count.replaceChildren(tape(n, 92, { seed: +n, rot: +n % 2 ? 0.05 : -0.06 })); buzz(8); await wait(620); if (me !== run) return; }
    count.replaceChildren();
    const type = kindOfFile(); rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 128000 }); rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    const going = new Promise((ok) => { rec.onstart = ok; }); rec.start(400); await Promise.race([going, wait(700)]); if (me !== run) return;
    state = 'on'; rb.disabled = false; rb.setAttribute('aria-label', 'Stop recording'); buzz(18); t0 = performance.now(); listen(); P.play(); tick();
  }
  // Only to move the ring round the button, so he can see it hears him.
  function listen() { try { const C = window.AudioContext || window.webkitAudioContext, a = new C(), n = a.createAnalyser(); n.fftSize = 512; a.createMediaStreamSource(stream).connect(n); const d = new Float32Array(512); ear = { a, hear: () => { n.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / 512); } }; } catch (e) { ear = null; } }
  function tick() {
    if (state !== 'on') return; const t = (performance.now() - t0) / 1000; time.value = fmtTime(t); level += ((ear ? clamp(ear.hear() * 9) : 0) - level) * 0.3; rb.style.setProperty('--lv', level.toFixed(3));
    if (t > LONGEST) { toast('That is a full minute, so it stopped there.'); return stop(); } raf = requestAnimationFrame(tick);
  }
  async function stop() {
    if (state !== 'on') return; state = 'wait'; const me = run; cancelAnimationFrame(raf); buzz([14, 50, 14]); P.pause(); rb.disabled = true;
    const r = rec, done = new Promise((ok) => { r.onstop = ok; }); r.stop(); await Promise.race([done, wait(1500)]); hush(); if (me !== run) return;
    try {
      const blob = new Blob(parts, { type: r.mimeType || 'audio/webm' }), buf = await openVoice(blob); if (me !== run) return;
      // the tap that stopped it isn't a word
      const marks = talking(buf.getChannelData(0), buf.sampleRate).filter(([a, b]) => !(b > buf.duration - 0.22 && b - a < 0.22)); if (!marks.length || marks.reduce((s, [a, b]) => s + b - a, 0) < 0.4) {
        const d = buf.getChannelData(0); let s = 0, n = 0; for (let i = 0; i < d.length; i += 7, n++) s += d[i] * d[i];
        toast(Math.sqrt(s / Math.max(1, n)) > 0.02 ? "It's too loud there to hear you. Step away from the noise and try again." : "I couldn't hear anything. Hold the phone closer and try again."); return idle();
      }
      take = { blob, buf, V: { at: Date.now(), dur: +buf.duration.toFixed(2), marks } }; heard();
    } catch (e) { console.error(e); toast("That recording didn't open. Try it again."); idle(); }
  }
  function hush() { cancelAnimationFrame(raf); if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch (e) { /* already stopped */ } } if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; if (ear) ear.a.close().catch(() => {}); ear = null; rb.style.setProperty('--lv', 0); }

  /* ---- hearing it back ---- */
  const said = () => clean(words.value); let show = true;
  const play = () => { if (!take) return; P.voice = take.buf; P.pause(); P.reel({ ...R, live: false, say: said(), sayOn: show && !!said(), voice: take.V }); P.t = 0; P.play(); };
  function heard() {
    state = 'heard'; lab.textContent = 'What you said'; words.readOnly = false; el.classList.remove('on'); show = readsLike(said(), take.V.marks);
    const on = h('button', { type: 'button', class: 'flip', role: 'switch', 'aria-checked': String(show), onclick: () => { show = !show; on.setAttribute('aria-checked', String(show)); play(); } }, h('span', null, 'Show the words on the screen', h('small', null, 'So it makes sense with the sound off. Said it differently? Change the words above.')), h('i', { 'aria-hidden': 'true' }));
    foot.replaceChildren(on, h('div', { class: 'pair' }, btn('Do it again', () => start(), { ic: 'mic', kind: 'white' }), btn('Use it', use, { ic: 'check', kind: 'red' }))); fit(); play();
  }
  async function use() { try { await keepVoice(job.id, take.blob); } catch (e) { return toast("Your phone is out of space, so that wasn't kept. Free some up and try again."); } rememberVoice(take.V.at, take.buf); leave({ voice: take.V, say: said(), sayOn: show && !!said() }); }
  function sorry(why) {
    state = 'idle'; run++; rb.disabled = false; hush(); foot.replaceChildren(h('p', null, h('strong', null, why === 'denied' ? 'The microphone is turned off for this page. ' : "I can't find a microphone here. "), why === 'denied' ? 'Tap the icon beside the web address, then Permissions, and turn Microphone on. Then try again.' : 'Try it on your phone.'), btn('Try again', idle, { kind: 'white', cls: 'wide' })); fit();
  }
  function leave(out, fromBack) {
    if (!el.isConnected) return; run++; state = 'gone'; hush(); P.pause(); unkey(); window.removeEventListener('popstate', onBack); window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onHide); if (vv) vv.removeEventListener('resize', fit); window.removeEventListener('resize', fit);
    if (!fromBack && history.state && history.state.talk) history.back(); el.remove(); back(out);
  }
  idle();
}
