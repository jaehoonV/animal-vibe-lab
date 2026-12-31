import type { Gender } from '../data/animals';
import { uprightFace, type Point } from './geometry';

/**
 * Picks a male or female character for a face, inside this browser. The network is the gender part of Intel's
 * age-gender-recognition-retail-0013 (Apache 2.0), small enough to run without an extra runtime.
 * It was trained on adults and is sometimes wrong, so an unclear face gets no answer and the person chooses.
 */
export const GENDER_INPUT = 62;
/** How much of the picture around the face the network sees, in face sizes. Several readings are steadier than one. */
const CROPS = [1.15, 1.25, 1.35];
const SURE = 0.9;
interface Layer { outputs: number; inputs: number; kernel: 1 | 3; pad: 0 | 1; pool: boolean }
const LAYERS: readonly Layer[] = [
  { outputs: 48, inputs: 3, kernel: 3, pad: 0, pool: true }, { outputs: 64, inputs: 48, kernel: 3, pad: 0, pool: true },
  { outputs: 96, inputs: 64, kernel: 3, pad: 1, pool: true }, { outputs: 192, inputs: 96, kernel: 3, pad: 0, pool: false },
  { outputs: 256, inputs: 192, kernel: 3, pad: 0, pool: false }, { outputs: 256, inputs: 256, kernel: 3, pad: 0, pool: false },
  { outputs: 512, inputs: 256, kernel: 1, pad: 0, pool: false }, { outputs: 2, inputs: 512, kernel: 1, pad: 0, pool: false },
];
export type GenderModel = readonly { weights: Float32Array; biases: Float32Array }[];

/** Reads the file written by scripts/build-gender-model.mjs: per layer the scales, biases and 8-bit weights. */
export function parseGenderModel(buffer: ArrayBuffer): GenderModel {
  let offset = 0;
  const model = LAYERS.map(({ outputs, inputs, kernel }) => {
    const size = inputs * kernel * kernel, count = outputs * size;
    const scales = new Float32Array(buffer, offset, outputs), biases = new Float32Array(buffer, offset + outputs * 4, outputs);
    const bytes = new Int8Array(buffer, offset + outputs * 8, count);
    offset += outputs * 8 + Math.ceil(count / 4) * 4;
    return { biases, weights: Float32Array.from(bytes, (value, index) => value * scales[Math.floor(index / size)]) };
  });
  if (offset !== buffer.byteLength) throw new Error('Unexpected gender model size');
  return model;
}

function padded(input: Float32Array, channels: number, size: number): Float32Array {
  const wide = size + 2, result = new Float32Array(channels * wide * wide);
  for (let channel = 0; channel < channels; channel++) for (let y = 0; y < size; y++) {
    const from = (channel * size + y) * size;
    result.set(input.subarray(from, from + size), (channel * wide + y + 1) * wide + 1);
  }
  return result;
}

/** 3×3 windows two pixels apart; the last window may hang over the edge. */
function maxPool(input: Float32Array, channels: number, size: number): { output: Float32Array; size: number } {
  const next = Math.ceil((size - 3) / 2) + 1, output = new Float32Array(channels * next * next);
  for (let channel = 0; channel < channels; channel++) for (let y = 0; y < next; y++) for (let x = 0; x < next; x++) {
    let highest = -Infinity;
    for (let row = y * 2; row < Math.min(size, y * 2 + 3); row++) for (let column = x * 2; column < Math.min(size, x * 2 + 3); column++) highest = Math.max(highest, input[(channel * size + row) * size + column]);
    output[(channel * next + y) * next + x] = highest;
  }
  return { output, size: next };
}

/** Probability that the face is male. `input` holds the blue, green and red planes with values from 0 to 255. */
export function maleProbability(model: GenderModel, input: Float32Array): number {
  let values = input, size = GENDER_INPUT;
  LAYERS.forEach(({ outputs, inputs, kernel, pad, pool }, index) => {
    const { weights, biases } = model[index];
    if (pad) { values = padded(values, inputs, size); size += 2; }
    const next = size - kernel + 1, area = next * next;
    let output = new Float32Array(outputs * area);
    for (let out = 0; out < outputs; out++) {
      const base = out * area;
      output.fill(biases[out], base, base + area);
      for (let channel = 0; channel < inputs; channel++) {
        const w = (out * inputs + channel) * kernel * kernel, plane = channel * size * size;
        if (kernel === 1) { for (let i = 0; i < area; i++) output[base + i] += weights[w] * values[plane + i]; continue; }
        // All nine weights in one pass is several times faster than one weight at a time.
        const a = weights[w], b = weights[w + 1], c = weights[w + 2], d = weights[w + 3], e = weights[w + 4], f = weights[w + 5], g = weights[w + 6], h = weights[w + 7], k = weights[w + 8];
        for (let y = 0; y < next; y++) {
          let top = plane + y * size, middle = top + size, bottom = middle + size, to = base + y * next;
          for (const end = to + next; to < end; to++, top++, middle++, bottom++) {
            output[to] += a * values[top] + b * values[top + 1] + c * values[top + 2] + d * values[middle] + e * values[middle + 1] + f * values[middle + 2] + g * values[bottom] + h * values[bottom + 1] + k * values[bottom + 2];
          }
        }
      }
    }
    size = next;
    if (pool) ({ output, size } = maxPool(output, outputs, size) as { output: Float32Array<ArrayBuffer>; size: number });
    if (index < LAYERS.length - 1) for (let i = 0; i < output.length; i++) if (output[i] < 0) output[i] = 0;
    values = output;
  });
  return 1 / (1 + Math.exp(values[0] - values[1]));
}

/** Null when the readings are not clear enough to choose for someone. */
export function chooseCharacter(probabilities: readonly number[]): Gender | null {
  if (!probabilities.length) return null;
  const male = probabilities.reduce((sum, value) => sum + value, 0) / probabilities.length;
  return male >= SURE ? 'male' : male <= 1 - SURE ? 'female' : null;
}

/** One reading per crop of an upright close-up of this face. */
export function readGender(model: GenderModel, photo: HTMLCanvasElement, landmarks: readonly Point[]): number[] {
  const face = uprightFace(landmarks, photo.width, photo.height), pixels = GENDER_INPUT * GENDER_INPUT;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GENDER_INPUT;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return [];
  context.imageSmoothingQuality = 'high';
  return CROPS.map((share) => {
    const scale = GENDER_INPUT / (face.size * share);
    context.resetTransform();
    context.fillStyle = '#808080'; context.fillRect(0, 0, GENDER_INPUT, GENDER_INPUT);
    context.translate(GENDER_INPUT / 2, GENDER_INPUT / 2); context.scale(scale, scale); context.translate(-face.x, -face.y); context.rotate(-face.roll);
    context.drawImage(photo, 0, 0);
    const { data } = context.getImageData(0, 0, GENDER_INPUT, GENDER_INPUT), input = new Float32Array(pixels * 3);
    for (let i = 0; i < pixels; i++) { input[i] = data[i * 4 + 2]; input[pixels + i] = data[i * 4 + 1]; input[pixels * 2 + i] = data[i * 4]; }
    return maleProbability(model, input);
  });
}

/** A stuck download is given up, so that the next analysis starts a new one. */
const DOWNLOAD_LIMIT_MS = 60_000;
let modelPromise: Promise<GenderModel | null> | null = null;
/** Null when the file cannot be loaded: the analysis still works and the person chooses. */
export function loadGenderModel(): Promise<GenderModel | null> {
  modelPromise ??= fetch(new URL(`${import.meta.env.BASE_URL}models/gender.bin`, document.baseURI), { signal: AbortSignal.timeout(DOWNLOAD_LIMIT_MS) }).then(async (response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return parseGenderModel(await response.arrayBuffer());
  }).catch((error: unknown) => { modelPromise = null; console.warn('Character model unavailable', error); return null; });
  return modelPromise;
}
