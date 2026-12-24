// The sound of the job, made from scratch: no recordings, nothing to license. Every noise
// follows the tool's real path, so the hiss swells when the wand moves faster and pans
// with it across the screen. One pass renders the whole track; the preview plays that
// same track, so what he hears is what gets saved.
import { clamp, lerp, inv, smooth, rng, outCubic } from './util.js';
import { poseAt } from './tools.js';
import { level } from './level.js';

export const RATE = 48000;

export function noise(ctx, kind, secs, seed) {
  const n = Math.round(secs * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), r = rng(seed);
  if (kind === 'white') for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  else if (kind === 'pink') { // Paul Kellet's filter: equal energy per octave, the way water sounds
    let a = 0, c = 0, e = 0, f = 0, g = 0, h = 0, k = 0;
    for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a = 0.99886 * a + w * 0.0555179; c = 0.99332 * c + w * 0.0750759; e = 0.969 * e + w * 0.153852; f = 0.8665 * f + w * 0.3104856; g = 0.55 * g + w * 0.5329522; h = -0.7616 * h - w * 0.016898; d[i] = (a + c + e + f + g + h + k + w * 0.5362) * 0.12; k = w * 0.115926; }
  } else { let y = 0; for (let i = 0; i < n; i++) { y = (y + (r() * 2 - 1) * 0.03) / 1.02; d[i] = y * 3.4; } }
  // blend the ends so a loop has no tick in it
  const f = Math.min(2400, n >> 3); for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * t + d[n - f + i] * (1 - t); }
  return b;
}

/* ---- the kit ------------------------------------------------------------- */
class Kit {
  constructor(ctx, out) { this.ctx = ctx; this.out = out; this.w = noise(ctx, 'white', 2.7, 3); this.p = noise(ctx, 'pink', 3.1, 5); this.b = noise(ctx, 'brown', 3.7, 7); this.r = rng(99); }
  // f is a number or a function of seconds since t0; sampled into a smooth curve.
  auto(param, f, t0, dur) {
    if (typeof f === 'number') { param.value = f; return; }
    const n = Math.max(2, Math.ceil(dur * 60)), c = new Float32Array(n + 1); for (let i = 0; i <= n; i++) c[i] = f(i / n * dur);
    param.setValueAtTime(c[0], 0); param.setValueCurveAtTime(c, Math.max(0, t0), Math.max(0.01, dur));
  }
  chain(src, t0, dur, { gain, filt = [], pan = 0 }) {
    const { ctx } = this; let n = src;
    filt.forEach(([type, f, q]) => { const b = ctx.createBiquadFilter(); b.type = type; b.Q.value = q === undefined ? 0.7 : q; this.auto(b.frequency, f, t0, dur); n.connect(b); n = b; });
    const g = ctx.createGain(); this.auto(g.gain, gain, t0, dur); n.connect(g); n = g;
    if (pan) { const p = ctx.createStereoPanner(); this.auto(p.pan, pan, t0, dur); n.connect(p); n = p; }
    n.connect(this.out);
  }
  hiss(buf, t0, dur, o) { if (dur <= 0.005) return; const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; if (o.rate) this.auto(s.playbackRate, o.rate, t0, dur); this.chain(s, t0, dur, o); s.start(Math.max(0, t0), this.r() * (buf.duration - 0.2)); s.stop(Math.max(0, t0) + dur); }
  tone(type, f, t0, dur, o) { if (dur <= 0.005) return; const s = this.ctx.createOscillator(); s.type = type; this.auto(s.frequency, f, t0, dur); this.chain(s, t0, dur, o); s.start(Math.max(0, t0)); s.stop(Math.max(0, t0) + dur); }

  drip(t, pan = 0, v = 1) { const f = 620 + this.r() * 900; this.tone('sine', (u) => f * (1 + 1.1 * u / 0.05), t, 0.06, { gain: (u) => 0.10 * v * Math.min(1, u / 0.004) * Math.exp(-u * 62), pan }); }
  // Tape or a print hitting a flat wall: a pat with a little paper in it.
  pat(t, v = 1, pan = 0) {
    this.tone('sine', (u) => 170 * Math.exp(-u * 16) + 70, t, 0.13, { gain: (u) => 0.55 * v * Math.min(1, u / 0.002) * Math.exp(-u * 34), pan });
    this.hiss(this.w, t, 0.10, { gain: (u) => 0.30 * v * Math.min(1, u / 0.001) * Math.exp(-u * 62), filt: [['bandpass', 2300, 0.8]], pan });
  }
  swish(t, dur, v = 1, pan = 0, lo = 500, hi = 2600) { this.hiss(this.p, t, dur, { gain: (u) => 0.55 * v * Math.sin(Math.PI * clamp(u / dur)) ** 2, filt: [['bandpass', (u) => lerp(lo, hi, Math.sin(Math.PI * clamp(u / dur) * 0.8)), 0.9]], pan }); }
  // Glue letting go: not a hiss but thousands of tiny snaps, quicker as it speeds up.
  rip(t, dur, v = 1, speed = (u) => 1, pan = 0) {
    const { ctx } = this, n = Math.round(dur * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), r = this.r; let k = 0;
    while (k < n) { const s = Math.max(0.08, speed(k / n)), gap = ctx.sampleRate / (240 + 900 * s) * (0.35 + r() * 1.3), a = (0.35 + r() * 0.65) * (0.35 + 0.65 * s), len = Math.min(n - k, 130 + (r() * 160 | 0)); for (let i = 0; i < len; i++) d[k + i] += a * (r() * 2 - 1) * Math.exp(-i / 34); k += Math.max(8, gap | 0); }
    const s = ctx.createBufferSource(); s.buffer = b; this.chain(s, t, dur, { gain: (u) => 0.95 * v * Math.min(1, u / 0.012) * Math.min(1, (dur - u) / 0.03), filt: [['highpass', 900, 0.6], ['peaking', (u) => 2400 + 2600 * speed(u / dur), 1.1]], pan }); s.start(t);
  }
  click(t, v = 1) { [[0, 1], [0.052, 0.7]].forEach(([d, k]) => { this.hiss(this.w, t + d, 0.03, { gain: (u) => 0.8 * v * k * Math.exp(-u * 260), filt: [['bandpass', 3100 - d * 9000, 1.6]] }); this.tone('square', 1900 - d * 9000, t + d, 0.012, { gain: (u) => 0.09 * v * k * Math.exp(-u * 380) }); }); }
  shine(t, v = 1) { [2093, 2637, 3136, 4186].forEach((f, i) => this.tone('sine', f * (1 + (this.r() - 0.5) * 0.002), t + i * 0.055, 0.95, { gain: (u) => 0.021 * v * Math.min(1, u / 0.02) * Math.exp(-u * 4.6), pan: (i - 1.5) * 0.35 })); }
}

/* ---- what each tool sounds like ------------------------------------------ */
// `m(t)` is the tool at time t of its own clock: how fast it's going (0-1ish), where it is
// left to right (-1 to 1) and whether it's touching.
const VOICES = {
  spray(K, s, m) {
    const D = s.r1 - s.r0, up = (u) => outCubic(u / 0.045) * (1 - smooth((u - D) / 0.07)), T = D + 0.08, pan = (u) => m(u).x * 0.55;
    K.hiss(K.w, s.r0 - 0.03, 0.05, { gain: (u) => 0.5 * Math.exp(-u * 90), filt: [['bandpass', 1500, 1]] });      // trigger
    K.hiss(K.p, s.r0, T, { gain: (u) => up(u) * (0.60 + 0.30 * m(u).v) * (0.92 + 0.08 * Math.sin(u * 71)), filt: [['bandpass', (u) => 950 + 750 * m(u).v + 260 * m(u).y, 0.45]], pan });
    K.hiss(K.w, s.r0, T, { gain: (u) => up(u) * (0.150 + 0.085 * m(u).v), filt: [['highpass', 3800], ['lowpass', 11500]], pan });
    K.hiss(K.b, s.r0, T, { gain: (u) => up(u) * (0.26 + 0.12 * m(u).v), filt: [['lowpass', 210]] });
    K.tone('sawtooth', (u) => 57 + 2.5 * Math.sin(u * 9), s.r0, T, { gain: (u) => up(u) * 0.055, filt: [['lowpass', 320]] });
    for (let i = 0; i < 7; i++) K.drip(s.r1 + 0.12 + K.r() * 0.95, K.r() * 1.4 - 0.7, 0.5 + K.r() * 0.6);
  },
  foam(K, s, m) {
    const L = 1.30 / (s.pace || 1), up = (u) => outCubic(u / 0.07) * (1 - smooth((u - L + 0.12) / 0.16));
    K.hiss(K.p, s.lay, L + 0.06, { gain: (u) => up(u) * (0.62 + 0.10 * Math.sin(u * 40)), filt: [['lowpass', (u) => 1500 + 500 * Math.sin(u * 5)], ['highpass', 160]], pan: (u) => Math.sin(u * 4.4) * 0.4 });
    K.hiss(K.w, s.lay, L + 0.06, { gain: (u) => up(u) * 0.07, filt: [['bandpass', 5200, 0.7]] });
    for (let i = 0; i < 16; i++) { const t = s.lay + 0.05 + K.r() * L; K.hiss(K.p, t, 0.09, { gain: (u) => 0.34 * Math.sin(Math.PI * u / 0.09), filt: [['lowpass', 420 + K.r() * 500]], pan: K.r() * 1.2 - 0.6 }); } // globs landing
    fizz(K, s.lay + 0.3, s.r1 - s.lay + 0.7, 1);
    VOICES.spray(K, s, m);
  },
  squeegee(K, s, m) {
    fizz(K, s.lay, s.r1 - s.lay + 0.2, 0.7);
    K.swish(s.lay - 0.05, 0.4, 0.5, -0.3); K.swish(s.lay + 0.24, 0.4, 0.5, 0.3);
    const D = s.r1 - s.r0, on = (u) => m(u).on * smooth(m(u).v * 3), pan = (u) => m(u).x * 0.5;
    K.hiss(K.p, s.r0, D, { gain: (u) => 0.55 * on(u), filt: [['bandpass', (u) => 700 + 900 * m(u).v + 500 * m(u).y, 1.4]], pan });
    K.hiss(K.w, s.r0, D, { gain: (u) => 0.055 * on(u), filt: [['highpass', 3600]], pan });
    K.tone('triangle', (u) => 640 + 520 * m(u).y + 14 * Math.sin(u * 150) + 60 * Math.sin(u * 7), s.r0, D, { gain: (u) => 0.055 * on(u) * smooth((m(u).y - 0.45) / 0.35), filt: [['bandpass', 1500, 0.8]], pan }); // rubber starting to sing
    s.touch.forEach((t) => K.pat(s.r0 + t, 0.42));
  },
  extract(K, s, m) {
    const T0 = s.lay, D = s.r1 - T0 + 0.35, q = (u) => m(u - (s.r0 - T0)), env = (u) => smooth(u / 0.35) * (1 - smooth((u - D + 0.32) / 0.30));
    // the motor strains when the head seals on the fabric and winds up when it lifts
    const hz = (u) => 168 * (0.72 + 0.28 * smooth(u / 0.45)) * (1 + 0.10 * (1 - q(u).on)) * (1 - 0.35 * smooth((u - D + 0.32) / 0.32));
    K.tone('sawtooth', hz, T0, D, { gain: (u) => env(u) * 0.080, filt: [['lowpass', 1200], ['peaking', 340, 1.2]] });
    K.tone('sawtooth', (u) => hz(u) * 2.013, T0, D, { gain: (u) => env(u) * 0.040, filt: [['lowpass', 1600]] });
    K.hiss(K.p, T0, D, { gain: (u) => env(u) * (0.26 + 0.14 * (1 - q(u).on)), filt: [['bandpass', (u) => lerp(1900, 1250, q(u).on), 0.5]] });
    K.hiss(K.w, s.r0, s.r1 - s.r0, { gain: (u) => 0.20 * m(u).on * smooth(m(u).v * 3) * (0.55 + 0.45 * Math.sin(u * 83 + 6 * Math.sin(u * 31))), filt: [['bandpass', (u) => 1500 + 700 * Math.sin(u * 23), 1.8]], pan: (u) => m(u).x * 0.4 }); // slurp
    s.touch.forEach((t) => K.pat(s.r0 + t, 0.35));
  },
  polish(K, s, m) {
    const T0 = s.r0 - 0.25, D = s.r1 - T0 + 0.45, env = (u) => smooth(u / 0.3) * (1 - smooth((u - D + 0.45) / 0.45)), hz = (u) => 96 * (0.55 + 0.45 * smooth(u / 0.4)) * (1 - 0.06 * m(u - 0.25).v) * (1 - 0.45 * smooth((u - D + 0.45) / 0.45));
    K.tone('sawtooth', hz, T0, D, { gain: (u) => env(u) * 0.085, filt: [['lowpass', 1500], ['highpass', 110]] });
    K.tone('square', (u) => hz(u) * 3.01, T0, D, { gain: (u) => env(u) * 0.030, filt: [['bandpass', 1000, 0.7]] });
    // the gears and the pad: a phone speaker can't play the motor's hum, so these are what most people hear
    K.tone('triangle', (u) => hz(u) * 9.03, T0, D, { gain: (u) => env(u) * (0.030 + 0.012 * Math.sin(u * 39)), filt: [['bandpass', 1000, 1.2]] });
    K.hiss(K.p, T0, D, { gain: (u) => env(u) * 0.40, filt: [['bandpass', (u) => 1500 + 700 * m(u - 0.25).v, 0.6]], pan: (u) => m(u - 0.25).x * 0.4 });
  },
  steam(K, s, m) {
    const D = s.r1 - s.r0, T = D + 0.28, up = (u) => outCubic(u / 0.09) * (1 - smooth((u - D) / 0.26)), pan = (u) => m(u).x * 0.5, spit = (u) => 0.86 + 0.14 * Math.sin(u * 47 + 5 * Math.sin(u * 13));
    K.hiss(K.w, s.r0 - 0.04, 0.05, { gain: (u) => 0.42 * Math.exp(-u * 85), filt: [['bandpass', 1900, 1]] });
    K.hiss(K.w, s.r0, T, { gain: (u) => up(u) * spit(u) * (0.19 + 0.08 * m(u).v), filt: [['highpass', (u) => 2300 + 700 * m(u).y], ['lowpass', 9500]], pan });
    K.hiss(K.p, s.r0, T, { gain: (u) => up(u) * (0.28 + 0.18 * m(u).v), filt: [['bandpass', (u) => 1250 + 550 * m(u).v, 0.55]], pan });
    K.hiss(K.b, s.r0, T, { gain: (u) => up(u) * 0.13, filt: [['lowpass', 170]] });
  },
  tape(K, s) {
    const tp = s.pl.tape, r0 = s.r0;
    K.rip(Math.max(0, r0 + tp.slap - 0.72), 0.36, 0.55, (u) => 0.4 + 0.6 * u);                  // off the roll
    K.pat(r0 + tp.slap - 0.02, 1); K.swish(r0 + 0.02, 0.55, 0.55, 0.4); K.shine(r0 + 0.5, 0.7);
    K.rip(r0 + tp.off0, tp.off1 - tp.off0, 1, (u) => 0.25 + 0.75 * Math.sin(Math.PI * clamp(u * 0.62)));
    K.swish(r0 + tp.off1 - 0.05, 0.6, 0.7, -0.4);
  },
  peel(K, s) {
    const D = s.r1 - s.r0;
    K.rip(s.r0 + 0.05, D * 0.92, 0.75, (u) => 0.10 + 0.62 * Math.sin(Math.PI * clamp(u * 0.72)));
    K.hiss(K.p, s.r0, D, { gain: (u) => 0.26 * Math.sin(Math.PI * clamp(u / D)), filt: [['bandpass', (u) => 420 + 900 * u / D, 0.8]] });
    [0.18, 0.44, 0.71].forEach((f) => K.hiss(K.p, s.r0 + D * f, 0.12, { gain: (u) => 0.5 * Math.exp(-u * 38), filt: [['bandpass', 800 + 900 * f, 1.4]] })); // the sheet buckling
    K.swish(s.r1 - 0.25, 0.5, 0.8, -0.3);
  },
  slide(K, s) {
    const D = s.r1 - s.r0, L = s.pl.line, v = (u) => Math.min(1, Math.abs(L(Math.min(D, u + 0.02)) - L(Math.max(0, u - 0.02))) / 0.04 / 1.1);
    K.hiss(K.p, s.r0, D, { gain: (u) => 0.62 * smooth(v(u) * 1.6), filt: [['bandpass', (u) => 520 + 1500 * v(u), 0.9]], pan: (u) => clamp(L(u) * 2 - 1, -1, 1) * 0.6 });
    K.pat(s.r0 + D * 0.26, 0.5);
  },
  snap(K, s) { const n = s.rt.spots.length, b = (s.r1 - s.r0) / n; for (let i = 0; i < n; i++) { K.swish(s.r0 + i * b - 0.06, 0.2, 0.5, i % 2 ? 0.3 : -0.3); K.click(s.r0 + (i + 0.46) * b, 0.9); } },
};
function fizz(K, t0, dur, v) { // foam popping, thinning out as it settles
  const { ctx } = K, n = Math.round(dur * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let k = 0; while (k < n) { const a = 0.05 + 0.20 * K.r() ** 5, l = Math.min(n - k, 40); for (let i = 0; i < l; i++) d[k + i] += a * (K.r() * 2 - 1) * Math.exp(-i / 7); k += 60 + (K.r() * 700 * (0.6 + 1.2 * k / n) | 0); } }
  const s = ctx.createBufferSource(); s.buffer = b; K.chain(s, t0, dur, { gain: (u) => 0.75 * v * smooth(u / 0.2) * (1 - smooth((u - dur + 0.5) / 0.5)), filt: [['highpass', 3000]] }); s.start(t0);
}

/* ---- beats ---------------------------------------------------------------
 * Two short loops for when he doesn't want to pick a song in Instagram. */
export const BEATS = { none: 'No beat', easy: 'Easy', drive: 'Driving' };
function beat(K, id, dur, drop) {
  const bpm = id === 'drive' ? 124 : 88, q = 60 / bpm, g = id === 'drive' ? 0.75 : 0.85;
  const kick = (t, v = 1) => K.tone('sine', (u) => 46 + 110 * Math.exp(-u * 34), t, 0.30, { gain: (u) => 0.62 * g * v * Math.min(1, u / 0.002) * Math.exp(-u * 11) });
  const hat = (t, v = 1, l = 70) => K.hiss(K.w, t, 0.09, { gain: (u) => 0.10 * g * v * Math.exp(-u * l), filt: [['highpass', 7200]], pan: 0.18 });
  const clap = (t, v = 1) => { [0, 0.011, 0.023].forEach((d) => K.hiss(K.w, t + d, 0.16, { gain: (u) => 0.17 * g * v * Math.exp(-u * (d > 0.02 ? 21 : 120)), filt: [['bandpass', 1500, 0.9]] })); };
  const bass = (t, f, l, v = 1) => K.tone('triangle', f, t, l, { gain: (u) => 0.26 * g * v * Math.min(1, u / 0.006) * Math.exp(-u * 3.2) * (1 - smooth((u - l + 0.03) / 0.03)), filt: [['lowpass', 520]] });
  const pluck = (t, f, v = 1, p = 0) => { K.tone('triangle', f, t, 0.7, { gain: (u) => 0.075 * g * v * Math.min(1, u / 0.004) * Math.exp(-u * 6), pan: p }); K.tone('sine', f * 2.001, t, 0.5, { gain: (u) => 0.026 * g * v * Math.exp(-u * 8), pan: -p }); };
  const roots = id === 'drive' ? [45, 41, 48, 43] : [41, 45, 38, 43], hz = (n) => 440 * 2 ** ((n - 69) / 12);
  // start so that a downbeat falls on the moment the clean side first shows
  const bar = q * 4, off = ((drop % bar) + bar) % bar - bar;
  for (let b = 0, t = off; t < dur; b++, t += bar) {
    const n = roots[b % 4], full = t >= drop - bar * 0.5, S = (x, f) => { const T = t + x * q; if (T >= 0 && T < dur - 0.05) f(T); };
    if (id === 'drive') {
      if (full) for (let i = 0; i < 4; i++) { S(i, (T) => kick(T)); S(i + 0.5, (T) => { hat(T, 1.2, 34); bass(T, hz(n), q * 0.45); }); if (i % 2) S(i, (T) => clap(T)); }
      for (let i = 0; i < 8; i++) S(i * 0.5 + 0.25, (T) => hat(T, 0.5));
      [0, 0.75, 1.5, 2.5, 3.25].forEach((x, i) => S(x, (T) => pluck(T, hz(n + 24 + [0, 7, 12, 15, 10][i]), 0.9, i % 2 ? 0.4 : -0.4)));
    } else {
      S(0, (T) => kick(T)); if (full) { S(1.75, (T) => kick(T, 0.6)); S(2.5, (T) => kick(T, 0.85)); S(1, (T) => clap(T, 0.85)); S(3, (T) => clap(T, 0.85)); }
      for (let i = 0; i < 8; i++) S(i * 0.5 + (i % 2 ? 0.07 : 0), (T) => hat(T, i % 2 ? 0.6 : 0.9));
      S(0, (T) => bass(T, hz(n), q * 1.6)); if (full) S(2.5, (T) => bass(T, hz(n + 7), q * 0.9, 0.8));
      [[0, 0], [0.5, 4], [1, 7], [2, 11], [2.5, 14], [3.5, 7]].forEach(([x, d], i) => S(x + (i % 2 ? 0.05 : 0), (T) => pluck(T, hz(n + 24 + (d === 4 && (n === 45 || n === 38) ? 3 : d === 11 && (n === 45 || n === 38) ? 10 : d)), 0.8, i % 2 ? 0.35 : -0.35)));
    }
  }
}

/* ---- his voice ------------------------------------------------------------
 * What anyone would do to it by hand: the rumble off, a little more bite, the loud and quiet
 * words evened out, the room turned down between sentences. Everything else steps back while
 * he's talking and comes back up when he stops. */
const ride = (marks, dur, talk, rest, lead, rise, fall) => { // a level that follows the talking
  const n = Math.max(2, Math.ceil(dur * 50)), c = new Float32Array(n + 1); let v = rest, j = 0;
  for (let i = 0; i <= n; i++) { const t = i / n * dur; while (j < marks.length && marks[j][1] + 0.12 < t) j++; const on = j < marks.length && t > marks[j][0] - lead; v += ((on ? talk : rest) - v) * (1 - Math.exp(-0.02 / (on ? rise : fall))); c[i] = v; }
  return c;
};
function speak(ctx, buf, marks, dur, out) {
  let s2 = 0, n = 0; const d = buf.getChannelData(0), sr = buf.sampleRate; for (const [a, b] of marks) for (let i = Math.floor(a * sr), e = Math.min(d.length, Math.floor(b * sr)); i < e; i += 3) { s2 += d[i] * d[i]; n++; }
  const rms = n ? Math.sqrt(s2 / n) : 0.1, src = ctx.createBufferSource(); src.buffer = buf; let k = src;
  const go = (x) => { k.connect(x); k = x; return x; }, eq = (type, f, q, g = 0) => { const b = go(ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; }, gain = (v) => { const g = go(ctx.createGain()); g.gain.value = v; return g; };
  eq('highpass', 90, 0.7); eq('peaking', 270, 0.9, -2.5); eq('peaking', 3300, 0.8, 3); gain(clamp(0.11 / rms, 0.2, 18));
  const c = go(ctx.createDynamicsCompressor()); c.threshold.value = -24; c.knee.value = 9; c.ratio.value = 3.6; c.attack.value = 0.004; c.release.value = 0.14;
  gain(1).gain.setValueCurveAtTime(ride(marks, dur, 1, 0.22, 0.10, 0.02, 0.10), 0, dur); gain(1.25); k.connect(out); src.start(0);
}
// The recording as sound this can work with, whatever kind of file the phone made.
export const openVoice = async (blob) => { const C = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; return new C(1, 1, RATE).decodeAudioData(await blob.arrayBuffer()); };

/* ---- the track ----------------------------------------------------------- */
// `E` is a built engine. Gives back an AudioBuffer exactly as long as the reel.
export async function renderTrack(E, { tools = true, beatId = 'none', voice = null } = {}) {
  if (E.dirty) E.build();
  const dur = E.duration, OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, ctx = new OAC(2, Math.ceil(dur * RATE), RATE);
  const bus = ctx.createGain(), fx = ctx.createGain(), comp = ctx.createDynamicsCompressor();
  const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 6000; air.gain.value = -4; const top = ctx.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 13500; top.Q.value = 0.6;   // hiss is made of noise, and noise has more top end than any phone mic hears
  comp.threshold.value = -16; comp.ratio.value = 3.2; comp.attack.value = 0.004; comp.release.value = 0.16; comp.knee.value = 10;
  const marks = voice && E.reel.voice ? E.reel.voice.marks : null, duck = ctx.createGain(); fx.connect(air); air.connect(top); top.connect(comp); bus.connect(comp); comp.connect(duck); duck.connect(ctx.destination);
  if (marks && marks.length) { duck.gain.setValueCurveAtTime(ride(marks, dur, 0.18, 0.58, 0.16, 0.05, 0.28), 0, dur); speak(ctx, voice, marks, dur, ctx.destination); }
  const K = new Kit(ctx, fx); fx.gain.value = beatId === 'none' ? 1 : 0.72;
  if (tools) {
    // a breath of outdoors underneath: total silence between sounds feels like a fault
    K.hiss(K.p, 0, dur, { gain: 0.020, filt: [['lowpass', 1400], ['highpass', 120]] });
    if (E.reel.hook) K.pat(0.02, 0.8); else K.pat(0.03, 0.55);
    for (const g of E.segs) {
      const pl = g.pl, W = g.vw / 2, D = pl.dur, path = pl.path;
      const m = (u) => { // the tool's motion, for the voices to follow
        const t = clamp(u, 0, D), p = poseAt(path, t), a = poseAt(path, Math.max(0, t - 0.03)), b = poseAt(path, Math.min(D, t + 0.03)), f = pl.follow(t);
        return { v: Math.min(1.3, Math.hypot(b.x - a.x, b.y - a.y) / 0.06 / (1.6 * E.reel.speed)), x: clamp((p.x - f[0]) / W, -1, 1), y: clamp(inv(g.S.y0, g.S.y1, p.y)), on: u >= -0.02 && u <= D + 0.02 ? p.on : 0 };
      };
      const touch = []; for (let i = 1; i < path.length; i++) if (path[i].on && !path[i - 1].on) touch.push(path[i].t); if (path.length && path[0].on) touch.unshift(0);
      (VOICES[g.tool] || VOICES.slide)(K, { ...g, touch }, m);
      if (g.tool !== 'tape') K.shine(g.r1 + 0.16, 0.9);
      if (E.reel.labels && g.tool !== 'snap') K.pat(g.r1 + 0.14, 0.6);
      for (const p of g.peeks) if (g.tool === 'snap') { K.click(p.t0 + 0.45, 0.6); K.click(p.t1 - 0.45, 0.8); } else { K.swish(p.t0 - 0.02, 0.6, 0.6, -0.5); K.pat(p.t0 + 0.56, 0.4); K.swish(p.t1 - 0.62, 0.6, 0.5, -0.5); }
      if (g.last && E.reel.note) K.pat(g.r1 + g.noteAt + 0.08, 0.5);
      if (!g.last) K.swish(g.t1 - 0.22, 0.46, 1.1, 0, 420, 3000);
      if (g.first && E.reel.hook) K.swish(g.lay - 0.04, 0.34, 0.5, 0.4);
    }
    if (!marks) E.caps.forEach((c) => K.pat(c.t0 + 0.02, 0.20));          // each new line of a tip, just enough to feel
    if (E.wall) {
      const t = E.wall.t0, n = Math.min(E.segs.length, 4);
      K.swish(t, 0.62, 0.7, 0.2, 380, 1500);
      if (E.wall.split) E.segs.slice(1).forEach((_, i) => K.pat(t + 0.46 + i * 0.09, 0.7, i % 2 ? 0.35 : -0.35));
      else for (let i = 0; i < n; i++) { const w = t + 0.30 + (n > 1 ? i * 0.10 : 0); K.pat(w + 0.24, 0.75, -0.3); K.pat(w + 0.42, 0.5, -0.4); if (i < n - 1) K.pat(w + 0.30, 0.6, 0.3); }
      K.pat(t + 0.68, 0.8, 0.25); K.pat(t + 0.82, 0.55, 0.35);
      const c = E.wall.card; if (c) { K.swish(t + c.at, 0.6, 0.5, 0.2); K.pat(t + c.at + 0.58, 0.8, 0.1); for (let i = 0; i < 5; i++) { const f = 1320 * [1, 1.125, 1.25, 1.5, 1.6875][i]; K.tone('sine', () => f, t + c.at + 0.70 + i * 0.08, 0.34, { gain: (u) => 0.055 * Math.min(1, u / 0.003) * Math.exp(-u * 13), pan: (i - 2) * 0.12 }); } }
    }
  }
  if (beatId !== 'none') { K.out = bus; bus.gain.value = tools ? 0.85 : 1.05; beat(K, beatId, dur, E.segs.length ? E.segs[0].r0 : 0); }
  const buf = await ctx.startRendering();
  buf.turned = level([buf.getChannelData(0), buf.getChannelData(1)]); return buf;
}
