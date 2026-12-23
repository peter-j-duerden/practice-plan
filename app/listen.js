import { $, el, shortDate } from "./dom.js";
import { keepAwake } from "./sound.js";
import { CHORDS, STRINGS, checkChord, findPitch, loudness, spectrumPeaks, strumSpotter, tuning, whichChord } from "./hearing.js";
import { changeScores, dateKey } from "./plan.js";

const HELP = {
  tuner: "Pick one string and let it ring. If a string is a long way out, choose it above first.",
  chord: "Strum once and let it ring for a second. Tune first, and use a clean sound on electric. These are hints, not a verdict.",
  changes: "Strum each chord once, then change. The minute starts with your first strum, and only chords it recognises count.",
};
const PROBLEMS = {
  NotAllowedError: "The microphone is blocked. Allow it for this site in your browser's settings, then try again.",
  NotFoundError: "No microphone was found on this device.",
  NotReadableError: "Another app is using the microphone. Close it, then try again.",
};
const list = (names) => new Intl.ListFormat("en-GB").format(names);

export function startListen({ get, save }) {
  let mic = null; // { stream, context, analyser, ticker }
  let starting = 0;
  let mode = "tuner";
  let spot = strumSpotter();
  let due = null; // when to look at the strum that's ringing
  let pitches = [];
  let round = null; // one-minute changes: { ends, count, last }

  function show(text, { tone = "", notes = [], cents = null } = {}) {
    $("heard").className = `heard ${tone}`;
    if ($("heard-main").textContent !== text) $("heard-main").textContent = text;
    $("heard-notes").replaceChildren(...notes.map((textContent) => el("li", { textContent })));
    $("needle").hidden = cents === null;
    if (cents !== null) $("needle").firstElementChild.style.left = `${50 + Math.max(-50, Math.min(50, cents))}%`;
  }

  function ready() {
    due = null;
    pitches = [];
    round = null;
    if (!mic) { show("Ready when you are."); return; }
    show({ tuner: "Play a string", chord: `Strum ${$("chord").value}`, changes: `Strum ${$("chord-a").value} to begin` }[mode]);
  }

  async function start(device) {
    const attempt = ++starting;
    try {
      // Phones tidy sound up for speech, which wrecks a guitar, so ask for it untouched.
      const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(device && { deviceId: { exact: device } }) };
      const stream = await navigator.mediaDevices.getUserMedia({ audio });
      if (attempt !== starting) { stream.getTracks().forEach((t) => t.stop()); return; } // left the page meanwhile
      const context = new AudioContext();
      await context.resume();
      const analyser = context.createAnalyser();
      analyser.fftSize = 32768;
      context.createMediaStreamSource(stream).connect(analyser);
      mic = { stream, context, analyser, ticker: setInterval(tick, 40) };
      stream.getAudioTracks()[0].addEventListener("ended", stop);
      spot = strumSpotter();
      keepAwake("listen", true);
      $("listen-toggle").textContent = "Stop listening";
      ready();
      const inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
      $("mic-choice").hidden = inputs.length < 2;
      $("mic").replaceChildren(...inputs.map((d, i) => el("option", { value: d.deviceId, textContent: d.label || `Input ${i + 1}` })));
      $("mic").value = stream.getAudioTracks()[0].getSettings().deviceId ?? "";
    } catch (error) {
      if (attempt === starting) show("Can't listen yet", { tone: "off", notes: [PROBLEMS[error.name] ?? "The microphone couldn't be started. Try again, or try another browser."] });
    }
  }

  function stop() {
    starting++;
    if (!mic) return;
    clearInterval(mic.ticker);
    mic.stream.getTracks().forEach((t) => t.stop());
    mic.context.close();
    mic = null;
    keepAwake("listen", false);
    $("listen-toggle").textContent = "Start listening";
    ready();
  }

  /** The latest stretch of sound, in seconds. */
  function hear(seconds) {
    const all = new Float32Array(mic.analyser.fftSize);
    mic.analyser.getFloatTimeDomainData(all);
    return all.slice(-Math.min(all.length, Math.round(seconds * mic.context.sampleRate)));
  }

  function tick() {
    const now = performance.now();
    if (mode === "tuner") { tune(); return; }
    if (round?.ends) {
      const left = Math.ceil((round.ends - now) / 1000);
      if (left <= 0) { finishRound(); return; }
      showRound(left);
    }
    const strummed = spot(loudness(hear(0.04)), now);
    if (strummed && due === null) due = now + (mode === "chord" ? 700 : 380);
    if (due === null || now < due) return;
    due = null;
    const peaks = spectrumPeaks(hear(mode === "chord" ? 0.65 : 0.34), mic.context.sampleRate);
    const capo = Number($("capo").value);
    if (mode === "chord") report(checkChord(peaks, $("chord").value, capo));
    else countChange(whichChord(peaks, [$("chord-a").value, $("chord-b").value], capo), now);
  }

  function tune() {
    const sound = hear(0.12);
    if (loudness(sound) < 0.0015) { pitches = []; return; } // leave the last reading up while the string fades
    const frequency = findPitch(sound, mic.context.sampleRate);
    if (!frequency) return;
    const only = $("tuner-string").value;
    const reading = tuning(frequency, only === "" ? null : Number(only));
    if (pitches.length && pitches[0].string !== reading.string) pitches = [];
    pitches = [...pitches, reading].slice(-5);
    if (pitches.length < 3) return;
    const cents = pitches.map((p) => p.cents).sort((a, b) => a - b)[Math.floor(pitches.length / 2)];
    const good = Math.abs(cents) <= 5;
    const { name } = reading.string;
    show(`${name[0].toUpperCase()}${name.slice(1)}`, {
      tone: good ? "good" : "off", cents,
      notes: [good ? "In tune." : cents < 0 ? "Too low. Tighten it a little." : "Too high. Loosen it a little."],
    });
  }

  function report(found) {
    const chord = $("chord").value;
    const unsure = found.unsure?.length
      ? [`I can't pick out the ${list(found.unsure)} in a full strum. Pluck ${found.unsure.length > 1 ? "them" : "it"} alone to check.`] : [];
    if (found.result === "clean") show(`That sounds like a good ${chord}`, { tone: "good", notes: unsure });
    else if (found.result === "different") {
      show(found.soundsLike ? `That sounded more like ${found.soundsLike}` : `I couldn't hear ${chord} in that`,
        { tone: "off", notes: ["Check your fingers against the chord shape, then strum again."] });
    } else {
      show(`Nearly there with ${chord}`, { tone: "off", notes: [
        ...found.quiet.map((name) => `The ${name} isn't ringing. Press nearer the fret, and check no other finger is touching it.`),
        ...found.wrong.map(({ note, hint }) => `There's ${/^[AEF]/.test(note) ? "an" : "a"} ${note} that isn't in the chord. ${hint}`),
        ...unsure] });
    }
  }

  function countChange(chord, now) {
    if (!chord) return;
    if (!round) { round = { ends: now + 60000, count: 0, last: chord }; return; }
    if (chord === round.last) return;
    round.last = chord;
    round.count++;
  }

  function showRound(left) {
    const next = round.last === $("chord-a").value ? $("chord-b").value : $("chord-a").value;
    show(`${round.count} ${round.count === 1 ? "change" : "changes"}`, { notes: [`${left} seconds left. Next: ${next}.`] });
  }

  function finishRound() {
    const pair = [$("chord-a").value, $("chord-b").value].sort().join(" and ");
    const { count } = round;
    const before = changeScores(get()).find((s) => s.pair === pair)?.best ?? 0;
    if (count) {
      const now = new Date();
      (get().changes ??= {})[crypto.randomUUID()] = { pair, count, at: `${dateKey(now)}T${now.toTimeString().slice(0, 8)}` };
      save();
    }
    stop();
    render();
    show(`${count} ${count === 1 ? "change" : "changes"} in a minute`, { tone: "good",
      notes: [count > before && before ? `A new best. It was ${before}.` : before ? `Your best is ${before}.` : "Your first score for this pair."] });
  }

  function setMode() {
    mode = document.querySelector('[name="mode"]:checked').value;
    for (const node of $("view-listen").querySelectorAll("[data-mode]")) node.hidden = !node.dataset.mode.split(" ").includes(mode);
    $("listen-help").textContent = HELP[mode];
    ready();
  }

  function render() {
    const scores = changeScores(get());
    $("changes-empty").hidden = scores.length > 0;
    $("changes-list").replaceChildren(...scores.map(({ pair, best, goes, last }) => el("li", {},
      el("span", {}, el("strong", { textContent: pair }), el("span", { className: "hint",
        textContent: `Last time ${last.count}, ${shortDate(last.at.slice(0, 10))}. ${goes} ${goes === 1 ? "go" : "goes"}.` })),
      el("span", { className: "speed", textContent: `Best ${best}` }))));
  }

  const chords = () => Object.keys(CHORDS).map((name) => el("option", { value: name, textContent: name }));
  $("tuner-string").append(...STRINGS.map((s, i) => el("option", { value: i, textContent: s.name })));
  for (const id of ["chord", "chord-a", "chord-b"]) $(id).append(...chords());
  $("chord-b").value = "D";
  $("capo").append(...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => el("option", { value: n, textContent: n ? `Fret ${n}` : "None" })));

  for (const radio of document.querySelectorAll('[name="mode"]')) radio.addEventListener("change", setMode);
  for (const id of ["tuner-string", "chord", "capo"]) $(id).addEventListener("change", ready);
  for (const [id, otherId] of [["chord-a", "chord-b"], ["chord-b", "chord-a"]]) {
    $(id).addEventListener("change", () => {
      if ($(id).value === $(otherId).value) $(otherId).value = $(id).value === "A" ? "D" : "A";
      ready();
    });
  }
  $("listen-toggle").addEventListener("click", () => (mic ? stop() : start()));
  $("mic").addEventListener("change", () => { const device = $("mic").value; stop(); start(device); });
  document.addEventListener("visibilitychange", () => document.hidden && stop());
  setMode();
  return { render, stop };
}
