// Writes the list of files 50/50 keeps on the phone, and a name that changes whenever any
// of them does, into public/studio/sw.js. Run it after changing anything in there:
//   node scripts/studio-sw.mjs          writes it
//   node scripts/studio-sw.mjs --check  only says whether it's current
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';

const ROOT = fileURLToPath(new URL('../public/studio/', import.meta.url));
const SKIP = /(^|\/)(sw\.js|LICENSES\.txt|\.DS_Store)$/;
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

export function stamp() {
  const files = walk(ROOT).map((p) => relative(ROOT, p).split(sep).join('/')).filter((p) => !SKIP.test(p)).sort();
  const h = createHash('sha256'); for (const f of files) h.update(f + '\0').update(readFileSync(join(ROOT, f)));
  // index.html is asked for as "./": the server answers index.html with a redirect to it.
  const list = files.map((f) => (f === 'index.html' ? './' : './' + f));
  return `/* stamp */\nconst NAME = 'fifty-${h.digest('hex').slice(0, 10)}';\nconst FILES = ${JSON.stringify(list)};\n/* end stamp */`;
}
export const swPath = join(ROOT, 'sw.js');
const RE = /\/\* stamp \*\/[\s\S]*?\/\* end stamp \*\//;
export const isCurrent = () => { const m = readFileSync(swPath, 'utf8').match(RE); return !!m && m[0] === stamp(); };

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) { const ok = isCurrent(); console.log(ok ? 'current' : 'out of date: run node scripts/studio-sw.mjs'); process.exit(ok ? 0 : 1); }
  const s = readFileSync(swPath, 'utf8'); writeFileSync(swPath, s.replace(RE, () => stamp())); console.log('stamped', stamp().match(/fifty-\w+/)[0]);
}
