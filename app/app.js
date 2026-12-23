import {
  DAYS, THEORY_SLOTS, BOOK_SONGS, isInBook, blocksFor, dayMinutes, tickId, dateKey, addDays, dayIndex,
  mondayOf, settingsFor, progressFor, resetWeek, parseState, emptyState, finishedLessons,
} from "./plan.js";
import { startSync } from "./sync.js";

const STORE = "practice-plan";
const $ = (id) => document.getElementById(id);

const CARRIED = ["place", "lesson", "anchor", "project"];

let state = load();
let sync;
let today = new Date();
let monday = mondayOf(today);
let selected = dayIndex(today);

function load() {
  try {
    const saved = localStorage.getItem(STORE);
    return saved ? parseState(saved) : emptyState();
  } catch {
    return emptyState();
  }
}

function save() {
  store();
  sync?.changed();
}

function store() {
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
  } catch {
    say("This browser won't let Practice Plan save, so changes will be lost when you close it.");
  }
}

const weekKey = () => dateKey(monday);
const week = () => (state.weeks[weekKey()] ??= {});

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

let sayTimer;
function say(text) {
  $("message").textContent = text;
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => ($("message").textContent = ""), 6000);
}

function checkbox(id) {
  const box = el("input", { type: "checkbox", checked: !!state.weeks[weekKey()]?.ticks?.[id] });
  box.addEventListener("change", () => {
    const ticks = (week().ticks ??= {});
    if (box.checked) ticks[id] = true;
    else delete ticks[id];
    save();
    renderProgress();
  });
  return box;
}

function renderDays() {
  const settings = settingsFor(state, weekKey());
  $("days").replaceChildren(...DAYS.map((name, day) => {
    const date = addDays(monday, day);
    const section = el("section", { className: "day" },
      el("h2", {}, name, " ", el("span", { className: "date",
        textContent: date.toLocaleDateString("en-GB", { day: "numeric", month: "long" }) })),
      el("p", { className: "length", textContent: dayMinutes(day) }),
      el("ul", {}, ...blocksFor(day, settings).map((block) =>
        el("li", {}, el("label", { className: "block" },
          checkbox(tickId(day, block.id)),
          el("span", { className: "what" },
            el("strong", { textContent: block.title }),
            el("span", { className: "detail", textContent: block.detail })),
          el("span", { className: "time", textContent: block.time === "Any" ? "" : `${block.time} min` }))))));
    section.classList.toggle("selected", day === selected);
    return section;
  }));
}

function renderStrip() {
  $("strip").replaceChildren(...DAYS.map((name, day) => {
    const date = addDays(monday, day);
    const button = el("button", { type: "button" },
      el("span", { className: "short", textContent: name.slice(0, 3) }),
      el("span", { className: "num", textContent: date.getDate() }),
      el("span", { className: "count" }));
    button.setAttribute("aria-pressed", String(day === selected));
    if (dateKey(date) === dateKey(today)) button.classList.add("today");
    button.addEventListener("click", () => {
      selected = day;
      [...$("strip").children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === day)));
      [...$("days").children].forEach((s, i) => s.classList.toggle("selected", i === day));
    });
    return button;
  }));
}

function renderProgress() {
  const progress = progressFor(state, weekKey());
  progress.days.forEach(({ done, total }, day) => {
    const button = $("strip").children[day];
    button.querySelector(".count").textContent = `${done}/${total}`;
    button.classList.toggle("complete", done === total);
    const isToday = button.classList.contains("today") ? ", today" : "";
    button.setAttribute("aria-label", `${DAYS[day]}${isToday}, ${done} of ${total} done`);
  });
  $("total").textContent = `${progress.done} of ${progress.total} blocks done`;
  $("bar").max = progress.total;
  $("bar").value = progress.done;
}

function renderFinished() {
  const lessons = finishedLessons(state);
  $("finished").hidden = !lessons.length;
  $("finished-count").textContent = `${lessons.length} ${lessons.length === 1 ? "lesson" : "lessons"} finished`;
  $("finished-list").replaceChildren(...lessons.map(({ weekKey: key, id, title, place, date }) => {
    const remove = el("button", { type: "button", textContent: "Remove" });
    remove.setAttribute("aria-label", `Remove ${title}`);
    remove.addEventListener("click", () => {
      delete state.weeks[key].finished[id];
      save();
      renderFinished();
    });
    const when = new Date(`${date}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    return el("li", {}, el("span", {}, title, el("span", { className: "hint", textContent: [place, when].filter(Boolean).join(", ") })), remove);
  }));
}

// Leaves a box alone when it already matches, so the cursor doesn't jump while typing.
function setValue(id, value) {
  if ($(id).value !== value) $(id).value = value;
}

function renderHints(settings) {
  $("finish").disabled = !settings.lesson.trim();
  for (const field of ["anchor", "project"]) {
    $(`${field}-hint`).hidden = !settings[field].trim() || isInBook(settings[field]);
  }
}

function render() {
  const settings = settingsFor(state, weekKey());
  const thisWeek = weekKey() === dateKey(mondayOf(today));
  $("week").textContent = `Week of ${monday.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`;
  $("now").hidden = thisWeek;
  $("phase1").checked = settings.phase === 1;
  $("phase2").checked = settings.phase === 2;
  for (const field of CARRIED) setValue(field, settings[field]);
  setValue("notes", state.weeks[weekKey()]?.notes ?? "");
  $("theory").replaceChildren(...Array.from({ length: THEORY_SLOTS }, (_, i) => {
    const box = checkbox(`theory:${i}`);
    box.setAttribute("aria-label", `Theory session ${i + 1}`);
    return box;
  }));
  renderHints(settings);
  renderFinished();
  renderStrip();
  renderDays();
  renderProgress();
}

function goTo(date) {
  monday = mondayOf(date);
  render();
}

function confirmWith(title, text, action) {
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-ok").textContent = title;
  const dialog = $("confirm");
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true }))
    .then((ok) => ok && action());
}

$("prev").addEventListener("click", () => goTo(addDays(monday, -7)));
$("next").addEventListener("click", () => goTo(addDays(monday, 7)));
$("now").addEventListener("click", () => { selected = dayIndex(today); goTo(today); });

for (const phase of [1, 2]) {
  $(`phase${phase}`).addEventListener("change", () => {
    week().phase = phase;
    save();
    renderDays();
    renderProgress();
  });
}
for (const field of CARRIED) {
  $(field).addEventListener("input", () => {
    week()[field] = $(field).value;
    save();
    renderDays();
    renderHints(settingsFor(state, weekKey()));
  });
}
$("finish").addEventListener("click", () => {
  const { lesson, place } = settingsFor(state, weekKey());
  (week().finished ??= {})[crypto.randomUUID()] = { title: lesson.trim(), place: place.trim(), date: dateKey(new Date()) };
  week().lesson = "";
  save();
  render();
  $("lesson").focus();
  say(`Finished: ${lesson.trim()}. Type the next lesson when you're ready.`);
});
$("notes").addEventListener("input", () => { week().notes = $("notes").value; save(); });

$("print").addEventListener("click", () => window.print());
$("reset").addEventListener("click", () =>
  confirmWith("Reset week", `This clears the ticks and notes for the ${$("week").textContent.replace("Week", "week")}. Your phase, songs, finished lessons and other weeks stay.`, () => {
    resetWeek(state, weekKey());
    save();
    render();
  }));

$("backup").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
  el("a", { href: url, download: `practice-plan-${dateKey(new Date())}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$("restore").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async () => {
  const file = $("file").files[0];
  $("file").value = "";
  if (!file) return;
  let incoming;
  try {
    incoming = parseState(await file.text());
  } catch {
    say("That file isn't a Practice Plan backup. Nothing was changed.");
    return;
  }
  confirmWith("Restore backup", "This replaces your whole plan, on every device you're signed in on, with the contents of the backup.", () => {
    state = incoming;
    save();
    render();
    say("Backup restored.");
  });
});

// Another tab changed something.
window.addEventListener("storage", (event) => {
  if (event.key === STORE || event.key === null) { state = load(); render(); }
});

// Left open overnight: move on to the new day.
document.addEventListener("visibilitychange", () => {
  const now = new Date();
  if (document.hidden || dateKey(now) === dateKey(today)) return;
  const wasThisWeek = weekKey() === dateKey(mondayOf(today));
  today = now;
  if (wasThisWeek) { monday = mondayOf(now); selected = dayIndex(now); }
  render();
});

$("songs").append(...BOOK_SONGS.map((value) => el("option", { value })));
navigator.storage?.persist?.().catch(() => {});
render();

sync = startSync({
  get: () => state,
  set: (merged) => { state = merged; store(); render(); },
  show: ({ text, link, href }) => {
    $("account").replaceChildren(text, ...(link ? [" ", el("a", { href, textContent: link })] : []));
  },
});
