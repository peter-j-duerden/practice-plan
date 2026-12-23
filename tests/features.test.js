import test from "node:test";
import assert from "node:assert/strict";
import * as p from "../app/plan.js";

const W = "2026-12-21";
const days = (n) => Object.fromEntries(Array.from({ length: n }, (_, d) => [`${d}:${d === 6 ? "fun" : "warmup"}`, true]));
const app = (rest) => ({ app: "practice-plan", weeks: {}, ...rest });

test("block lengths add up", () => {
  const settings = p.settingsFor(app(), W);
  assert.deepEqual([0, 1, 6].map((d) => p.lengthOf(p.blocksFor(d, settings))), ["45–50", "45", "15"]);
});

test("weekly streak: this week can't break it, a missed week does, across a year end", () => {
  const weeks = { "2026-12-14": { ticks: days(4) }, "2026-12-21": { ticks: days(5) }, "2026-12-28": { ticks: days(4) }, "2027-01-04": { ticks: days(1) } };
  assert.equal(p.weekStreak(app({ weeks }), "2027-01-04"), 3);
  weeks["2027-01-04"].ticks = days(4);
  assert.equal(p.weekStreak(app({ weeks }), "2027-01-04"), 4);
  weeks["2026-12-21"].ticks = days(3);
  assert.equal(p.weekStreak(app({ weeks }), "2027-01-04"), 2);
  assert.equal(p.weekStreak(app(), W), 0);
});

test("raising the target doesn't undo earlier weeks", () => {
  const state = app({ weeks: { "2026-12-14": { ticks: days(4) }, [W]: { goal: 6 } } });
  assert.equal(p.weekStreak(state, W), 1);
});

test("own items appear on their days from their first week until removed", () => {
  const state = app({ items: { a: { title: "Scales", minutes: 10, from: W, until: "2027-01-04", days: { 0: true } } } });
  const has = (week, day) => p.weekBlocks(state, week)[day].some((b) => b.id === "item-a");
  assert.deepEqual([has("2026-12-14", 0), has(W, 0), has(W, 1), has("2026-12-28", 0), has("2027-01-04", 0)], [false, true, false, true, false]);
});

test("theory alone isn't a day played", () => {
  assert.equal(p.progressFor(app({ weeks: { [W]: { ticks: { "theory:0": true } } } }), W).played, 0);
});

test("speeds group by name whatever the capitals", () => {
  const [log] = p.tempoLog(app({ tempos: { a: { what: "Songbird", bpm: 70, at: "2026-12-21T10:00:00" }, b: { what: "songbird", bpm: 64, at: "2026-12-22T10:00:00" } } }));
  assert.deepEqual([log.first, log.last.bpm, log.best, log.entries.length], [70, 64, 70, 2]);
});

test("songs, items and speeds survive a backup, and damaged ones are dropped", () => {
  const good = app({
    songs: { songbird: { status: "can", notes: "n", link: "https://x" } },
    items: { a: { title: "Scales", minutes: 10, from: W, days: { 0: true } } },
    tempos: { t: { what: "Songbird", bpm: 70, at: "2026-12-21T10:00:00" } },
  });
  assert.deepEqual(p.parseState(JSON.stringify(good)), good);
  assert.deepEqual(p.cleanState(app({ songs: 3, items: { a: null, b: { title: "x" } }, tempos: { t: { bpm: "fast" } } })), app());
});

test("merging: removals stick, and different fields of one song combine", () => {
  const item = { title: "Scales", minutes: 10, from: W, days: { 0: true } };
  const base = app({ items: { a: item }, songs: { lyla: { status: "want" } } });
  const mine = app({ songs: { lyla: { status: "learning" } } });
  const theirs = app({ items: { a: item, b: item }, songs: { lyla: { status: "want", notes: "capo" } } });
  assert.deepEqual(p.mergeStates(base, mine, theirs), app({ items: { b: item }, songs: { lyla: { status: "learning", notes: "capo" } } }));
});
