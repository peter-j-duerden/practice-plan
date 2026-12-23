import test from "node:test";
import assert from "node:assert/strict";
import * as h from "../app/hearing.js";
import { changeScores, cleanState } from "../app/plan.js";
import { strum } from "./strings.js";

const PHONE = { lowCut: 200, hiss: 0.006 };
const midis = (chord, capo = 0) => [...h.CHORDS[chord]].map((f, i) => (f === "x" ? null : h.STRINGS[i].midi + Number(f) + capo));
const peaks = (notes, options) => h.spectrumPeaks(strum(notes.filter((n) => n !== null), options).slice(-32768), 48000);

test("a clean chord is never criticised, on a good or a phone microphone", () => {
  for (const chord of Object.keys(h.CHORDS)) for (const mic of [{}, PHONE]) for (const seed of [3, 11]) {
    assert.equal(h.checkChord(peaks(midis(chord), { ...mic, seed }), chord).result, "clean", `${chord} ${JSON.stringify(mic)}`);
  }
});

test("a muted A string in G is named", () => {
  const notes = midis("G"); notes[1] = null;
  const found = h.checkChord(peaks(notes, PHONE), "G");
  assert.deepEqual([found.result, found.quiet], ["check", ["A string"]]);
});

test("the four-finger G is just as good", () => {
  for (const seed of [1, 2, 3]) assert.equal(h.checkChord(peaks([43, 47, 50, 55, 62, 67], { ...PHONE, seed }), "G").result, "clean");
});

test("it admits which strings it couldn't check", () => {
  const notes = midis("G"); notes[5] = null;
  const found = h.checkChord(peaks(notes), "G");
  assert.equal(found.result, "clean");
  assert.ok(found.unsure.includes("high E string"));
});

test("the low E string ringing in D is explained", () => {
  const notes = midis("D"); notes[0] = 40;
  const found = h.checkChord(peaks(notes), "D");
  assert.equal(found.result, "check");
  assert.match(found.wrong[0].hint, /low E string may be ringing/);
});

test("a different chord isn't accepted, and a capo is allowed for", () => {
  assert.equal(h.checkChord(peaks(midis("A")), "G").result, "different");
  assert.equal(h.checkChord(peaks(midis("Em7", 2)), "Em7", 2).result, "clean");
  assert.notEqual(h.checkChord(peaks(midis("Em7", 2)), "Em7", 0).result, "clean");
});

test("tells apart the two chords in a change", () => {
  for (const pair of [["G", "D"], ["A", "D"], ["Am", "C"], ["Em", "Am"], ["A", "E"]]) for (const chord of pair) {
    assert.equal(h.whichChord(peaks(midis(chord), { ...PHONE, seconds: 0.4 }), pair), chord, `${chord} of ${pair}`);
  }
});

test("the tuner is within 2 cents on every string, and quiet on noise", () => {
  for (const string of h.STRINGS) for (const cents of [-30, 0, 20]) {
    const sound = strum([string.midi + cents / 100], { ...PHONE, detune: 0 }).slice(4800, 10560);
    const reading = h.tuning(h.findPitch(sound, 48000));
    assert.equal(reading.string, string);
    assert.ok(Math.abs(reading.cents - cents) <= 2, `${string.name} ${cents}: ${reading.cents}`);
  }
  assert.equal(h.findPitch(strum([], { hiss: 0.02 }).slice(0, 5760), 48000), null);
});

test("each strum is spotted once, even over a ringing chord", () => {
  const spot = h.strumSpotter();
  let count = 0;
  for (let now = 0; now < 6000; now += 40) {
    const since = now < 1000 ? null : (now - 1000) % 1000;
    count += spot(since === null ? 0.0005 : 0.1 * Math.exp(-since / 600) + 0.0005, now);
  }
  assert.equal(count, 5);
});

test("change scores keep the best, and unknown data from a newer version is kept", () => {
  const state = cleanState({ app: "practice-plan", weeks: {}, future: { x: 1 }, changes: {
    a: { pair: "D and G", count: 20, at: "2026-12-21T10:00:00" }, b: { pair: "D and G", count: 17, at: "2026-12-22T10:00:00" }, c: { count: 3 } } });
  const [score] = changeScores(state);
  assert.deepEqual([score.best, score.last.count, score.goes, state.future], [20, 17, 2, { x: 1 }]);
});
