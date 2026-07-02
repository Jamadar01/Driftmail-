import { createNoise2D } from 'simplex-noise';

// Deterministic PRNG so the island is the same on every load.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createNoise(seed = 1337) {
  return createNoise2D(mulberry32(seed));
}

// Fractal brownian motion, returns roughly [-1, 1].
export function fbm2D(noise2D, x, y, { octaves = 4, lacunarity = 2, gain = 0.5, frequency = 1 } = {}) {
  let amp = 1;
  let freq = frequency;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, y * freq);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}
