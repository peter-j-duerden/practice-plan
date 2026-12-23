import { $, el } from "./dom.js";
import { DAYS, addDays, dateKey, goalMet, progressFor, settingsFor, weekStreak } from "./plan.js";

const WEEKS_SHOWN = 12;

export function hours(minutes) {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

export function startProgress({ get, save, thisMonday }) {
  function render() {
    const state = get();
    const monday = thisMonday();
    const key = dateKey(monday);
    const { goal } = settingsFor(state, key);
    const week = progressFor(state, key);
    const streak = weekStreak(state, key);
    const total = Object.keys(state.weeks).reduce((n, k) => n + progressFor(state, k).minutes, 0);

    $("goal").value = goal;
    $("goal-status").textContent = week.played >= goal
      ? `Goal met: ${week.played} ${week.played === 1 ? "day" : "days"} played this week.`
      : `${week.played} of ${goal} days played this week. ${goal - week.played} to go.`;
    $("stat-streak").textContent = `${streak} ${streak === 1 ? "week" : "weeks"}`;
    $("stat-week").textContent = hours(week.minutes);
    $("stat-total").textContent = hours(total);

    const first = Object.keys(state.weeks).filter((k) => k <= key && progressFor(state, k).done).sort()[0] ?? key;
    const rows = [];
    for (let back = 0; back < WEEKS_SHOWN; back++) {
      const start = addDays(monday, -7 * back);
      const k = dateKey(start);
      if (k < first) break;
      const { days } = progressFor(state, k);
      rows.push(el("tr", {},
        el("th", { scope: "row", textContent: start.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) }),
        ...days.map((day) => {
          const mark = el("span", { className: day.done === 0 ? "dot" : day.done === day.total ? "dot full" : "dot part" });
          mark.setAttribute("role", "img");
          mark.setAttribute("aria-label", `${day.done} of ${day.total} blocks`);
          return el("td", {}, mark);
        }),
        el("td", { className: "met", textContent: goalMet(state, k) ? "Goal met" : "" })));
    }
    $("calendar-days").replaceChildren(el("th", { scope: "col", textContent: "Week of" }),
      ...DAYS.map((d) => el("th", { scope: "col", textContent: d.slice(0, 3) })), el("td"));
    $("calendar").replaceChildren(...rows);
  }

  $("goal").append(...DAYS.map((_, i) => el("option", { value: i + 1, textContent: `${i + 1} ${i ? "days" : "day"} a week` })));
  $("goal").addEventListener("change", () => {
    (get().weeks[dateKey(thisMonday())] ??= {}).goal = Number($("goal").value);
    save();
    render();
  });
  return { render };
}
