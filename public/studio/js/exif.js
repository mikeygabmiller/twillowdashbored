// When was this photo taken? Only the date is read. The saved copy is redrawn, so the
// location and everything else a phone hides in a photo is gone before it's stored.
export async function takenAt(file) {
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return null;
    let p = 2;
    while (p + 4 < v.byteLength) {
      const m = v.getUint16(p), n = v.getUint16(p + 2); if ((m & 0xff00) !== 0xff00) break;
      if (m === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return tiff(v, p + 10);
      p += 2 + n;
    }
  } catch (e) { /* cut short or odd: no date */ }
  return null;
}
function tiff(v, o) {
  const le = v.getUint16(o) === 0x4949, u16 = (a) => v.getUint16(a, le), u32 = (a) => v.getUint32(a, le);
  const find = (dir, tag) => { const n = u16(dir); for (let i = 0; i < n; i++) { const e = dir + 2 + i * 12; if (u16(e) === tag) return e; } return 0; };
  const str = (e) => { const n = u32(e + 4), a = n > 4 ? o + u32(e + 8) : e + 8; let s = ''; for (let i = 0; i < n - 1; i++) s += String.fromCharCode(v.getUint8(a + i)); return s; };
  const d0 = o + u32(o + 4), ex = find(d0, 0x8769); let e = 0;
  if (ex) { const d1 = o + u32(ex + 8); e = find(d1, 0x9003) || find(d1, 0x9004); }
  if (!e) e = find(d0, 0x0132);
  const m = e && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(str(e)); if (!m || m[1] === '0000') return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
}
