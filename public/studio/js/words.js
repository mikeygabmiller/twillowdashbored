// The words on the tape and under the post. His voice: short, first person, nothing the
// photo doesn't show. Everything here is a starting point he can type over.
// No em dashes, no invented stories, no prices, nothing about being licensed or insured.
import { IDEAS } from './ideas.js';

export const TOWNS = ['Snohomish', 'Lake Stevens', 'Everett', 'Monroe', 'Mill Creek', 'Marysville', 'Bothell', 'Duvall', 'Mukilteo', 'Woodinville', 'Granite Falls', 'Arlington'];

// `tool` is what a new reel of that kind starts with, `also` what a recap reaches for when
// that one's already been used. `tip` goes in the caption, `say` is the same advice cut down
// for the screen. Both come from his own posts (mikeysite: posts.cjs, GBP-POSTS.md).
export const KINDS = [
  { id: 'mat', name: 'Floor mat', it: 'floor mat', tool: 'spray', also: ['foam', 'peel'], hooks: ['Same floor mat.', "Yes, it's the same mat", "Let's find this floor mat"],
    of: 'floor mats', say: 'Pull the mat out and shake it off outside. Soap and a stiff brush, along the grooves. Dry both sides before it goes back in.',
    tip: 'If yours looks like the first one: pull it out, shake it off outside, then car wash soap and a stiff brush along the grooves. Dry both sides before it goes back in, or it traps water against the carpet.', ask: "What's the strangest thing you've found under a floor mat?" },
  { id: 'cargo', name: 'Cargo area', it: 'cargo area', tool: 'spray', also: ['peel', 'extract'], hooks: ['Same cargo area.', 'The back gets the worst of it', 'When I opened the hatch'],
    of: 'the cargo area', say: 'Scrub the mat along the grooves. Across them just skips over the dirt sitting in the bottom. Then dry both sides before it goes back.',
    tip: 'Cargo areas take a beating: groceries, sports gear, dogs, wet boots. If you have a rubber mat back there, scrub along the grooves. Scrubbing across them skips right over the dirt at the bottom.', ask: "What's in the back of yours right now?" },
  { id: 'seat', name: 'Seats', it: 'back seat', tool: 'steam', also: ['extract', 'peel'], hooks: ['Same back seat.', "No judgment, I've seen it all", 'What the car seat was hiding'],
    of: 'seats', say: 'Everything loose comes out first. Then vacuum before any cleaner touches it, or the crumbs turn to paste.',
    tip: 'Doing yours at home? Take everything loose out first, then vacuum before any cleaner touches it. Wet crumbs turn into paste in the seams.', ask: 'What did you find the last time you looked under the seats?' },
  { id: 'footwell', name: 'Footwell', it: 'footwell', tool: 'extract', also: ['steam', 'peel'], hooks: ['Same footwell.', 'Where your feet live', "No judgment, I've seen it all"],
    of: 'the footwell', say: 'Slide the seat all the way forward and vacuum. Then all the way back and vacuum again. A lot of it hides in the seat tracks.',
    tip: 'Slide the seat all the way forward and vacuum, then all the way back and vacuum again. A lot of what is under there hides in the seat tracks.', ask: 'When did you last slide yours all the way back?' },
  { id: 'dash', name: 'Dash', it: 'dash', tool: 'steam', also: ['peel', 'slide'], hooks: ['Same dash.', 'The dust you stopped noticing'],
    of: 'the dash', say: 'Dry first. A soft brush lifts the dust. A wet cloth on a dusty dash just makes mud in the grain.',
    tip: 'A soft dry brush first, for the vents and the seams, then a barely damp microfiber. Wiping dry dust with a wet towel just moves it around.', ask: 'How long since yours got more than a sleeve?' },
  { id: 'steering', name: 'Steering wheel', it: 'steering wheel', tool: 'steam', also: ['peel', 'tape'], hooks: ['Same steering wheel.', 'You touch this every day'],
    of: 'the steering wheel', say: 'Interior cleaner on a microfiber, not sprayed at the wheel. Fold to a clean side every pass.',
    tip: 'Put interior cleaner on a microfiber, not straight on the wheel, and fold to a clean side every pass.', ask: 'When did yours last get cleaned?' },
  { id: 'paint', name: 'Paint', it: 'paint', tool: 'foam', also: ['squeegee', 'spray'], hooks: ['Same car.', "There's a color under there"],
    of: 'paint', say: 'Rinse the whole car before you touch it. Then two buckets: one for soap, one to rinse the mitt.',
    tip: 'Rinse the whole car before you touch it, and use two buckets: one for soap, one to rinse the mitt. A lot of the fine scratches you see in the sun come from washing.', ask: 'What color is yours supposed to be?' },
  { id: 'wheels', name: 'Wheels', it: 'wheel', tool: 'foam', also: ['spray', 'peel'], hooks: ['Same wheel.', "That's brake dust"],
    of: 'wheels', say: 'Give your wheels their own brush and their own mitt. That way the grit never ends up on your paint.',
    tip: 'Wheels get their own brush and their own mitt, so that grit never ends up on your paint.', ask: 'What color are yours under there?' },
  { id: 'headlight', name: 'Headlight', it: 'headlight', tool: 'polish', also: ['peel', 'tape'], hooks: ['Same headlight.', "It's not your bulbs", 'Yours might look like this'],
    of: 'headlights', say: "That haze is on the outside of the plastic. It's sun damage, so a brighter bulb won't fix it.",
    tip: "That haze is on the outside of the plastic. It's sun damage, so a brighter bulb won't fix it.", ask: 'Go look at yours in the daylight. Clear or cloudy?' },
  { id: 'glass', name: 'Glass', it: 'window', tool: 'squeegee', also: ['slide', 'tape'], hooks: ['Same window.', "You've been looking through this"],
    of: 'glass', say: "Do the inside too. Side to side inside, up and down outside. A streak's direction tells you which side it's on.",
    tip: 'Do the inside too. One damp towel to clean, one dry towel to finish, and wipe one direction inside and the other direction outside so you can tell which side a streak is on.', ask: 'Which side are your streaks on?' },
  { id: 'whole', name: 'Whole car', it: 'car', tool: 'slide', also: ['peel', 'snap'], hooks: ['Same car.', "No judgment, I've seen it all"],
    tip: '', ask: 'Which photo looks more like yours?' },
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) || IDEAS.find((k) => k.id === id) || null;
// The tip again, short enough to read off the screen or say out loud while the reel plays. A
// car with several spots gets the one for the first spot that has one.
export const tipFor = (job) => (job.recap ? { of: '', say: 'A few of my favorites. Which one looks the most like yours?' }
  : [job.kind, ...(job.spots || []).filter((x) => x.on !== false).map((x) => kindNamed(x.name || ''))].map(kindOf).find((k) => k && k.say) || null);
export const sayFor = (job) => (tipFor(job) || { say: '' }).say;
// An idea is a post about its tip, so the tip comes with it. Never over words he typed himself.
export function teach(R, k) { const auto = !R.say || IDEAS.some((x) => x.say === R.say); if (!k || !auto) return; if (k.how) { R.say = k.say; R.sayOn = true; } else R.say = ''; }
// The spots on the camera's list, and which kind each one is.
export const SPOTS = [['Driver footwell', 'footwell'], ['Back seat', 'seat'], ['Cargo area', 'cargo'], ['Outside front corner', 'paint'], ['Dash', 'dash'], ['Wheel', 'wheels'], ['Headlight', 'headlight'], ['Floor mat', 'mat']];
export const kindNamed = (name) => { const s = SPOTS.find((x) => x[0] === name) || [...KINDS, ...IDEAS].map((k) => [k.name, k.id]).find((x) => x[0] === name); return s ? s[1] : ''; };
export const EVERY_HOOK = ['Same car.', "No judgment, I've seen it all", 'This is one car'];
export const hooksFor = (kind, recap) => { if (recap) return [recap.of ? `A few from ${recap.of}.` : 'A few of my favorites.', 'Which one is yours?', "No judgment, I've seen it all"]; const k = kindOf(kind); return [...new Set([...(k ? k.hooks : []), ...EVERY_HOOK])].slice(0, 6); };
export const NOTES = ['Yours next?', 'Which half is yours?', 'I come to you'];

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
const tag = (t) => '#' + t.toLowerCase().replace(/[^a-z]/g, '') + 'wa';
// Two of his towns sit in King County.
const county = (towns) => (towns.length && towns.every((t) => /Duvall|Woodinville/.test(t)) ? '#kingcountywa' : '#snohomishcounty');
// One caption for each place, because they work differently: Instagram can't link, a
// Google post with a phone number in it can get turned down.
export function captions(job, { ask = false } = {}) {
  if (job.recap) return recapWords(job.recap, ask);
  const k = kindOf(job.kind), n = job.spots.filter((s) => s.on).length, it = n > 1 && !(k && k.id === 'whole') ? 'car' : k ? k.it : 'car';
  const top = `Same ${it}, before and after.${job.town ? ` This one was in ${job.town}.` : ''}`;
  const tip = k && k.tip && !(n > 1) ? k.tip : '', q = k ? k.ask : 'Which side looks more like yours?';
  const outside = !k || k.out || /^(paint|wheels|headlight|glass|whole)$/.test(k.id); // never told what it is: don't call a wheel an interior
  const tags = [county(job.town ? [job.town] : []), '#mobiledetailing', outside ? '#cardetailing' : '#interiordetailing', '#beforeandafter', job.town ? tag(job.town) : '#pnw'];
  const join = (...a) => a.filter(Boolean).join('\n\n');
  return {
    Instagram: join(top, tip, ask ? 'Want yours done? Exact price in 60 seconds, link in bio.' : q, tags.join(' ')),
    Facebook: join(top, tip, ask ? `Want yours done? Exact price in 60 seconds: ${LINK}` : q),
    Google: join(top, tip, job.town ? `I come to your driveway in ${job.town}.` : 'I come to you, in Snohomish and the towns around it.'),
  };
}

function recapWords({ of, towns = [] }, ask) {
  const where = towns.length > 1 ? `${towns.slice(0, -1).join(', ')} and ${towns[towns.length - 1]}` : towns[0] || '', join = (...a) => a.filter(Boolean).join('\n\n');
  const top = `${of ? `A few from ${of}` : 'A few of my favorites'}, before and after.${where ? ` These were in ${where}.` : ''}`, q = 'Which one looks the most like yours?';
  const tags = [county(towns), '#mobiledetailing', '#cardetailing', '#beforeandafter', towns.length ? tag(towns[0]) : '#pnw'];
  return { Instagram: join(top, ask ? 'Want yours done? Exact price in 60 seconds, link in bio.' : q, tags.join(' ')), Facebook: join(top, ask ? `Want yours done? Exact price in 60 seconds: ${LINK}` : q), Google: join(top, 'I come to you, in Snohomish and the towns around it.') };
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
