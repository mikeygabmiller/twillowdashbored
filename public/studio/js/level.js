// The last step for every track: as loud as everything else in a feed, whichever tool it is.
// Setting it by its tallest peak didn't work. A tape rip is one spike and a lot of quiet, a steamer
// is a wall of hiss, and by that rule the hiss came out four times as loud.
// Plain math on arrays, so test/studio.test.js can check it without a browser.
const RATE = 48000;
export const TARGET = -14;                                // LUFS, about where Instagram and YouTube sit
const TOP = 0.80;                                         // no peak above this: phones clip the last bit

// How loud it sounds, by the broadcast rule (ITU-R BS.1770): what the ear makes of each pitch,
// in 400 ms windows, leaving out the quiet ones. For 48 kHz.
export function loudness(chs) {
  const hop = RATE / 10, n = Math.floor(chs[0].length / hop), pow = new Float64Array(n);
  for (const d of chs) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let b = 0; b < n; b++) {
      let s = 0;
      for (let i = b * hop, e = i + hop; i < e; i++) {
        const x = d[i], y = 1.53512485958697 * x - 2.69169618940638 * x1 + 1.19839281085285 * x2 + 1.69065929318241 * y1 - 0.73248077421585 * y2;
        const z = y - 2 * y1 + y2 + 1.99004745483398 * z1 - 0.99007225036621 * z2; x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z; s += z * z;
      }
      pow[b] += s / hop;
    }
  }
  const win = []; for (let b = 0; b + 4 <= n; b++) win.push((pow[b] + pow[b + 1] + pow[b + 2] + pow[b + 3]) / 4);
  const db = (p) => -0.691 + 10 * Math.log10(p + 1e-12), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const loud = win.filter((p) => db(p) > -70); if (!loud.length) return -99;
  const gate = db(mean(loud)) - 10; return db(mean(loud.filter((p) => db(p) > gate)));
}

// Turns it up or down to `target`, holding the odd spike down as it goes by instead of clipping
// it, and fades the last third of a second. Never more than 4x up: a quiet reel stays a quiet reel.
export function level(chs, target = TARGET) {
  const n = chs[0].length, l = loudness(chs), g = l < -90 ? 1 : Math.min(4, 10 ** ((target - l) / 20)), S = 96, m = Math.ceil(n / S) + 1, env = new Float32Array(m).fill(1);
  for (const d of chs) for (let i = 0; i < n; i++) { const v = Math.abs(d[i]) * g; if (v > TOP) { const k = (i / S) | 0, w = TOP / v; if (w < env[k]) env[k] = w; } }
  const low = env.slice(); for (let k = 0; k < m; k++) for (let j = -2; j <= 2; j++) { const v = env[k + j]; if (v < low[k]) low[k] = v; }   // down a few ms before the spike, never late
  for (let k = 1; k < m; k++) low[k] = Math.min(low[k], low[k - 1] + 0.02);                                                                   // and back up gently
  const fade = RATE * 0.35;
  for (const d of chs) for (let i = 0; i < n; i++) { const x = i / S, k = x | 0, e = low[k] + ((low[k + 1] ?? low[k]) - low[k]) * (x - k); d[i] *= g * e * (i > n - fade ? (n - i) / fade : 1); }
  return { was: l, gain: g };
}
