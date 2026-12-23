import {
  DAYS, THEORY_SLOTS, BOOK_SONGS, isInBook, lengthOf, tickId, dateKey, addDays, dayIndex, mondayOf,
  settingsFor, progressFor, resetWeek, parseState, emptyState, itemsFor, weekBlocks,
} from "./plan.js";
import { $, el, say, setValue } from "./dom.js";
import { startSync } from "./sync.js";
import { startTimer } from "./timer.js";
import { startMetronome } from "./metronome.js";
import { startLessons } from "./lessons.js";
import { startListen } from "./listen.js";
import { startSongs } from "./songs.js";
import { startProgress } from "./progress.js";

const STORE = "practice-plan";
const VIEWS = ["plan", "lessons", "songs", "listen", "metronome", "progress"];

const CARRIED = ["anchor", "project"];

let state = load();
let sync;
let timer;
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
const thisMonday = () => mondayOf(today);
const thisWeek = () => dateKey(thisMonday());

function checkbox(id) {
  const box = el("input", { type: "checkbox", checked: !!state.weeks[weekKey()]?.ticks?.[id] });
  box.addEventListener("change", () => {
    const ticks = (week().ticks ??= {});
    if (box.checked) ticks[id] = true;
    else delete ticks[id];
    save();
    renderProgress();
    timer.refresh();
  });
  return box;
}

function startButton(day) {
  const button = el("button", { type: "button", className: "primary start", textContent: "Start session" });
  button.addEventListener("click", () => {
    timer.start(weekKey(), day);
    $("timer-pause").focus();
  });
  return button;
}

function renderDays() {
  const blocks = weekBlocks(state, weekKey());
  $("days").replaceChildren(...DAYS.map((name, day) => {
    const date = addDays(monday, day);
    const section = el("section", { className: "day" },
      el("h2", {}, name, " ", el("span", { className: "date",
        textContent: date.toLocaleDateString("en-GB", { day: "numeric", month: "long" }) })),
      el("p", { className: "length", textContent: `${lengthOf(blocks[day])} minutes` }),
      startButton(day),
      el("ul", {}, ...blocks[day].map((block) =>
        el("li", {}, el("label", { className: "block" },
          checkbox(tickId(day, block.id)),
          el("span", { className: "what" },
            el("strong", { textContent: block.title }),
            el("span", { className: "detail", textContent: block.detail })),
          el("span", { className: "time", textContent: `${lengthOf([block])} min` }))))));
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
  [...$("days").querySelectorAll(".start")].forEach((button, day) => {
    button.hidden = timer.active || progress.days[day].done === progress.days[day].total;
    button.textContent = progress.days[day].done ? "Continue session" : "Start session";
  });
  $("total").textContent = `${progress.done} of ${progress.total} blocks done`;
  $("bar").max = progress.total;
  $("bar").value = progress.done;
}

function renderItems() {
  $("items").replaceChildren(...itemsFor(state, weekKey()).map((item) => {
    const remove = el("button", { type: "button", textContent: "Remove" });
    remove.setAttribute("aria-label", `Remove ${item.title}`);
    remove.addEventListener("click", () => {
      if (item.from === weekKey()) delete state.items[item.id];
      else state.items[item.id].until = weekKey(); // earlier weeks keep it
      save();
      render();
      timer.refresh();
    });
    const days = Object.keys(item.days).sort().map((d) => DAYS[d].slice(0, 3)).join(", ");
    return el("li", {}, el("span", {}, item.title, el("span", { className: "hint", textContent: `${item.minutes} min, ${days}` })), remove);
  }));
}

function renderHints(settings) {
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
  renderItems();
  renderStrip();
  renderDays();
  renderProgress();
  renderView();
}

const view = () => (VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "plan");

function renderView() {
  for (const name of VIEWS) {
    $(`view-${name}`).classList.toggle("current", name === view());
    $(`to-${name}`).toggleAttribute("aria-current", name === view());
  }
  if (view() !== "listen") listen.stop();
  ({ lessons, listen, songs, metronome, progress })[view()]?.render();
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
$("notes").addEventListener("input", () => { week().notes = $("notes").value; save(); });

$("add-item").addEventListener("click", () => {
  $("item-form").reset();
  $("item-error").hidden = true;
  $("item-dialog").showModal();
});
$("item-cancel").addEventListener("click", () => $("item-dialog").close());
$("item-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = $("item-title").value.trim();
  const picked = [...$("item-days").querySelectorAll("input:checked")].map((box) => box.value);
  if (!title || !picked.length) { $("item-error").hidden = false; return; }
  (state.items ??= {})[crypto.randomUUID()] = {
    title, minutes: Number($("item-minutes").value), from: weekKey(), days: Object.fromEntries(picked.map((d) => [d, true])),
  };
  save();
  $("item-dialog").close();
  render();
});
$("item-days").append(...DAYS.map((name, day) => el("label", {}, el("input", { type: "checkbox", value: day }), name.slice(0, 3))));

window.addEventListener("hashchange", () => { renderView(); window.scrollTo(0, 0); });

$("print").addEventListener("click", () => window.print());
$("reset").addEventListener("click", () =>
  confirmWith("Reset week", `This clears the ticks and notes for the ${$("week").textContent.replace("Week", "week")}. Your phase, songs, lessons and other weeks stay.`, () => {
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

const shared = { get: () => state, save, thisMonday, thisWeek };
const songs = startSongs({ ...shared, choose: (field, title) => {
  (state.weeks[thisWeek()] ??= {})[field] = title;
  save();
  render();
} });
const lessons = startLessons({ ...shared, changed: render });
const listen = startListen(shared);
const metronome = startMetronome(shared);
const progress = startProgress(shared);
timer = startTimer({
  pending: (key, day) => weekBlocks(state, key)[day].filter((b) => !b.done),
  finish: (key, day, id) => {
    ((state.weeks[key] ??= {}).ticks ??= {})[tickId(day, id)] = true;
    save();
    renderDays();
  },
  changed: () => { if (timer) { renderProgress(); renderView(); } },
});
render();

sync = startSync({
  get: () => state,
  set: (merged) => { state = merged; store(); render(); timer.refresh(); },
  show: ({ text, link, href }) => {
    $("account").replaceChildren(text, ...(link ? [" ", el("a", { href, textContent: link })] : []));
  },
});
