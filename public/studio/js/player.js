// Plays a reel on screen: picture and sound locked together, at whatever quality this
// phone can keep smooth.
import { Engine, FORMATS, DEFAULT_REEL } from './engine.js';
import { renderTrack, openVoice } from './audio.js';
import { picture } from './photos.js';
import { reviveFit, getVoice } from './store.js';
import { clamp, makeCanvas } from './util.js';
import { toolById } from './tools.js';

let logoP = null, fontP = null;
export const logo = () => (logoP = logoP || (async () => { const i = new Image(); i.src = new URL('../img/logo.png', import.meta.url); await i.decode(); return i; })().catch(() => null));
export const fonts = () => (fontP = fontP || Promise.all(['80px "Covered By Your Grace"', '800 80px "Barlow Condensed"', '700 80px "Barlow Condensed"', '500 40px Barlow', '600 40px Barlow', '700 40px Barlow'].map((f) => document.fonts.load(f))).catch(() => {}));

// The photos a reel uses, opened and ready.
export async function pairsOf(job, only) {
  const on = job.spots.filter((s) => s.on && s.before && s.after && (!only || only.includes(s.id))).slice(0, 6), out = [];
  for (const s of on) {
    const [before, after] = await Promise.all([picture(s.before), picture(s.after)]), fit = s.fit && s.fit.ok ? reviveFit(s.fit) : {};
    out.push({ before, after, fit, light: s.light, hand: s.hand && toolById(s.tool || job.reel.tool).hand ? s.hand : null, spot: s.id, focus: s.focus || null, tool: s.tool || null, name: on.length > 1 ? s.name : '' });
  }
  return out;
}
// His recording for a job, opened once and kept.
let heard = { at: 0, buf: null };
export const rememberVoice = (at, buf) => { heard = { at, buf }; };
export async function voiceOf(job) {
  const V = job.reel.voice; if (!V) return null; if (heard.at === V.at) return heard.buf;
  const r = await getVoice(job.id); if (!r) return null; const buf = await openVoice(r.blob); heard = { at: V.at, buf }; return buf;
}
export async function makeEngine(canvas) {
  await fonts(); const E = new Engine(canvas); E.logo = await logo(); return E;
}
export const sizeFor = (format, q = 1) => { const f = FORMATS[format] || FORMATS['9:16'], s = q * 0.5; return [Math.round(f.w * s / 2) * 2, Math.round(f.h * s / 2) * 2]; };

let AC = null;
export function audio() { if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (C) AC = new C({ latencyHint: 'interactive' }); } return AC; }
export function wakeAudio() { const a = audio(); if (a && a.state === 'suspended') a.resume().catch(() => {}); return a; }

export class Player {
  constructor(E, { onframe = () => {}, onstate = () => {} } = {}) {
    this.E = E; this.onframe = onframe; this.onstate = onstate; this.t = 0; this.playing = false; this.muted = false; this.q = 1; this.slow = 0; this.ms = 0; this.track = null; this.trackKey = ''; this.job = null; this.ver = 0; this.voice = null;
    this.tick = this.tick.bind(this);
  }
  async load(job, { keep = false } = {}) {
    const v = ++this.ver, ps = await pairsOf(job); if (v !== this.ver) return false;
    this.job = job; this.E.clearPairs(); ps.forEach((p) => this.E.addPair(p, ps.length > 2 ? 900 : 1200));
    this.voice = heard.at && job.reel.voice && heard.at === job.reel.voice.at ? heard.buf : null; this.reel(job.reel); if (!keep) this.t = 0; this.t = Math.min(this.t, this.E.duration || 0);
    if (job.reel.voice && !this.voice) voiceOf(job).then((b) => { if (b && v === this.ver) { this.voice = b; this.sound(); } }).catch(() => {});
    this.draw(); return ps.length > 0;
  }
  reel(r) {
    const E = this.E; E.set({ ...DEFAULT_REEL, live: false, ...r }); E.size(...sizeFor(r.format, this.q)); if (E.pairs.length) E.build();
    this.t = clamp(this.t, 0, E.duration || 0); this.sound(); if (!this.playing) this.draw();
  }
  // A different tool for one spot, without opening its photos again.
  retool(job) { this.E.pairs.forEach((p) => { const s = job.spots.find((x) => x.id === p.src.spot); if (s) { p.src.tool = s.tool || null; p.src.hand = s.hand && toolById(s.tool || job.reel.tool).hand ? s.hand : null; } }); this.E.dirty = true; }
  draw() { if (this.E.pairs.length) { this.E.draw(this.t); this.onframe(this.t, this.E.duration); } }
  seek(t) { this.t = clamp(t, 0, this.E.duration || 0); if (this.playing) this.start(); else this.draw(); }

  /* sound follows a beat behind the choices, so sliding through tools stays quick */
  sound() {
    const R = this.E.reel, key = JSON.stringify([R.tool, R.speed, !!R.hook, !!R.note, R.end, R.labels, R.sound, R.beat, R.seed, R.gleam, this.E.pairs.map((p) => [p.src.spot, p.src.tool, p.src.hand ? p.src.hand.length + ':' + p.src.hand[0].t : 0, p.asp, p.safe]), R.format, this.voice && R.voice ? R.voice.at : 0, this.E.duration, this.E.caps.length]);
    if (key === this.trackKey) return; this.trackKey = key; this.track = null; this.stopSrc(); clearTimeout(this.sT);
    const voice = R.voice && this.voice; if (R.live || (!R.sound && !voice && (!R.beat || R.beat === 'none'))) return;
    this.sT = setTimeout(async () => { const b = await renderTrack(this.E, { tools: R.sound, beatId: R.beat || 'none', voice }).catch(() => null); if (key !== this.trackKey) return; this.track = b; if (this.playing) this.start(); }, 160);
  }
  stopSrc() { if (this.src) { try { this.src.stop(); } catch (e) { /* already done */ } this.src.disconnect(); this.src = null; } }
  start() {
    this.stopSrc(); const a = audio(), d = this.E.duration;
    if (this.track && !this.muted && a && a.state === 'running') {
      const s = a.createBufferSource(); s.buffer = this.track; s.loop = true; s.connect(a.destination); s.start(0, this.t % d); this.src = s;
      this.a0 = a.currentTime - this.t + (a.outputLatency || a.baseLatency || 0);
    } else { this.a0 = null; this.p0 = performance.now() / 1000 - this.t; }
  }
  play() {
    if (this.playing || !this.E.pairs.length) return; this.playing = true; wakeAudio();
    if (this.t >= this.E.duration - 0.05) this.t = 0; this.start(); this.last = 0; this.onstate(true); requestAnimationFrame(this.tick);
    const a = audio(); if (a && a.state !== 'running') { const on = () => { if (a.state === 'running') { a.removeEventListener('statechange', on); if (this.playing && this.track) this.start(); } }; a.addEventListener('statechange', on); }
  }
  pause() { if (!this.playing) return; this.playing = false; this.stopSrc(); this.onstate(false); }
  toggle() { if (this.playing) this.pause(); else this.play(); }
  mute(m) { this.muted = m; if (this.playing) this.start(); }
  tick(now) {
    if (!this.playing) return;
    const d = this.E.duration, a = audio(); let t = this.a0 !== null && this.src ? a.currentTime - this.a0 : performance.now() / 1000 - this.p0;
    this.t = d ? ((t % d) + d) % d : 0;
    const s = performance.now(); this.E.draw(this.t); this.onframe(this.t, d);
    this.pace(performance.now() - s, this.last ? now - this.last : 0); this.last = now;
    requestAnimationFrame(this.tick);
  }
  // Too slow to look smooth? Draw it smaller. Lots to spare? Draw it sharper.
  pace(ms, gap) {
    if (this.fixed) return; this.n = (this.n || 0) + 1; if (this.n < 8) return;
    this.ms = this.ms ? this.ms * 0.92 + ms * 0.08 : ms; this.gap = this.gap ? this.gap * 0.92 + gap * 0.08 : gap;
    if (this.n % 24) return;
    const was = this.q; if ((this.ms > 24 || this.gap > 34) && this.q > 0.5) this.q = Math.max(0.5, this.q * 0.75); else if (this.ms < 7 && this.gap < 19 && this.q < 1.35 && !this.fell) this.q = 1.35;
    if (this.q !== was) { if (this.q < was) this.fell = true; this.n = 0; this.ms = 0; this.gap = 0; this.E.size(...sizeFor(this.E.reel.format, this.q)); this.E.draw(this.t); }  // resizing wipes the picture, so draw it again before anyone sees
  }
  stop() { this.pause(); this.ver++; clearTimeout(this.sT); }
}

/* A still of each tool halfway through, on his own photo, for the tray. */
export class Thumbs {
  constructor() { this.E = null; this.cache = new Map(); this.key = ''; this.run = 0; }
  async set(job, only) {
    const ps = await pairsOf(job, only && [only]), key = ps.map((p) => p.spot + ':' + (job.spots.find((s) => s.id === p.spot).ver || 0)).join() + '|' + job.reel.tape;
    if (!ps.length || key === this.key) return; this.key = key; this.cache.clear(); this.run++;
    if (!this.E) { this.E = await makeEngine(makeCanvas(168, 252)); }
    this.E.clearPairs(); this.E.addPair({ ...ps[0], hand: null, tool: null, name: '' }, 460);
  }
  get(tool, reel) {
    const k = tool + (tool === 'foam' && reel.tint ? 't' : ''); if (this.cache.has(k)) return this.cache.get(k); const E = this.E; if (!E || !E.pairs.length) return null;
    E.set({ ...reel, tool, hook: '', note: '', labels: tool === 'snap', end: false, format: '9:16', hand: null, speed: 1, say: '', voice: null }); E.build();
    const g = E.segs[0], D = g.pl.dur, at = { tape: g.pl.tape ? (g.pl.tape.off0 + g.pl.tape.off1) / 2 : 0, peel: D * 0.46, slide: D * 0.33, snap: D * 0.02, foam: D * 0.40, steam: D * 0.44, extract: D * 0.47, squeegee: D * 0.42, polish: D * 0.42, spray: D * 0.44 }[tool];
    E.draw(g.r0 + at); const c = makeCanvas(168, 252); c.getContext('2d').drawImage(E.out, 0, 0); this.cache.set(k, c); return c;
  }
}
