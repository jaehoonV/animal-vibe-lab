import { describe, expect, it } from 'vitest';
import { ANIMALS, ANIMAL_IDS, FEATURE_CENTERS, FEATURE_KEYS, FEATURE_SCALES, type AnimalId, type Gender } from '../data/animals';
import { percentages, scoreAnimals, softmax } from '../lib/scoring';
import { measureFace } from '../lib/geometry';
import { syntheticFace } from './fixtures';

const features = measureFace(syntheticFace(), 200, 300);
describe('sixteen animal profiles', () => {
  it('defines sixteen canonical keys, three traits, and thirty-two gender-specific asset slots', () => {
    expect(ANIMALS).toHaveLength(16);
    expect(ANIMAL_IDS).toEqual(['cat', 'fox', 'dog', 'rabbit', 'snake', 'owl', 'alpaca', 'hamster', 'leopard', 'bear', 'tiger', 'deer', 'wolf', 'quokka', 'horse', 'otter']);
    expect(ANIMALS.map((a) => a.id)).toEqual(ANIMAL_IDS);
    expect(new Set(ANIMALS.flatMap((a) => Object.values(a.images))).size).toBe(32);
    for (const animal of ANIMALS) {
      expect(animal.traits).toHaveLength(3);
      expect(animal.appearance).toHaveLength(3);
      expect(animal.images.male).toContain(`/male/${animal.id}.webp`);
      expect(animal.images.female).toContain(`/female/${animal.id}.webp`);
      for (const gender of ['male', 'female'] as const) expect(Object.keys(animal.profiles[gender].target)).toEqual(FEATURE_KEYS);
    }
  });
  it.each(ANIMALS.map((animal) => [animal.id, animal] as const))('ranks %s first for its own exact target', (_, animal) => {
    expect(scoreAnimals(animal.profiles.female.target, 'female')[0].id).toBe(animal.id);
  });
});
describe('balance across ordinary faces', () => {
  it('lets every animal win sometimes and none dominate', () => {
    // Deterministic pseudo-random faces spread around the measured centre.
    let seed = 1;
    const random = () => { seed = seed * 48271 % 2147483647; return seed / 2147483647; };
    const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
    const wins = Object.fromEntries(ANIMAL_IDS.map((id) => [id, 0])) as Record<AnimalId, number>;
    const total = 6000;
    for (let i = 0; i < total; i++) {
      const face = Object.fromEntries(FEATURE_KEYS.map((key) => [key, FEATURE_CENTERS[key] + normal() * FEATURE_SCALES[key]])) as typeof FEATURE_CENTERS;
      wins[scoreAnimals(face, 'female')[0].id]++;
    }
    for (const id of ANIMAL_IDS) {
      expect(wins[id] / total, id).toBeGreaterThan(0.015);
      expect(wins[id] / total, id).toBeLessThan(0.13);
    }
  });
});
describe('pure scoring', () => {
  it.each(['male', 'female'] as const)('returns a complete, normalized, sorted distribution for %s', (gender) => {
    const scores = scoreAnimals(features, gender);
    expect(scores).toHaveLength(16);
    expect(new Set(scores.map((s) => s.id))).toEqual(new Set(ANIMAL_IDS));
    expect(scores.reduce((sum, item) => sum + item.probability, 0)).toBeCloseTo(1, 12);
    expect(scores.reduce((sum, item) => sum + item.percent, 0)).toBeCloseTo(100, 10);
    scores.forEach((score, index) => {
      expect(score.probability).toBeGreaterThanOrEqual(0);
      expect(score.probability).toBeLessThanOrEqual(1);
      if (index) expect(scores[index - 1].probability).toBeGreaterThanOrEqual(score.probability);
    });
  });
  it('uses equal criteria across genders until validated calibration is supplied', () => {
    expect(scoreAnimals(features, 'male')).toEqual(scoreAnimals(features, 'female'));
  });
  it('reads the selected gender profile and applies its weights', () => {
    const custom = structuredClone(ANIMALS);
    custom[0].profiles.male.weights.eyeTilt = 30;
    // Use a representative face; the synthetic geometry fixture's very narrow eye spacing saturates tiny probabilities.
    const male = scoreAnimals(FEATURE_CENTERS, 'male', custom).find((s) => s.id === 'cat')!;
    const female = scoreAnimals(FEATURE_CENTERS, 'female', custom).find((s) => s.id === 'cat')!;
    expect(male.probability).not.toBeCloseTo(female.probability, 5);
  });
  it('does not mutate measurements or metadata', () => {
    const beforeFeatures = JSON.stringify(features);
    const beforeAnimals = JSON.stringify(ANIMALS);
    scoreAnimals(features, 'female');
    expect(JSON.stringify(features)).toBe(beforeFeatures);
    expect(JSON.stringify(ANIMALS)).toBe(beforeAnimals);
  });
  it('rejects missing gender, non-finite values, and malformed profiles', () => {
    expect(() => scoreAnimals(features, '' as Gender)).toThrow();
    expect(() => scoreAnimals({ ...features, eyeAspect: NaN }, 'male')).toThrow();
    expect(() => scoreAnimals({ ...features, faceAspect: Infinity }, 'female')).toThrow();
    expect(() => scoreAnimals(features, 'male', ANIMALS.slice(1))).toThrow();
    const invalid = structuredClone(ANIMALS);
    invalid[0].profiles.male.weights.eyeTilt = -1;
    expect(() => scoreAnimals(features, 'male', invalid)).toThrow();
  });
  it('keeps extreme finite measurements finite and normalized', () => {
    const result = scoreAnimals({ ...features, faceAspect: Number.MAX_VALUE }, 'male');
    expect(result.every((s) => Number.isFinite(s.probability))).toBe(true);
    expect(result.reduce((sum, s) => sum + s.percent, 0)).toBeCloseTo(100);
  });
  it('weighs the features both AI opinions called decisive more than other animals do', () => {
    const common = ANIMALS.find((animal) => animal.id === 'wolf')!.profiles.male.weights;
    const raised = { cat: ['eyeTilt'], dog: ['eyeTilt'], rabbit: ['jawRatio'], snake: ['eyeAspect', 'faceAspect'], owl: ['eyeAspect'], alpaca: ['faceAspect'], hamster: ['faceAspect', 'mouthRatio'], leopard: ['eyeTilt'], bear: ['faceAspect', 'jawRatio'], tiger: ['jawRatio'], deer: ['eyeAspect'], quokka: ['faceAspect'] };
    for (const [id, keys] of Object.entries(raised)) {
      const weights = ANIMALS.find((animal) => animal.id === id)!.profiles.female.weights;
      for (const key of FEATURE_KEYS) {
        const ratio = weights[key] / common[key];
        if (keys.includes(key)) { expect(ratio, id + ' ' + key).toBeGreaterThanOrEqual(1.49); expect(ratio, id + ' ' + key).toBeLessThanOrEqual(2.01); }
        else expect(ratio, id + ' ' + key).toBe(1);
      }
    }
  });
  it.each(['horse', 'otter'] as const)('applies the new %s profile and its weights for both genders', (id) => {
    const animal = ANIMALS.find((item) => item.id === id)!;
    for (const gender of ['male', 'female'] as const) {
      expect(scoreAnimals(animal.profiles[gender].target, gender)[0].id).toBe(id);
    }
    if (id === 'horse') expect(animal.profiles.male.weights.faceAspect).toBe(1.5);
    else expect(animal.profiles.female.weights.eyeSpacing).toBe(0.9);
  });
  it('rejects a legacy 14-item catalog, duplicate keys, and unknown keys', () => {
    expect(() => scoreAnimals(features, 'male', ANIMALS.slice(0, 14))).toThrow(/16종/);
    const duplicate = structuredClone(ANIMALS);
    duplicate[0].id = duplicate[1].id;
    expect(() => scoreAnimals(features, 'female', duplicate)).toThrow(/16종/);
    const unknown = structuredClone(ANIMALS);
    unknown[0].id = 'unknown' as AnimalId;
    expect(() => scoreAnimals(features, 'female', unknown)).toThrow(/16종/);
  });
});
describe('softmax and percentage normalization', () => {
  it('handles large logits without overflow', () => {
    const result = softmax([10000, 10000, 9999]);
    expect(result.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 14);
    expect(result[0]).toBeCloseTo(result[1]);
    expect(result[1]).toBeGreaterThan(result[2]);
  });
  it('is invariant to additive logit offsets', () => {
    expect(softmax([0, 1, 2])).toEqual(softmax([1000, 1001, 1002]));
  });
  it('normalizes equal logits and temperature', () => {
    expect(softmax([0, 0, 0, 0])).toEqual([0.25, 0.25, 0.25, 0.25]);
    expect(softmax([0, 1], 0.2)[1]).toBeGreaterThan(softmax([0, 1], 2)[1]);
  });
  it('defends empty input, invalid logits and temperatures', () => {
    expect(softmax([])).toEqual([]);
    expect(() => softmax([NaN])).toThrow();
    expect(() => softmax([Infinity])).toThrow();
    expect(() => softmax([0, 1], 0)).toThrow();
    expect(() => softmax([0, 1], Infinity)).toThrow();
  });
  it('allocates rounding remainder so displayed values sum to exactly 100.0', () => {
    expect(percentages([1, 1, 1])).toEqual([33.4, 33.3, 33.3]);
    expect(percentages([0, 0.999, 0.001])).toEqual([0, 99.9, 0.1]);
    expect(percentages(Array(10).fill(1))).toEqual(Array(10).fill(10));
    expect(percentages([])).toEqual([]);
    expect(() => percentages([0, 0])).toThrow();
    expect(() => percentages([-1, 2])).toThrow();
  });
  it('normalizes sixteen equal probabilities to 1 and displayed percentages to 100.0', () => {
    const probabilities = softmax(Array(16).fill(0));
    expect(probabilities).toEqual(Array(16).fill(1 / 16));
    const displayed = percentages(probabilities);
    expect(displayed).toEqual([...Array(8).fill(6.3), ...Array(8).fill(6.2)]);
    expect(displayed.reduce((sum, value) => sum + value, 0)).toBeCloseTo(100, 12);
  });
});
