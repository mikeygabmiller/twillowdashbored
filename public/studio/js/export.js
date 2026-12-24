// Turns a reel into a file his phone can post. Uses the phone's own video chip where it
// can (a ten second reel takes well under a minute) and never uploads anything.
import { clamp, wait, makeCanvas } from './util.js';
import { Muxer, ArrayBufferTarget } from '../lib/mp4-muxer.mjs';

const AVC = ['avc1.640028', 'avc1.640029', 'avc1.64002a', 'avc1.4d0028', 'avc1.42e028', 'avc1.42e01f'];

async function pickVideo(w, h, fps) {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of AVC) {
    const c = { codec, width: w, height: h, framerate: fps, bitrate: Math.round(w * h * fps * 0.22), bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } };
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
  const v = await pickVideo(1080, 1920, 30);
  if (v) return { kind: 'mp4', codec: v.codec };
  const t = recorderType(); return t ? { kind: 'record', type: t } : { kind: 'none' };
}
const recorderType = () => typeof MediaRecorder === 'undefined' ? '' : ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';

const breathe = () => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
export class Stopped extends Error { constructor() { super('stopped'); this.name = 'Stopped'; } }

/* E: an engine already sized for the output. track: AudioBuffer or null. */
export async function saveVideo(E, track, { fps = 30, onprogress = () => {}, signal = {}, codec } = {}) {
  if (E.dirty) E.build();
  const W = E.W, H = E.H, cfg = codec === 'record' ? null : await pickVideo(W, H, fps);
  if (!cfg) return record(E, track, { fps, onprogress, signal });
  const frames = Math.round(E.duration * fps), dt = 1e6 / fps;
  const mux = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory', firstTimestampBehavior: 'offset', video: { codec: 'avc', width: W, height: H, frameRate: fps }, ...(track ? { audio: { codec: 'aac', numberOfChannels: 2, sampleRate: track.sampleRate } } : {}) });
  let bad = null;
  const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => { bad = e; } });
  enc.configure(cfg);
  try {
    if (track) await addSound(mux, track, signal);
    for (let i = 0; i < frames; i++) {
      if (signal.stop) throw new Stopped();
      if (bad) throw bad;
      E.drawSmooth ? E.drawSmooth(i / fps, 1 / fps) : E.draw(i / fps);
      const f = new VideoFrame(E.out, { timestamp: Math.round(i * dt), duration: Math.round(dt) });
      enc.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close();
      while (enc.encodeQueueSize > 3 && !bad) await wait(4);
      if (i % 2 === 0) { onprogress(i / frames); await breathe(); }
    }
    await enc.flush(); if (bad) throw bad;
  } finally { if (enc.state !== 'closed') enc.close(); }
  mux.finalize(); onprogress(1);
  return { blob: new Blob([mux.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
}

async function addSound(mux, track, signal) {
  const L = track.getChannelData(0), R = track.numberOfChannels > 1 ? track.getChannelData(1) : L, n = L.length, sr = track.sampleRate;
  if (await nativeAac()) {
    let bad = null; const a = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: (e) => { bad = e; } });
    a.configure({ codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: 2, bitrate: 192000 });
    for (let i = 0; i < n; i += 4096) {
      if (signal.stop) { a.close(); throw new Stopped(); }
      const k = Math.min(4096, n - i), d = new Float32Array(k * 2); d.set(L.subarray(i, i + k), 0); d.set(R.subarray(i, i + k), k);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(i / sr * 1e6), data: d }); a.encode(ad); ad.close();
      if (a.encodeQueueSize > 20) await wait(2);
    }
    await a.flush(); a.close(); if (bad) throw bad;
    return;
  }
  // No sound encoder in this browser: load ours. About a megabyte, once, kept offline after.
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
  const mp4 = type.startsWith('video/mp4'); return { blob: new Blob(parts, { type: mp4 ? 'video/mp4' : 'video/webm' }), ext: mp4 ? 'mp4' : 'webm' };
}

export const toJpeg = (c, q = 0.93) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
export { makeCanvas };
