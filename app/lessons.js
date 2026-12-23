import { $, el, say } from "./dom.js";
import { dateKey, lessonsIn, moduleName, readModule, settingsFor } from "./plan.js";

const GRADES = 9;
const MODULES = 40;

export function startLessons({ get, save, thisWeek, changed }) {
  const place = () => settingsFor(get(), thisWeek()).place;

  function goTo(name) {
    (get().weeks[thisWeek()] ??= {}).place = name;
    save();
    changed();
  }

  function row(lesson, isNext) {
    const box = el("input", { type: "checkbox", checked: !!lesson.done, id: `lesson-${lesson.id}` });
    box.addEventListener("change", () => {
      const saved = get().lessons[lesson.id];
      if (box.checked) saved.done = dateKey(new Date());
      else delete saved.done;
      save();
      changed();
      $(box.id)?.focus();
    });
    const remove = el("button", { type: "button", textContent: "Remove" });
    remove.setAttribute("aria-label", `Remove ${lesson.title}`);
    remove.addEventListener("click", () => { delete get().lessons[lesson.id]; save(); changed(); });
    return el("li", {}, el("label", { className: isNext ? "next" : "" }, box, el("span", {}, lesson.title)), remove);
  }

  function render() {
    const here = place();
    const at = readModule(here);
    $("grade").value = at?.grade ?? "";
    $("module").value = at?.module ?? "";

    const lessons = at ? lessonsIn(get(), here) : [];
    const done = lessons.filter((l) => l.done).length;
    const next = lessons.find((l) => !l.done);
    $("lesson-count").textContent = !at ? "Choose the grade and module you're working on."
      : lessons.length ? `${done} of ${lessons.length} done` : "Nothing listed for this module yet.";
    $("lesson-list").replaceChildren(...lessons.map((l) => row(l, l === next)));
    $("lesson-form").hidden = !at;
    $("next-module").hidden = !lessons.length || !!next;
    if (at) $("next-module").textContent = `Module finished. Start Module ${at.module + 1}`;

    const others = new Map();
    for (const l of Object.values(get().lessons ?? {})) {
      if (l.place === here) continue;
      const count = others.get(l.place) ?? { done: 0, total: 0 };
      count.total++;
      if (l.done) count.done++;
      others.set(l.place, count);
    }
    $("earlier").hidden = !others.size;
    $("earlier-list").replaceChildren(...[...others].sort((a, b) => b[0].localeCompare(a[0], "en", { numeric: true })).map(([name, count]) => {
      const open = el("button", { type: "button", textContent: "Go to module" });
      open.setAttribute("aria-label", `Go to ${name}`);
      open.addEventListener("click", () => goTo(name));
      return el("li", {}, el("span", {}, name, el("span", { className: "hint", textContent: `${count.done} of ${count.total} done` })), open);
    }));
  }

  const numbers = (from, to) => [el("option", { value: "", textContent: "Choose" }),
    ...Array.from({ length: to - from + 1 }, (_, i) => el("option", { value: from + i, textContent: from + i }))];
  $("grade").append(...numbers(1, GRADES));
  $("module").append(...numbers(0, MODULES));
  for (const id of ["grade", "module"]) {
    $(id).addEventListener("change", () => {
      if ($("grade").value && $("module").value) goTo(moduleName($("grade").value, $("module").value));
    });
  }
  $("next-module").addEventListener("click", () => {
    const { grade, module } = readModule(place());
    goTo(moduleName(grade, module + 1));
    say("If that module belongs to the next grade, change the grade at the top.");
  });
  $("lesson-form").addEventListener("submit", (event) => {
    event.preventDefault();
    // Pasted lists often come with bullets or numbering.
    const titles = $("lesson-new").value.split("\n").map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim()).filter(Boolean);
    const lessons = (get().lessons ??= {});
    const first = Date.now();
    titles.forEach((title, i) => { lessons[crypto.randomUUID()] = { title, place: place(), order: first + i }; });
    $("lesson-new").value = "";
    save();
    changed();
  });
  return { render };
}
