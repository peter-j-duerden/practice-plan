// Counts down the day's blocks one after another, ticking each as it ends.
import { $ } from "./dom.js";
import { chime, keepAwake, wakeSound } from "./sound.js";

const STORE = "practice-plan-session"; // so a reload mid-session doesn't lose it

/** pending(weekKey, day) lists the blocks still to do; finish(weekKey, day, id) ticks one off. */
export function startTimer({ pending, finish, changed }) {
  let session = null; // { weekKey, day, id, title, endsAt } or, when paused, { ..., left }
  try { session = JSON.parse(sessionStorage.getItem(STORE)); } catch { /* start fresh */ }

  const left = () => (session.endsAt ? session.endsAt - Date.now() : session.left);

  function update(next) {
    session = next;
    if (session) sessionStorage.setItem(STORE, JSON.stringify(session));
    else sessionStorage.removeItem(STORE);
    keepAwake("timer", !!session?.endsAt);
    draw();
    changed();
  }

  function draw() {
    $("timer").hidden = !session;
    if (!session) return;
    const seconds = Math.max(0, Math.ceil(left() / 1000));
    $("timer-title").textContent = session.title;
    $("timer-left").textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    $("timer-pause").textContent = session.endsAt ? "Pause" : "Resume";
  }

  function begin(weekKey, day, paused = false) {
    const [block] = pending(weekKey, day);
    if (!block) { $("timer-done").textContent = "Session finished. Well played."; update(null); return; }
    $("timer-done").textContent = "";
    const length = block.max * 60000;
    update({ weekKey, day, id: block.id, title: block.title, ...(paused ? { left: length } : { endsAt: Date.now() + length }) });
  }

  function next(paused) {
    const { weekKey, day, id } = session;
    finish(weekKey, day, id);
    begin(weekKey, day, paused);
  }

  function check() {
    if (!session?.endsAt) return;
    const over = -left();
    if (over < 0) { draw(); return; }
    // If the device slept through the end, wait at the next block instead of running it unseen.
    if (over < 60000) chime();
    next(over >= 60000);
  }

  $("timer-pause").addEventListener("click", () => {
    wakeSound();
    const { endsAt, left: rest, ...block } = session;
    update(endsAt ? { ...block, left: endsAt - Date.now() } : { ...block, endsAt: Date.now() + rest });
  });
  $("timer-next").addEventListener("click", () => { wakeSound(); next(false); });
  $("timer-stop").addEventListener("click", () => update(null));

  setInterval(check, 250);
  if (session) { keepAwake("timer", !!session.endsAt); draw(); }

  return {
    start(weekKey, day) { wakeSound(); begin(weekKey, day); },
    get active() { return !!session; },
    /** The block was ticked by hand or taken out of the plan, so move on from it. */
    refresh() {
      if (!session) return;
      if (!pending(session.weekKey, session.day).some((b) => b.id === session.id)) begin(session.weekKey, session.day, !session.endsAt);
    },
  };
}
