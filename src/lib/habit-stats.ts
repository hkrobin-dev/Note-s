/** Pure habit math, shared by the server (AI context) and the client. Dates are "YYYY-MM-DD". */

export type HabitLite = {
  id: number;
  kind: "build" | "quit";
  days: number[];
  target: number;
  createdAt: string;
};

const DAY = 86_400_000;
const toMs = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => fromMs(toMs(d) + n * DAY);
export const weekday = (d: string) => new Date(toMs(d)).getUTCDay();
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);

export function isScheduled(h: Pick<HabitLite, "days">, date: string) {
  return h.days.length === 0 || h.days.includes(weekday(date));
}

/** counts: date -> count for one habit */
export function habitStats(h: HabitLite, counts: Map<string, number>, today: string, createdDate: string) {
  const start = createdDate < today ? createdDate : today;

  if (h.kind === "quit") {
    const slips = [...counts.keys()].filter((d) => d <= today).sort();
    const last = slips[slips.length - 1];
    const clean = last ? daysBetween(last, today) : daysBetween(start, today);
    let best = 0;
    let prev = addDays(start, -1);
    for (const s of [...slips, addDays(today, 1)]) {
      best = Math.max(best, daysBetween(prev, s) - 1);
      prev = s;
    }
    const slipped30 = slips.filter((d) => d > addDays(today, -30)).length;
    return { current: Math.max(0, clean), best: Math.max(best, clean), rate: null as number | null, slips30: slipped30 };
  }

  const done = (d: string) => (counts.get(d) ?? 0) >= h.target;

  // current streak: today counts if done, otherwise it doesn't break the streak yet
  let current = 0;
  let d = done(today) || !isScheduled(h, today) ? today : addDays(today, -1);
  while (d >= start) {
    if (isScheduled(h, d)) {
      if (!done(d)) break;
      current++;
    }
    d = addDays(d, -1);
  }

  let best = 0;
  let run = 0;
  for (let x = start; x <= today; x = addDays(x, 1)) {
    if (!isScheduled(h, x)) continue;
    if (done(x)) best = Math.max(best, ++run);
    else if (x !== today) run = 0;
  }

  let scheduled = 0;
  let hit = 0;
  for (let x = addDays(today, -29); x <= today; x = addDays(x, 1)) {
    if (x < start || !isScheduled(h, x)) continue;
    if (x === today && !done(x)) continue; // today isn't over yet
    scheduled++;
    if (done(x)) hit++;
  }
  return { current, best, rate: scheduled ? hit / scheduled : null, slips30: 0 };
}
