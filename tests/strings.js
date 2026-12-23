// A rough guitar for tests: plucked strings, with the thin low end and background hiss of a small microphone.
export function random(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

function pluck(out, frequency, rate, rand, { at = 0, volume = 1, decay = 0.996, bright = 0.5 }) {
  const period = rate / frequency - 0.5;
  const size = Math.floor(period);
  const line = Float64Array.from({ length: size + 1 }, () => rand() * 2 - 1);
  for (let pass = 0; pass < 2; pass++) for (let i = 1; i <= size; i++) line[i] = line[i] * bright + line[i - 1] * (1 - bright);
  const buffer = new Float64Array(out.length + size + 2);
  buffer.set(line);
  const part = period - size;
  for (let i = size + 1; i < buffer.length; i++) {
    const a = buffer[i - size] * (1 - part) + buffer[i - size - 1] * part;
    const b = buffer[i - size - 1] * (1 - part) + (i - size - 2 >= 0 ? buffer[i - size - 2] : 0) * part;
    buffer[i] = decay * 0.5 * (a + b);
  }
  for (let i = at; i < out.length; i++) out[i] += buffer[i - at] * volume;
}

export function strum(midis, { rate = 48000, seconds = 0.75, seed = 1, lowCut = 0, hiss = 0.002, detune = 6, bright = 0.5 } = {}) {
  const rand = random(seed);
  let out = new Float64Array(Math.round(rate * seconds));
  midis.forEach((midi, i) => {
    const cents = (rand() * 2 - 1) * detune;
    pluck(out, 440 * 2 ** ((midi - 69 + cents / 100) / 12), rate, rand,
      { at: Math.round(i * 0.008 * rate), volume: 0.6 + rand() * 0.6, decay: 0.994 + rand() * 0.004, bright });
  });
  for (let pass = 0; pass < (lowCut ? 2 : 0); pass++) {
    const k = 1 / (1 + (2 * Math.PI * lowCut) / rate);
    let last = 0, y = 0;
    out = out.map((x) => { y = k * (y + x - last); last = x; return y; });
  }
  const top = Math.max(...out.map(Math.abs), 1e-9);
  return Float32Array.from(out, (x) => (x / top) * 0.3 + (rand() * 2 - 1) * hiss);
}
