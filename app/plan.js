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

const DEFAULTS = { phase: 1, anchor: "Songbird", project: "Wonderwall", place: "", goal: 4 };

// Where to begin with open chords only.
export const STARTERS = {
  songbird: "A good first one: G, D and Em.",
  wonderwall: "A good second one: Em7, G, Dsus4, A7sus4 and C, capo on fret 2. One strumming pattern all through.",
};
export const SONG_STATUSES = { learning: "Learning", want: "Want to learn", can: "Can play" };

export const simplify = (title) => title.toLowerCase().replace(/[^a-z0-9]/g, "");
const bookTitles = new Set(BOOK_SONGS.map(simplify));
export const isInBook = (title) => bookTitles.has(simplify(title));

/** The blocks for a day (0 = Monday), your own items last. Tick ids differ by phase only where the block differs. */
export function blocksFor(day, settings, items = []) {
  const own = items.filter((item) => item.days[day]).map((item) => (
    { id: `item-${item.id}`, min: item.minutes, max: item.minutes, title: item.title, detail: "" }));
  return [...plannedBlocks(day, settings), ...own];
}

function plannedBlocks(day, { phase, anchor, project, place, lesson }) {
  if (day === 6) {
    return [{ id: "fun", min: 15, max: 15, title: "Play for fun",
      detail: "No rules, no courses. Open Time Flies at any song and play along, for as long as you like." }];
  }
  const lessonDay = day % 2 === 1;
  const warmupTime = lessonDay ? 5 : 10;
  const warmup = { id: "warmup", min: warmupTime, max: warmupTime, title: "Warm-up",
    detail: "Justin Guitar app: one upbeat song to get your fingers moving." };

  if (lessonDay) {
    return [warmup, { id: "lesson", min: 20, max: 20, title: `Justin Guitar${lesson ? `: ${lesson}` : " lesson"}`,
      detail: `${place ? `${place}. ` : ""}Watch it, then play it. Tick it off on the Lessons page when it feels comfortable, and go on to the next.` },
    { id: "project", min: 20, max: 20, title: `Project song: ${project || "not chosen"}`,
      detail: `Deep work${isInBook(project) ? " from the Time Flies book" : ""}, bar by bar: intro, fills, solo, changes.` }];
  }
  const course = phase === 2
    ? { id: "blues", min: 20, max: 20, title: "Blues Lead course",
        detail: "Udemy: one lesson or lick. Slow it down and play it cleanly before speeding up." }
    : { id: "tone", min: 20, max: 20, title: "Tone Toolkit",
        detail: "Build or tweak one patch on your amp. Stop when the 20 minutes are up." };
  return [warmup, course, { id: "anchor", min: 15, max: 20, title: `Anchor song: ${anchor || "not chosen"}`,
    detail: phase === 2 ? "Straight through, without stopping for mistakes."
      : "Straight through, using the tone you just dialled in." }];
}

export function lengthOf(blocks) {
  const [min, max] = ["min", "max"].map((k) => blocks.reduce((n, b) => n + b[k], 0));
  return min === max ? `${min}` : `${min}–${max}`;
}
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

/** Phase, songs, module and target for a week: its own choice, or else the most recent earlier week's. */
export function settingsFor(state, weekKey) {
  const earlier = Object.keys(state.weeks).filter((k) => k <= weekKey).sort().reverse();
  const pick = (field) => {
    const key = earlier.find((k) => state.weeks[k][field] !== undefined);
    return key ? state.weeks[key][field] : DEFAULTS[field];
  };
  return Object.fromEntries(Object.keys(DEFAULTS).map((field) => [field, pick(field)]));
}

/** Your own practice items as they stood in a week. Removing one leaves earlier weeks as they were. */
export function itemsFor(state, weekKey) {
  return Object.entries(state.items ?? {}).map(([id, item]) => ({ id, ...item }))
    .filter((item) => item.from <= weekKey && (!item.until || weekKey < item.until))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function weekBlocks(state, weekKey) {
  const settings = settingsFor(state, weekKey);
  settings.lesson = lessonsIn(state, settings.place).find((l) => !l.done)?.title;
  const items = itemsFor(state, weekKey);
  const ticks = state.weeks[weekKey]?.ticks ?? {};
  return DAYS.map((_, day) => blocksFor(day, settings, items).map((b) => ({ ...b, done: !!ticks[tickId(day, b.id)] })));
}

export function progressFor(state, weekKey) {
  const days = weekBlocks(state, weekKey).map((blocks) => ({
    done: blocks.filter((b) => b.done).length,
    total: blocks.length,
    minutes: blocks.reduce((n, b) => n + (b.done ? b.max : 0), 0),
  }));
  const sum = (key) => days.reduce((n, d) => n + d[key], 0);
  return { days, done: sum("done"), total: sum("total"), minutes: sum("minutes"), played: days.filter((d) => d.done).length };
}

export const goalMet = (state, weekKey) => progressFor(state, weekKey).played >= settingsFor(state, weekKey).goal;

/** Weeks in a row that met the goal. This week counts once it's met, and doesn't break the run before then. */
export function weekStreak(state, thisWeek) {
  const [y, m, d] = thisWeek.split("-").map(Number);
  let count = goalMet(state, thisWeek) ? 1 : 0;
  for (let back = 1; goalMet(state, dateKey(new Date(y, m - 1, d - 7 * back))); back++) count++;
  return count;
}

/** Book songs and your own, with what you've recorded about each. */
export function allSongs(state) {
  const saved = state.songs ?? {};
  const book = BOOK_SONGS.map((title) => ({ id: simplify(title), title, own: false, ...saved[simplify(title)] }));
  const own = Object.entries(saved).filter(([id, song]) => song.title && !bookTitles.has(id)).map(([id, song]) => ({ id, own: true, ...song }));
  return [...book, ...own].sort((a, b) => a.title.localeCompare(b.title));
}

/** Saved speeds grouped by what was played, most recently played first. */
export function tempoLog(state) {
  const groups = new Map();
  const entries = Object.entries(state.tempos ?? {}).map(([id, t]) => ({ id, ...t })).sort((a, b) => a.at.localeCompare(b.at));
  for (const entry of entries) {
    const key = simplify(entry.what);
    if (!groups.has(key)) groups.set(key, { what: entry.what, entries: [] });
    groups.get(key).entries.push(entry);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, first: g.entries[0].bpm, last: g.entries.at(-1), best: Math.max(...g.entries.map((e) => e.bpm)) }))
    .sort((a, b) => b.last.at.localeCompare(a.last.at));
}

/** The videos and exercises listed for a module, such as "Grade 1, Module 5", in the order they were added. */
export function lessonsIn(state, place) {
  return Object.entries(state.lessons ?? {}).map(([id, lesson]) => ({ id, ...lesson }))
    .filter((lesson) => lesson.place === place).sort((a, b) => a.order - b.order);
}

export const moduleName = (grade, module) => `Grade ${grade}, Module ${module}`;
export function readModule(place) {
  const [, grade, module] = /^Grade (\d+), Module (\d+)$/.exec(place) ?? [];
  return grade ? { grade: Number(grade), module: Number(module) } : null;
}

/** One-minute change scores for each pair of chords: best, latest and how many goes, most recent first. */
export function changeScores(state) {
  const pairs = new Map();
  for (const go of Object.values(state.changes ?? {}).sort((a, b) => a.at.localeCompare(b.at))) {
    const seen = pairs.get(go.pair) ?? { pair: go.pair, best: 0, goes: 0 };
    pairs.set(go.pair, { ...seen, best: Math.max(seen.best, go.count), goes: seen.goes + 1, last: go });
  }
  return [...pairs.values()].sort((a, b) => b.last.at.localeCompare(a.last.at));
}

/** Clears a week's ticks and notes. Phase and songs stay. */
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
    if (Number.isInteger(week.goal) && week.goal >= 1 && week.goal <= 7) clean.goal = week.goal;
    for (const field of ["anchor", "project", "place", "notes"]) {
      if (typeof week[field] === "string") clean[field] = week[field];
    }
    if (typeof week.ticks === "object" && week.ticks !== null) {
      clean.ticks = Object.fromEntries(Object.entries(week.ticks).filter(([, v]) => v === true));
    }
    weeks[key] = clean;
  }
  const isText = (v) => typeof v === "string";
  const entries = (map, keep, shape) => (typeof map === "object" && map !== null
    ? Object.fromEntries(Object.entries(map).filter(([, v]) => v && keep(v)).map(([k, v]) => [k, shape(v)])) : {});
  const state = { app: "practice-plan", weeks };
  // Kept as they are, so a tab running an older version can't wipe what a newer one has added.
  const known = ["app", "weeks", "songs", "items", "tempos", "lessons", "changes"];
  for (const key of Object.keys(raw)) if (!known.includes(key)) state[key] = raw[key];
  const songs = entries(raw.songs, (v) => typeof v === "object", (v) => ({
    ...(isText(v.title) && { title: v.title }),
    ...(Object.hasOwn(SONG_STATUSES, v.status) && { status: v.status }),
    ...(isText(v.notes) && { notes: v.notes }),
    ...(isText(v.link) && { link: v.link }),
  }));
  const lessons = entries(raw.lessons, (v) => isText(v.title) && isText(v.place), (v) => ({
    title: v.title, place: v.place, order: Number.isFinite(v.order) ? v.order : 0, ...(isText(v.done) && { done: v.done }),
  }));
  const items = entries(raw.items, (v) => isText(v.title) && isText(v.from) && Number.isInteger(v.minutes) && v.minutes > 0, (v) => ({
    title: v.title, minutes: v.minutes, from: v.from, ...(isText(v.until) && { until: v.until }),
    days: Object.fromEntries(Object.entries(v.days ?? {}).filter(([, on]) => on === true)),
  }));
  const tempos = entries(raw.tempos, (v) => isText(v.what) && isText(v.at) && Number.isFinite(v.bpm),
    (v) => ({ what: v.what, bpm: v.bpm, at: v.at }));
  if (Object.keys(songs).length) state.songs = songs;
  const changes = entries(raw.changes, (v) => isText(v.pair) && isText(v.at) && Number.isInteger(v.count),
    (v) => ({ pair: v.pair, count: v.count, at: v.at }));
  if (Object.keys(changes).length) state.changes = changes;
  if (Object.keys(lessons).length) state.lessons = lessons;
  if (Object.keys(items).length) state.items = items;
  if (Object.keys(tempos).length) state.tempos = tempos;
  return state;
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
 * un-tick, or a removal) on either side is kept. If both changed the same thing this device wins, except
 * notes: both are kept.
 */
export function mergeStates(base, mine, theirs) {
  return { app: "practice-plan", weeks: {}, ...mergeValue("state", base, mine, theirs) };
}

// Collections are merged entry by entry even when one side has none. Other missing things were removed.
const COLLECTIONS = new Set(["state", "weeks", "ticks", "lessons", "songs", "items", "tempos", "changes", "days"]);
const isCollection = (key) => COLLECTIONS.has(key) || /^\d{4}-\d{2}-\d{2}$/.test(key);

function mergeValue(key, b, m, t) {
  if (key === "notes") return mergeNotes(b, m, t) || undefined;
  const isMap = (v) => typeof v === "object" && v !== null;
  if ((isMap(m) || isMap(t)) && (isCollection(key) || (isMap(m) && isMap(t)))) {
    const out = {};
    for (const k of new Set([...Object.keys(m ?? {}), ...Object.keys(t ?? {})])) {
      const value = mergeValue(k, b?.[k], m?.[k], t?.[k]);
      if (value !== undefined) out[k] = value;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return canonical(m ?? null) === canonical(b ?? null) ? t : m;
}

function mergeNotes(b = "", m = "", t = "") {
  if (m === b || m === t) return t;
  if (t === b || m.includes(t)) return m;
  return t.includes(m) ? t : `${t}\n${m}`;
}
