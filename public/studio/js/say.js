// The words that run along the bottom of a reel: a tip to read, or what he's saying while
// it plays. This cuts them into phrases and decides when each one shows. No drawing and no
// sound in here, so the tests can check it without a browser.
import { clamp } from './util.js';

// Words that lead into the next one. A phrase or a line that ends on one reads as cut off.
const LEADS = new Set("a an the to of in on at and or but so your my our his her their for with from than any every no not is are was were be it's that's i you'll i'll then if as by into onto over under before after because when while where which who just very two one all tells means keeps makes gets let lets can can't won't don't didn't".split(' '));
const OPENS = new Set('before after because when while where so or and but then if with without'.split(' '));
const bare = (w) => w.toLowerCase().replace(/[^a-z']/g, '');
export const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();

// How good a place this is to stop, between word i and the next. Lower is better.
function stop(words, i) {
  const w = words[i], n = words[i + 1]; if (n === undefined) return 0;
  if (/[.!?]["')]?$/.test(w)) return -1.1;
  if (/[,;:]$/.test(w)) return -0.45;
  return (LEADS.has(bare(w)) ? 1.4 : 0) + (OPENS.has(bare(n)) ? -0.3 : 0);
}
// Best way to split the words, found by trying them all from the back.
function split(words, cost, max) {
  const n = words.length, best = new Array(n + 1).fill(Infinity), to = new Array(n).fill(n); best[n] = 0;
  for (let i = n - 1; i >= 0; i--) for (let j = i, len = -1; j < n; j++) {
    len += words[j].length + 1; if (len > max && j > i) break;
    const c = cost(i, j, len) + best[j + 1]; if (c < best[i]) { best[i] = c; to[i] = j + 1; }
  }
  const out = []; for (let i = 0; i < n; i = to[i]) out.push(words.slice(i, to[i]).join(' ')); return out;
}
// A paragraph becomes phrases of about five to eight words, broken where he'd take a breath.
export function phrases(text, { aim = 31, max = 48 } = {}) {
  const words = clean(text).split(' ').filter(Boolean); if (!words.length) return [];
  const ends = words.map((w) => /[.!?]["')]?$/.test(w));
  return split(words, (i, j, len) => {
    let c = ((len - aim) / aim) ** 2 + (len < 11 ? 0.5 : 0) + stop(words, j);
    for (let q = i; q < j; q++) if (ends[q]) c += 1.3;                       // two sentences in one phrase
    return c + 0.35;
  }, max);
}
// One phrase over one or two lines, as even as it will go. `width` measures a line.
export function balance(text, width, maxW) {
  const words = clean(text).split(' '); if (width(words.join(' ')) <= maxW) return [words.join(' ')];
  let best = null; for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), wa = width(a), wb = width(b); if (wa > maxW || wb > maxW) continue;
    const c = Math.abs(wa - wb) / maxW + stop(words, i - 1) * 0.6; if (!best || c < best.c) best = { c, l: [a, b] };
  }
  if (best) return best.l;
  const out = []; let l = ''; for (const w of words) { const t = l ? l + ' ' + w : w; if (l && width(t) > maxW) { out.push(l); l = w; } else l = t; } if (l) out.push(l); return out;
}

// Nobody talking: each phrase stays up as long as it takes to read once at an easy pace.
export const READ = 17;                                                     // letters a second
export function readTimes(list, at) { let t = at; return list.map((text) => { const d = clamp(text.length / READ + 0.35, 1.15, 4), o = { text, t0: t, t1: t + d }; t += d; return o; }); }

/* ---- lining the words up with his voice -----------------------------------
 * `marks` is when he was talking: [[from, to], ...] in seconds. A phrase gets a share of the
 * talking by how long it takes to say, then its start is pulled to the nearest breath. */
const syll = (w) => Math.max(1, (bare(w).replace(/e$/, '').match(/[aeiouy]+/g) || []).length) + (/\d/.test(w) ? 1 : 0);
export const syllables = (t) => clean(t).split(' ').filter(Boolean).reduce((s, w) => s + syll(w), 0);
// How long a phrase takes to say, in syllables: "of the" goes by faster than "dirt", and the
// last word before a breath always drags.
const SMALL = new Set("a an the to of in on at and or but so your my our his her their it it's that's i is are was were be as for with from than into them you".split(' '));
const drawl = (t) => clean(t).split(' ').filter(Boolean).reduce((s, w) => s + syll(w) * (SMALL.has(bare(w)) ? 0.62 : 1), /[.!?,;:]["')]?$/.test(t) ? 0.55 : 0);
export function speakTimes(list, marks) {
  if (!list.length || !marks || !marks.length) return [];
  const talk = marks.reduce((s, [a, b]) => s + b - a, 0), w = list.map(drawl), all = w.reduce((a, b) => a + b, 0), end = marks[marks.length - 1][1];
  const real = (v) => { let left = v; for (const [a, b] of marks) { if (left <= b - a) return a + left; left -= b - a; } return end; };
  // `said` is how much he'd talked by then. Distances are measured in that, so a long pause isn't far away.
  let done = 0; const gaps = marks.slice(1).map((m, i) => { done += marks[i][1] - marks[i][0]; return { at: m[0], said: done, len: m[0] - marks[i][1] }; }).filter((g) => g.len > 0.07);
  // guess, then choose a breath for each start: near the guess, long enough, and in order
  let sum = 0; const guess = w.map((x) => { const g = sum / all * talk; sum += x; return g; }), n = list.length;
  const opts = guess.map((g, i) => {
    if (!i) return [{ t: marks[0][0], c: 0 }];
    const e = list[i - 1], [far, pull] = /[.!?]["')]?$/.test(e) ? [0.9, 1.6] : /[,;:]["')]?$/.test(e) ? [0.75, 1.3] : [0.55, 0.6];   // the end of a sentence, a comma, or mid-thought
    return [{ t: real(g), c: 0.55 }, ...gaps.map((q) => ({ t: q.at, c: Math.abs(q.said - g) / far - Math.min(0.6, q.len) * pull })).filter((o) => o.c < 1.4)];
  });
  const back = opts.map((o) => o.map(() => 0)), cost = opts.map((o) => o.map((x) => x.c));
  for (let i = 1; i < n; i++) opts[i].forEach((o, k) => { let b = Infinity, at = 0; opts[i - 1].forEach((p, j) => { const d = o.t - p.t, c = cost[i - 1][j] + (d < 0.35 ? 8 : 0); if (c < b) { b = c; at = j; } }); cost[i][k] += b; back[i][k] = at; });
  let k = cost[n - 1].indexOf(Math.min(...cost[n - 1])); const starts = []; for (let i = n - 1; i >= 0; i--) { starts[i] = opts[i][k].t; k = back[i][k]; }
  for (let i = 1; i < n; i++) starts[i] = Math.max(starts[i], starts[i - 1] + 0.3);
  return list.map((text, i) => {
    const t0 = Math.max(0, starts[i] - 0.06), next = i < n - 1 ? starts[i + 1] - 0.06 : end + 0.35;
    // the last bit he said before the next phrase starts: don't leave words up through a long pause
    let said = t0; for (const [a, b] of marks) if (a < next - 0.02) said = Math.max(said, Math.min(b, next)); return { text, t0, t1: Math.max(t0 + 0.3, next - said > 1.1 ? said + 0.5 : next) };
  });
}
// Did he read it as written? Only a fair guess, from how long that many syllables takes.
export function readsLike(text, marks) { const talk = (marks || []).reduce((s, [a, b]) => s + b - a, 0), n = syllables(text); if (!talk || !n) return false; const r = n / talk; return r > 2.4 && r < 7.6; }

/* When he was talking, from the sound itself: louder than the room, for long enough to be a
 * word, with the little gaps inside words closed up. */
export function talking(data, rate) {
  const hop = Math.round(rate * 0.02), n = Math.floor(data.length / hop), e = new Float32Array(n); if (!n) return [];
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop; j < (i + 1) * hop; j++) s += data[j] * data[j]; e[i] = Math.sqrt(s / hop); }
  const sorted = Float32Array.from(e).sort(), floor = sorted[Math.floor(n * 0.1)], loud = sorted[Math.floor(n * 0.95)]; if (loud < 0.0012 || loud < floor * 3) return [];   // nothing above the room
  const gate = Math.max(floor * 2.2, loud * 0.10, 0.0006), out = []; let from = -1, quiet = 0;
  for (let i = 0; i <= n; i++) {
    const on = i < n && e[i] > gate; if (on) { if (from < 0) from = i; quiet = 0; continue; }
    if (from >= 0 && (++quiet > 5 || i === n)) { const to = i - quiet + 1; if (to - from >= 4) out.push([from * 0.02, to * 0.02]); from = -1; quiet = 0; }
  }
  return out.map(([a, b]) => [+Math.max(0, a - 0.02).toFixed(3), +(b + 0.04).toFixed(3)]);
}

// Long after the wash is done he may still be talking, or there's still a line to read. The tape
// slides back in for another look at the before, every few seconds. The times never depend on where
// he stops, so what he sees while he records is what he gets.
export const PEEK = 2.3;
export function looksBack(done, till) { const o = []; for (let t = done + 1.5; t + PEEK <= till; t += 4.9) o.push({ t0: t, t1: t + PEEK }); return o; }
