let context;

/** Browsers only allow sound after a tap, so this is called from button presses. */
export function wakeSound() {
  context ??= new AudioContext();
  if (context.state === "suspended") context.resume().catch(() => {});
  return context;
}

export function beep(at, frequency, length = 0.05, volume = 0.5) {
  const tone = context.createOscillator();
  const level = context.createGain();
  tone.frequency.value = frequency;
  level.gain.setValueAtTime(volume, at);
  level.gain.exponentialRampToValueAtTime(0.001, at + length);
  tone.connect(level).connect(context.destination);
  tone.start(at);
  tone.stop(at + length);
}

export function chime() {
  const now = wakeSound().currentTime;
  [659, 880, 1319].forEach((frequency, i) => beep(now + i * 0.18, frequency, 0.9, 0.35));
}

// The screen stays on while anything here asks for it.
const reasons = new Set();
let lock;
export async function keepAwake(reason, on) {
  if (on) reasons.add(reason);
  else reasons.delete(reason);
  if (!reasons.size) { lock?.release().catch(() => {}); lock = undefined; return; }
  if (document.hidden || (lock && !lock.released)) return;
  try { lock = await navigator.wakeLock?.request("screen"); } catch { /* battery saver: carry on without */ }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && reasons.size) keepAwake([...reasons][0], true);
});
