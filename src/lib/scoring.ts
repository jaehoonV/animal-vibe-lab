import { ANIMALS, ANIMAL_IDS, FEATURE_KEYS, FEATURE_SCALES, SMILE_EFFECT, type Animal, type AnimalId, type Features, type Gender } from '../data/animals';

export interface AnimalScore { id: AnimalId; probability: number; percent: number }

/** Subtract the measured expression effect; calibration callers supply only their training fold's effect. */
export function withoutSmile(features: Features, smile: number, effect: Features = SMILE_EFFECT): Features {
  const amount = Number.isFinite(smile) ? Math.min(1, Math.max(0, smile)) : 0;
  return Object.fromEntries(FEATURE_KEYS.map((key) => [key, features[key] - effect[key] * amount])) as Features;
}

/** Numerically stable softmax. Inputs must be finite; no arbitrary fallback classification. */
export function softmax(values: readonly number[], temperature = 1): number[] {
  if (!values.length) return [];
  if (!(temperature > 0) || !Number.isFinite(temperature) || values.some((value) => !Number.isFinite(value))) throw new Error('점수 계산에 유효한 숫자가 필요해요.');
  const max = Math.max(...values);
  const exponents = values.map((value) => Math.exp((value - max) / temperature));
  const sum = exponents.reduce((a, b) => a + b, 0);
  return exponents.map((value) => value / sum);
}

/** Largest remainder allocation keeps displayed one-decimal percentages at exactly 100.0. */
export function percentages(probabilities: readonly number[]): number[] {
  if (!probabilities.length) return [];
  if (probabilities.some((p) => !Number.isFinite(p) || p < 0)) throw new Error('유사도 값이 올바르지 않아요.');
  const sum = probabilities.reduce((a, b) => a + b, 0);
  if (sum <= 0) throw new Error('유사도 합계는 0보다 커야 해요.');
  const raw = probabilities.map((p) => p / sum * 1000);
  const units = raw.map(Math.floor);
  const order = raw.map((value, index) => ({ index, fraction: value - units[index] })).sort((a, b) => b.fraction - a.fraction);
  const remaining = 1000 - units.reduce((a, b) => a + b, 0);
  for (let i = 0; i < remaining; i++) units[order[i % order.length].index]++;
  return units.map((value) => value / 10);
}

/** Pure, deterministic style-similarity heuristic. This does not infer personality or gender. */
export function scoreAnimals(features: Features, gender: Gender, animals: readonly Animal[] = ANIMALS, scales: Features = FEATURE_SCALES): AnimalScore[] {
  if (gender !== 'male' && gender !== 'female') throw new Error('캐릭터 성별을 먼저 선택해 주세요.');
  if (FEATURE_KEYS.some((key) => !Number.isFinite(features[key]))) throw new Error('얼굴 측정값이 올바르지 않아요.');
  if (FEATURE_KEYS.some((key) => !Number.isFinite(scales[key]) || scales[key] <= 0)) throw new Error('얼굴 지표의 기준 눈금이 올바르지 않아요.');
  if (animals.length !== ANIMAL_IDS.length || new Set(animals.map((a) => a.id)).size !== ANIMAL_IDS.length || animals.some((a) => !ANIMAL_IDS.includes(a.id))) throw new Error(`${ANIMAL_IDS.length}종 프로필이 필요해요.`);
  const logits = animals.map((animal) => {
    const profile = animal.profiles[gender];
    let squaredDistance = 0;
    let weightSum = 0;
    for (const key of FEATURE_KEYS) {
      const weight = profile.weights[key];
      if (!Number.isFinite(weight) || weight < 0 || !Number.isFinite(profile.target[key])) throw new Error('프로필 설정이 올바르지 않아요.');
      const difference = (features[key] - profile.target[key]) / scales[key];
      // Bound extreme but finite inputs to avoid overflow. Typical facial ratios are unaffected.
      squaredDistance += Math.min(difference ** 2, 1e6) * weight;
      weightSum += weight;
    }
    if (weightSum <= 0) throw new Error('프로필 가중치가 필요해요.');
    return -1.6 * squaredDistance / weightSum;
  });
  const probabilities = softmax(logits, 0.65);
  const rounded = percentages(probabilities);
  return animals.map((animal, index) => ({ id: animal.id, probability: probabilities[index], percent: rounded[index] }))
    .sort((a, b) => b.probability - a.probability);
}
