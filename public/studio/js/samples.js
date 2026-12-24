// Four real jobs of his, ready to play the first time he opens this. Photos he has
// already cleared for posting, and the words his own posts use for them.
import { newJob, newSpot, saveJob, pref, setPref } from './store.js';
import { DEFAULT_REEL } from './engine.js';

const LIST = [
  { id: 's-rav4', title: 'RAV4 cargo mat', kind: 'cargo', spots: [['rav4', 'Cargo area']], reel: { tool: 'spray', hook: 'This RAV4 was pretty dirty.', seed: 7 } },
  { id: 's-mdx', title: 'MDX, inside', kind: 'whole', spots: [['seat', 'Back seat', 'extract'], ['cargo', 'Cargo area', 'peel']], reel: { tool: 'extract', hook: "No judgment, I've seen it all", seed: 21 } },
  { id: 's-wheel', title: 'Steering wheel', kind: 'steering', spots: [['wheel', 'Steering wheel']], reel: { tool: 'peel', hook: "Yes, that's mold.", seed: 4 } },
  { id: 's-mat', title: 'Kid row floor mat', kind: 'mat', spots: [['mat', 'Floor mat']], reel: { tool: 'tape', hook: 'Found: one chicken.', seed: 12 } },
];
export async function seed() {
  if (pref('seeded', 0) >= 1) return false;
  const fits = await (await fetch(new URL('../samples/fits.json', import.meta.url))).json();
  for (let i = 0; i < LIST.length; i++) {
    const s = LIST[i], t = Date.now() - i * 1000;
    await saveJob(newJob({ id: s.id, title: s.title, kind: s.kind, sample: true, thumb: new URL(`../samples/print-${s.id.slice(2)}.jpg`, import.meta.url).href, created: t, updated: t, reel: { ...DEFAULT_REEL, ...s.reel },
      spots: s.spots.map(([n, name, tool = null]) => newSpot({ id: s.id + n, name, tool, before: `sample:${n}-before`, after: `sample:${n}-after`, fit: fits[n] })) }), false);
  }
  setPref('seeded', 1); return true;
}
