// The thin layer over WebGL2, plus the noise that water, foam and steam are made of.
import { rng } from './util.js';

export function compile(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) || 'shader failed';
      const line = +(/ERROR: \d+:(\d+)/.exec(log) || [])[1];
      const near = line ? src.split('\n').slice(Math.max(0, line - 3), line + 2).join('\n') : '';
      throw new Error(log + '\n' + near);
    }
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link failed');
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i);
    u[a.name.replace(/\[0\]$/, '')] = { loc: gl.getUniformLocation(p, a.name), type: a.type };
  }
  return { p, u };
}

// Set uniforms by name; a name the shader doesn't use is skipped, so every tool can
// be handed the same list.
export function setU(gl, prog, vals) {
  for (const k in vals) {
    const d = prog.u[k];
    if (!d) continue;
    const v = vals[k];
    switch (d.type) {
      case gl.FLOAT: gl.uniform1f(d.loc, v); break;
      case gl.FLOAT_VEC2: gl.uniform2f(d.loc, v[0], v[1]); break;
      case gl.FLOAT_VEC3: gl.uniform3f(d.loc, v[0], v[1], v[2]); break;
      case gl.FLOAT_VEC4: gl.uniform4f(d.loc, v[0], v[1], v[2], v[3]); break;
      case gl.FLOAT_MAT3: gl.uniformMatrix3fv(d.loc, true, v); break;
      case gl.INT: case gl.SAMPLER_2D: gl.uniform1i(d.loc, v); break;
      default: throw new Error('uniform type ' + k);
    }
  }
}

export function texture(gl, src, { mip = false, repeat = false } = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (src.data && src.times) {
    // The clean-time map. Full 32-bit: at half precision a fast edge moves in visible
    // steps. No phone is promised smooth lookups on these, so the shader blends the four
    // nearest itself.
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, src.w, src.h, 0, gl.RED, gl.FLOAT, src.data);
  } else if (src.data) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, src.w, src.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src.data);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, src.times ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, src.times ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

/* ---- noise ---------------------------------------------------------------
 * Two tiling 512 squares, made once. Shaders look noise up instead of working it
 * out per pixel, which is the difference between smooth and slideshow on a phone.
 *   A: r = soft cloud, g = big bubbles, b = small bubbles, a = fine grain
 *   B: rg = slope of the cloud, ba = slope of the big bubbles (for lighting) */
const N = 512;

function tileValue(freq, seed) {
  const r = rng(seed), g = new Float32Array(freq * freq);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const fy = (y / N) * freq, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % freq) * freq, r1 = ((y0 + 1) % freq) * freq;
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * freq, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const a = x0 % freq, b = (x0 + 1) % freq;
      const p = g[r0 + a] + (g[r0 + b] - g[r0 + a]) * sx, q = g[r1 + a] + (g[r1 + b] - g[r1 + a]) * sx;
      out[y * N + x] = p + (q - p) * sy;
    }
  }
  return out;
}

// Rounded bubbles: 1 in the middle of a cell falling to 0 where cells meet.
function tileBubbles(cells, seed, vary) {
  const r = rng(seed), px = new Float32Array(cells * cells), py = new Float32Array(cells * cells), pr = new Float32Array(cells * cells);
  for (let i = 0; i < px.length; i++) { px[i] = 0.15 + r() * 0.7; py[i] = 0.15 + r() * 0.7; pr[i] = 1 - vary + r() * vary; }
  const out = new Float32Array(N * N), s = cells / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x * s, fy = y * s, cx = Math.floor(fx), cy = Math.floor(fy);
    let best = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = (cx + i + cells) % cells, gy = (cy + j + cells) % cells, k = gy * cells + gx;
      const dx = cx + i + px[k] - fx, dy = cy + j + py[k] - fy, d2 = (dx * dx + dy * dy) / (pr[k] * pr[k] * 0.72);
      if (d2 < 1) { const h = Math.sqrt(1 - d2) * pr[k]; if (h > best) best = h; }
    }
    out[y * N + x] = best;
  }
  return out;
}

let made = null, suds = null;                 // worked out once a visit, however many engines ask
export function makeNoise(gl) {
  const { A, B } = made || (made = noiseData());
  return { a: texture(gl, { data: A, w: N, h: N }, { mip: true, repeat: true }), b: texture(gl, { data: B, w: N, h: N }, { mip: true, repeat: true }) };
}

function noiseData() {
  const cloud = new Float32Array(N * N);
  [[4, 0.5], [8, 0.27], [16, 0.14], [32, 0.07], [64, 0.035]].forEach(([f, w], i) => {
    const v = tileValue(f, 11 + i * 7);
    for (let k = 0; k < cloud.length; k++) cloud[k] += v[k] * w;
  });
  let lo = 9, hi = -9;
  for (let k = 0; k < cloud.length; k++) { if (cloud[k] < lo) lo = cloud[k]; if (cloud[k] > hi) hi = cloud[k]; }
  for (let k = 0; k < cloud.length; k++) cloud[k] = (cloud[k] - lo) / (hi - lo);
  const big = tileBubbles(22, 5, 0.55), small = tileBubbles(64, 9, 0.6), g1 = tileValue(128, 77), g2 = tileValue(256, 78);
  const A = new Uint8Array(N * N * 4), B = new Uint8Array(N * N * 4);
  const slope = (f, x, y, k) => [
    (f[y * N + ((x + 1) % N)] - f[y * N + ((x + N - 1) % N)]) * k,
    (f[((y + 1) % N) * N + x] - f[((y + N - 1) % N) * N + x]) * k,
  ];
  const q = (v) => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, j = i * 4;
    A[j] = cloud[i] * 255; A[j + 1] = big[i] * 255; A[j + 2] = small[i] * 255; A[j + 3] = (g1[i] * 0.55 + g2[i] * 0.45) * 255;
    const c = slope(cloud, x, y, 16), b = slope(big, x, y, 3.2);
    B[j] = q(c[0]); B[j + 1] = q(c[1]); B[j + 2] = q(b[0]); B[j + 3] = q(b[1]);
  }
  return { A, B };
}

// A square of foam as tall as the photo, worked out once: round puffs of three sizes melting into
// each other, lumpier here and smoother there, which is what tells foam from snow.
//   r,g = which way it faces, b = how high it stands, a = loose round bubbles: a dark rim, a bright
//   spot up and to the left, mid grey where there's none
export function makeFoam(gl) { return texture(gl, { data: suds || (suds = foamData()), w: N, h: N }, { mip: true, repeat: true }); }

function foamData() {
  // The puffs are soft, so half size is plenty for them and a quarter of the work.
  const M = N / 2, wx = tileValue(5, 201), wy = tileValue(5, 202), patch = tileValue(3, 203), fine = tileValue(9, 204), small = new Float32Array(M * M), h = new Float32Array(N * N);
  // Every puff is a dome. Where two meet the taller wins, softly, so there's a crease but no line.
  const puffs = (cx, cy, seed, amp, sharp, vary) => {
    const r = rng(seed), px = [], py = [], ph = []; for (let i = 0; i < cx * cy; i++) { px.push(0.12 + r() * 0.76); py.push(0.12 + r() * 0.76); ph.push(1 - vary * r()); }
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      const i = y * 2 * N + x * 2, fx = (x / M + (wx[i] - 0.5) * 0.045 + 1) * cx, fy = (y / M + (wy[i] - 0.5) * 0.045 + 1) * cy, gx = Math.floor(fx), gy = Math.floor(fy); let sum = 0, top = -9;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const k = ((gy + b) % cy) * cx + ((gx + a) % cx), dx = gx + a + px[k] - fx, dy = gy + b + py[k] - fy, v = ph[k] - (dx * dx + dy * dy) * 0.95;
        if (v < top - 0.8) continue; if (v > top) top = v; sum += Math.exp(sharp * v);
      }
      small[y * M + x] += amp(i) * Math.log(sum) / sharp;
    }
  };
  puffs(8, 7, 41, () => 0.8, 7, 0.5);
  puffs(17, 14, 42, (i) => 0.35 + 0.35 * fine[i], 8, 0.55);
  puffs(38, 33, 43, (i) => 0.05 + 0.24 * patch[i], 9, 0.6);
  let lo = 9, hi = -9; for (const v of small) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const x0 = x >> 1, y0 = y >> 1, tx = x & 1 ? 0.5 : 0, ty = y & 1 ? 0.5 : 0, x1 = (x0 + 1) % M, y1 = (y0 + 1) % M, p = small[y0 * M + x0], q = small[y1 * M + x0];
    h[y * N + x] = (p + (small[y0 * M + x1] - p) * tx) * (1 - ty) + (q + (small[y1 * M + x1] - q) * tx) * ty;
  }
  const bub = new Float32Array(N * N), r2 = rng(77);
  for (let n = 0; n < 1500; n++) {
    const cx = r2() * N, cy = r2() * N, R = 1.6 + r2() * r2() * r2() * 9, m = Math.ceil(R) + 1; if (r2() > 0.25 + patch[(cy | 0) * N + (cx | 0)] * 1.1) continue;
    for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) {
      const px = (cx | 0) + x, py = (cy | 0) + y, dx = px + 0.5 - cx, dy = py + 0.5 - cy, d = Math.hypot(dx, dy) / R; if (d > 1.15) continue;
      const rim = Math.max(0, 1 - Math.abs(d - 0.86) / 0.32), spot = Math.max(0, 1 - Math.hypot(dx / R + 0.36, dy / R + 0.42) / 0.42); bub[((py + N) % N) * N + ((px + N) % N)] = spot * 0.75 - rim * 0.62 * (0.55 + 0.45 * (dx + dy) / R);
    }
  }
  const D = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)], q = (v) => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, j = i * 4, gx = (at(x + 1, y) - at(x - 1, y)) * 2 + at(x + 2, y) - at(x - 2, y), gy = (at(x, y + 1) - at(x, y - 1)) * 2 + at(x, y + 2) - at(x, y - 2);
    D[j] = q(gx * 3.2); D[j + 1] = q(gy * 3.2); D[j + 2] = (h[i] - lo) / (hi - lo) * 255; D[j + 3] = q(bub[i]);
  }
  return D;
}
