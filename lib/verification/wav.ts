// Canonical mono 16 kHz PCM ensures every clip can be joined without a codec service.
export function wave(pcm: Uint8Array) {
  const bytes = new Uint8Array(44 + pcm.length);
  const view = new DataView(bytes.buffer);
  for (const [s, pos] of [
    ["RIFF", 0],
    ["WAVEfmt ", 8],
    ["data", 36],
  ] as const)
    bytes.set(new TextEncoder().encode(s), pos);
  for (const [p, v] of [
    [4, 36 + pcm.length],
    [16, 16],
    [24, 16000],
    [28, 32000],
    [40, pcm.length],
  ])
    view.setUint32(p, v, true);
  for (const [p, v] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    view.setUint16(p, v, true);
  bytes.set(pcm, 44);
  return bytes;
}
export function signal(samples: Int16Array) {
  let peak = 0,
    hits = 0,
    rms = 0,
    floor = Infinity;
  const bars: number[] = [];
  for (let i = 0; i < samples.length; i += 1600) {
    let sum = 0;
    for (let j = i; j < Math.min(i + 1600, samples.length); j++) {
      const a = Math.abs(samples[j]) / 32768;
      peak = Math.max(peak, a);
      if (a >= 0.999) hits++;
      sum += a * a;
    }
    rms += sum;
    const v = Math.sqrt(sum / 1600);
    if (i + 1600 <= samples.length) floor = Math.min(floor, v);
    bars.push(v);
  }
  return {
    peak,
    bars,
    quiet: Math.sqrt(rms / samples.length) < 0.006,
    noisy: floor > 0.035,
    clipping: hits > samples.length * 0.001,
  };
}
