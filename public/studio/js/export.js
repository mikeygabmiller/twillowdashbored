// Turns a reel into a file his phone can post. Uses the phone's own video chip where it
// can (a ten second reel takes well under a minute) and never uploads anything.
import { clamp, wait, makeCanvas } from './util.js';
import { Muxer, ArrayBufferTarget } from '../lib/mp4-muxer.js';

const AVC = ['avc1.640028', 'avc1.640029', 'avc1.64002a', 'avc1.4d0028', 'avc1.42e028', 'avc1.42e01f'];

// Phones differ here more than anywhere else, and a chip can say yes and then fail halfway,
// hang, or hand back green mush. So there's a list, the best first, and it works down it by
// itself: the chip at full size, the phone's own software, then both at 720p. Filming the
// screen is the last resort. The one that worked is where it starts next time.
const WAYS = [{}, { soft: true }, { size: 2 / 3 }, { size: 2 / 3, soft: true }];

async function pickVideo(w, h, fps, soft) {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of AVC) {
    const c = { codec, width: w, height: h, framerate: fps, bitrate: Math.round(w * h * fps * 0.22), bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' }, ...(soft ? { hardwareAcceleration: 'prefer-software' } : {}) };
    try { const s = await VideoEncoder.isConfigSupported(c); if (s.supported) return c; } catch (e) { /* try the next one */ }
  }
  return null;
}
async function nativeAac() {
  if (typeof AudioEncoder === 'undefined') return false;
  try { return (await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 })).supported; } catch (e) { return false; }
}
// What this phone can do, so the button can promise only that.
export async function canExport() {
  for (const x of WAYS) { const v = await pickVideo(even(1080 * (x.size || 1)), even(1920 * (x.size || 1)), 30, x.soft); if (v) return { kind: 'mp4', codec: v.codec }; }
  const t = recorderType(); return t ? { kind: 'record', type: t } : { kind: 'none' };
}
const recorderType = () => typeof MediaRecorder === 'undefined' ? '' : ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';

const even = (n) => Math.round(n / 2) * 2;
const breathe = () => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
export class Stopped extends Error { constructor() { super('stopped'); this.name = 'Stopped'; } }

/* E: an engine already sized for the output. track: AudioBuffer or null. first: the way that
 * worked last time. Comes back with { blob, ext, way }. */
export async function saveVideo(E, track, { fps = 30, onprogress = () => {}, onretry = () => {}, signal = {}, first = 0, stall = 12000 } = {}) {
  if (E.dirty) E.build();
  for (let way = first; way < WAYS.length; way++) {
    const { size = 1, soft } = WAYS[way], cfg = await pickVideo(even(E.W * size), even(E.H * size), fps, soft); if (!cfg) continue;
    try { const out = await encode(E, track, cfg, { fps, onprogress, signal, stall }); if (await looksRight(out.blob, E)) return { ...out, way }; throw new Error('it came out wrong'); } catch (e) { if (e instanceof Stopped) throw e; console.warn(`video, way ${way}: ${e.message}`); onretry(); onprogress(0); }
  }
  return { ...(await record(E, track, { fps, onprogress, signal })), way: WAYS.length };
}
async function encode(E, track, cfg, { fps, onprogress, signal, stall }) {
  const W = cfg.width, H = cfg.height, page = W === E.W ? null : makeCanvas(W, H), pen = page && page.getContext('2d'); if (pen) pen.imageSmoothingQuality = 'high';
  const frames = Math.round(E.duration * fps), dt = 1e6 / fps;
  const mux = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory', firstTimestampBehavior: 'offset', video: { codec: 'avc', width: W, height: H, frameRate: fps }, ...(track ? { audio: { codec: 'aac', numberOfChannels: 2, sampleRate: track.sampleRate } } : {}) });
  let bad = null, came = 0, last = performance.now();
  const enc = new VideoEncoder({ output: (c, m) => { came++; last = performance.now(); try { mux.addVideoChunk(c, m); } catch (e) { bad = e; } }, error: (e) => { bad = e; } });
  enc.configure(cfg); const stuck = () => performance.now() - last > stall && !document.hidden, seen = () => { last = performance.now(); }; document.addEventListener('visibilitychange', seen);
  try {
    if (track) await addSound(mux, track, signal);
    for (let i = 0; i < frames; i++) {
      if (signal.stop) throw new Stopped();
      if (bad) throw bad;
      E.drawSmooth ? E.drawSmooth(i / fps, 1 / fps) : E.draw(i / fps);
      if (pen) pen.drawImage(E.out, 0, 0, W, H);
      const f = new VideoFrame(page || E.out, { timestamp: Math.round(i * dt), duration: Math.round(dt) });
      try { enc.encode(f, { keyFrame: i % (fps * 2) === 0 }); } finally { f.close(); }
      if (enc.encodeQueueSize <= 3) last = performance.now();
      while (enc.encodeQueueSize > 3 && !bad) { await wait(4); if (signal.stop) throw new Stopped(); if (stuck()) throw new Error('the encoder stopped answering'); }
      if (i % 2 === 0) { onprogress(i / frames); await breathe(); }
    }
    last = performance.now(); let out = false; const end = enc.flush().then(() => { out = true; }, (e) => { bad = bad || e; }); while (!out && !bad) { await Promise.race([end, wait(200)]); if (signal.stop) throw new Stopped(); if (stuck()) throw new Error('the encoder never finished'); }
    if (bad) throw bad; if (came < frames * 0.9) throw new Error(`only ${came} of ${frames} frames came back`);
  } finally { document.removeEventListener('visibilitychange', seen); if (enc.state !== 'closed') enc.close(); }
  mux.finalize(); onprogress(1);
  return { blob: new Blob([mux.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
}

// Opens the finished file and looks at it: does it play, and is it the picture that was drawn?
// It only says no when it's sure. A good video thrown away costs him minutes, so one still moment
// that matches is enough, and a phone that won't say (some don't load video in the background)
// gets the benefit of the doubt.
export async function looksRight(blob, E) {
  const v = document.createElement('video'), u = URL.createObjectURL(blob), g = E.segs[0], calm = [g ? g.r0 * 0.75 : 0.5, E.duration - 0.35, E.duration * 0.5]; v.muted = true; v.playsInline = true; v.preload = 'auto';
  const on = (name, ms) => new Promise((ok) => { const done = (x) => { clearTimeout(n); ok(x); }, n = setTimeout(() => done('late'), ms); v.addEventListener(name, () => done('yes'), { once: true }); v.addEventListener('error', () => done('no'), { once: true }); });
  const tiny = (x) => { const c = makeCanvas(24, 24), p = c.getContext('2d', { willReadFrequently: true }); p.imageSmoothingQuality = 'high'; p.drawImage(x, 0, 0, 24, 24); return p.getImageData(0, 0, 24, 24).data; };
  const gap = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (i % 4 !== 3) n += Math.abs(a[i] - b[i]); return n / (24 * 24 * 3); };
  try {
    const open = on('loadeddata', 6000); v.src = u; const r = await open; if (r !== 'yes') return r === 'late'; if (Math.abs(v.duration - E.duration) > 1.5) return false;
    looksRight.off = [];
    for (const t of calm) {
      const seek = on('seeked', 5000); v.currentTime = t; const s = await seek; if (s !== 'yes') return s === 'late'; const b = tiny(v);
      const near = Math.min(...[-1, 0, 1].map((k) => { E.draw(Math.max(0, v.currentTime + k / 30)); return gap(tiny(E.out), b); })); looksRight.off.push(+near.toFixed(1)); if (near < 20) return true;
    }
    return false;
  } catch (e) { return true; } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
}

async function addSound(mux, track, signal) {
  const L = track.getChannelData(0), R = track.numberOfChannels > 1 ? track.getChannelData(1) : L, n = L.length, sr = track.sampleRate;
  if (await nativeAac()) try {
    let bad = null; const got = [], a = new AudioEncoder({ output: (c, m) => got.push([c, m]), error: (e) => { bad = e; } });
    a.configure({ codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: 2, bitrate: 192000 });
    for (let i = 0; i < n; i += 4096) {
      if (signal.stop) { a.close(); throw new Stopped(); } if (bad) throw bad;
      const k = Math.min(4096, n - i), d = new Float32Array(k * 2); d.set(L.subarray(i, i + k), 0); d.set(R.subarray(i, i + k), k);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(i / sr * 1e6), data: d }); try { a.encode(ad); } finally { ad.close(); }
      if (a.encodeQueueSize > 20) await wait(2);
    }
    await Promise.race([a.flush(), wait(15000).then(() => { throw new Error('it never finished'); })]); if (bad) throw bad; a.close();
    if (!got.length) throw new Error('nothing came back'); got.forEach(([c, m]) => mux.addAudioChunk(c, m)); return;
  } catch (e) { if (e instanceof Stopped) throw e; console.warn('sound, the phone\'s own encoder: ' + e.message); }
  // No sound encoder in this browser, or one that doesn't work: load ours. About a megabyte, once, kept offline after.
  const w = new Worker(new URL('../lib/aac-encoder.worker.js', import.meta.url)); let id = 0; const waiting = new Map();
  w.onmessage = (e) => { const p = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.success) p.ok(e.data.data); else p.no(new Error('aac ' + e.data.error)); };
  w.onerror = (e) => { waiting.forEach((p) => p.no(new Error('aac ' + (e.message || 'worker')))); waiting.clear(); };
  const ask = (type, data, tr = []) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); w.postMessage({ id, command: { type, data } }, tr); });
  try {
    const { ctx, frameSize, extradata } = await ask('init', { numberOfChannels: 2, sampleRate: sr, bitrate: 192000 });
    let meta = { decoderConfig: { codec: 'mp4a.40.2', numberOfChannels: 2, sampleRate: sr, description: new Uint8Array(extradata) } };
    // the encoder starts one block early to warm up; the file has to start at zero
    const put = (ps) => ps.forEach((p) => { if (p.pts < 0) return; mux.addAudioChunkRaw(new Uint8Array(p.encodedData), 'key', Math.round(p.pts / sr * 1e6), Math.round(p.duration / sr * 1e6), meta); meta = undefined; });
    const jobs = [];
    for (let i = 0; i < n; i += frameSize) {
      const d = new Float32Array(frameSize * 2), k = Math.min(frameSize, n - i); for (let j = 0; j < k; j++) { d[j * 2] = L[i + j]; d[j * 2 + 1] = R[i + j]; }
      jobs.push(ask('encode', { ctx, audioData: d.buffer, timestamp: i }, [d.buffer]));
      if (jobs.length > 60) { for (const r of await Promise.all(jobs.splice(0))) put(r.packets); if (signal.stop) throw new Stopped(); }
    }
    for (const r of await Promise.all(jobs)) put(r.packets);
    put((await ask('flush', { ctx })).packets);
  } finally { w.terminate(); }
}

// Last resort: film the canvas as it plays. Takes as long as the reel lasts.
async function record(E, track, { fps, onprogress, signal }) {
  const type = recorderType(); if (!type) throw new Error('no-encoder');
  const stream = E.out.captureStream(fps); let ac, src;
  if (track) { ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume(); const d = ac.createMediaStreamDestination(); src = ac.createBufferSource(); src.buffer = track; src.connect(d); d.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); }
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6, audioBitsPerSecond: 192000 }), parts = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const done = new Promise((ok) => { rec.onstop = ok; });
  E.draw(0); rec.start(500); if (src) src.start(); const t0 = performance.now();
  await new Promise((ok) => { const step = () => { const t = (performance.now() - t0) / 1000; if (signal.stop || t >= E.duration) return ok(); E.draw(t); onprogress(clamp(t / E.duration)); requestAnimationFrame(step); }; step(); });
  rec.stop(); await done; if (ac) ac.close(); if (signal.stop) throw new Stopped(); onprogress(1);
  const mp4 = type.startsWith('video/mp4'); return { blob: new Blob(parts, { type: mp4 ? 'video/mp4' : 'video/webm' }), ext: mp4 ? 'mp4' : 'webm', odd: !type.includes('avc1') };
}

export const toJpeg = (c, q = 0.93) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
export { makeCanvas };
