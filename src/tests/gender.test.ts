// @ts-expect-error The app has no Node types; tests run in Node.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chooseCharacter, GENDER_INPUT, maleProbability, parseGenderModel } from '../lib/gender';

const file = readFileSync('public/models/gender.bin');
const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;

describe('character choice', () => {
  it('stays undecided unless the readings are clear', () => {
    expect(chooseCharacter([0.97, 0.95, 0.99])).toBe('male');
    expect(chooseCharacter([0.02, 0.04, 0.01])).toBe('female');
    expect(chooseCharacter([0.5, 0.5, 0.5])).toBeNull();
    expect(chooseCharacter([0.99, 0.99, 0.4])).toBeNull();
    expect(chooseCharacter([])).toBeNull();
  });
  it('reads the bundled model and gives a stable probability', () => {
    const model = parseGenderModel(buffer), input = new Float32Array(GENDER_INPUT * GENDER_INPUT * 3).map((_, index) => index * 37 % 256);
    const male = maleProbability(model, input);
    expect(male).toBeGreaterThan(0); expect(male).toBeLessThan(1); expect(maleProbability(model, input)).toBe(male);
  });
  it('rejects a file of another size', () => {
    expect(() => parseGenderModel(buffer.slice(0, -4))).toThrow();
    expect(() => parseGenderModel(new ArrayBuffer(buffer.byteLength + 4))).toThrow();
  });
});
