import { describe, expect, it } from 'vitest';
import { ANIMALS, ANIMAL_IDS, FEATURE_CENTERS, FEATURE_KEYS, FEATURE_SCALES, SMILE_EFFECT, type AnimalId, type FeatureKey } from '../data/animals';
import calibration from '../data/calibration.json';
import { scoreAnimals, withoutSmile } from '../lib/scoring';
import naturalRows from './natural-faces.json';
import freshRows from './calibration-faces.json';
import baseline from './calibration-baseline.json';
import portraitReference from './portrait-reference.json';
import { BROW_SLOPE_OFFSETS, crossValidate, fitCalibration, inspectNatural, OFFSET_CORRECTIONS, parseCalibrationRows, previousOffset, withAverages, type CalibrationMethod } from '../../scripts/calibration-model';

const natural = parseCalibrationRows(naturalRows), fresh = parseCalibrationRows(freshRows);
const method = calibration.method as CalibrationMethod;
const fitted = fitCalibration(fresh, natural, baseline, method);

describe('measured natural-looking people (generated, not ground-truth animal labels)', () => {
  const predictions = natural.map(face => ({ ...face, ranking: scoreAnimals(withAverages(withoutSmile(face.features, face.smile)), 'female') }));
  it('retains all 144 readings and 64 same-person neutral/smile pairs', () => {
    expect(natural).toHaveLength(144);
    const pairs = predictions.filter(face => face.smiling === 1);
    expect(pairs).toHaveLength(64);
    for (const face of pairs) expect(predictions.filter(other => other.person === face.person && other.smiling === 0)).toHaveLength(1);
  });
  it('produces at least thirteen winners with no animal above twenty percent', () => {
    const counts = ANIMAL_IDS.map(id => predictions.filter(face => face.ranking[0].id === id).length);
    expect(counts.filter(Boolean).length).toBeGreaterThanOrEqual(13);
    expect(Math.max(...counts) / predictions.length).toBeLessThanOrEqual(0.2);
  });
  it('keeps first place for at least half of the same people when smiling', () => {
    const result = inspectNatural(natural, fitted);
    expect(result.smilePairs).toBe(64);
    expect(result.stableFirst).toBeGreaterThanOrEqual(32);
    expect(result.neutralWinnerInSmileTop3).toBeGreaterThanOrEqual(50);
  });
  it('uses identical score criteria for both selected character genders', () => {
    for (const face of [...natural, ...fresh]) {
      const features = withAverages(withoutSmile(face.features, face.smile));
      expect(scoreAnimals(features, 'male')).toEqual(scoreAnimals(features, 'female'));
    }
  });
});

describe('calibration from paired measurements', () => {
  it('retains sixteen animals, two people each and exactly thirty-two pairs', () => {
    expect(fresh).toHaveLength(64);
    for (const id of ANIMAL_IDS) for (const gender of ['m', 'f']) {
      const readings = fresh.filter(face => face.animal === id && face.gender === gender);
      expect(readings.map(face => face.smiling).sort()).toEqual([0, 1]);
    }
  });
  it('improves held-out top-one and top-three counts in both gender directions, including fold-specific smile fitting', () => {
    const result = crossValidate(fresh, natural, baseline, method);
    for (const fold of result.folds) {
      expect(fold.total).toBe(32);
      expect(fold.top1, fold.trainGender + ' training').toBeGreaterThan(fold.baseline.top1);
      expect(fold.top3, fold.trainGender + ' training').toBeGreaterThan(fold.baseline.top3);
    }
    expect(result.top3).toBeGreaterThan(result.folds.reduce((sum, fold) => sum + fold.baseline.top3, 0));
  });
  it('reproduces production values from all thirty-two training pairs', () => {
    for (const key of FEATURE_KEYS) {
      expect(SMILE_EFFECT[key]).toBeCloseTo(fitted.effect[key], 12);
      expect(FEATURE_CENTERS[key]).toBeCloseTo(fitted.centers[key], 12);
      expect(FEATURE_SCALES[key]).toBeCloseTo(fitted.scales[key], 12);
      for (const animal of ANIMALS) {
        expect(animal.profiles.female.target[key]).toBeCloseTo(fitted.targets[animal.id][key], 12);
      }
    }
  });
  it('blends previous and newly measured offsets around the same average face', () => {
    const previous = fitCalibration(fresh, natural, baseline, { ...method, keep: 1 }), measured = fitCalibration(fresh, natural, baseline, { ...method, keep: 0 });
    for (const id of ANIMAL_IDS) for (const key of FEATURE_KEYS) {
      expect((previous.targets[id][key] - previous.centers[key]) / previous.scales[key]).toBeCloseTo(previousOffset(baseline, id, key), 10);
      expect(fitted.targets[id][key]).toBeCloseTo(method.keep * previous.targets[id][key] + (1 - method.keep) * measured.targets[id][key], 12);
    }
  });
  it('places the nose and brow references around the site portraits and scores them only in the current profiles', () => {
    expect(portraitReference).toHaveLength(28);
    for (const [key, column, digits] of [['noseLength', 2, 4], ['browShape', 3, 5], ['browSlope', 4, 1]] as const) {
      const values = portraitReference.map(row => Number(row[column]) - SMILE_EFFECT[key] * Number(row[5]));
      const average = values.reduce((sum, value) => sum + value, 0) / values.length;
      const spread = Math.sqrt(values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length);
      expect(baseline.centers[key]).toBeCloseTo(average, digits);
      expect(baseline.scales[key]).toBeCloseTo(spread * 1.25, digits);
      expect(natural.every(face => Number.isNaN(face.features[key]))).toBe(true);
      for (const animal of ANIMALS) {
        expect(baseline.profiles[animal.id].weights[key]).toBe(0);
        expect(animal.profiles.male.weights[key]).toBe(key === 'browSlope' ? 0.2 : 0.4);
      }
    }
    expect(fresh.every(face => face.features.noseLength > 0.2 && face.features.noseLength < 0.33)).toBe(true);
    expect(fresh.every(face => face.features.browShape > 0.02 && face.features.browShape < 0.05)).toBe(true);
    expect(fresh.every(face => face.features.browSlope > -15 && face.features.browSlope < 0)).toBe(true);
    const nose = (id: 'hamster' | 'owl' | 'wolf' | 'snake') => ANIMALS.find(animal => animal.id === id)!.profiles.female.target.noseLength;
    for (const id of ['hamster', 'owl'] as const) expect(nose(id), id).toBeLessThan(FEATURE_CENTERS.noseLength);
    for (const id of ['wolf', 'snake'] as const) expect(nose(id), id).toBeGreaterThan(FEATURE_CENTERS.noseLength);
  });
  it('corrects previous offsets only where both genders in the photos agree', () => {
    const measured = (['m', 'f'] as const).map(gender => fitCalibration(fresh.filter(face => face.gender === gender), natural, baseline, { ...method, keep: 0 }));
    const corrections = Object.entries(OFFSET_CORRECTIONS).flatMap(([id, keys]) => Object.entries(keys).map(([key, value]) => ({ id: id as AnimalId, key: key as FeatureKey, value })));
    expect(corrections).toHaveLength(6);
    for (const { id, key, value } of corrections) {
      expect(previousOffset(baseline, id, key)).toBe(value);
      if (value === 0) continue;
      for (const model of measured) expect((model.targets[id][key] - model.centers[key]) / model.scales[key] * Math.sign(value), id + ' ' + key).toBeGreaterThan(0.25);
    }
  });
  it('uses the adopted brow slope answers as the retained part of the target', () => {
    for (const id of ANIMAL_IDS) expect(previousOffset(baseline, id, 'browSlope')).toBe(BROW_SLOPE_OFFSETS[id]);
    const offset = (id: AnimalId) => (fitted.targets[id].browSlope - fitted.centers.browSlope) / fitted.scales.browSlope;
    for (const id of ['tiger', 'wolf'] as const) expect(offset(id), id).toBeGreaterThan(1);
    expect(offset('dog')).toBeLessThan(-0.5);
  });
  it('keeps every generation group equally weighted regardless of its number of photos', () => {
    const duplicatedGroup = [...natural, ...natural.filter(face => face.set === 'gem')];
    const repeated = fitCalibration(fresh, duplicatedGroup, baseline, method);
    for (const key of FEATURE_KEYS) expect(repeated.centers[key]).toBeCloseTo(fitted.centers[key], 12);
  });
  it('applies the learned change in the right direction, clamps strength and leaves the original intact', () => {
    const features = { ...fresh[0].features }, before = { ...features };
    expect(withoutSmile(features, NaN)).toEqual(withoutSmile(features, 0));
    expect(withoutSmile(features, -1)).toEqual(withoutSmile(features, 0));
    expect(withoutSmile(features, 5)).toEqual(withoutSmile(features, 1));
    expect(features).toEqual(before);
    expect(withoutSmile(features, 1).mouthRatio).toBeLessThan(features.mouthRatio);
    expect(withoutSmile(features, 1).eyeAspect).toBeGreaterThan(features.eyeAspect);
    expect(() => scoreAnimals(features, 'male', ANIMALS, { ...FEATURE_SCALES, jawRatio: 0 })).toThrow();
  });
});
