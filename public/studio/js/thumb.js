// The little split print each job shows on the home screen. Drawn once, kept with the job.
import { makeEngine } from './player.js';
import { picture } from './photos.js';
import { reviveFit, saveJob } from './store.js';
import { frame, cut } from './split.js';
import { makeCanvas } from './util.js';
import * as art from './art.js';

let E = null, line = Promise.resolve();
export const jobThumb = (job) => (line = line.then(() => draw(job), () => draw(job)));
async function draw(job) {
  if (job.recap) return collage(job);
  const s = job.spots.find((x) => x.before && x.after) || job.spots.find((x) => x.before); if (!s) return null;
  const c = makeCanvas(400, 400), g = c.getContext('2d'), b = await picture(s.before); g.imageSmoothingQuality = 'high';
  const cover = (p) => { const k = Math.max(400 / p.width, 400 / p.height); g.drawImage(p, 200 - p.width * k / 2, 200 - p.height * k / 2, p.width * k, p.height * k); };
  if (!s.after) cover(b);
  else {
    if (!E) E = await makeEngine(makeCanvas(64, 64)); E.clearPairs();
    const rt = E.addPair({ before: b, after: await picture(s.after), fit: s.fit && s.fit.ok ? reviveFit(s.fit) : {}, light: s.light, focus: s.focus || null }, 640), [x, y] = cut(rt, frame(rt, 1), 400, 400);
    g.drawImage(y, 0, 0); g.save(); g.beginPath(); g.rect(0, 0, 200, 400); g.clip(); g.drawImage(x, 0, 0); g.restore(); E.clearPairs();
    const t = art.tapeBlank(440, 34, { color: job.reel.tape, seed: 5, cut: [false, false] }); g.translate(200, 200); g.rotate(Math.PI / 2 + 0.012); g.drawImage(t, -t.width / 2, -t.height / 2);
  }
  job.thumb = c.toDataURL('image/jpeg', 0.82); await saveJob(job, false); return job.thumb;
}
// A recap is four of its jobs on one print, before over after, with the tape across them.
async function collage(job) {
  const c = makeCanvas(400, 400), g = c.getContext('2d'), list = job.spots.filter((s) => s.before && s.after).slice(0, 4), w = 400 / list.length; if (!list.length) return null;
  if (!E) E = await makeEngine(makeCanvas(64, 64)); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 400);
  for (let i = 0; i < list.length; i++) {
    const s = list[i]; E.clearPairs(); const rt = E.addPair({ before: await picture(s.before), after: await picture(s.after), fit: s.fit && s.fit.ok ? reviveFit(s.fit) : {}, light: s.light, focus: s.focus || null }, 480), W = Math.round(w) - 4, [b, a] = cut(rt, frame(rt, W / 400), W, 400), x = Math.round(i * w) + 2;
    g.drawImage(b, 0, 0, W, 200, x, 0, W, 200); g.drawImage(a, 0, 200, W, 200, x, 200, W, 200);
  }
  E.clearPairs(); const t = art.tapeBlank(440, 34, { color: job.reel.tape, seed: 8, cut: [false, false] }); g.translate(200, 200); g.rotate(-0.012); g.drawImage(t, -t.width / 2, -t.height / 2);
  job.thumb = c.toDataURL('image/jpeg', 0.82); await saveJob(job, false); return job.thumb;
}
