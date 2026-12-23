// The practice plan and the rules for storing it. No DOM in here, so it can be tested with Node.

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const THEORY_SLOTS = 4;

// Hal Leonard "Time Flies... 1994-2009", Guitar Recorded Versions, no. 307163
export const BOOK_SONGS = [
  "All Around The World", "Cigarettes & Alcohol", "D'You Know What I Mean?", "Don't Look Back In Anger",
  "Falling Down", "Go Let It Out", "The Hindu Times", "I'm Outta Time", "The Importance Of Being Idle",
  "Let There Be Love", "Little By Little", "Live Forever", "Lord Don't Slow Me Down", "Lyla",
  "Roll With It", "Shakermaker", "She Is Love", "The Shock Of The Lightning", "Some Might Say",
  "Songbird", "Stand By Me", "Stop Crying Your Heart Out", "Sunday Morning Call", "Supersonic",
  "Whatever", "Who Feels Love?", "Wonderwall",
];

const DEFAULTS = { phase: 1, anchor: "Live Forever", project: "Don't Look Back In Anger", place: "", lesson: "" };

const simplify = (title) => title.toLowerCase().replace(/[^a-z0-9]/g, "");
const bookTitles = new Set(BOOK_SONGS.map(simplify));
export const isInBook = (title) => bookTitles.has(simplify(title));

/** The blocks for a day (0 = Monday). Tick ids differ by phase only where the block differs. */
export function blocksFor(day, { phase, anchor, project, place, lesson }) {
  if (day === 6) {
    return [{ id: "fun", time: "Any", title: "Play for fun",
      detail: "No rules, no courses. Open Time Flies at any song and play along." }];
  }
  const lessonDay = day % 2 === 1;
  const warmup = { id: "warmup", time: lessonDay ? "5" : "10", title: "Warm-up",
    detail: "Justin Guitar app: one upbeat song to get your fingers moving." };

  if (lessonDay) {
    return [warmup, { id: "lesson", time: "20", title: `Justin Guitar lesson${lesson ? `: ${lesson}` : ""}`,
      detail: `${place ? `${place}. ` : ""}Watch a little, then play it. Carry on with the same lesson until it feels easy.` },
    { id: "project", time: "20", title: `Project song: ${project || "not chosen"}`,
      detail: `Deep work${isInBook(project) ? " from the Time Flies book" : ""}, bar by bar: intro, fills, solo, changes.` }];
  }
  const course = phase === 2
    ? { id: "blues", time: "20", title: "Blues Lead course",
        detail: "Udemy: one lesson or lick. Slow it down and play it cleanly before speeding up." }
    : { id: "tone", time: "20", title: "Tone Toolkit",
        detail: "Build or tweak one patch on your amp. Stop when the 20 minutes are up." };
  return [warmup, course, { id: "anchor", time: "15–20", title: `Anchor song: ${anchor || "not chosen"}`,
    detail: phase === 2 ? "Straight through, without stopping for mistakes."
      : "Straight through, using the tone you just dialled in." }];
}

export const dayMinutes = (day) => (day === 6 ? "As long as you like" : day % 2 ? "45 minutes" : "45–50 minutes");
export const tickId = (day, blockId) => `${day}:${blockId}`;

/** "2026-12-21" for a date, in local time. */
export function dateKey(date) {
  const two = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
export function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}
export const dayIndex = (date) => (date.getDay() + 6) % 7;
export const mondayOf = (date) => addDays(date, -dayIndex(date));

/** Phase, songs and lesson for a week: its own choice, or else the most recent earlier week's. */
export function settingsFor(state, weekKey) {
  const earlier = Object.keys(state.weeks).filter((k) => k <= weekKey).sort().reverse();
  const pick = (field) => {
    const key = earlier.find((k) => state.weeks[k][field] !== undefined);
    return key ? state.weeks[key][field] : DEFAULTS[field];
  };
  return Object.fromEntries(Object.keys(DEFAULTS).map((field) => [field, pick(field)]));
}

export function progressFor(state, weekKey) {
  const settings = settingsFor(state, weekKey);
  const ticks = state.weeks[weekKey]?.ticks ?? {};
  const days = DAYS.map((_, day) => {
    const blocks = blocksFor(day, settings);
    return { done: blocks.filter((b) => ticks[tickId(day, b.id)]).length, total: blocks.length };
  });
  return { days, done: days.reduce((n, d) => n + d.done, 0), total: days.reduce((n, d) => n + d.total, 0) };
}

/** Every finished lesson, newest first. */
export function finishedLessons(state) {
  return Object.entries(state.weeks)
    .flatMap(([weekKey, week]) => Object.entries(week.finished ?? {}).map(([id, lesson]) => ({ weekKey, id, ...lesson })))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

/** Clears a week's ticks and notes. Phase, songs and finished lessons stay. */
export function resetWeek(state, weekKey) {
  const week = state.weeks[weekKey];
  if (week) { delete week.ticks; delete week.notes; }
}

/** Reads saved or imported data, keeping only what is recognised. Throws if it isn't Practice Plan data. */
export const parseState = (text) => cleanState(JSON.parse(text));

export function cleanState(raw) {
  if (raw?.app !== "practice-plan" || typeof raw.weeks !== "object" || raw.weeks === null) {
    throw new Error("Not a Practice Plan backup");
  }
  const weeks = {};
  for (const [key, week] of Object.entries(raw.weeks)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || typeof week !== "object" || week === null) continue;
    const clean = {};
    if (week.phase === 1 || week.phase === 2) clean.phase = week.phase;
    for (const field of ["anchor", "project", "place", "lesson", "notes"]) {
      if (typeof week[field] === "string") clean[field] = week[field];
    }
    if (typeof week.ticks === "object" && week.ticks !== null) {
      clean.ticks = Object.fromEntries(Object.entries(week.ticks).filter(([, v]) => v === true));
    }
    if (typeof week.finished === "object" && week.finished !== null) {
      clean.finished = Object.fromEntries(Object.entries(week.finished)
        .filter(([, l]) => typeof l?.title === "string" && typeof l?.date === "string")
        .map(([id, l]) => [id, { title: l.title, date: l.date, place: typeof l.place === "string" ? l.place : "" }]));
    }
    weeks[key] = clean;
  }
  return { app: "practice-plan", weeks };
}
export const emptyState = () => ({ app: "practice-plan", weeks: {} });

/** The same text for the same plan, whatever order it was written in and ignoring empty weeks. */
export function canonical(value) {
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  const parts = Object.keys(value).sort().map((k) => [k, canonical(value[k])]).filter(([, v]) => v !== undefined && v !== "{}");
  return `{${parts.map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(",")}}`;
}

/**
 * Combines this device's plan with the saved one. `base` is what both last agreed on, so a change (or an
 * un-tick) on either side is kept. If both changed the same thing this device wins, except notes: both are kept.
 */
export function mergeStates(base, mine, theirs) {
  const pick = (b, m, t) => (canonical(m ?? null) === canonical(b ?? null) ? t : m);
  const mergeMap = (b = {}, m = {}, t = {}) => {
    const out = {};
    for (const key of new Set([...Object.keys(m), ...Object.keys(t)])) {
      const value = pick(b[key], m[key], t[key]);
      if (value !== undefined) out[key] = value;
    }
    return out;
  };
  const mergeNotes = (b = "", m = "", t = "") => {
    if (m === b || m === t) return t;
    if (t === b || m.includes(t)) return m;
    return t.includes(m) ? t : `${t}\n${m}`;
  };
  const weeks = {};
  for (const key of new Set([...Object.keys(mine.weeks), ...Object.keys(theirs.weeks)])) {
    const [b, m, t] = [base, mine, theirs].map((s) => s.weeks[key] ?? {});
    const week = mergeMap(b, m, t);
    for (const map of ["ticks", "finished"]) {
      week[map] = mergeMap(b[map], m[map], t[map]);
      if (!Object.keys(week[map]).length) delete week[map];
    }
    week.notes = mergeNotes(b.notes, m.notes, t.notes);
    if (!week.notes) delete week.notes;
    if (Object.keys(week).length) weeks[key] = week;
  }
  return { app: "practice-plan", weeks };
}
