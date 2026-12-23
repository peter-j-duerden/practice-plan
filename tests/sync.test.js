import test from "node:test";
import assert from "node:assert/strict";
import { mergeStates, canonical, lessonsIn, weekBlocks, resetWeek, cleanState } from "../app/plan.js";
import { handlePlan } from "../api/src/plan.js";

const W = "2026-12-21";
const plan = (week) => ({ app: "practice-plan", weeks: { [W]: week } });
const merged = (base, mine, theirs) => mergeStates(plan(base), plan(mine), plan(theirs)).weeks[W];

test("ticks from two devices are combined, and an un-tick is kept", () => {
  assert.deepEqual(merged({ ticks: { a: true, b: true } }, { ticks: { b: true, c: true } }, { ticks: { a: true, b: true, d: true } }).ticks,
    { b: true, c: true, d: true });
});

test("a new, empty device takes the saved plan", () => {
  const saved = plan({ phase: 2, notes: "x", ticks: { a: true } });
  const empty = { app: "practice-plan", weeks: {} };
  assert.deepEqual(mergeStates(empty, empty, saved), saved);
});

test("notes changed on both devices are both kept; cleared notes stay cleared", () => {
  assert.equal(merged({ notes: "a" }, { notes: "a mine" }, { notes: "a theirs" }).notes, "a theirs\na mine");
  assert.equal(mergeStates(plan({ notes: "a" }), plan({}), plan({ notes: "a" })).weeks[W], undefined);
});

test("only the changed field wins", () => {
  assert.deepEqual(merged({ anchor: "A", phase: 1 }, { anchor: "B", phase: 1 }, { anchor: "A", phase: 2 }), { anchor: "B", phase: 2 });
});

test("canonical ignores order and empty weeks", () => {
  assert.equal(canonical({ weeks: { a: { x: 1, y: 2 }, b: {} } }), canonical({ weeks: { a: { y: 2, x: 1, ticks: {} } } }));
});

test("lessons: the plan shows the next one for the module, and ticking on two devices combines", () => {
  const lesson = (title, order, done) => ({ title, order, place: "Grade 1, Module 5", ...(done && { done }) });
  const base = { ...plan({ place: "Grade 1, Module 5" }), lessons: { a: lesson("One", 1), b: lesson("Two", 2), c: lesson("Three", 3) } };
  const mine = structuredClone(base); mine.lessons.a.done = W;
  const theirs = structuredClone(base); theirs.lessons.b.done = W;
  const both = cleanState(mergeStates(base, mine, theirs));
  assert.equal(weekBlocks(both, W)[1].find((x) => x.id === "lesson").title, "Justin Guitar: Three");
  assert.equal(weekBlocks(both, "2026-12-14")[1].find((x) => x.id === "lesson").title, "Justin Guitar lesson");
  resetWeek(both, W);
  assert.equal(lessonsIn(both, "Grade 1, Module 5").length, 3);
});

const as = (email) => Buffer.from(JSON.stringify({ userId: `id-${email}`, userDetails: email, userRoles: ["anonymous", "authenticated"] })).toString("base64");
const request = (method, email, body) => ({ method, principal: email && as(email), text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });
const refuse = { read() { throw new Error("touched the store"); }, write() { throw new Error("touched the store"); } };

test("the API turns away anyone not on the list, before touching the database", async () => {
  const deps = { store: refuse, allowedUsers: "me@example.com" };
  assert.equal((await handlePlan(request("GET", null), deps)).status, 401);
  assert.equal((await handlePlan({ ...request("GET"), principal: "junk" }, deps)).status, 401);
  assert.equal((await handlePlan(request("GET", "other@example.com"), deps)).status, 403);
  assert.equal((await handlePlan(request("GET", "me@example.com"), { store: refuse })).status, 403);
  for (const body of ["junk", "null", {}, { etag: null, state: { app: "x", weeks: {} } }, { state: plan({}) }]) {
    assert.equal((await handlePlan(request("PUT", "me@example.com", body), deps)).status, 400);
  }
  assert.equal((await handlePlan(request("PUT", "me@example.com", "x".repeat(1_000_001)), deps)).status, 413);
});

test("a save over someone else's newer save is refused and returns the newer one", async () => {
  const store = { read: async () => ({ etag: "2", state: plan({ phase: 2 }) }), write: async (u, s, etag) => (etag === "2" ? "3" : null) };
  const deps = { store, allowedUsers: "Me@Example.com" };
  const stale = await handlePlan(request("PUT", "me@example.com", { etag: "1", state: plan({}) }), deps);
  assert.deepEqual([stale.status, stale.jsonBody.etag], [409, "2"]);
  assert.deepEqual(await handlePlan(request("PUT", "me@example.com", { etag: "2", state: plan({}) }), deps), { status: 200, jsonBody: { etag: "3" } });
});
