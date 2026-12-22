// Repeating Google Calendar events, landing on the right days.
//
// The website subtracts his Google Calendar from what it offers. Until
// 2026-12-22 it read only the weekday of a repeating event: an every-8-weeks
// customer closed 1:00 PM on every Tuesday there is, and a monthly customer was
// never seen, so the site could have sold right over them. Every shape Google's
// own "Repeat" menu can write is here, in the exact form its feed writes it.
//
//   node test/repeats.test.js
import fs from 'fs';

let src = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
src = src.replace(/^export default \{[\s\S]*?^\};$/m, '');
const M = new Function('__env__', src + '\n; ENV = __env__; return { bkParseIcs, bkEventBusyOnDate, bkAddDays };')({ MESSAGES: { get: async () => null, put: async () => {}, delete: async () => {} } });

let pass = 0, fail = 0;
const same = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok ? '' : `\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`}`);
};
const section = (t) => console.log('\n' + t);
const ics = (...lines) => 'BEGIN:VCALENDAR\r\n' + lines.map((l) => 'BEGIN:VEVENT\r\n' + l.join('\r\n') + '\r\nEND:VEVENT\r\n').join('') + 'END:VCALENDAR\r\n';
const at = (d, from, to, ...more) => [`DTSTART;TZID=America/Los_Angeles:${d}T${from}00`, `DTEND;TZID=America/Los_Angeles:${d}T${to}00`, 'UID:one@google.com', 'SUMMARY:Test', ...more];
// Every day a feed is busy between two dates.
const days = (text, from, to) => {
  const ev = M.bkParseIcs(text), out = [];
  for (let d = from; d <= to; d = M.bkAddDays(d, 1)) if (ev.some((e) => M.bkEventBusyOnDate(e, d))) out.push(d);
  return out;
};

section('Every 8 weeks is every 8 weeks');
const eight = ics(at('20261111', '1300', '1530', 'RRULE:FREQ=WEEKLY;INTERVAL=8;COUNT=6'));
same('the Wednesdays 8 weeks apart, and none in between', days(eight, '2026-11-01', '2027-03-10'), ['2026-11-11', '2027-01-06', '2027-03-03']);
same('six times and then it stops', days(eight, '2027-03-10', '2028-06-01'), ['2027-04-28', '2027-06-23', '2027-08-18']);
same('at the hours he set', M.bkEventBusyOnDate(M.bkParseIcs(eight)[0], '2027-01-06'), { s: 780, e: 930 });
same('and the same clock time after the clocks change', M.bkEventBusyOnDate(M.bkParseIcs(eight)[0], '2027-04-28'), { s: 780, e: 930 });

section('Weekly, the way it always worked');
same('every Sunday', days(ics(at('20261206', '1030', '1200', 'RRULE:FREQ=WEEKLY;BYDAY=SU')), '2026-12-01', '2026-12-31'), ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']);
same('Mon, Wed and Fri until a date', days(ics(at('20261207', '0800', '0900', 'RRULE:FREQ=WEEKLY;UNTIL=20261217T075959Z;BYDAY=MO,WE,FR')), '2026-12-01', '2026-12-31'), ['2026-12-07', '2026-12-09', '2026-12-11', '2026-12-14', '2026-12-16']);
same('every 2 weeks on Mon and Thu keeps both in the same week', days(ics(at('20261203', '0800', '0900', 'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH')), '2026-12-01', '2027-01-05'), ['2026-12-03', '2026-12-14', '2026-12-17', '2026-12-28', '2026-12-31']);
same('weeks that start on Sunday count from Sunday', days(ics(at('20261203', '0800', '0900', 'RRULE:FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=SU,TH')), '2026-12-01', '2027-01-05'), ['2026-12-03', '2026-12-13', '2026-12-17', '2026-12-27', '2026-12-31']);

section('Monthly');
same('the same date every month', days(ics(at('20250415', '0800', '0900', 'RRULE:FREQ=MONTHLY;WKST=MO')), '2026-12-01', '2027-03-31'), ['2026-12-15', '2027-01-15', '2027-02-15', '2027-03-15']);
const second = ics(at('20261112', '0900', '1000', 'RRULE:FREQ=MONTHLY;BYDAY=2TH;UNTIL=20271014T235959Z', 'EXDATE;TZID=America/Los_Angeles:20270408T090000,20270610T090000', 'EXDATE:20270708T160000Z'));
same('the second Thursday, minus the three taken out', days(second, '2026-11-01', '2027-12-31'), ['2026-11-12', '2026-12-10', '2027-01-14', '2027-02-11', '2027-03-11', '2027-05-13', '2027-08-12', '2027-09-09', '2027-10-14']);
same('the last Friday', days(ics(at('20261127', '0800', '0900', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR')), '2026-11-01', '2027-02-28'), ['2026-11-27', '2026-12-25', '2027-01-29', '2027-02-26']);
same('the 31st skips the months without one', days(ics(at('20261031', '0800', '0900', 'RRULE:FREQ=MONTHLY')), '2026-10-01', '2027-03-31'), ['2026-10-31', '2026-12-31', '2027-01-31', '2027-03-31']);
same('the last day of the month', days(ics(at('20261130', '0800', '0900', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1')), '2026-11-01', '2027-02-28'), ['2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28']);
same('every 3 months', days(ics(at('20261110', '0800', '0900', 'RRULE:FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=10')), '2026-11-01', '2027-09-01'), ['2026-11-10', '2027-02-10', '2027-05-10', '2027-08-10']);
same('the last weekday of the month', days(ics(at('20261130', '0800', '0900', 'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1')), '2026-11-01', '2027-01-31'), ['2026-11-30', '2026-12-31', '2027-01-29']);

section('Daily and yearly');
same('every other day', days(ics(at('20261201', '0800', '0900', 'RRULE:FREQ=DAILY;INTERVAL=2;COUNT=4')), '2026-11-28', '2026-12-31'), ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07']);
same('once a year', days(ics(at('20250704', '0800', '0900', 'RRULE:FREQ=YEARLY')), '2026-01-01', '2027-12-31'), ['2026-07-04', '2027-07-04']);
same('a yearly all-day event is a birthday, not a day off', days(ics(['DTSTART;VALUE=DATE:20250107', 'DTEND;VALUE=DATE:20250108', 'SUMMARY:Birthday', 'RRULE:FREQ=YEARLY']), '2027-01-01', '2027-01-31'), []);
same('an all-day weekly one still takes the whole day', M.bkEventBusyOnDate(M.bkParseIcs(ics(['DTSTART;VALUE=DATE:20261207', 'DTEND;VALUE=DATE:20261208', 'SUMMARY:Off', 'RRULE:FREQ=WEEKLY']))[0], '2026-12-14'), { s: 0, e: 1440 });
same('and a repeating two-day one takes both', days(ics(['DTSTART;VALUE=DATE:20261205', 'DTEND;VALUE=DATE:20261207', 'SUMMARY:Camp', 'RRULE:FREQ=WEEKLY;INTERVAL=2']), '2026-12-01', '2026-12-31'), ['2026-12-05', '2026-12-06', '2026-12-19', '2026-12-20']);

section('One date moved or deleted on its own');
const weekly = ['RRULE:FREQ=WEEKLY'];
same('moved to Wednesday: the old Tuesday is free again', days(ics(at('20261201', '1300', '1500', ...weekly),
  ['DTSTART;TZID=America/Los_Angeles:20261216T130000', 'DTEND;TZID=America/Los_Angeles:20261216T150000', 'UID:one@google.com', 'SUMMARY:Test', 'RECURRENCE-ID;TZID=America/Los_Angeles:20261215T130000']), '2026-12-01', '2026-12-31'),
  ['2026-12-01', '2026-12-08', '2026-12-16', '2026-12-22', '2026-12-29']);
same('one date cancelled', days(ics(at('20261201', '1300', '1500', ...weekly),
  ['DTSTART:20261215T210000Z', 'DTEND:20261215T230000Z', 'UID:one@google.com', 'STATUS:CANCELLED', 'RECURRENCE-ID:20261215T210000Z']), '2026-12-01', '2026-12-31'), ['2026-12-01', '2026-12-08', '2026-12-22', '2026-12-29']);
same('one date marked free', days(ics(at('20261201', '1300', '1500', ...weekly),
  ['DTSTART:20261215T210000Z', 'DTEND:20261215T230000Z', 'UID:one@google.com', 'TRANSP:TRANSPARENT', 'RECURRENCE-ID:20261215T210000Z']), '2026-12-01', '2026-12-31'), ['2026-12-01', '2026-12-08', '2026-12-22', '2026-12-29']);
same('somebody else\'s moved date changes nothing', days(ics(at('20261201', '1300', '1500', ...weekly),
  ['DTSTART:20261216T210000Z', 'DTEND:20261216T230000Z', 'UID:two@google.com', 'SUMMARY:Other', 'RECURRENCE-ID:20261215T210000Z']), '2026-12-14', '2026-12-17'), ['2026-12-15', '2026-12-16']);

section('An ordinary event is untouched');
same('one day, once', days(ics(at('20261228', '1200', '1500')), '2026-12-01', '2027-02-01'), ['2026-12-28']);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
