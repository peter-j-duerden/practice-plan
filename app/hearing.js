// Works out what a guitar is playing from raw sound. No browser features in here, so it can be tested with Node.
// It leans towards saying nothing: a fault is only reported when the sound clearly shows it.

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const STRINGS = [
  { name: "low E string", note: "E", midi: 40 }, { name: "A string", note: "A", midi: 45 },
  { name: "D string", note: "D", midi: 50 }, { name: "G string", note: "G", midi: 55 },
  { name: "B string", note: "B", midi: 59 }, { name: "high E string", note: "E", midi: 64 },
];

// Frets from the low E string up; x is not played.
export const CHORDS = {
  A: "x02220", D: "xx0232", E: "022100", Am: "x02210", Em: "022000", Dm: "xx0231", C: "x32010", G: "320003",
  Em7: "022030", Dsus4: "xx0233", A7sus4: "x02030", Cadd9: "x32030", F: "xx3211",
};
const ALSO_FINE = { G: "320033", Cadd9: "x32033", Em7: "022033" };

export const noteName = (midi) => NOTES[((Math.round(midi) % 12) + 12) % 12];
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const toMidi = (frequency) => 69 + 12 * Math.log2(frequency / 440);

function played(shape, capo) {
  return [...shape].flatMap((fret, string) => (fret === "x" ? [] : [{ string, midi: STRINGS[string].midi + Number(fret) + capo }]));
}

export function loudness(samples) {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}

/** The pitch of a single string in Hz, or null if there isn't one clear pitch. (McLeod's method.) */
export function findPitch(samples, rate) {
  const longest = Math.min(Math.floor(rate / 60), Math.floor(samples.length / 2));
  const shortest = Math.floor(rate / 500);
  const size = samples.length - longest;
  const match = new Float32Array(longest + 1);
  for (let lag = 0; lag <= longest; lag++) {
    let same = 0, power = 0;
    for (let i = 0; i < size; i++) {
      const a = samples[i], b = samples[i + lag];
      same += a * b;
      power += a * a + b * b;
    }
    match[lag] = power ? (2 * same) / power : 0;
  }
  let start = 1;
  while (start < longest && match[start] > 0) start++;
  const peaks = [];
  for (let lag = Math.max(start, shortest); lag < longest; lag++) {
    if (match[lag] > 0.5 && match[lag] >= match[lag - 1] && match[lag] > match[lag + 1]) peaks.push(lag);
  }
  if (!peaks.length) return null;
  const best = Math.max(...peaks.map((lag) => match[lag]));
  if (best < 0.88) return null;
  const lag = peaks.find((l) => match[l] >= best * 0.93);
  const [a, b, c] = [match[lag - 1], match[lag], match[lag + 1]];
  return rate / (lag + (a - c) / (2 * (a - 2 * b + c)));
}

/** The nearest string (or the one asked for) and how far off it is; 100 cents is one fret. */
export function tuning(frequency, only = null) {
  const midi = toMidi(frequency);
  const string = only === null
    ? STRINGS.reduce((best, s) => (Math.abs(s.midi - midi) < Math.abs(best.midi - midi) ? s : best))
    : STRINGS[only];
  return { string, cents: Math.round((midi - string.midi) * 100) };
}

/** Peaks in the sound as [{ midi, level }], loudest = 1. */
export function spectrumPeaks(samples, rate) {
  const size = 2 ** Math.ceil(Math.log2(samples.length)) * 2;
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < samples.length; i++) {
    re[i] = samples[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (samples.length - 1)));
  }
  fft(re, im);
  const bin = rate / size;
  const level = (i) => Math.hypot(re[i], im[i]);
  const peaks = [];
  for (let i = Math.floor(70 / bin); i < 1400 / bin; i++) {
    const [a, b, c] = [level(i - 1), level(i), level(i + 1)];
    if (b > a && b >= c) peaks.push({ midi: toMidi((i + (a - c) / (2 * (a - 2 * b + c))) * bin), level: b });
  }
  const top = Math.max(...peaks.map((p) => p.level), 1e-12);
  return peaks.map((p) => ({ midi: p.midi, level: p.level / top })).filter((p) => p.level > 0.004);
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(angle * k), wi = Math.sin(angle * k);
      for (let i = k; i < n; i += len) {
        const j = i + len / 2;
        const tr = re[j] * wr - im[j] * wi, ti = re[j] * wi + im[j] * wr;
        re[j] = re[i] - tr; im[j] = im[i] - ti;
        re[i] += tr; im[i] += ti;
      }
    }
  }
}

const overtone = (midi, n) => midi + 12 * Math.log2(n);
const near = (a, b, within = 0.4) => Math.abs(a - b) < within;

/** How much of each of the 12 notes is in the sound. Square roots stop one loud string drowning the rest. */
function noteMix(peaks) {
  const mix = new Array(12).fill(0);
  for (const p of peaks) if (p.midi < 84) mix[((Math.round(p.midi) % 12) + 12) % 12] += Math.sqrt(p.level);
  return mix;
}

function expectedMix(shape, capo) {
  return noteMix(played(shape, capo).flatMap(({ midi }) =>
    [1, 2, 3, 4, 5, 6].map((n) => ({ midi: overtone(midi, n), level: 1 / n ** 2 }))));
}

/** 0 to 1: how alike the sound and the chord are. */
export function likeness(peaks, chord, capo = 0) {
  const heard = noteMix(peaks);
  const score = (shape) => {
    const want = expectedMix(shape, capo);
    const dot = heard.reduce((n, v, i) => n + v * want[i], 0);
    return dot / (Math.hypot(...heard) * Math.hypot(...want) || 1);
  };
  return Math.max(score(CHORDS[chord]), ALSO_FINE[chord] ? score(ALSO_FINE[chord]) : 0);
}

/** Which of two chords was strummed, or null if it isn't clearly either. */
export function whichChord(peaks, chords, capo = 0) {
  const [best, other] = chords.map((chord) => ({ chord, score: likeness(peaks, chord, capo) })).sort((a, b) => b.score - a.score);
  return best.score > 0.8 && best.score - other.score > 0.03 ? best.chord : null;
}

const SILENT = 0.012; // quieter than this next to the loudest note counts as not sounding
const LOUD_WRONG = 0.12;

/**
 * Checks a strum against a chord:
 *   { result: "clean", unsure: [string names] }   unsure: hidden behind other strings, so not checked
 *   { result: "check", quiet: [string names], wrong: [{ note, hint }], unsure }
 *   { result: "different", soundsLike: chord or null }
 */
export function checkChord(peaks, chord, capo = 0) {
  const score = likeness(peaks, chord, capo);
  const report = compare(peaks, CHORDS[chord], capo);
  if (!report.quiet.length && !report.wrong.length && score > 0.75) return { result: "clean", unsure: report.unsure };

  const rival = Object.keys(CHORDS).map((name) => ({ name, score: likeness(peaks, name, capo) })).sort((a, b) => b.score - a.score)[0];
  if (score < 0.7 || report.wrong.length > 2) {
    return { result: "different", soundsLike: rival.name !== chord && rival.score > 0.88 ? rival.name : null };
  }
  return { result: "check", ...report };
}

function compare(peaks, shape, capo) {
  const strings = played(shape, capo);
  const levelAt = (midi) => peaks.reduce((max, p) => (near(p.midi, midi) ? Math.max(max, p.level) : max), 0);

  // A string is judged on overtones that no other string in the chord shares. Phone microphones barely hear
  // the lowest notes, so those can prove a string is sounding but not that it's silent.
  const unsure = [];
  const quiet = strings.filter(({ string, midi }) => {
    const own = [1, 2, 3, 4, 5].map((n) => overtone(midi, n)).filter((pitch) =>
      !strings.some((s) => s.string !== string && [1, 2, 3, 4, 5, 6, 7, 8].some((n) => near(overtone(s.midi, n), pitch, 0.6))));
    const fair = own.filter((pitch) => pitch >= 50 && pitch < 80);
    const silent = own.every((pitch) => levelAt(pitch) < SILENT);
    if (!fair.length && (silent || !own.length)) unsure.push(STRINGS[string].name);
    return fair.length > 0 && silent;
  }).map(({ string }) => STRINGS[string].name);

  const expected = strings.flatMap(({ midi }) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => overtone(midi, n)));
  const chordNotes = new Set(strings.map(({ midi }) => midi % 12));
  const strays = peaks.filter((p) => p.level > LOUD_WRONG && p.midi < 74 && !expected.some((e) => near(e, p.midi, 0.5))
    && !chordNotes.has(Math.round(p.midi) % 12)).sort((a, b) => a.midi - b.midi);
  const wrong = [];
  for (const stray of strays) {
    const midi = Math.round(stray.midi);
    if (wrong.some((w) => [2, 3, 4, 5].some((n) => near(overtone(w.midi, n), midi, 0.5)))) continue;
    wrong.push({ midi, note: noteName(midi), hint: whereFrom(midi, strings, capo) });
  }
  return { quiet, wrong, unsure };
}

/** A likely cause for a note that doesn't belong. */
function whereFrom(midi, strings, capo) {
  const unplayed = STRINGS.find((s, i) => s.midi + capo === midi && !strings.some((p) => p.string === i));
  if (unplayed) return `The ${unplayed.name} may be ringing; leave it out of this chord.`;
  const open = strings.find((p) => STRINGS[p.string].midi + capo === midi && p.midi !== midi);
  if (open) return `The ${STRINGS[open.string].name} may be ringing open; check that finger is pressing it.`;
  const slipped = strings.find((p) => Math.abs(p.midi - midi) === 1 && p.midi > STRINGS[p.string].midi + capo);
  if (slipped) return `Check the finger on the ${STRINGS[slipped.string].name}; it may be a fret ${midi > slipped.midi ? "too high" : "too low"}.`;
  return "";
}

/** Feed it the loudness every few hundredths of a second; it answers true at the start of each strum. */
export function strumSpotter() {
  let recent = [];
  let last = -Infinity;
  return (level, now) => {
    recent = recent.filter((r) => now - r.now < 3000);
    const floor = recent.length ? Math.min(...recent.map((r) => r.level)) : level;
    const before = recent.filter((r) => now - r.now >= 60 && now - r.now < 220);
    const was = before.length ? Math.min(...before.map((r) => r.level)) : level;
    recent.push({ level, now });
    if (now - last < 300 || level < Math.max(0.002, floor * 1.5) || level < was * 1.6) return false;
    last = now;
    return true;
  };
}
