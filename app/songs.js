import { $, el, say } from "./dom.js";
import { SONG_STATUSES, STARTERS, allSongs, simplify, tempoLog } from "./plan.js";

const GROUPS = [...Object.entries(SONG_STATUSES), ["", "Not started"]];
const isWebLink = (text) => /^https?:\/\/\S+$/i.test(text);

export function startSongs({ get, save, choose }) {
  const open = new Set();
  let stale = false;

  function edit(id, title, change) {
    const songs = (get().songs ??= {});
    const song = (songs[id] ??= {});
    Object.assign(song, change);
    for (const key of Object.keys(change)) if (!song[key]) delete song[key];
    if (!Object.keys(song).length) delete songs[id];
    save();
  }

  function row(song, speeds) {
    const status = el("select", { id: `status-${song.id}` },
      el("option", { value: "", textContent: "Not started" }),
      ...Object.entries(SONG_STATUSES).map(([value, textContent]) => el("option", { value, textContent })));
    status.value = song.status ?? "";
    status.setAttribute("aria-label", `Status of ${song.title}`);
    status.addEventListener("change", () => {
      edit(song.id, song.title, { status: status.value });
      status.blur();
      render();
      $(`status-${song.id}`).focus();
    });

    const notes = el("textarea", { rows: 3, value: song.notes ?? "" });
    notes.addEventListener("input", () => edit(song.id, song.title, { notes: notes.value }));

    const play = el("a", { target: "_blank", rel: "noopener noreferrer", textContent: "Open link" });
    const showLink = (url) => { play.hidden = !isWebLink(url); if (!play.hidden) play.href = url; };
    const link = el("input", { type: "url", value: song.link ?? "", placeholder: "https://" });
    link.addEventListener("input", () => { edit(song.id, song.title, { link: link.value.trim() }); showLink(link.value.trim()); });
    showLink(song.link ?? "");

    const use = (field, label) => {
      const button = el("button", { type: "button", textContent: label });
      button.addEventListener("click", () => {
        choose(field, song.title);
        say(`${song.title} is now your ${field} song.`);
      });
      return button;
    };
    const actions = el("div", { className: "actions" }, use("anchor", "Make it my anchor song"), use("project", "Make it my project song"));
    if (song.own) {
      const remove = el("button", { type: "button", textContent: "Remove song" });
      remove.addEventListener("click", () => { delete get().songs[song.id]; save(); render(); });
      actions.append(remove);
    }

    const speed = speeds.get(song.id);
    const facts = [STARTERS[song.id], speed && `Last played at ${speed.last.bpm} BPM, best ${speed.best}.`].filter(Boolean).join(" ");
    const details = el("details", { open: open.has(song.id) },
      el("summary", {}, song.title, el("span", { className: "hint", textContent: facts })),
      el("div", { className: "song-body" },
        el("label", {}, "Notes", notes),
        el("label", {}, "Video or backing track", link), play, actions));
    details.addEventListener("toggle", () => (details.open ? open.add(song.id) : open.delete(song.id)));
    return el("li", {}, details, status);
  }

  function render() {
    // Don't pull a box away while it's being typed in; catch up when it's left.
    if ($("song-list").contains(document.activeElement) && document.activeElement.matches("input, textarea, select")) { stale = true; return; }
    stale = false;
    const songs = allSongs(get());
    const speeds = new Map(tempoLog(get()).map((g) => [simplify(g.what), g]));
    const can = songs.filter((s) => s.status === "can").length;
    $("song-count").textContent = `${can} of ${songs.length} songs you can play`;
    $("song-list").replaceChildren(...GROUPS.flatMap(([status, name]) => {
      const group = songs.filter((s) => (s.status ?? "") === status);
      if (!group.length) return [];
      if (!status) group.sort((a, b) => (b.id in STARTERS) - (a.id in STARTERS));
      return [el("section", {}, el("h3", { textContent: name }), el("ul", {}, ...group.map((s) => row(s, speeds))))];
    }));
  }

  $("song-list").addEventListener("focusout", () => setTimeout(() => stale && render()));
  $("song-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const title = $("song-new").value.trim();
    const id = simplify(title);
    if (!id) return;
    if (allSongs(get()).some((s) => s.id === id)) { say(`${title} is already in the list.`); return; }
    edit(id, title, { title, status: "want" });
    $("song-new").value = "";
    render();
    say(`Added ${title}.`);
  });

  return { render };
}
