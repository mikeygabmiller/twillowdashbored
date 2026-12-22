// Pin "today" for a suite.
//
// Some suites book real days through the real engine, so what they see depends
// on the day they're run: his holidays, the 30-day window, a season that ended.
// Four of them went red on 2026-12-22 with nothing wrong in the app: ten days
// out was New Year's Day, which he takes off, and the November they counted was
// over. A suite that pins the calendar says the same thing on any day.
//
// Time still moves from the pinned moment, so anything that sorts by timestamp
// stays in order. Call it before loading the worker.
export function pinClock(iso) {
  const Real = globalThis.Date, from = Real.now(), to = Real.parse(iso);
  const now = () => to + Real.now() - from;
  globalThis.Date = class extends Real {
    constructor(...a) { super(...(a.length ? a : [now()])); }
    static now() { return now(); }
  };
}
