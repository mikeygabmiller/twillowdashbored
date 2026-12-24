// Turns a job (pairs of photos plus a few choices) into a reel. Nothing here keeps
// state between frames: draw(t) always gives the same picture for the same t. That's
// what lets the phone preview small and fast, then export full size and identical.
import { clamp, lerp, inv, smooth, step, outCubic, outQuint, outBack, inCubic, inOutCubic, inOutSine, rng, hash, makeCanvas } from './util.js';
import { compile, setU, texture, makeNoise, makeFoam } from './gl.js';
import { VS_FULL, VS_MESH, FS_BAKE, SURF, VS_BOX, FS_JET, VS_BIT, FS_BIT } from './shaders.js';
import { plan, poseAt, newMap, sweepDisc, finishMap, soften, REACH, NEVER } from './tools.js';
import * as art from './art.js';
import { where, matchLight } from './align.js';
import { phrases, readTimes, speakTimes, PEEK, looksBack, READ } from './say.js';

export const FORMATS = {
  '9:16': { w: 1080, h: 1920, name: 'Reel' },
  '4:5': { w: 1080, h: 1350, name: 'Post' },
  '1:1': { w: 1080, h: 1080, name: 'Square' },
  '4:3': { w: 1440, h: 1080, name: 'Google' },
};
export const DEFAULT_REEL = {
  format: '9:16', tool: 'spray', speed: 1, hook: '', note: '', tape: 'blue',
  labels: true, end: true, review: null, sound: true, beat: 'none', gleam: true, tint: false, seed: 7, hand: null,
  say: '', sayOn: true, voice: null,                       // words along the bottom, and his voice: { at, dur, marks }
};

// A reel of several spots moves quicker the more there are, so six still fit in about 25 seconds.
const PACE = [1, 1.25, 1.38, 1.5, 1.62, 1.72];
const TILT = 0.011;                                       // nobody lays tape dead straight

export class Engine {
  constructor(out) {
    this.out = out; this.ctx = out.getContext('2d', { alpha: false });
    this.glc = makeCanvas(16, 16);
    const gl = this.gl = this.glc.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no-webgl');
    this.glc.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; if (this.onlost) this.onlost(); });
    this.vao0 = gl.createVertexArray();
    this.progs = {}; this.pairs = []; this.reel = { ...DEFAULT_REEL };
    this.noise = makeNoise(gl);
    this.bake = compile(gl, VS_MESH, FS_BAKE); this.initMesh();
    this.jet = compile(gl, VS_BOX, FS_JET);
    this.bits = compile(gl, VS_BIT, FS_BIT);
    this.initBits();
    this.logo = null; this.W = 0;
    this.size(out.width, out.height);
  }

  size(w, h) {
    if (this.W === w && this.H === h) return;
    this.W = w; this.H = h; this.out.width = w; this.out.height = h; this.glc.width = w; this.glc.height = h;
    this.k = Math.sqrt((w * h) / (1080 * 1920)); this.ctx.fillStyle = '#dfe4e8'; this.ctx.fillRect(0, 0, w, h);   // never a flash of black
    this.dirty = true;
  }

  prog(id) { return this.progs[id] || (this.progs[id] = compile(this.gl, VS_FULL, SURF[id])); }

  initBits() {
    const gl = this.gl, MAX = this.MAX = 900;
    this.bitData = new Float32Array(MAX * 11); this.bitBuf = gl.createBuffer(); this.vaoB = gl.createVertexArray();
    gl.bindVertexArray(this.vaoB); gl.bindBuffer(gl.ARRAY_BUFFER, this.bitBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.bitData.byteLength, gl.DYNAMIC_DRAW);
    [[0, 4, 0], [1, 4, 16], [2, 3, 32]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 44, o); gl.vertexAttribDivisor(l, 1); });
    gl.bindVertexArray(null);
  }

  initMesh() {
    const gl = this.gl, n = this.meshN = 56, ix = new Uint16Array(n * n * 6); let k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; ix.set([a, c, b, b, c, d], k); k += 6; }
    this.meshV = new Float32Array((n + 1) * (n + 1) * 4); this.vaoM = gl.createVertexArray(); this.meshB = gl.createBuffer(); const ib = gl.createBuffer();
    gl.bindVertexArray(this.vaoM); gl.bindBuffer(gl.ARRAY_BUFFER, this.meshB); gl.bufferData(gl.ARRAY_BUFFER, this.meshV.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
  }
  bakeOne(tex, map, gain, sat, w, h) {
    const gl = this.gl, n = this.meshN, v = this.meshV;
    for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i / n, y = j / n, [a, b] = map(x, y); v[k++] = x; v[k++] = y; v[k++] = a; v[k++] = b; }
    this.glc.width = w; this.glc.height = h; gl.viewport(0, 0, w, h); gl.disable(gl.BLEND);
    gl.useProgram(this.bake.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.bindVertexArray(this.vaoM); gl.bindBuffer(gl.ARRAY_BUFFER, this.meshB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, v);
    setU(gl, this.bake, { uSrc: 0, uGain: gain, uSat: sat });
    gl.drawElements(gl.TRIANGLES, n * n * 6, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(null);
    const c = makeCanvas(w, h); c.getContext('2d', { willReadFrequently: w < 200 }).drawImage(this.glc, 0, 0); return c;
  }

  /* ---- photos ---------------------------------------------------------- */
  // p: { before, after, fit: {H, net, safe} from align.js, light: 0-1, focus }.
  // `max` caps the working size: small for the phone's preview, full for the video.
  addPair(p, max = 1600) {
    const gl = this.gl, sw = p.before.width || p.before.videoWidth, sh = p.before.height || p.before.videoHeight;
    const s = Math.min(1, max / Math.max(sw, sh)), w = Math.round(sw * s), h = Math.round(sh * s), fit = p.fit || {};
    const rt = { w, h, asp: w / h, safe: fit.safe || { x0: 0, y0: 0, x1: 1, y1: 1 }, src: p };
    const same = (x, y) => [x, y], aw = p.after.width / p.after.height, k = aw / rt.asp;
    // no fit worked out: centre it, cropped rather than squashed
    const cover = (x, y) => k > 1 ? [(x - 0.5) / k + 0.5, y] : [x, (y - 0.5) * k + 0.5];
    const mapA = fit.H ? (x, y) => where(fit.H, fit.net, x, y) : cover;
    const tb = texture(gl, p.before, { mip: true }), ta = texture(gl, p.after, { mip: true }), one = [1, 1, 1];
    let gb = one, ga = one;
    const light = p.light === undefined ? 1 : p.light;
    if (light > 0 && fit.H) {
      const q = 96, lw = rt.asp >= 1 ? q : Math.round(q * rt.asp), lh = rt.asp >= 1 ? Math.round(q / rt.asp) : q, S = rt.safe;
      const cut = (c) => { const x = Math.ceil(S.x0 * lw), y = Math.ceil(S.y0 * lh); return c.getContext('2d').getImageData(x, y, Math.max(1, Math.floor(S.x1 * lw) - x), Math.max(1, Math.floor(S.y1 * lh) - y)).data; };
      const L = matchLight(cut(this.bakeOne(tb, same, one, 1, lw, lh)), cut(this.bakeOne(ta, mapA, one, 1, lw, lh)));
      gb = L.b.gain.map((v) => lerp(1, v, light)); ga = L.a.gain.map((v) => lerp(1, v, light));
    }
    const cb = this.bakeOne(tb, same, gb, 1, w, h), ca = this.bakeOne(ta, mapA, ga, 1, w, h);
    gl.deleteTexture(tb); gl.deleteTexture(ta);
    rt.gains = [gb, ga];
    rt.b = { c: cb, t: texture(gl, cb, { mip: true }) }; rt.a = { c: ca, t: texture(gl, ca, { mip: true }) };
    this.glc.width = this.W; this.glc.height = this.H;
    Object.assign(rt, readPair(rt));
    if (p.focus) rt.focus = p.focus;
    this.pairs.push(rt); this.dirty = true;
    return rt;
  }
  clearPairs() {
    this.pairs.forEach((r) => { this.gl.deleteTexture(r.b.t); this.gl.deleteTexture(r.a.t); if (r.mapTex) this.gl.deleteTexture(r.mapTex); });
    this.pairs = []; this.dirty = true;
  }

  // Give the graphics memory back now rather than whenever the browser gets round to it.
  dispose() { this.onlost = null; this.clearPairs(); const x = this.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); this.glc.width = this.glc.height = 1; }

  set(reel) { Object.assign(this.reel, reel); this.dirty = true; }

  /* ---- timeline -------------------------------------------------------- */
  build() {
    const gl = this.gl, R = this.reel, ao = this.W / this.H;
    let t = 0; const N = this.pairs.length, quick = PACE[Math.min(N, PACE.length) - 1] || 1;
    // The reel lasts as long as the words do. A tip to read slows the wash a little, so there's
    // something moving behind it; his voice doesn't, because he timed himself to the picture.
    const list = R.say && R.sayOn !== false && !R.live ? phrases(R.say) : [], voice = !R.live && R.voice && R.voice.marks && R.voice.marks.length ? R.voice : null;
    const slow = list.length && !voice && N === 1 ? clamp((1.85 + readTimes(list, 0)[list.length - 1].t1) / 6.2, 1, 1.3) : 1, pace = R.speed * quick / slow;
    this.segs = this.pairs.map((rt, i) => {
      const S = { x0: rt.safe.x0 * rt.asp, x1: rt.safe.x1 * rt.asp, y0: rt.safe.y0, y1: rt.safe.y1 };
      const sw = S.x1 - S.x0, sh = S.y1 - S.y0;
      const vh = sw / sh > ao ? sh : sw / ao, vw = vh * ao;
      const { x: fx, y: fy } = bestView(rt, S, vw, vh);
      // Working out the tool's path is the slow part, so it's only done again when something it depends on changes.
      const tool = rt.src.tool || R.tool, hand = i === 0 || !R.hand ? (rt.src.hand || R.hand) : null, key = [tool, vw, vh, R.seed + i * 31, pace, fx].join();
      if (!rt.plan || rt.plan.key !== key || rt.plan.hand !== hand) {
        rt.plan = { key, hand, pl: plan(tool, { asp: rt.asp, S, vw, vh, seed: R.seed + i * 31, speed: pace, hand, cx: fx }) }; const m = rt.plan.pl.map;
        if (rt.mapTex) gl.deleteTexture(rt.mapTex); rt.mapTex = texture(gl, { data: m.data, times: true, w: m.w, h: m.h });
      }
      const pl = rt.plan.pl;
      const first = i === 0, last = i === this.pairs.length - 1;
      const lead = first ? (R.hook ? 1.55 : 1.0) : N > 3 ? 0.46 : pl.wide ? 0.85 : 0.55;   // a wide shot needs a moment to be seen before the camera moves off
      const r0 = t + lead + pl.pre * 0.82, r1 = r0 + pl.dur, t1 = r1 + (last ? 1.35 : N > 3 ? 0.78 : pl.wide ? 1.3 : 0.95);
      const seg = { i, rt, S, vw, vh, fx, fy, pl, tool, pace, name: rt.src.name || '', noteAt: 0.34, hold: 0, peeks: [], t0: t, lay: t + lead - pl.pre * 0.18, r0, r1, t1, first, last };
      t = t1; return seg;
    });
    if (!this.noise.foam && this.segs.some((x) => x.tool === 'foam')) this.noise.foam = makeFoam(gl);   // here, so it never holds up a frame
    this.caps = [];
    if (N) {
      const f = this.segs[0], z = this.segs[N - 1]; if (list.length) this.caps = voice ? speakTimes(list, voice.marks) : readTimes(list, f.lay + 0.16);
      const read = this.caps.length ? this.caps[this.caps.length - 1].t1 : 0, said = Math.max(read, voice ? voice.marks[voice.marks.length - 1][1] + 0.3 : 0);
      z.noteAt = Math.max(0.34, said - z.r1 + 0.05); if (said) z.t1 = Math.max(z.t1, said + (R.note ? 1.3 : 0.2)); if (R.live) z.t1 = z.r1 + 120;
      z.hold = Math.max(0, z.t1 - z.r1 - 1.35); t = z.t1;
      if (said || R.live) z.peeks = looksBack(z.r1, R.note && said ? said - 0.1 : z.t1 - 0.45);
    }
    const card = R.end && N && R.review ? this.reviewSpot(N) : null;
    this.wall = R.end && N ? { t0: t, t1: t + Math.max(N > 4 ? 3.3 : 2.9, card ? card.at + 1.25 + R.review.text.length / READ : 0), card, split: N > 4 || (!!card && N > 1) } : null;
    if (this.wall) t = this.wall.t1;
    this.duration = t; this.dirty = false; this.grid = null;
    return this.segs;
  }
  // The moment that makes the best cover: words on, everything dirty.
  get coverTime() { return 0; }

  /* ---- camera ---------------------------------------------------------- */
  cam(sg, t) {
    if (sg.fixed) return sg.fixed;
    const { rt, pl, S, vw, vh, fx, fy, r0, r1, t0 } = sg, u = t - r0;
    const f0 = pl.follow(0), f = pl.follow(clamp(u, 0, pl.dur));
    const push = inv(t0, sg.lay, t);                       // drift while the mess sinks in
    let x, y, z;
    if (t < r0) {
      const go = pl.wide ? inOutCubic(inv(lerp(t0, sg.lay, 0.45), r0, t)) : inOutSine(inv(t0, r0, t));
      x = lerp(fx, f0[0], go); y = lerp(fy, f0[1], go * 0.35); z = lerp(1.10, 1.02, smooth(push * 0.6 + go * 0.4));
    } else {
      const k = smooth(u / 0.5);
      x = f[0]; y = lerp(lerp(fy, f0[1], 0.35), f[1], 0.35 * k); z = lerp(1.02, 1.0, k);
    }
    // Settle back on the best view, so "After" shows what changed and not wherever the tool ran out.
    if (t > r1) { const span = clamp(sg.t1 - r1 - 0.1, 0.65, 1.5), e = inOutSine((t - r1) / span); x = lerp(x, fx, e * (pl.wide ? lerp(0.5, 1, inv(0.65, 1.25, span)) : 0.8)); y = lerp(y, fy, e * 0.7); z = lerp(z, 1.075, e); }
    // Still talking: lean in on one dirty spot after another. Each sits left of the middle, which is
    // the side the tape uncovers.
    if (sg.peeks && sg.peeks.length) {
      sg.peeks.forEach((p, i) => { const e = inOutSine((t - p.t0 + 1.15) / 1.45); if (e <= 0) return; const q = rt.spots[i % rt.spots.length], zz = [1.30, 1.42, 1.34][i % 3]; x = lerp(x, q.x * rt.asp + 0.20 * vw / zz, e); y = lerp(y, q.y, e); z = lerp(z, zz * (1 + 0.03 * Math.min(1, Math.max(0, t - p.t0) / 4.9)), e); });
    } else if (sg.hold > 0.2 && t > r1 + 0.8) { const far = Math.min(1, sg.hold / 4), e = inOutSine((t - r1 - 0.8) / Math.min(16, sg.hold + 1.2)) * far; x = lerp(x, rt.spots[0].x * rt.asp, e); y = lerp(y, rt.spots[0].y, e); z = lerp(z, 1.36, e); }
    const w = vw / z, h = vh / z;
    x = clamp(x, S.x0 + w / 2, S.x1 - w / 2); y = clamp(y, S.y0 + h / 2, S.y1 - h / 2);
    return { x, y, w, h, z };
  }

  /* ---- a frame --------------------------------------------------------- */
  draw(t) {
    if (this.dirty) this.build();
    if (!this.segs.length) return;
    t = clamp(t, 0, this.duration);
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (this.wall && t >= this.wall.t0) return this.drawWall(t);
    const sg = this.segs.find((s) => t < s.t1) || this.segs[this.segs.length - 1];
    this.scene(sg, t);
    // whip across to the next spot
    if (!sg.last && t > sg.t1 - 0.20) this.smear(inv(sg.t1 - 0.20, sg.t1, t), 1);
    else if (!sg.first && t < sg.t0 + 0.24) this.smear(1 - outCubic((t - sg.t0) / 0.24), -1);
    if (this.caps.length) this.caption(t);
  }

  // One phrase at a time, above where Instagram puts its own words.
  caption(t) {
    const i = this.caps.findIndex((x) => t >= x.t0 && t < x.t1); if (i < 0) return;
    const { ctx, W, H, k } = this, c = this.caps[i], before = this.caps[i - 1], after = this.caps[i + 1], a = inv(c.t0, c.t0 + 0.11, t);
    const fade = before && before.t1 >= c.t0 - 0.02 ? 1 : smooth(a), out = after && after.t0 <= c.t1 + 0.02 ? 0 : smooth(inv(c.t1 - 0.12, c.t1, t));
    art.put(ctx, art.strip(c.text, 76, k, W * 0.80), W / 2, H * (H / W > 1.5 ? 0.725 : 0.86) + (1 - outCubic(a)) * 14 * k, { a: fade * (1 - out) });
  }

  // The frame and its mirror image side by side, dragged past, so there's never an empty edge.
  // Squashed sideways and stretched back out first: that's the blur, and it has no comb lines in it.
  smear(a, dir) {
    if (a <= 0.01) return;
    const { ctx, W, H } = this, n = 6, e = inCubic(a), sw = Math.max(20, Math.round(W / (1 + a * 26)));
    const c = this.tmp || (this.tmp = makeCanvas(8, 8)); if (c.width !== sw * 2 || c.height !== H) { c.width = sw * 2; c.height = H; }
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.setTransform(1, 0, 0, 1, dir > 0 ? 0 : sw, 0); g.drawImage(this.out, 0, 0, sw, H);
    g.setTransform(-1, 0, 0, 1, dir > 0 ? 2 * sw : sw, 0); g.drawImage(this.out, 0, 0, sw, H);
    ctx.save(); ctx.imageSmoothingQuality = 'high';
    for (let i = 0; i < n; i++) { ctx.globalAlpha = 1 / (i + 1); ctx.drawImage(c, (dir > 0 ? 0 : -W) - dir * W * Math.min(0.999, e * 0.62 + (i / n) * a * 0.24), 0, W * 2, H); }
    ctx.globalAlpha = e * 0.26; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore();
  }

  scene(sg, t) {
    const { gl, ctx, W, H, k, reel: R } = this, { rt, pl, tool } = sg, now = t - sg.r0;
    if (tool === 'snap') return this.snap(sg, t);
    const cam = this.cam(sg, t), P = H / cam.h;           // px per photo height
    const px = (x, y) => [(x - cam.x) * P + W / 2, (y - cam.y) * P + H / 2];
    const id = { tape: 'plain', slide: 'plain' }[tool] || tool;
    const pr = this.prog(id), pose = poseAt(pl.path, clamp(now, 0, pl.dur));
    const lay = sg.lay, foamT = tool === 'foam' ? (t - lay) / 1.28 * (sg.pace || R.speed) : (t - lay) / 0.55;
    const u = {
      uFlip: 1, uB: 0, uA: 1, uT: 2, uNA: 3, uNB: 4, uTs: [pl.map.w, pl.map.h],
      uCam: [cam.w / rt.asp, 0, (cam.x - cam.w / 2) / rt.asp, 0, cam.h, cam.y - cam.h / 2, 0, 0, 1],
      uNow: now, uAsp: rt.asp, uDur: pl.dur, uClock: t, uRes: [W, H], uDirt: rt.dirt,
      uGleam: R.gleam ? inv(sg.r1 + 0.12, sg.r1 + 1.05, t) : 0, uFoam: foamT, uTint: R.tint ? 1 : 0,
      uTool: [pose.x, pose.y, 0, (R.seed % 97) / 97], uHead: [0, 0, 0, 0], uTool2: pl.nap ? [...pl.nap, 0] : [0, 0, 1, 0],
    };
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.bindVertexArray(this.vao0);
    [rt.b.t, rt.a.t, rt.mapTex, this.noise.a, this.noise.b].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    if (tool === 'foam') { gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.noise.foam); u.uNF = 6; }
    const on = now > -0.05 && now < pl.dur + 0.04 && pose.on ? 1 : 0;
    if (tool === 'spray' || tool === 'foam') {
      const C = px(pose.x, pose.y), w = this.wandAt(C, now, pl.dur), tg = pl.hand ? [w.d[1], -w.d[0]] : [Math.cos(pose.ang), Math.sin(pose.ang)];
      u.uTool2 = [tg[0], tg[1], pl.brush.hw, on * smooth(inv(-0.05, 0.05, now)) * (1 - smooth(inv(pl.dur - 0.03, pl.dur + 0.04, now)))];
    }
    if (tool === 'extract') { const h = this.headAt(pl, pose, now, cam); u.uTool[2] = pose.ang; u.uHead = [h.hw, h.off, h.flow, h.on ? 1 : 0]; }
    if (tool === 'steam') {
      const was = (d) => { const q = poseAt(pl.path, clamp(now - d, 0, pl.dur)), v = now - d; return [q, (q.on ? 1 : 0) * smooth(inv(-0.02, 0.14, v)) * (1 - smooth(inv(pl.dur - 0.02, pl.dur + 0.14, v)))]; };
      const [, w0] = was(0), [q1, w1] = was(0.20), [q2, w2] = was(0.48);
      u.uHead = [q1.x, q1.y, q2.x, q2.y]; u.uTool2 = [pl.brush.r, w1, w2, w0];
    }
    if (tool === 'peel') Object.assign(u, this.peelU(sg, now, cam));
    if (tool === 'slide') u.uNow = 0;
    gl.useProgram(pr.p); setU(gl, pr, u); gl.drawArrays(gl.TRIANGLES, 0, 3);

    const st = { sg, t, now, cam, P, px, pose, pl, rt, on };
    this.bitN = 0;
    const T = this['fx_' + tool]; if (T) T.call(this, st);
    if (this.bitN) this.flushBits();
    ctx.drawImage(this.glc, 0, 0);
    if (st.over) st.over();
    this.peek(sg, t, cam);
    if (!sg.live) this.words(sg, t, k);
  }

  /* ---- washing it by hand ------------------------------------------------
   * The same drawing as the reel, except the path is still being made while it plays.
   * The canvas shows everything both photos share, so there's nothing he can't reach. */
  hand(i = 0) {
    const gl = this.gl, rt = this.pairs[i], id = rt.src.tool || this.reel.tool, S = { x0: rt.safe.x0 * rt.asp, x1: rt.safe.x1 * rt.asp, y0: rt.safe.y0, y1: rt.safe.y1 };
    const w = S.x1 - S.x0, h = S.y1 - S.y0, fixed = { x: (S.x0 + S.x1) / 2, y: (S.y0 + S.y1) / 2, w, h, z: 1 }, r = REACH[id] * Math.min(1, h), map = newMap(rt.asp);
    soften(map, id);
    const pre = id === 'foam' ? 1.45 : id === 'squeegee' || id === 'extract' ? 0.5 : 0.1, home = { t: -9, x: S.x1 - w * 0.1, y: S.y1 + h * 0.6, ang: 0, on: 0, lift: 1 };
    if (rt.mapTex) gl.deleteTexture(rt.mapTex); rt.mapTex = texture(gl, { data: map.data, times: true, w: map.w, h: map.h }); rt.plan = null;
    const pl = { id, hand: true, pre, dur: 1e6, path: [home], brush: { kind: 'disc', r, hw: r }, map, wide: false, follow: () => [fixed.x, fixed.y] };
    const sg = { i, rt, S, vw: w, vh: h, fx: fixed.x, fy: fixed.y, pl, t0: 0, lay: 0.05, r0: pre, r1: 1e6, t1: 1e6, first: true, last: true, live: true, fixed, tool: id, name: '' };
    const cells = []; for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) { const c = Math.floor((rt.safe.x0 + (x + 0.5) / 40 * (rt.safe.x1 - rt.safe.x0)) * map.w), q = Math.floor((rt.safe.y0 + (y + 0.5) / 40 * (rt.safe.y1 - rt.safe.y0)) * map.h); cells.push(q * map.w + c); }
    let ang = 0;
    const send = (y0, y1) => { const a = Math.max(0, Math.floor(y0 * map.h)), b = Math.min(map.h, Math.ceil(y1 * map.h)); if (b <= a) return; gl.bindTexture(gl.TEXTURE_2D, rt.mapTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, a, map.w, b - a, gl.RED, gl.FLOAT, map.data, a * map.w); };
    return {
      sg, S, pre,
      // x, y in the canvas, 0 to 1. `t` is seconds since it opened.
      at: (x, y) => [S.x0 + x * w, S.y0 + y * h],
      move: (x, y, on, t) => {
        const p = pl.path, q = p[p.length - 1], n = { t: Math.max(q.t + 1e-3, t - pre), x, y, on, lift: on ? 0 : q.lift || 0 }, dx = x - p[Math.max(0, p.length - 4)].x, dy = y - p[Math.max(0, p.length - 4)].y;
        if (on && q.on && Math.hypot(dx, dy) > 0.004) ang = lerp(ang, Math.atan2(dx * 0.35, 1) * -0.5, 0.2); n.ang = ang; p.push(n);
        if (on && q.on) { const o = r * (1 + map.edge) + 0.004; sweepDisc(map, q, n, r); send(Math.min(q.y, y) - o, Math.max(q.y, y) + o); }
      },
      done: () => { let n = 0; for (const c of cells) if (map.data[c] < NEVER) n++; return n / cells.length; },
      finish: (t) => { pl.dur = t - pre; sg.r1 = t; finishMap(map, pl.dur, S); send(0, 1); },
      draw: (t) => { const { ctx } = this; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.imageSmoothingQuality = 'high'; this.scene(sg, t); this.dirty = true; },
    };
  }

  /* ---- mist, drops, suds ------------------------------------------------ */
  bit(x, y, w, h, ang, al, kind, seed, c) {
    if (this.bitN >= this.MAX || al <= 0.004) return;
    const d = this.bitData, o = this.bitN++ * 11;
    d[o] = x; d[o + 1] = y; d[o + 2] = w; d[o + 3] = h; d[o + 4] = ang; d[o + 5] = al; d[o + 6] = kind; d[o + 7] = seed; d[o + 8] = c[0]; d[o + 9] = c[1]; d[o + 10] = c[2];
  }
  flushBits() {
    const gl = this.gl;
    gl.useProgram(this.bits.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vaoB); gl.bindBuffer(gl.ARRAY_BUFFER, this.bitBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.bitData.subarray(0, this.bitN * 11));
    setU(gl, this.bits, { uRes: [this.W, this.H], uFlip: 1, uNA: 3 });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.bitN);
    gl.bindVertexArray(this.vao0); gl.disable(gl.BLEND);
  }
  // Every particle born in the last `life` seconds, worked out from its number alone.
  each(t, rate, life, seed, fn) {
    const a = Math.ceil((t - life) * rate), b = Math.floor(t * rate);
    for (let i = a; i <= b; i++) { const born = i / rate, r = rng(Math.imul(i + 9176, 2654435761) ^ seed); fn(born, t - born, r, i); }
  }

  jetFan(tip, e1, e2, now, on, steam = 0) {
    const gl = this.gl, m = 40 * this.k;
    const xs = [tip[0], e1[0], e2[0]], ys = [tip[1], e1[1], e2[1]];
    const ex = (Math.abs(e1[0] - e2[0]) + Math.abs(e1[1] - e2[1])) * 0.2 + m;
    gl.useProgram(this.jet.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.vao0);
    setU(gl, this.jet, { uBox: [Math.min(...xs) - ex, Math.min(...ys) - ex, Math.max(...xs) + ex, Math.max(...ys) + ex], uRes: [this.W, this.H], uFlip: 1, uNA: 3, uTip: tip, uE1: e1, uE2: e2, uNow: now, uOn: on, uSteam: steam });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND);
  }

  // Where the lance sits for a given contact point: pivots from a hand low on the right.
  wandAt(C, t, dur, reach = 0.215, Q = [this.W * 0.94 + (C[0] - this.W / 2) * 0.42, this.H * 1.22 + (C[1] - this.H / 2) * 0.10]) {
    const { H } = this;
    const dx = Q[0] - C[0], dy = Q[1] - C[1], L = Math.hypot(dx, dy), d = [dx / L, dy / L];
    const come = outCubic((t + 0.42) / 0.40), leave = inCubic((t - dur - 0.02) / 0.34);
    const back = (1 - come + leave) * H * 0.75, gap = H * reach + back;
    return { tip: [C[0] + d[0] * gap, C[1] + d[1] * gap], ang: Math.atan2(dy, dx), d, vis: come > 0 && leave < 1 };
  }

  washFx(st, { mist = 150, drops = 230, foamy = 0 } = {}) {
    const { k, H } = this, { pl, px, P, now, pose } = st, hw = pl.brush.hw * P;
    const C = px(pose.x, pose.y), w = this.wandAt(C, now, pl.dur), tg = pl.hand ? [w.d[1], -w.d[0]] : [Math.cos(pose.ang), Math.sin(pose.ang)];
    const j = Math.sin(now * 91) * 1.6 * k * st.on; w.tip[0] += j; w.tip[1] += j * 0.6;
    if (st.on) this.jetFan(w.tip, [C[0] + tg[0] * hw, C[1] + tg[1] * hw], [C[0] - tg[0] * hw, C[1] - tg[1] * hw], now, 1);
    const white = [0.95, 0.97, 0.985], live = (b) => b > -0.05 && b < pl.dur;
    this.each(now, mist, 1.0, 3, (b, age, r) => {
      if (!live(b)) return; const p = poseAt(pl.path, b); if (!p.on) return;
      const c = px(p.x, p.y), a = pl.hand ? 0 : p.ang, q = r() * 2 - 1, side = r() < 0.5 ? -1 : 1, life = 0.55 + r() * 0.45, u = age / life; if (u >= 1) return;
      const v = (110 + r() * 420) * k * side, e = (1 - Math.exp(-3.4 * age)) / 3.4, sx = Math.cos(a), sy = Math.sin(a);
      const x = c[0] + sx * q * hw + -sy * v * e * (pl.hand ? 1.4 : 1), y = c[1] + sy * q * hw + sx * v * e - 46 * k * age;
      const s = (46 + r() * 90 + 190 * u) * k;
      this.bit(x, y, s, s, r() * 6, (0.30 + foamy * 0.1) * smooth(age / 0.06) * Math.pow(1 - u, 1.6), 0, r(), white);
    });
    this.each(now, drops, 0.6, 17, (b, age, r) => {
      if (!live(b)) return; const p = poseAt(pl.path, b); if (!p.on) return;
      const c = px(p.x, p.y), a = p.ang, q = r() * 2 - 1, life = 0.26 + r() * 0.32, u = age / life; if (u >= 1) return;
      const th = a + Math.PI / 2 + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 1.5, sp = (420 + r() * 1150) * k, vx = Math.cos(th) * sp, vy = Math.sin(th) * sp - 190 * k, g = 1900 * k;
      const x = c[0] + Math.cos(a) * q * hw + vx * age, y = c[1] + Math.sin(a) * q * hw + vy * age + 0.5 * g * age * age, wy = vy + g * age;
      const s = (1.5 + r() * r() * 3.6) * k, L = 1.4 + Math.hypot(vx, wy) / (330 * k);
      this.bit(x, y, s * L, s, Math.atan2(wy, vx), 0.95 * (1 - u * u), 1, r(), white);
    });
    if (!foamy) this.each(now, 46, 0.55, 29, (b, age, r) => {
      if (!live(b)) return; const p = poseAt(pl.path, b); if (!p.on) return;
      const c = px(p.x, p.y), a = p.ang, q = r() * 2 - 1, u = age / (0.32 + r() * 0.22); if (u >= 1) return;
      const th = a + Math.PI / 2 + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5), sp = (240 + r() * 760) * k;
      const x = c[0] + Math.cos(a) * q * hw + Math.cos(th) * sp * age, y = c[1] + Math.sin(a) * q * hw + Math.sin(th) * sp * age + 800 * k * age * age, s = (2.5 + r() * 6) * k;
      this.bit(x, y, s, s * (0.6 + r() * 0.4), r() * 6, 0.85 * (1 - u), 3, r(), st.rt.dirt.map((v) => v * 0.7));
    });
    st.over = () => {
      if (!w.vis) return;
      const { ctx, W } = this, img = art.drawWand(k), ex = w.tip[0] + Math.cos(w.ang) * 1470 * k, ey = w.tip[1] + Math.sin(w.ang) * 1470 * k;
      if (ey < H + 60 * k) art.drawHose(ctx, k * 0.62, ex, ey, w.ang, W * 0.90 + (C[0] - W / 2) * 0.2, H * 1.25);
      ctx.save(); ctx.translate(w.tip[0], w.tip[1]); ctx.rotate(w.ang);
      ctx.shadowColor = 'rgba(6,12,20,.45)'; ctx.shadowBlur = 30 * k; ctx.shadowOffsetX = 14 * k; ctx.shadowOffsetY = 34 * k;
      ctx.drawImage(img, -img.ox, -img.oy); ctx.restore();
    };
  }

  fx_spray(st) { this.washFx(st); }

  fx_foam(st) {
    const { k, W, H, reel: R } = this, { sg, t } = st, c = [0.95, 0.97, 1];
    // foam raining on ahead of the blanket
    const T = 1.28 / (sg.pace || R.speed);
    this.each(t - sg.lay, 120, 0.62, 41, (b, age, r) => {
      if (b < -0.1 || b > T) return; const u = age / (0.30 + r() * 0.30); if (u >= 1) return;
      const x = r() * W, y0 = H * (b / T * 1.18 - 0.10) + (r() - 0.35) * H * 0.16, s = (7 + r() * r() * 34) * k;
      this.bit(x, y0 - (1 - u) * (1 - u) * 260 * k, s, s * (1 + (1 - u) * 0.9), 0, 0.95 * smooth(u * 5) * (1 - smooth((u - 0.82) / 0.18)), 2, r(), c);
    });
    if (st.now > -0.45) this.washFx(st, { mist: 130, drops: 200, foamy: 1 });
  }

  fx_squeegee(st) {
    const { k, H } = this, { pl, px, P, now, pose } = st, hw = pl.brush.hw * P, C = px(pose.x, pose.y);
    const come = outCubic((now + 0.40) / 0.36), leave = inCubic((now - pl.dur) / 0.30), lift = pose.lift || 0;
    if (st.on) this.each(now, 70, 0.5, 51, (b, age, r) => {
      if (b < 0 || b > pl.dur) return; const p = poseAt(pl.path, b); if (!p.on) return;
      const c = px(p.x, p.y), u = age / (0.22 + r() * 0.2); if (u >= 1) return; const s = (2 + r() * 5) * k;
      this.bit(c[0] + (r() * 2 - 1) * hw, c[1] + (30 + r() * 60) * k + 700 * k * age * age, s, s * 1.5, 0, 0.8 * (1 - u), 1, r(), [0.93, 0.96, 1]);
    });
    st.over = () => {
      if (come <= 0 || leave >= 1) return;
      const { ctx, W } = this, img = art.drawSqueegee(hw, k), pole = art.drawPole(k), off = -(1 - come) * H * 0.5 + leave * H * 0.7, z = 1 + lift * 0.10, x = C[0], y = C[1] + off;
      ctx.save(); ctx.shadowColor = 'rgba(6,12,20,.42)'; ctx.shadowBlur = (16 + lift * 46) * k; ctx.shadowOffsetY = (14 + lift * 60) * k; ctx.shadowOffsetX = (12 + lift * 20) * k;
      ctx.save(); ctx.translate(x, y + 24 * k); ctx.rotate(Math.atan2(H * 1.62 - y, W * 0.68 + (x - W / 2) * 0.45 - x)); ctx.scale(z, z); ctx.drawImage(pole, 0, -pole.oy); ctx.restore();
      ctx.translate(x, y); ctx.rotate(pose.ang); ctx.scale(z, z); ctx.drawImage(img, -img.ox, -img.oy); ctx.restore();
    };
  }

  // Where the clear head is. The shader draws the head itself; the grip and hose go on top.
  headAt(pl, pose, now, cam) {
    const come = outCubic((now + 0.40) / 0.36), leave = inCubic((now - pl.dur) / 0.30), lift = pose.lift || 0;
    return { hw: pl.brush.hw * 1.02 * (1 + lift * 0.06), off: (-(1 - come) * 0.62 + leave * 0.95) * cam.h - lift * 0.02, flow: clamp(1 - lift * 0.8) * (now > pl.dur ? 0.35 : 1), on: come > 0 && leave < 1, lift };
  }
  fx_extract(st) {
    const { k, H, W } = this, { pl, px, P, now, pose, cam } = st, h = this.headAt(pl, pose, now, cam), C = px(pose.x, pose.y + h.off);
    st.over = () => {
      if (!h.on) return;
      const { ctx } = this, L = h.hw * 1.46 * P, nk = h.hw * P * 0.25, g = art.drawGrip(k * Math.max(0.9, nk / (70 * k))), a = pose.ang + Math.PI / 2;
      const nx = C[0] + Math.cos(a) * (L - 6 * k), ny = C[1] + Math.sin(a) * (L - 6 * k), tilt = a - 0.10 - (C[0] / W - 0.5) * 0.22;
      const ex = nx + Math.cos(tilt) * g.len, ey = ny + Math.sin(tilt) * g.len;
      art.drawHose(ctx, k * 1.05, ex, ey, tilt, W * 0.80 + (C[0] - W / 2) * 0.35, H * 1.30 + Math.max(0, ey - H * 0.8));
      ctx.save(); ctx.translate(nx, ny); ctx.rotate(tilt);
      ctx.shadowColor = 'rgba(6,12,20,.45)'; ctx.shadowBlur = 26 * k; ctx.shadowOffsetX = 12 * k; ctx.shadowOffsetY = 26 * k;
      ctx.drawImage(g, -g.ox, -g.oy); ctx.restore();
    };
  }

  fx_polish(st) {
    const { k, H } = this, { pl, px, P, now, pose } = st, r = pl.brush.r * P, C = px(pose.x, pose.y);
    const come = outCubic((now + 0.40) / 0.36), leave = inCubic((now - pl.dur) / 0.30);
    this.each(now, 40, 0.45, 61, (b, age, q) => {
      if (b < 0 || b > pl.dur) return; const p = poseAt(pl.path, b), c = px(p.x, p.y), a = q() * 6.283 + b * 30, u = age / (0.25 + q() * 0.2); if (u >= 1) return;
      const s = (1.6 + q() * 3) * k, d = r * 0.98 + (300 + q() * 500) * k * age;
      this.bit(c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d + 500 * k * age * age, s, s, 0, 0.8 * (1 - u), 2, q(), [0.95, 0.96, 0.97]);
    });
    st.over = () => {
      if (come <= 0 || leave >= 1) return;
      const { ctx } = this, im = art.drawPolisher(r, k), off = ((1 - come) + leave) * H * 0.8;
      ctx.save(); ctx.translate(C[0], C[1] + off);
      ctx.save(); ctx.shadowColor = 'rgba(6,12,20,.45)'; ctx.shadowBlur = 26 * k; ctx.shadowOffsetY = 16 * k; ctx.rotate(now * 38); ctx.drawImage(im.pad, -im.pad.width / 2, -im.pad.height / 2); ctx.restore();
      ctx.rotate(-0.16 + (C[0] / this.W - 0.5) * -0.5);
      ctx.shadowColor = 'rgba(6,12,20,.50)'; ctx.shadowBlur = 30 * k; ctx.shadowOffsetY = 20 * k; ctx.drawImage(im.body, -im.ox, -im.oy); ctx.restore();
    };
  }

  // Short gun, held close, coming in from the right. The cloud itself is in the shader;
  // these are the wisps that break off and climb.
  fx_steam(st) {
    const { k, W, H } = this, { pl, px, P, now, pose } = st, hw = pl.brush.r * P, C = px(pose.x, pose.y);
    const w = this.wandAt(C, now, pl.dur, 0.082, [W * 1.10 + (C[0] - W / 2) * 0.55, H * 1.02 + (C[1] - H / 2) * 0.62]), tg = [w.d[1], -w.d[0]], live = (b) => b > -0.02 && b < pl.dur, white = [0.96, 0.975, 0.985];
    w.tip[0] += Math.sin(now * 83) * 1.1 * k * st.on;
    if (st.on) this.jetFan(w.tip, [C[0] + tg[0] * hw * 0.55, C[1] + tg[1] * hw * 0.55], [C[0] - tg[0] * hw * 0.55, C[1] - tg[1] * hw * 0.55], now, 1, 1);
    this.each(now, 30, 1.5, 71, (b, age, r) => {
      if (!live(b)) return; const p = poseAt(pl.path, b); if (!p.on) return; const c = px(p.x, p.y), u = age / (0.75 + r() * 0.75); if (u >= 1) return;
      const x = c[0] + (r() * 2 - 1) * hw * 0.8 + ((r() - 0.5) * 150 * age + Math.sin(age * 3 + r() * 6) * 14) * k, y = c[1] + (r() - 0.6) * hw * 0.7 - (130 + r() * 190) * k * age, s = (54 + r() * 70 + 230 * u) * k;
      this.bit(x, y, s, s, r() * 6 + age * 0.5, 0.21 * smooth(age / 0.12) * Math.pow(1 - u, 1.5), 0, r(), white);
    });
    this.each(now, 44, 0.4, 73, (b, age, r) => {                                       // loosened grit and spatter
      if (!live(b)) return; const p = poseAt(pl.path, b); if (!p.on) return; const c = px(p.x, p.y), u = age / (0.2 + r() * 0.2); if (u >= 1) return;
      const th = r() * 6.283, sp = (180 + r() * 520) * k, wet = r() < 0.6, s = (1.4 + r() * r() * 4) * k, d = hw * 0.3 + sp * age;
      this.bit(c[0] + Math.cos(th) * d, c[1] + Math.sin(th) * d + 700 * k * age * age, s, s, r() * 6, 0.75 * (1 - u), wet ? 1 : 3, r(), wet ? white : st.rt.dirt.map((v) => v * 0.7));
    });
    st.over = () => {
      if (!w.vis) return; const { ctx } = this, g = art.drawSteamGun(k), ex = w.tip[0] + Math.cos(w.ang) * g.len, ey = w.tip[1] + Math.sin(w.ang) * g.len;
      art.drawHose(ctx, k * 0.56, ex, ey, w.ang, W * 1.06 + (C[0] - W / 2) * 0.15, H * 1.28);
      ctx.save(); ctx.translate(w.tip[0], w.tip[1]); ctx.rotate(w.ang); ctx.shadowColor = 'rgba(6,12,20,.45)'; ctx.shadowBlur = 28 * k; ctx.shadowOffsetX = 12 * k; ctx.shadowOffsetY = 28 * k; ctx.drawImage(g, -g.ox, -g.oy); ctx.restore();
    };
  }

  /* ---- painter's tape, stuck down the middle and pulled off -------------- */
  fx_tape(st) {
    const { ctx, H, k } = this, { pl, px, now } = st, tp = pl.tape;
    st.over = () => {
      const x = px(tp.x, 0)[0], w = 122 * k, L = H * 1.12, slap = inv(tp.slap - 0.26, tp.slap, now);
      const off = inv(tp.off0, tp.off1, now);
      if (slap <= 0 || off >= 1) return;
      const strip = art.tapeBlank(L, w, { color: this.reel.tape, seed: 5, cut: [false, false] });
      ctx.save(); ctx.translate(x, H / 2); ctx.rotate(Math.PI / 2 + TILT);
      if (off <= 0) {
        const s = lerp(1.16, 1, outBack(slap, 1.1));
        ctx.globalAlpha = smooth(slap * 3); ctx.scale(1, s); ctx.drawImage(strip, -strip.width / 2, -strip.height / 2);
      } else this.pullTape(strip, L, w, inOutSine(off));
      ctx.restore();
      if (slap >= 1 && now < tp.off0) {
        const a = outBack(inv(tp.slap + 0.06, tp.slap + 0.30, now), 1.2), y = H * 0.23;
        const A = art.tapeLabel('Before', 66, { seed: 2, k, color: this.reel.tape }), B = art.tapeLabel('After', 66, { seed: 3, k, color: this.reel.tape });
        const out = smooth(inv(tp.off0 - 0.16, tp.off0, now));
        art.put(ctx, A, x - 238 * k, y, { rot: -0.05, s: lerp(1.3, 1, a), a: clamp(a) * (1 - out) });
        const a2 = outBack(inv(pl.marks[1] + 0.02, pl.marks[1] + 0.24, now), 1.2);
        art.put(ctx, B, x + 226 * k, y + 6 * k, { rot: 0.04, s: lerp(1.3, 1, a2), a: clamp(a2) * (1 - out) });
      }
    };
  }
  // Drawn along x: what's still stuck, then the loose end folded back over itself.
  pullTape(strip, L, w, u) {
    const { ctx, k } = this, x0 = -L / 2, f = x0 + L * u * 1.04, pad = strip.pad, loose = Math.min((f - x0) * 0.92, L * 0.62);
    ctx.save(); ctx.beginPath(); ctx.rect(f, -w * 2, L * 1.2, w * 4); ctx.clip(); ctx.drawImage(strip, -strip.width / 2, -strip.height / 2); ctx.restore();
    const lift = smooth(u * 1.6), bow = w * 0.55 * lift;
    ctx.save();
    ctx.shadowColor = 'rgba(8,16,28,.45)'; ctx.shadowBlur = 34 * k * lift + 8 * k; ctx.shadowOffsetX = 26 * k * lift; ctx.shadowOffsetY = 10 * k;
    // back of the tape: paler, slightly shiny, bowed toward the hand pulling it
    const g = ctx.createLinearGradient(f - 26 * k, 0, f + loose, 0);
    g.addColorStop(0, '#5d8fb8'); g.addColorStop(clamp(40 * k / loose), '#e8f3fb'); g.addColorStop(clamp(110 * k / loose), '#a9cbe6'); g.addColorStop(0.6, '#bcd8ec'); g.addColorStop(1, '#93bbdb');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(f - 20 * k, -w / 2); ctx.quadraticCurveTo(f + loose * 0.5, -w / 2 + bow * 0.4, f + loose, -w * 0.56 + bow);
    ctx.lineTo(f + loose + 10 * k, -w * 0.1 + bow); ctx.lineTo(f + loose - 6 * k, w * 0.2 + bow); ctx.lineTo(f + loose + 6 * k, w * 0.58 + bow);
    ctx.quadraticCurveTo(f + loose * 0.5, w / 2 + bow * 0.4, f - 20 * k, w / 2);
    ctx.quadraticCurveTo(f - 34 * k, 0, f - 20 * k, -w / 2); ctx.fill(); ctx.restore();
  }

  /* ---- slide ------------------------------------------------------------ */
  fx_slide(st) {
    const { ctx, W, H, k } = this, { sg, now, pl, cam, rt } = st;
    st.over = () => {
      const x = W * pl.line(now);
      const sx = (cam.x - cam.w / 2) / rt.asp * rt.w, sy = (cam.y - cam.h / 2) * rt.h, sw = cam.w / rt.asp * rt.w, sh = cam.h * rt.h;
      const draw = (c, x0, x1) => { if (x1 > x0) ctx.drawImage(c, sx + sw * x0 / W, sy, sw * (x1 - x0) / W, sh, x0, 0, x1 - x0, H); };
      const c = clamp(x, 0, W); draw(rt.a.c, 0, c); draw(rt.b.c, c, W);
      if (x > -60 * k && x < W + 60 * k) {
        const strip = art.tapeBlank(H * 1.12, 96 * k, { color: this.reel.tape, seed: 5, cut: [false, false] });
        ctx.save(); ctx.translate(x, H / 2); ctx.rotate(Math.PI / 2 + TILT); ctx.drawImage(strip, -strip.width / 2, -strip.height / 2); ctx.restore();
        const s = smooth(inv(0.1, 0.4, now)) * (1 - smooth(inv(pl.dur - 0.75, pl.dur - 0.45, now)));
        const A = art.tapeLabel('After', 62, { seed: 3, k, color: 'white' }), B = art.tapeLabel('Before', 62, { seed: 2, k, color: 'white' });
        art.put(ctx, A, x - 190 * k, H * 0.225, { rot: -0.05, a: s }); art.put(ctx, B, x + 200 * k, H * 0.225, { rot: 0.04, a: s });
      }
    };
    void sg;
  }

  /* ---- peel ------------------------------------------------------------- */
  peelU(sg, now, cam) {
    const { S, pl } = sg, a = 0.92, d = [-Math.cos(a), -Math.sin(a)];       // pulled from the bottom right, up and away
    // fold line travels from the corner past the far one; d points where the sheet is going
    const dd = [-d[0], -d[1]], far = (x, y) => x * dd[0] + y * dd[1];
    // Timed to what's on screen, not to the whole photo, or most of the peel happens unseen.
    const hi = Math.min(far(S.x1, S.y1), far(cam.x + cam.w / 2, cam.y + cam.h / 2)), lo = Math.max(far(S.x0, S.y0), far(cam.x - cam.w / 2, cam.y - cam.h / 2)), R = 0.085 * cam.h;
    const u = now < 0 ? 0 : lerp(clamp(now / pl.dur), inOutSine(now / pl.dur), 0.75);
    const peek = now < 0 ? 0 : 1;
    const x = now > pl.dur + 0.5 ? -99 : lerp(hi + R * 1.2, lo - R * 4.2, u * peek) - (now > pl.dur ? (now - pl.dur) * 3 * cam.h : 0);
    if (!this.backTex) this.backTex = texture(this.gl, this.backing(), { mip: true, repeat: true });
    this.gl.activeTexture(this.gl.TEXTURE5); this.gl.bindTexture(this.gl.TEXTURE_2D, this.backTex);
    return { uTool: [x, 0, dd[0], dd[1]], uCurl: R, uBack: 5 };
  }
  // The paper on the back of the sticker, with his name printed on it in rows.
  backing() {
    const c = makeCanvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#f3f1ec'; g.fillRect(0, 0, 512, 512);
    g.fillStyle = 'rgba(227,25,36,.30)'; g.font = `800 50px ${art.SIGN}`; g.textBaseline = 'middle';
    for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) g.fillText("MIKEY'S", x * 256 + (y % 2 ? 128 : 0) + 24, y * 128 + 64);
    return c;
  }

  /* ---- quick cuts ------------------------------------------------------- */
  snap(sg, t) {
    const { ctx, W, H, k } = this, { rt, pl, S, vw, vh } = sg, now = t - sg.r0, spots = rt.spots, ao = W / H;
    const shot = (c, cx, cy, z) => {
      const h = vh / z, w = h * ao, x = clamp(cx, S.x0 + w / 2, S.x1 - w / 2), y = clamp(cy, S.y0 + h / 2, S.y1 - h / 2);
      ctx.drawImage(c, (x - w / 2) / rt.asp * rt.w, (y - h / 2) * rt.h, w / rt.asp * rt.w, h * rt.h, 0, 0, W, H);
    };
    const tag = (txt, a) => art.put(ctx, art.tapeLabel(txt, 84, { seed: 4, k, color: this.reel.tape }), W * 0.5, H * 0.20, { rot: txt === 'After' ? 0.03 : -0.035, s: lerp(1.35, 1, outBack(a, 1.3)), a: smooth(a * 4) });
    if (now < 0 || now >= pl.dur) {
      // These two don't line up, so another look at the before is a cut, not a slide.
      const c = this.cam(sg, t), p = now >= pl.dur && sg.peeks.find((q) => t >= q.t0 && t < q.t1 + 0.12), u = p ? t - p.t0 : 0, before = now < 0 || (p && u > 0.45 && u < PEEK - 0.45), cut = p ? (u > PEEK - 0.45 ? u - PEEK + 0.45 : -1) : -1;
      shot(before ? rt.b.c : rt.a.c, c.x, c.y, vh / c.h); if (cut >= 0 && cut < 0.2) { ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - cut / 0.2)})`; ctx.fillRect(0, 0, W, H); }
      if (p && this.reel.labels && u < PEEK + 0.12) tag(before ? 'Before' : 'After', before ? inv(0.45, 0.61, u) : u < 0.45 ? 1 : inv(PEEK - 0.45, PEEK - 0.29, u));
    } else {
      const n = spots.length, beat = pl.dur / n, i = Math.min(n - 1, Math.floor(now / beat)), f = now / beat - i, sp = spots[i];
      const after = f > 0.46, g = after ? (f - 0.46) / 0.54 : f / 0.46, z = sp.z * (after ? lerp(1.10, 1.02, outQuint(g)) : lerp(1.0, 1.07, g));
      shot(after ? rt.a.c : rt.b.c, sp.x * rt.asp, sp.y, z);
      if (after && g < 0.16) { ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - g / 0.16)})`; ctx.fillRect(0, 0, W, H); }
      tag(after ? 'After' : 'Before', inv(0, 0.16, (after ? f - 0.46 : f) * beat));
    }
    this.words(sg, t, k);
  }

  /* ---- a second look ----------------------------------------------------- */
  // Where the tape is while it's out for another look at the before, or null. The before is on its left.
  peekX(sg, t) {
    const p = sg.peeks && sg.peeks.find((q) => t >= q.t0 && t < q.t1); if (!p) return null; const u = t - p.t0, z = PEEK - 0.6;
    return this.W * (u < 0.62 ? lerp(-0.10, 0.52, outCubic(u / 0.62)) : u < z ? lerp(0.52, 0.47, inOutSine((u - 0.62) / (z - 0.62))) : lerp(0.47, -0.12, inCubic((u - z) / 0.6)));
  }
  peek(sg, t, cam) {
    const x = this.peekX(sg, t); if (x === null) return; const { ctx, W, H, k } = this, { rt } = sg;
    const sx = (cam.x - cam.w / 2) / rt.asp * rt.w, sy = (cam.y - cam.h / 2) * rt.h, c = clamp(x, 0, W); if (c > 0) ctx.drawImage(rt.b.c, sx, sy, cam.w / rt.asp * rt.w * c / W, cam.h * rt.h, 0, 0, c, H);
    const strip = art.tapeBlank(H * 1.12, 96 * k, { color: this.reel.tape, seed: 5, cut: [false, false] });
    ctx.save(); ctx.translate(x, H / 2); ctx.rotate(Math.PI / 2 + TILT); ctx.drawImage(strip, -strip.width / 2, -strip.height / 2); ctx.restore();
    if (this.reel.labels) art.put(ctx, art.tapeLabel('Before', 92, { seed: 2, k, color: this.reel.tape }), x - 235 * k, H * (H / W > 1.5 ? 0.19 : 0.13), { rot: -0.04 });
  }

  /* ---- words on tape ---------------------------------------------------- */
  words(sg, t, k) {
    const { ctx, W, H, reel: R } = this, u = t - sg.t0;
    if (sg.first && R.hook) {
      const size = R.hook.length > 44 ? 82 : R.hook.length > 26 ? 96 : 112, end = sg.lay - sg.t0 + (sg.tool === 'foam' ? 0.10 : sg.tool === 'tape' ? -0.55 : -0.05);
      const lines = art.tapeLines(ctx, R.hook, W * 0.80, size * k), rr = rng(hash(R.hook)), top = H * (H / W > 1.5 ? 0.175 : 0.10);
      lines.forEach((ln, i) => {
        const c = art.tapeLabel(ln, size, { seed: i, k, color: R.tape }), rot = (rr() - 0.5) * 0.045 + (i % 2 ? 0.012 : -0.016), dx = (rr() - 0.5) * 60 * k;
        const go = inCubic(inv(end + i * 0.05, end + 0.34 + i * 0.05, u)), y = top + i * size * 1.22 * k + size * 0.6 * k;
        const set = outBack(inv(0, 0.22 + i * 0.05, u), 1.6);
        if (go >= 1) return;
        art.put(ctx, c, W / 2 + dx + go * W * 0.55, y - go * H * 0.16, { rot: rot - go * 0.42, s: lerp(1.07, 1, set) * (1 + go * 0.22), a: 1 - smooth((go - 0.55) / 0.45) });
      });
    } else if (R.labels && (sg.name || !/snap|tape|slide/.test(sg.tool)) && t < sg.r0) { // those three carry their own Before
      const inn = outBack(inv(0.02, 0.24, u), 1.3), go = inCubic(inv(sg.lay - sg.t0 - 0.05, sg.lay - sg.t0 + 0.25, u));
      art.put(ctx, art.tapeLabel(sg.name || 'Before', sg.name.length > 16 ? 72 : 84, { seed: 2 + sg.i * 3, k, color: R.tape }), W * 0.5 + go * W * 0.4, H * 0.19 - go * H * 0.1, { rot: -0.035 - go * 0.4, s: lerp(1.3, 1, inn), a: smooth(inv(0, 0.08, u)) * (1 - go) });
    }
    const v = t - sg.r1;
    if (R.labels && v > 0.06 && sg.tool !== 'snap') {
      const a = inv(0.06, 0.28, v), out = sg.last && this.wall ? smooth(inv(sg.t1 - 0.14, sg.t1, t)) : 0, pushed = (this.peekX(sg, t) ?? -9e3) + 215 * k;   // the tape shoves it along
      art.put(ctx, art.tapeLabel('After', 92, { seed: 3, k, color: R.tape }), Math.max(W * 0.5, pushed), H * (H / W > 1.5 ? 0.19 : 0.13), { rot: 0.03, s: lerp(1.35, 1, outBack(a, 1.4)), a: smooth(a * 4) * (1 - out) });
    }
    if (sg.last && R.note && v > sg.noteAt) {
      const size = R.note.length > 24 ? 70 : 82, lines = art.tapeLines(ctx, R.note, W * 0.78, size * k), out = this.wall ? smooth(inv(sg.t1 - 0.14, sg.t1, t)) : 0;
      lines.forEach((ln, i) => {
        const a = inv(sg.noteAt + i * 0.09, sg.noteAt + 0.22 + i * 0.09, v);
        art.put(ctx, art.tapeLabel(ln, size, { seed: 20 + i, k, color: 'white' }), W * 0.5 + (i % 2 ? 18 : -14) * k, H * 0.655 + i * size * 1.24 * k, { rot: i % 2 ? 0.018 : -0.02, s: lerp(1.3, 1, outBack(a, 1.4)), a: smooth(a * 4) * (1 - out) });
      });
    }
  }

  /* ---- the wall: both prints taped up, his name and number underneath ----- */
  drawWall(t) {
    const { ctx, W, H } = this, u = t - this.wall.t0, tall = H / W > 1.5, q = this.wall.card, up = q ? inOutCubic(inv(q.at, q.at + 0.6, u)) : 0;
    ctx.drawImage(art.wallPaint(W, H), 0, 0);
    // room for a review: one pair slides together, more than one is laid out smaller from the start
    if (this.wall.split) this.gallery(u); else this.prints(u, tall, up);
    this.signOff(u, tall); if (q) this.review(u, q);
  }
  // A real review, taped up under the prints. Where it goes, how far they move, when it lands.
  reviewSpot(N) {
    const { W, H, k, reel: R } = this, tall = H / W > 1.5, foot = this.logo ? this.wallFoot(tall).y : H * 0.95, top = H * (tall ? 0.108 : 0.045), c = art.reviewCard(R.review, k, W * (W / H > 1.15 ? 0.70 : 0.90), tall);
    const low = foot - H * (tall ? 0.034 : 0.028), y0 = low - c.height; return { c, x: W / 2, y: (y0 + low) / 2, top, room: y0 - H * 0.034 - top, at: N > 1 ? 0.90 + N * 0.04 : 0.98 };
  }
  review(u, q) {
    const { ctx, W, H, k, reel: R } = this, d = outQuint(inv(q.at + 0.18, q.at + 0.76, u)), w = q.c.width, h = q.c.height; if (d <= 0) return;
    const rot = lerp(0.20, -0.012, d), x = lerp(q.x + W * 0.55, q.x, d), y = lerp(q.y + H * 0.08, q.y, d), s = lerp(1.1, 1, d);
    art.drawPrint(ctx, q.c, x, y, w * s, { rot, asp: w / h, border: 0, lift: 1 - d });
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.translate(-w / 2, -h / 2); const S = q.c.star; for (let i = 0; i < 5; i++) art.star(ctx, S.x + i * S.step, S.y, S.r * outBack(inv(q.at + 0.62 + i * 0.08, q.at + 0.86 + i * 0.08, u), 2.4)); ctx.restore();
    const a = inv(q.at + 0.52, q.at + 0.74, u); if (a > 0) art.put(ctx, art.tapeBlank(200 * k, 64 * k, { color: R.tape, seed: 9 }), x + w * 0.34, y - h / 2 + 4 * k, { rot: 0.045, s: lerp(1.4, 1, outBack(a, 1.4)), a: smooth(a * 4) });
  }
  prints(u, tall, up = 0) {
    const { ctx, W, H, k, reel: R } = this, segs = this.segs, sg = segs[segs.length - 1], n = Math.min(segs.length, 4), spots = this.wallSpots(n, tall);
    if (up > 0 && n === 1) { // corner to corner in the room that's left
      const a = spots[0], q = this.wall.card, w = Math.min(W * 0.60, q.room * 0.80 * a.asp), h = w / a.asp, dx = Math.min(W * 0.185, (W * 0.92 - w) / 2, w * 0.53), m = (x, y) => [lerp(x[0], y[0], up), lerp(x[1], y[1], up)];
      spots[0] = { ...a, w: lerp(a.w, w, up), b: m(a.b, [W / 2 - dx, q.top + h / 2]), a: m(a.a, [W / 2 + dx, q.top + q.room - h / 2]), tl: m(a.tl, [-w * 0.30, -h / 2]), tr: m(a.tr, [w * 0.30, -h / 2]) };
    }
    const e = inOutCubic(u / 0.72);
    const shown = segs.slice(-n), tapeOn = (key, x, y, rot, text, a) => {
      if (a <= 0) return;
      const c = art.tapeLabel(text, n > 1 ? 44 : 60, { seed: hash(key) % 50, k, color: R.tape });
      art.put(ctx, c, x, y, { rot, s: lerp(1.4, 1, outBack(a, 1.4)), a: smooth(a * 4) });
    };
    const cam = this.cam(sg, this.wall.t0 - 1e-4);
    shown.forEach((s, i) => {
      const sp = spots[i], rt = s.rt, isLast = s === sg, c = crop(rt, sp.asp), wait = 0.30 + (n > 1 ? i * 0.10 : 0);
      const drop = (delay) => outQuint(inv(delay, delay + 0.5, u));
      // before
      const d = drop(wait), bx = sp.b[0], by = sp.b[1];
      if (d > 0) art.drawPrint(ctx, rt.b.c, lerp(bx - W * 0.30, bx, d), lerp(by - H * 0.42, by, d), sp.w * lerp(1.12, 1, d), { rot: lerp(sp.br - 0.35, sp.br, d), asp: sp.asp, lift: 1 - d, src: toSrc(rt, c) });
      const tb = inv(wait + 0.34, wait + 0.56, u);
      tapeOn('b' + i, bx + sp.tl[0], by + sp.tl[1], sp.br - 0.03, 'Before', tb);
      // after: the last one is the reel itself, shrinking onto the paper
      if (!isLast) {
        const a = drop(wait + 0.06);
        if (a > 0) art.drawPrint(ctx, rt.a.c, lerp(sp.a[0] + W * 0.3, sp.a[0], a), lerp(sp.a[1] - H * 0.42, sp.a[1], a), sp.w * lerp(1.12, 1, a), { rot: lerp(sp.ar + 0.35, sp.ar, a), asp: sp.asp, lift: 1 - a, src: toSrc(rt, c) });
        tapeOn('a' + i, sp.a[0] + sp.tr[0], sp.a[1] + sp.tr[1], sp.ar + 0.02, 'After', inv(wait + 0.40, wait + 0.62, u));
      }
    });
    const i = shown.length - 1, sp = spots[i];
    this.shrink(sg, cam, e, sp.a, sp.w, sp.asp, sp.ar);
    tapeOn('a' + i, sp.a[0] + sp.tr[0], sp.a[1] + sp.tr[1], sp.ar + 0.02, 'After', inv(0.74, 0.96, u));
  }
  // The last frame of the reel, getting smaller until it's a print like the others.
  shrink(sg, cam, e, at, w, asp1, rot) {
    const { ctx, W, H } = this, rt = sg.rt, c1 = crop(rt, asp1), dw = lerp(W, w, e), dh = lerp(H, w / asp1, e), asp = dw / dh;
    let sh = lerp(cam.h, c1.h, e), sw = sh * asp; const S = rt.safe, mw = (S.x1 - S.x0) * rt.asp, mh = S.y1 - S.y0, fit = Math.min(1, mw / sw, mh / sh); sw *= fit; sh *= fit;
    const cx = clamp(lerp(cam.x, c1.x, e), S.x0 * rt.asp + sw / 2, S.x1 * rt.asp - sw / 2), cy = clamp(lerp(cam.y, c1.y, e), S.y0 + sh / 2, S.y1 - sh / 2);
    art.drawPrint(ctx, rt.a.c, lerp(W / 2, at[0], e), lerp(H / 2, at[1], e), dw, { rot: rot * e, asp, border: 0.028 * smooth(e * 2), lift: Math.sin(Math.PI * clamp(e)) * 0.9, src: toSrc(rt, { x: cx, y: cy, w: sw, h: sh }) });
  }
  // Five or six jobs: one print each, half before and half after with the tape down the middle.
  gallery(u) {
    const { ctx, W, H } = this, segs = this.segs, n = segs.length, sg = segs[n - 1], tall = H / W > 1.5, G = this.grid || (this.grid = this.gridFor(n, tall)), e = inOutCubic(u / 0.72);
    segs.slice(0, -1).forEach((s, i) => {
      const [x, y, rot] = G.at[i], d = outQuint(inv(0.24 + i * 0.09, 0.74 + i * 0.09, u)); if (d <= 0) return;
      art.drawPrint(ctx, this.fifty(s, G), lerp(x + (x < W / 2 ? -1 : 1) * W * 0.3, x, d), lerp(y - H * 0.42, y, d), G.w * lerp(1.14, 1, d), { rot: lerp(rot + (i % 2 ? 0.34 : -0.34), rot, d), asp: G.asp, lift: 1 - d });
    });
    const [x, y, rot] = G.at[n - 1], half = smooth(inv(0.70, 0.82, u)), set = outBack(inv(0.70, 0.92, u), 1.4);
    this.shrink(sg, this.cam(sg, this.wall.t0 - 1e-4), e, [x, y], G.w, G.asp, rot);
    if (half > 0) { ctx.globalAlpha = half; art.drawPrint(ctx, this.fifty(sg, G), x, y, G.w * lerp(1.06, 1, set), { rot, asp: G.asp }); ctx.globalAlpha = 1; }
  }
  gridFor(n, tall) { // as big as they'll go in whatever shape the frame is
    const { W, H, k } = this, top = H * (tall ? 0.108 : 0.045), q = this.wall.card, room = q ? q.room : (this.logo ? this.wallFoot(tall).y - H * 0.046 : H * 0.95) - top, gap = 44 * k; let best = null;
    for (let cols = 2; cols <= 3; cols++) for (const asp of [4 / 3, 1.15, 1, 0.85]) { const rows = Math.ceil(n / cols); if (rows > 1 && asp < 1) continue; const w = Math.min((W * 0.90 - gap * (cols - 1)) / cols, (room - gap * (rows - 1)) / rows * asp), size = w * w / asp; if (!best || size > best.size) best = { cols, rows, w, asp, size }; }
    const { cols, rows, w, asp } = best, h = w / asp, y0 = top + (room - rows * h - (rows - 1) * gap) / 2, r = rng(this.reel.seed + 5);
    const at = Array.from({ length: n }, (_, i) => { const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols), c = i % cols; return [W / 2 + (c - (inRow - 1) / 2) * (w + gap) + (r() - 0.5) * 12 * k, y0 + h / 2 + row * (h + gap) + (r() - 0.5) * 12 * k, (r() - 0.5) * 0.055]; });
    return { asp, w, at };
  }
  fifty(s, G) {
    if (s.half) return s.half; const { k, reel: R } = this, w = Math.round(G.w), h = Math.round(w / G.asp), c = s.half = makeCanvas(w, h), g = c.getContext('2d'), q = toSrc(s.rt, crop(s.rt, G.asp)), tp = 21 * k;
    g.imageSmoothingQuality = 'high'; g.drawImage(s.rt.b.c, q.x, q.y, q.w / 2, q.h, 0, 0, w / 2, h); g.drawImage(s.rt.a.c, q.x + q.w / 2, q.y, q.w / 2, q.h, w / 2, 0, w / 2, h);
    g.translate(w / 2, h / 2); g.rotate(Math.PI / 2 + TILT * (s.i % 2 ? 1.6 : -1.6)); const t = art.tapeBlank(h * 1.12, tp, { color: R.tape, seed: 11 + s.i }); g.drawImage(t, -t.width / 2, -t.height / 2); return c;
  }
  // his name, under the prints with room to breathe
  signOff(u, tall) {
    const { ctx, W, k, reel: R } = this;
    if (this.logo) {
      const a = outCubic(inv(0.80, 1.25, u)), box = this.wallFoot(tall), lh = box.h * (tall ? 0.70 : 0.70), lw = lh * this.logo.width / this.logo.height;
      ctx.globalAlpha = a; ctx.drawImage(this.logo, W / 2 - lw / 2, box.y + (1 - a) * 26 * k, lw, lh);
      const a2 = outCubic(inv(0.98, 1.4, u)), fs = box.h * 0.27;
      ctx.font = `700 ${fs}px ${art.SIGN}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#000'; ctx.globalAlpha = a2;
      ctx.fillText(R.phone || '425-600-7897', W / 2, box.y + box.h + (1 - a2) * 20 * k);
      ctx.globalAlpha = 1; ctx.textAlign = 'left';
    }
  }
  // Instagram lays its own buttons over the bottom sixth of a reel, so nothing goes there.
  wallFoot(tall) { const { H } = this; return tall ? { y: H * 0.688, h: H * 0.150 } : { y: H * 0.792, h: H * 0.165 }; }

  // Where the prints hang, for one to four pairs, wide or tall photos, any frame shape.
  wallSpots(n, tall) {
    const { W, H, k } = this, rt = this.segs[this.segs.length - 1].rt, S = rt.safe;
    const asp = clamp((S.x1 - S.x0) * rt.asp / (S.y1 - S.y0), 0.72, 1.5), wide = asp >= 1;
    const top = H * (tall ? 0.108 : 0.045), room = (this.logo ? this.wallFoot(tall).y - H * 0.022 : H * 0.95) - top;
    if (n === 1) {
      if (W / H > 1.15) { // a wide frame: side by side
        const w = Math.min(W * 0.455, room * asp * 0.94), h = w / asp;
        return [{ asp, w, b: [W * 0.262, top + room * 0.5 - h * 0.02], a: [W * 0.738, top + room * 0.5 + h * 0.02], br: -0.022, ar: 0.018, tl: [0, -h * 0.5], tr: [0, -h * 0.5] }];
      }
      if (wide) {
        const h = Math.min(room / 1.99, W * 0.80 / asp), w = h * asp, dx = Math.min(W * 0.055, (W * 0.955 - w) / 2);
        return [{ asp, w, b: [W * 0.5 - dx, top + h * 0.5], a: [W * 0.5 + dx, top + room - h * 0.5], br: -0.026, ar: 0.020, tl: [-w * 0.32, -h * 0.5], tr: [w * 0.32, -h * 0.5] }];
      }
      const w = Math.min(W * 0.560, room * 0.80 * asp), h = w / asp;
      return [{ asp, w, b: [W * 0.312, top + h * 0.515], a: [W * 0.680, top + room - h * 0.515], br: -0.040, ar: 0.028, tl: [-w * 0.14, -h * 0.5], tr: [w * 0.14, -h * 0.5] }];
    }
    const a2 = wide ? asp : 1, gap = 34 * k, h = Math.min((room - gap * (n - 1)) / n, W * 0.448 / a2), w = h * a2, pad = n > 1 ? Math.min(gap * 1.6, (room - h * n) / (n - 1)) : 0, y0 = top + (room - h * n - pad * (n - 1)) / 2;
    return Array.from({ length: n }, (_, i) => ({ asp: a2, w, b: [W * 0.262, y0 + h * 0.5 + i * (h + pad)], a: [W * 0.738, y0 + h * 0.5 + i * (h + pad) + 10 * k], br: i % 2 ? 0.018 : -0.024, ar: i % 2 ? -0.016 : 0.022, tl: [-w * 0.18, -h * 0.5], tr: [w * 0.18, -h * 0.5] }));
  }

  /* A single still, for a cover or a Google photo. */
  still(t) { this.draw(t); return this.out; }
}

// Where to stand so a view this size takes in the most change. Leans to the middle, because
// that's what he aimed the phone at.
export function bestView(rt, S, vw, vh, lean = 2.4) {
  if (rt.src.focus) return { x: clamp(rt.src.focus.x * rt.asp, S.x0 + vw / 2, S.x1 - vw / 2), y: clamp(rt.src.focus.y, S.y0 + vh / 2, S.y1 - vh / 2) };
  const { w, h, m } = rt.heat, sum = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sum[(y + 1) * (w + 1) + x + 1] = m[y * w + x] + sum[y * (w + 1) + x + 1] + sum[(y + 1) * (w + 1) + x] - sum[y * (w + 1) + x];
  const at = (x, y) => sum[clamp(Math.round(y * h), 0, h) * (w + 1) + clamp(Math.round(x / rt.asp * w), 0, w)], all = sum[sum.length - 1] || 1, N = 24, mid = (a, b, i) => (b > a ? lerp(a, b, i / N) : (a + b) / 2);
  const x0 = S.x0 + vw / 2, x1 = S.x1 - vw / 2, y0 = S.y0 + vh / 2, y1 = S.y1 - vh / 2; let best = null;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = mid(x0, x1, i), y = mid(y0, y1, j), l = x - vw / 2, r = x + vw / 2, a = y - vh / 2, b = y + vh / 2, off = Math.hypot(x / rt.asp - 0.5, y - 0.5);
    const s = (at(r, b) - at(l, b) - at(r, a) + at(l, a)) / all - lean * off * off; if (!best || s > best.s + 1e-9) best = { x, y, s };
  }
  return best;
}
// The biggest piece of what both photos share, in a given shape, around the part that changed most.
const crop = (rt, asp) => {
  const S = rt.safe, sw = (S.x1 - S.x0) * rt.asp, sh = S.y1 - S.y0, w = Math.min(sw, sh * asp), h = w / asp;
  return { ...bestView(rt, { x0: S.x0 * rt.asp, x1: S.x1 * rt.asp, y0: S.y0, y1: S.y1 }, w, h), w, h };
};
const toSrc = (rt, c) => ({ x: (c.x - c.w / 2) / rt.asp * rt.w, y: (c.y - c.h / 2) * rt.h, w: c.w / rt.asp * rt.w, h: c.h * rt.h });

/* Looks at the two shots once they line up: where did the most change (that's what the
 * camera should linger on), which few spots tell the story, and what colour the dirt is. */
export function readPair(rt) {
  const w = rt.asp >= 1 ? 72 : Math.round(72 * rt.asp), h = rt.asp >= 1 ? Math.round(72 / rt.asp) : 72;
  const px = (c) => { const m = makeCanvas(w, h), g = m.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  const b = px(rt.b.c), a = px(rt.a.c), d = new Float32Array(w * h), S = rt.safe;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, u = (x + 0.5) / w, v = (y + 0.5) / h;
    if (u < S.x0 || u > S.x1 || v < S.y0 || v > S.y1) continue;
    const lb = b[i] * 0.3 + b[i + 1] * 0.59 + b[i + 2] * 0.11, la = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11;
    const cb = Math.abs((b[i] - b[i + 2]) - (a[i] - a[i + 2])) + Math.abs((b[i + 1] - b[i + 2]) - (a[i + 1] - a[i + 2]));
    // dirt is brighter or more coloured than what's under it; glare off a window isn't dirt
    const blown = 1 - 0.92 * smooth(inv(196, 232, Math.max(la, lb)));
    d[y * w + x] = (Math.max(0, lb - la) * 0.9 + Math.abs(lb - la) * 0.25 + cb * 0.8) * blown;
  }
  const blur = (s, r) => { // box blur, twice
    for (let p = 0; p < 2; p++) { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let n = 0, q = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; q += s[Y * w + X]; n++; } o[y * w + x] = q / n; } s = o; } return s; };
  // How much the surface changed, whatever the light did: crumbs gone, dull gone glossy. Going by
  // brightness alone, a sunnier driveway beat the wheel standing on it.
  const grain = (c) => { const k = 4, m = makeCanvas(w * k, h * k), g = m.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w * k, h * k); const q = g.getImageData(0, 0, w * k, h * k).data, o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, s2 = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const v = q[((y * k + j) * w * k + x * k + i) * 4 + 1]; s += v; s2 += v * v; } o[y * w + x] = Math.sqrt(Math.max(0, s2 / (k * k) - (s / (k * k)) ** 2)); } return blur(o, 2); };
  const gb = grain(rt.b.c), ga = grain(rt.a.c), f = d.map((v, i) => { const u = (i % w + 0.5) / w, y = (Math.floor(i / w) + 0.5) / h; return u < S.x0 || u > S.x1 || y < S.y0 || y > S.y1 ? 0 : Math.abs(Math.log((gb[i] + 3) / (ga[i] + 3))); });
  const even = (s) => { const t = Array.from(s).filter((v) => v > 0).sort((p, q) => p - q), top = t[Math.floor(t.length * 0.95)] || 1; return s.map((v) => Math.min(1.25, v / top)); }, D = even(blur(d, 4)), T = even(blur(f, 4));
  const m = D.map((v, i) => v * 0.5 + T[i] * 0.5), spots = [], used = m.slice();
  const best = () => { let k = -1, v = -1; for (let i = 0; i < used.length; i++) { const x = (i % w + 0.5) / w, y = (Math.floor(i / w) + 0.5) / h, edge = Math.min(x, 1 - x, y, 1 - y); const s = used[i] * (0.55 + 0.45 * smooth(edge / 0.25)); if (s > v) { v = s; k = i; } } return [k, v]; };
  for (let n = 0; n < 3; n++) {
    const [k] = best(), x = k % w, y = Math.floor(k / w); spots.push({ x: (x + 0.5) / w, y: (y + 0.5) / h, z: [2.1, 2.5, 2.3][n] });
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const e = ((i - x) ** 2 + (j - y) ** 2) / (14 * 14); used[j * w + i] *= 1 - Math.exp(-e * 0.9) < 0.0001 ? 0 : 1 - Math.exp(-e); }
  }
  // colour of the mess: the before, averaged over the spots that changed most
  const idx = Array.from(d.keys()).sort((p, q) => d[q] - d[p]).slice(0, Math.max(20, Math.round(w * h * 0.06)));
  let r = 0, g = 0, bl = 0, W8 = 0; idx.forEach((i) => { const q = d[i]; r += b[i * 4] * q; g += b[i * 4 + 1] * q; bl += b[i * 4 + 2] * q; W8 += q; });
  let c = W8 > 0 ? [r / W8, g / W8, bl / W8] : [120, 96, 70];
  // pull it toward road-dirt brown so runoff never reads as blue or white water
  const L = clamp((c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255, 0.22, 0.52), brown = [1.16, 0.96, 0.72];
  const dirt = c.map((v, i) => clamp(lerp(v / 255, L * brown[i], 0.55), 0, 1));
  return { focus: { x: spots[0].x, y: spots[0].y }, spots: [...spots, { x: 0.5, y: 0.5, z: 1.0 }], dirt, heat: { w, h, m } };
}
