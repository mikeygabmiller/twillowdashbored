// The words on the tape and under the post. His voice: short, first person, nothing the
// photo doesn't show. Everything here is a starting point he can type over.
// No em dashes, no invented stories, no prices, nothing about being licensed or insured.
// Mikey, 2026-12-24: the first captions were "strange and unnatural". They all opened "Same X,
// before and after.", ran on about how to clean it and ended on a quiz question. So: what it was, how it came out,
// one thing to try at home, stop. If he wouldn't say it to somebody in their driveway, it's out.
import { IDEAS } from './ideas.js';

export const TOWNS = ['Snohomish', 'Lake Stevens', 'Everett', 'Monroe', 'Mill Creek', 'Marysville', 'Bothell', 'Duvall', 'Mukilteo', 'Woodinville', 'Granite Falls', 'Arlington'];

// `tool` is what a new reel of that kind starts with, `also` what a recap reaches for when
// that one's already been used. `line` opens the caption, `tip` follows it, and `say` is advice for him to read out loud
// or put on the screen. Both come from his own posts (mikeysite: posts.cjs, GBP-POSTS.md).
export const KINDS = [
  { id: 'mat', name: 'Floor mat', it: 'floor mat', tool: 'spray', also: ['foam', 'peel'], hooks: ["This mat needed it.", "Cleaned up a floor mat."],
    of: 'floor mats', say: 'Pull the mat out and shake it off outside. Soap and a stiff brush, along the grooves. Dry both sides before it goes back in.',
    line: "This floor mat had a lot of dirt in it. Big difference.",
    tip: "If you do yours at home, let both sides dry before you put it back in. Otherwise the carpet stays wet underneath." },
  { id: 'cargo', name: 'Cargo area', it: 'cargo area', tool: 'spray', also: ['peel', 'extract'], hooks: ["This cargo area was pretty dirty.", "The back gets pretty dirty"],
    of: 'the cargo area', say: 'Scrub the mat along the grooves. Across them just skips over the dirt sitting in the bottom. Then dry both sides before it goes back.',
    line: "This cargo area was pretty dirty. It's a lot cleaner now.",
    tip: "If you have a rubber mat back there, scrub along the grooves instead of across them. You'll get a lot more of the dirt out." },
  { id: 'seat', name: 'Seats', it: 'back seat', tool: 'steam', also: ['extract', 'peel'], hooks: ["These seats needed it.", "No judgment, I've seen it all"],
    of: 'seats', say: 'Everything loose comes out first. Then vacuum before any cleaner touches it, or the crumbs turn to paste.',
    line: "These seats needed a good cleaning, and they look a lot better now.",
    tip: "If you do yours at home, vacuum before you put any cleaner on them. Wet crumbs are a lot harder to get out." },
  { id: 'footwell', name: 'Footwell', it: 'footwell', tool: 'extract', also: ['steam', 'peel'], hooks: ["This floor was pretty rough.", "No judgment, I've seen it all"],
    of: 'the footwell', say: 'Slide the seat all the way forward and vacuum. Then all the way back and vacuum again. A lot of it hides in the seat tracks.',
    line: "This floor was pretty rough. It came out a lot better.",
    tip: "When you vacuum yours, slide the seat all the way back too. A bunch of dirt gets stuck in the tracks." },
  { id: 'dash', name: 'Dash', it: 'dash', tool: 'steam', also: ['peel', 'slide'], hooks: ["This dash was pretty dusty.", "Cleaned up a dusty dash."],
    of: 'the dash', say: 'Dry first. A soft brush lifts the dust. A wet cloth on a dusty dash just makes mud in the grain.',
    line: "This dash was pretty dusty. It looks a lot better now.",
    tip: "For yours, get the dust off with a dry brush first. A wet towel just smears it around." },
  { id: 'steering', name: 'Steering wheel', it: 'steering wheel', tool: 'steam', also: ['peel', 'tape'], hooks: ["This steering wheel needed it.", "Cleaned up a steering wheel."],
    of: 'the steering wheel', say: 'Interior cleaner on a microfiber, not sprayed at the wheel. Fold to a clean side every pass.',
    line: "This steering wheel had a lot of grime on it. It came out a lot better.",
    tip: "If you do yours at home, spray the cleaner on a towel and not right on the wheel." },
  { id: 'paint', name: 'Paint', it: 'paint', tool: 'foam', also: ['squeegee', 'spray'], hooks: ["This car needed a wash.", "Cleaned this one up."],
    of: 'paint', say: 'Rinse the whole car before you touch it. Then two buckets: one for soap, one to rinse the mitt.',
    line: "This one needed a good wash. It looks a lot better now.",
    tip: "If you wash yours at home, rinse all the loose dirt off first. That's how you keep from scratching the paint." },
  { id: 'wheels', name: 'Wheels', it: 'wheel', tool: 'foam', also: ['spray', 'peel'], hooks: ["Cleaned up these wheels.", "These wheels were pretty dirty."],
    of: 'wheels', say: 'Give your wheels their own brush and their own mitt. That way the grit never ends up on your paint.',
    line: "These wheels were pretty dirty. They came out a lot better.",
    tip: "If you do yours at home, use a separate mitt for the wheels so you don't get that grit on your paint." },
  { id: 'headlight', name: 'Headlight', it: 'headlight', tool: 'polish', also: ['peel', 'tape'], hooks: ["This headlight was pretty cloudy.", "Cleared up a headlight."],
    of: 'headlights', say: "That haze is on the outside of the plastic. It's sun damage, so a brighter bulb won't fix it.",
    line: "This headlight was pretty cloudy. It's a lot clearer now.",
    tip: "That haze is sun damage on the outside of the plastic, so a new bulb won't fix it." },
  { id: 'glass', name: 'Glass', it: 'window', tool: 'squeegee', also: ['slide', 'tape'], hooks: ["This window needed it.", "Cleaned up this glass."],
    of: 'glass', say: "Do the inside too. Side to side inside, up and down outside. A streak's direction tells you which side it's on.",
    line: "This glass needed a good cleaning. It looks a lot better now.",
    tip: "If you do yours at home, wipe side to side on the inside and up and down on the outside. Then you'll know which side a streak is on." },
  { id: 'whole', name: 'Whole car', it: 'car', tool: 'slide', also: ['peel', 'snap'], hooks: ["Cleaned this one up.", "No judgment, I've seen it all"],
    line: "This one needed a good cleaning. It came out a lot better.",
    tip: "" },
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) || IDEAS.find((k) => k.id === id) || null;
// The tip again, short enough to read off the screen or say out loud while the reel plays. A
// car with several spots gets the one for the first spot that has one.
export const tipFor = (job) => (job.recap ? { of: '', say: 'Here are a few of my favorites.' }
  : [job.kind, ...(job.spots || []).filter((x) => x.on !== false).map((x) => kindNamed(x.name || ''))].map(kindOf).find((k) => k && k.say) || null);
export const sayFor = (job) => (tipFor(job) || { say: '' }).say;
// A tip goes on the screen only when he taps for it: chopped into pieces with nobody talking, it
// read as strange. Changing what the photo is takes the old kind's tip off, never words he typed.
export function teach(R, k) { if (k && (!R.say || [...KINDS, ...IDEAS].some((x) => x.say === R.say))) R.say = ''; }
// The spots on the camera's list, and which kind each one is.
export const SPOTS = [['Driver footwell', 'footwell'], ['Back seat', 'seat'], ['Cargo area', 'cargo'], ['Outside front corner', 'paint'], ['Dash', 'dash'], ['Wheel', 'wheels'], ['Headlight', 'headlight'], ['Floor mat', 'mat']];
export const kindNamed = (name) => { const s = SPOTS.find((x) => x[0] === name) || [...KINDS, ...IDEAS].map((k) => [k.name, k.id]).find((x) => x[0] === name); return s ? s[1] : ''; };
export const EVERY_HOOK = ['Cleaned this one up.', "No judgment, I've seen it all", 'This one needed it.'];
export const hooksFor = (kind, recap) => { if (recap) return [recap.of ? `A few from ${recap.of}.` : 'A few of my favorites.', 'These came out a lot better.', "No judgment, I've seen it all"]; const k = kindOf(kind); return [...new Set([...(k ? k.hooks : []), ...EVERY_HOOK])].slice(0, 6); };
export const NOTES = ['Came out a lot better.', 'I come to you'];

// True or not at all: only said when both photos carry a time and it's the same day.
export function later(b, a) {
  if (!b || !a || a <= b) return '';
  const m = Math.round((a - b) / 60000); if (m < 10 || m > 12 * 60 || new Date(a).toDateString() !== new Date(b).toDateString()) return '';
  const hr = Math.floor(m / 60), mn = m % 60; if (!hr) return `${mn} minutes later`;
  return `${hr} ${hr === 1 ? 'hour' : 'hours'}${mn >= 5 ? ` ${mn} min` : ''} later`;
}
export const sameDay = (b, a) => !!(b && a && new Date(a).toDateString() === new Date(b).toDateString());
export const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const LINK = 'https://mikeysdetailing.com';
// Two of his towns sit in King County.
const county = (towns) => (towns.length && towns.every((t) => /Duvall|Woodinville/.test(t)) ? '#kingcountywa' : '#snohomishcounty');
// One caption for each place, because they work differently: Instagram can't link, a
// Google post with a phone number in it can get turned down.
const BOOK = 'If you want yours done, you can get a price in 60 seconds.', HOME = "I'm based in Snohomish, and I come to you.";
const join = (...a) => a.filter(Boolean).join('\n\n');
const three = (top, tip, ask, tags, near) => ({
  Instagram: join(top, tip, ask && `${BOOK} The link is in my bio.`, tags.join(' ')),
  Facebook: join(top, tip, ask && `${BOOK} ${LINK}`),
  Google: join(top, tip, near),
});
export function captions(job, { ask = false } = {}) {
  if (job.recap) return recapWords(job.recap, ask);
  const n = job.spots.filter((s) => s.on).length, k = n > 1 ? kindOf('whole') : kindOf(job.kind) || kindOf('whole');
  const outside = k.out || /^(paint|wheels|headlight|glass|whole)$/.test(k.id); // never told what it is: don't call a wheel an interior
  return three(k.line + (job.town ? ` I was out in ${job.town} for this one.` : ''), k.tip, ask, [county(job.town ? [job.town] : []), '#mobiledetailing', outside ? '#cardetailing' : '#interiordetailing'], HOME);
}

function recapWords({ of, towns = [] }, ask) {
  const where = towns.length > 1 ? `${towns.slice(0, -1).join(', ')} and ${towns[towns.length - 1]}` : towns[0] || '';
  return three(`Here are a few ${of ? `from ${of}` : 'of my favorites'}.${where ? ` I was out in ${where} for these.` : ''}`, '', ask, [county(towns), '#mobiledetailing', '#cardetailing'], HOME);
}

// Straight off his Google profile, word for word, slips and all. Never shorten one, never fix one,
// never add one that isn't on mikeysdetailing.com/reviews/. Under 100 characters, or there's no
// time to read it on the end of a reel.
export const REVIEWS = [
  ['Monica M.', 'March 2025', 'Amazing! Super focused and detailed, my car looks wonderful!'],
  ['Cana C.', 'July 2025', 'Great service that came right to my house and affordable price!'],
  ['Brittany H.', 'October 2026', '10/10 experience my car looks brand new!.'],
  ['Laura', 'February 2025', 'Excellent, detailed service at a fair price! Highly recommend.'],
  ['Marlie P.', 'March 2026', 'Mikey does a great job! He is very easy to communicate with and he made my car sparkle.'],
  ['Marnie S.', 'April 2025', 'Affordable, convenient and easy to schedule : )'],
  ['Kailey B.', 'March 2025', 'The BEST!! My car hasn’t felt this clean since I got it! Highly recommend and will be back!'],
  ['Ruth H.', 'May 2026', 'Mikey did a wonderful job detailing our CRV and we plan to use his services again in the future!'],
].map(([by, when, text]) => ({ by, when, text }));
