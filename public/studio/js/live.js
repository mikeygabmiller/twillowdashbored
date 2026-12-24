// The sound of the tool while he's holding it. Same recipe as the reel's soundtrack, but
// played live: it swells with the speed of his finger and pans with it.
import { audio, wakeAudio } from './player.js';
import { noise } from './audio.js';
import { clamp, lerp } from './util.js';

let bufs = null, bufRate = 0;
export class LiveSound {
  constructor(tool, muted) {
    const a = this.a = muted ? null : wakeAudio() || audio(); if (!a) return;
    if (!bufs || bufRate !== a.sampleRate) { bufs = { w: noise(a, 'white', 2.7, 3), p: noise(a, 'pink', 3.1, 5), b: noise(a, 'brown', 3.7, 7) }; bufRate = a.sampleRate; }
    this.on = false; this.v = 0; this.src = []; this.set = [];
    const out = this.out = a.createGain(); out.gain.value = 0; const pan = this.pan = a.createStereoPanner ? a.createStereoPanner() : null; if (pan) { out.connect(pan); pan.connect(a.destination); } else out.connect(a.destination);
    const line = (src, gain, filt, move) => { let n = src; const fs = filt.map(([type, f, q = 0.7]) => { const b = a.createBiquadFilter(); b.type = type; b.frequency.value = typeof f === 'function' ? f(0) : f; b.Q.value = q; n.connect(b); n = b; return [b, f]; }); const g = a.createGain(); g.gain.value = gain(0, 0); n.connect(g); g.connect(out); this.src.push(src); src.start(); this.set.push((v, y, on) => { g.gain.setTargetAtTime(gain(v, on, y), a.currentTime, 0.03); fs.forEach(([b, f]) => { if (typeof f === 'function') b.frequency.setTargetAtTime(f(v, y), a.currentTime, 0.04); }); if (move) move(v, y, on); }); };
    const hiss = (k, gain, filt) => { const s = a.createBufferSource(); s.buffer = bufs[k]; s.loop = true; line(s, gain, filt); };
    const tone = (type, hz, gain, filt) => { const s = a.createOscillator(); s.type = type; s.frequency.value = hz(0, 0, 0); line(s, gain, filt, (v, y, on) => s.frequency.setTargetAtTime(hz(v, y, on), a.currentTime, 0.08)); };
    this.idle = 0;
    if (tool === 'spray' || tool === 'foam') {
      hiss('p', (v) => 0.55 + 0.35 * v, [['bandpass', (v, y) => 950 + 750 * v + 260 * (y || 0), 0.45]]); hiss('w', (v) => 0.15 + 0.09 * v, [['highpass', 3800], ['lowpass', 11500]]); hiss('b', () => 0.3, [['lowpass', 210]]); tone('sawtooth', () => 57, () => 0.05, [['lowpass', 320]]);
    } else if (tool === 'steam') {
      hiss('w', (v) => 0.19 + 0.08 * v, [['highpass', (v, y) => 2300 + 700 * (y || 0)], ['lowpass', 9500]]); hiss('p', (v) => 0.28 + 0.18 * v, [['bandpass', (v) => 1250 + 550 * v, 0.55]]); hiss('b', () => 0.13, [['lowpass', 170]]);
    } else if (tool === 'extract') {
      this.idle = 0.42; tone('sawtooth', (v, y, on) => (on ? 168 : 186), () => 0.1, [['lowpass', 900]]); tone('sawtooth', (v, y, on) => (on ? 338 : 374), () => 0.04, [['lowpass', 1600]]); hiss('p', (v, on) => (on ? 0.28 : 0.42), [['bandpass', (v) => lerp(1000, 760, v), 0.6]]); hiss('w', (v, on) => 0.17 * on * clamp(v * 2), [['bandpass', 1700, 1.8]]);
    } else if (tool === 'squeegee') {
      hiss('p', (v) => 0.6 * clamp(v * 2.5), [['bandpass', (v, y) => 700 + 900 * v + 500 * (y || 0), 1.4]]); hiss('w', (v) => 0.05 * clamp(v * 2.5), [['highpass', 3600]]); tone('triangle', (v, y) => 640 + 520 * (y || 0) + 80 * v, (v, on, y) => 0.05 * clamp(v * 2.5) * clamp(((y || 0) - 0.45) * 3), [['bandpass', 1500, 0.8]]);
    } else { this.idle = 0.35; tone('sawtooth', (v, y, on) => (on ? 92 : 98), () => 0.15, [['lowpass', 700]]); tone('square', (v, y, on) => (on ? 277 : 295), () => 0.03, [['bandpass', 900, 0.8]]); hiss('p', (v, on) => 0.24 * on, [['bandpass', (v) => 1100 + 500 * v, 0.8]]); }
  }
  // speed 0-1, x -1 to 1, y 0-1
  play(on, speed, x, y) { if (!this.a) return; this.v = lerp(this.v, clamp(speed), 0.3); const t = this.a.currentTime; this.out.gain.setTargetAtTime(on ? 0.62 : 0.62 * this.idle, t, on ? 0.025 : 0.07); if (this.pan) this.pan.pan.setTargetAtTime(clamp(x, -1, 1) * 0.5, t, 0.05); this.set.forEach((f) => f(this.v, y, on ? 1 : 0)); }
  stop() { if (!this.a) return; const t = this.a.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.09); const s = this.src, o = this.out; setTimeout(() => { s.forEach((n) => { try { n.stop(); } catch (e) { /* stopped */ } }); o.disconnect(); }, 600); this.a = null; }
}
