import { $, el, say, shortDate } from "./dom.js";
import { beep, keepAwake, wakeSound } from "./sound.js";
import { allSongs, dateKey, itemsFor, lessonsIn, settingsFor, simplify, tempoLog } from "./plan.js";

const MIN = 30, MAX = 240;

export function startMetronome({ get, save, thisWeek }) {
  let bpm = 80;
  let ticker = null;
  let nextBeat = 0;
  let beat = 0;
  let taps = [];

  function setBpm(value) {
    bpm = Math.min(MAX, Math.max(MIN, Math.round(value) || bpm));
    $("bpm").textContent = bpm;
    $("bpm-slider").value = bpm;
    $("tempo-save").textContent = `Save ${bpm} BPM`;
  }

  // Beats are booked ahead on the audio clock; timers alone are too uneven to play to.
  function book() {
    const sound = wakeSound();
    const ahead = document.hidden ? 2 : 0.15; // hidden pages only get to run once a second
    if (nextBeat < sound.currentTime - 0.2) nextBeat = sound.currentTime + 0.05;
    while (nextBeat < sound.currentTime + ahead) {
      const accent = beat % Number($("beats").value) === 0;
      beep(nextBeat, accent ? 1500 : 1000);
      nextBeat += 60 / bpm;
      beat++;
    }
  }

  function toggle() {
    if (ticker) { clearInterval(ticker); ticker = null; }
    else {
      nextBeat = wakeSound().currentTime + 0.05;
      beat = 0;
      ticker = setInterval(book, 25);
      book();
    }
    keepAwake("metronome", !!ticker);
    $("metronome-toggle").textContent = ticker ? "Stop" : "Start";
    document.body.classList.toggle("ticking", !!ticker);
  }

  function tap() {
    const now = performance.now();
    if (now - (taps.at(-1) ?? 0) > 2000) taps = [];
    taps = [...taps, now].slice(-6);
    if (taps.length > 1) setBpm(60000 / ((now - taps[0]) / (taps.length - 1)));
  }

  function render() {
    const state = get();
    const settings = settingsFor(state, thisWeek());
    const names = [settings.anchor, settings.project,
      ...lessonsIn(state, settings.place).filter((l) => !l.done).map((l) => l.title),
      ...itemsFor(state, thisWeek()).map((i) => i.title), ...allSongs(state).map((s) => s.title)];
    $("tempo-names").replaceChildren(...[...new Set(names.filter(Boolean))].map((value) => el("option", { value })));

    const log = tempoLog(state);
    $("tempo-empty").hidden = log.length > 0;
    $("tempo-list").replaceChildren(...log.map(({ what, entries, first, last, best }) => {
      const remove = el("button", { type: "button", textContent: "Remove last" });
      remove.setAttribute("aria-label", `Remove the last speed for ${what}`);
      remove.addEventListener("click", () => { delete get().tempos[last.id]; save(); render(); });
      const climb = entries.length > 1 ? `Started at ${first}, best ${best}. ` : "";
      return el("li", {},
        el("span", {}, el("strong", { textContent: what }), el("span", { className: "hint", textContent: `${climb}${shortDate(last.at.slice(0, 10))}` })),
        el("span", { className: "speed", textContent: `${last.bpm} BPM` }), remove);
    }));
  }

  $("bpm-slider").addEventListener("input", () => setBpm(Number($("bpm-slider").value)));
  $("slower").addEventListener("click", () => setBpm(bpm - 2));
  $("faster").addEventListener("click", () => setBpm(bpm + 2));
  $("tap").addEventListener("click", tap);
  $("metronome-toggle").addEventListener("click", toggle);
  $("quick-stop").addEventListener("click", () => ticker && toggle());
  document.addEventListener("visibilitychange", () => ticker && book());

  // Pick something you've logged before and carry on from that speed.
  $("tempo-what").addEventListener("change", () => {
    const before = tempoLog(get()).find((g) => simplify(g.what) === simplify($("tempo-what").value));
    if (before) setBpm(before.last.bpm);
  });
  $("tempo-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const what = $("tempo-what").value.trim();
    if (!what) return;
    const now = new Date();
    (get().tempos ??= {})[crypto.randomUUID()] = { what, bpm, at: `${dateKey(now)}T${now.toTimeString().slice(0, 8)}` };
    save();
    render();
    say(`Saved: ${what} at ${bpm} BPM.`);
  });

  setBpm(bpm);
  return { render };
}
