/**
 * Turns Intel's age-gender-recognition-retail-0013 (Apache 2.0) into public/models/gender.bin: only the layers that
 * lead to the gender output, with 8-bit weights. Usage: node scripts/build-gender-model.mjs <FP16 .bin file>
 * https://storage.openvinotoolkit.org/repositories/open_model_zoo/2023.0/models_bin/1/age-gender-recognition-retail-0013/FP16/age-gender-recognition-retail-0013.bin
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const SHA384 = '667b71d543f455e5683c70de8ae6db303e8c2362b1e25d3b2539a2ce80bb689ccedefb79b2111b0b8cb6dafcbb2cc5b4';
/** Outputs, inputs, kernel size, and where the weights and biases start in the original file. Same order as LAYERS in src/lib/gender.ts. */
const LAYERS = [[48, 3, 3, 0, 2592], [64, 48, 3, 2688, 57984], [96, 64, 3, 58112, 168704], [192, 96, 3, 168896, 500672], [256, 192, 3, 501056, 1385792], [256, 256, 3, 2830658, 4010306], [512, 256, 1, 4010818, 4272962], [2, 512, 1, 4273986, 4276034]];
const source = await readFile(process.argv[2]);
if (createHash('sha384').update(source).digest('hex') !== SHA384) throw new Error('The model file does not match the published checksum.');
const half = (offset) => {
  const bits = source.readUInt16LE(offset), sign = bits >> 15 ? -1 : 1, exponent = (bits >> 10) & 31, fraction = bits & 1023;
  return exponent ? sign * 2 ** (exponent - 15) * (1 + fraction / 1024) : sign * fraction * 2 ** -24;
};
const parts = [];
for (const [outputs, inputs, kernel, weights, biases] of LAYERS) {
  const size = inputs * kernel * kernel, floats = new Float32Array(outputs * 2), bytes = new Int8Array(Math.ceil(outputs * size / 4) * 4);
  for (let output = 0; output < outputs; output++) {
    const values = Array.from({ length: size }, (_, index) => half(weights + (output * size + index) * 2));
    const scale = Math.max(...values.map(Math.abs)) / 127 || 1;
    values.forEach((value, index) => { bytes[output * size + index] = Math.round(value / scale); });
    floats[output] = scale; floats[outputs + output] = half(biases + output * 2);
  }
  parts.push(Buffer.from(floats.buffer), Buffer.from(bytes.buffer));
}
await writeFile('public/models/gender.bin', Buffer.concat(parts));
console.log(`public/models/gender.bin: ${Buffer.concat(parts).length} bytes`);
