import test from "node:test";
import assert from "node:assert/strict";
import * as p from "../app/plan.js";

const ids = (day, phase) => p.blocksFor(day, { phase, anchor: "A", project: "P" }).map((b) => b.id);

test("phase 2 only swaps the Toolkit for the blues course", () => {
  for (const day of [0, 2, 4]) {
    assert.deepEqual(ids(day, 1), ["warmup", "tone", "anchor"]);
    assert.deepEqual(ids(day, 2), ["warmup", "blues", "anchor"]);
  }
  for (const day of [1, 3, 5]) assert.deepEqual(ids(day, 1), ["warmup", "lesson", "project"]);
  assert.deepEqual(ids(1, 1), ids(1, 2));
  assert.deepEqual(ids(6, 2), ["fun"]);
});

test("weeks start on Monday, including across a year end and a clock change", () => {
  assert.equal(p.dateKey(p.mondayOf(new Date(2026, 11, 23))), "2026-12-21");
  assert.equal(p.dateKey(p.mondayOf(new Date(2027, 0, 3))), "2026-12-28");
  assert.equal(p.dateKey(p.addDays(new Date(2027, 2, 22), 7)), "2027-03-29");
});

test("songs and phase carry forward but never change earlier weeks", () => {
  const state = p.emptyState();
  state.weeks["2026-12-28"] = { phase: 2, anchor: "Lyla" };
  assert.equal(p.settingsFor(state, "2026-12-21").phase, 1);
  assert.equal(p.settingsFor(state, "2026-12-21").anchor, "Live Forever");
  assert.equal(p.settingsFor(state, "2027-01-11").phase, 2);
  assert.equal(p.settingsFor(state, "2027-01-11").anchor, "Lyla");
});

test("progress counts required blocks, not optional theory; reset keeps songs", () => {
  const state = p.emptyState();
  state.weeks["2026-12-21"] = { anchor: "Lyla", notes: "x", ticks: { "0:warmup": true, "6:fun": true, "theory:0": true } };
  const progress = p.progressFor(state, "2026-12-21");
  assert.deepEqual([progress.done, progress.total], [2, 19]);
  p.resetWeek(state, "2026-12-21");
  assert.deepEqual(state.weeks["2026-12-21"], { anchor: "Lyla" });
});

test("backups round-trip and unrelated files are refused", () => {
  const state = { app: "practice-plan", weeks: { "2026-12-21": { phase: 2, notes: "bend", ticks: { "0:warmup": true } } } };
  assert.deepEqual(p.parseState(JSON.stringify(state)), state);
  assert.throws(() => p.parseState('{"weeks":{}}'));
  assert.throws(() => p.parseState("hello"));
  assert.deepEqual(p.parseState('{"app":"practice-plan","weeks":{"bad":{},"2026-12-21":{"phase":9,"notes":4}}}').weeks, { "2026-12-21": {} });
});

test("book songs", () => {
  assert.equal(p.BOOK_SONGS.length, 27);
  assert.ok(p.isInBook("don’t look back in anger"));
  assert.ok(!p.isInBook("Champagne Supernova"));
});
