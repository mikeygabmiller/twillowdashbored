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
  const s = job.spots.find((x) => x.before && x.after) || job.spots.find((x) => x.before); if (!s) return null;
  const c = makeCanvas(400, 400), g = c.getContext('2d'), b = await picture(s.before); g.imageSmoothingQuality = 'high';
  const cover = (p) => { const k = Math.max(400 / p.width, 400 / p.height); g.drawImage(p, 200 - p.width * k / 2, 200 - p.height * k / 2, p.width * k, p.height * k); };
  if (!s.after) cover(b);
  else {
    if (!E) E = await makeEngine(makeCanvas(64, 64)); E.clearPairs();
    const rt = E.addPair({ before: b, after: await picture(s.after), fit: s.fit && s.fit.ok ? reviveFit(s.fit) : {}, light: s.light }, 640), [x, y] = cut(rt, frame(rt, 1), 400, 400);
    g.drawImage(y, 0, 0); g.save(); g.beginPath(); g.rect(0, 0, 200, 400); g.clip(); g.drawImage(x, 0, 0); g.restore(); E.clearPairs();
    const t = art.tapeBlank(440, 34, { color: job.reel.tape, seed: 5, cut: [false, false] }); g.translate(200, 200); g.rotate(Math.PI / 2 + 0.012); g.drawImage(t, -t.width / 2, -t.height / 2);
  }
  job.thumb = c.toDataURL('image/jpeg', 0.82); await saveJob(job, false); return job.thumb;
}
