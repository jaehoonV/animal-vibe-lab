import { ANIMALS, ANIMAL_IDS, FEATURE_CENTERS, FEATURE_KEYS, type Animal, type AnimalId, type AnimalProfile, type Features } from '../src/data/animals';
import { scoreAnimals, withoutSmile } from '../src/lib/scoring';

// Offline calibration only. This module and the numeric fixtures are never imported by the app.
export interface CalibrationFace {
  set: string; gender: 'm' | 'f'; animal: AnimalId; smiling: 0 | 1; person: string; features: Features; smile: number;
}
/** keep: share of each animal's previous offset from the average face that is retained; the rest comes from the new photos. */
export interface CalibrationMethod { displacement: 'raw' | 'standardized'; shrink: number; scale: 'legacy' | 'balanced'; keep: number }
export interface CalibrationReference { centers: Features; scales: Features; profiles: Record<AnimalId, AnimalProfile> }
export interface FittedCalibration {
  method: CalibrationMethod; effect: Features; centers: Features; scales: Features;
  freshCenter: Features; freshSpread: Features; targets: Record<AnimalId, Features>; animals: Animal[];
}
const vector = (value: (key: keyof Features, index: number) => number): Features =>
  Object.fromEntries(FEATURE_KEYS.map((key, index) => [key, value(key, index)])) as Features;
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const known = (rows: readonly CalibrationFace[], key: keyof Features) => rows.map(row => row.features[key]).filter(Number.isFinite);

export function parseCalibrationRows(rows: readonly (readonly (string | number)[])[]): CalibrationFace[] {
  return rows.map(([set, gender, animal, smiling, ...rest]) => {
    // The earlier photos no longer exist, so their rows end before the nose, brow shape and brow slope. NaN marks those as never measured.
    const first = FEATURE_KEYS.indexOf('noseLength'), unmeasured = rest.length === first + 1;
    const values = unmeasured ? [...rest.slice(0, -1), ...FEATURE_KEYS.slice(first).map(() => NaN), rest.at(-1)!] : rest;
    if (typeof set !== 'string' || (gender !== 'm' && gender !== 'f') || !ANIMAL_IDS.includes(animal as AnimalId)
      || (smiling !== 0 && smiling !== 1) || values.length !== FEATURE_KEYS.length + 1 || values.some((value, index) => !(unmeasured && index >= first && index < FEATURE_KEYS.length) && (typeof value !== 'number' || !Number.isFinite(value)))) throw new Error('보정 자료의 열을 확인해 주세요.');
    return { set, gender, animal: animal as AnimalId, smiling, person: [set, gender, animal].join('-'), features: vector((_, i) => values[i] as number), smile: values.at(-1) as number };
  });
}
function personMeans(rows: readonly CalibrationFace[]): CalibrationFace[] {
  return [...new Set(rows.map(row => row.person))].map(person => {
    const readings = rows.filter(row => row.person === person);
    return { ...readings[0], features: vector(key => mean(readings.map(row => row.features[key]))) };
  });
}
export function fitSmileEffect(training: readonly CalibrationFace[]): Features {
  const pairs = training.filter(row => row.smiling === 1).map(smile => {
    const neutral = training.find(row => row.person === smile.person && row.smiling === 0);
    if (!neutral) throw new Error('같은 사람의 무표정 사진이 필요해요.');
    return { neutral, smile, amount: smile.smile - neutral.smile };
  });
  const energy = pairs.reduce((sum, pair) => sum + pair.amount ** 2, 0);
  if (energy <= 0) throw new Error('미소 변화가 있는 사진 쌍이 필요해요.');
  // Paired least squares through zero: one coefficient per measurement, no animal labels involved.
  return vector(key => pairs.reduce((sum, { neutral, smile, amount }) => sum + amount * (smile.features[key] - neutral.features[key]), 0) / energy);
}
/**
 * Corrections to the previous offsets, in score scales from the average face. Two independent AI opinions agreed on the direction,
 * and the offset shows in both the male and the female photos. Quokka's wide mouth described a smile, the opinions disagreed
 * and the photos show none, so it is removed. The reference file itself stays untouched for comparisons.
 */
export const OFFSET_CORRECTIONS: Partial<Record<AnimalId, Partial<Features>>> = {
  dog: { browShape: -0.75 }, rabbit: { faceAspect: -0.75 }, leopard: { browShape: 1 }, tiger: { browShape: 1.25 }, horse: { noseLength: 1.5 }, quokka: { mouthRatio: 0 },
};
/** Brow slope in score scales, as answered by Gemini and adopted by product decision. GPT found no basis for any animal and answered zero for all. */
export const BROW_SLOPE_OFFSETS: Record<AnimalId, number> = {
  cat: 0.5, fox: 1, dog: -1, rabbit: -0.5, snake: 0.5, owl: 0, alpaca: -0.5, hamster: 0, leopard: 1, bear: -0.5, tiger: 1.5, deer: -0.5, wolf: 1.5, quokka: -0.5, horse: 0, otter: -0.5,
};
export const previousOffset = (reference: CalibrationReference, id: AnimalId, key: keyof Features): number =>
  key === 'browSlope' ? BROW_SLOPE_OFFSETS[id] : OFFSET_CORRECTIONS[id]?.[key] ?? (reference.profiles[id].target[key] - reference.centers[key]) / reference.scales[key];
export function referenceAnimals(reference: CalibrationReference): Animal[] {
  return ANIMALS.map(animal => ({ ...animal, profiles: { male: structuredClone(reference.profiles[animal.id]), female: structuredClone(reference.profiles[animal.id]) } }));
}
export function fitCalibration(training: readonly CalibrationFace[], natural: readonly CalibrationFace[], reference: CalibrationReference, method: CalibrationMethod): FittedCalibration {
  const effect = fitSmileEffect(training);
  const correct = (rows: readonly CalibrationFace[]) => rows.map(row => ({ ...row, features: withoutSmile(row.features, row.smile, effect) }));
  const newPeople = personMeans(correct(training)), pooled = [...personMeans(correct(natural)), ...newPeople];
  const groups = [...new Set(pooled.map(row => row.set))].map(set => pooled.filter(row => row.set === set));
  // Equal group weights, then equal people inside each group; smile pairs never count twice.
  // Groups never measured for a feature are represented together by its reference average.
  const centers = vector(key => {
    const measured = groups.map(rows => known(rows, key)).filter(values => values.length);
    return mean([...measured.map(mean), ...(measured.length < groups.length ? [reference.centers[key]] : [])]);
  });
  const scales = method.scale === 'legacy' ? { ...reference.scales } : vector(key => Math.sqrt(mean(groups.map(rows => known(rows, key)).filter(values => values.length).map(values => mean(values.map(value => (value - centers[key]) ** 2))))) * 1.25);
  const freshCenter = vector(key => mean(newPeople.map(row => row.features[key])));
  const freshSpread = vector(key => Math.sqrt(mean(newPeople.map(row => (row.features[key] - freshCenter[key]) ** 2))));
  if (FEATURE_KEYS.some(key => freshSpread[key] <= 0)) throw new Error('보정 자료의 얼굴 비율 변화가 부족해요.');
  const targets = Object.fromEntries(ANIMAL_IDS.map(id => {
    const readings = newPeople.filter(row => row.animal === id);
    if (!readings.length) throw new Error('모든 동물의 학습 사진이 필요해요.');
    return [id, vector(key => {
      const measured = (mean(readings.map(row => row.features[key])) - freshCenter[key]) * (method.displacement === 'standardized' ? scales[key] / freshSpread[key] : 1);
      const previous = previousOffset(reference, id, key) * scales[key];
      return centers[key] + method.keep * previous + (1 - method.keep) * method.shrink * measured;
    })];
  })) as Record<AnimalId, Features>;
  // Current weights, so a feature the reference never scored still counts.
  const animals = structuredClone(ANIMALS) as Animal[];
  for (const animal of animals) for (const gender of ['male', 'female'] as const) animal.profiles[gender].target = { ...targets[animal.id] };
  return { method, effect, centers, scales, freshCenter, freshSpread, targets, animals };
}
/** A feature that was never measured is held at the average, where it favours no extreme. */
export const withAverages = (features: Features, centers: Features = FEATURE_CENTERS): Features =>
  vector(key => Number.isFinite(features[key]) ? features[key] : centers[key]);
export function rankCalibrationFace(face: CalibrationFace, model?: FittedCalibration, reference?: CalibrationReference): AnimalId[] {
  const corrected = model ? withoutSmile(face.features, face.smile, model.effect) : face.features;
  const features = withAverages(corrected, model?.centers ?? reference?.centers);
  return scoreAnimals(features, 'female', model?.animals ?? (reference ? referenceAnimals(reference) : ANIMALS), model?.scales ?? reference?.scales).map(score => score.id);
}
export function evaluateLabeled(rows: readonly CalibrationFace[], model?: FittedCalibration, reference?: CalibrationReference) {
  const ranks = rows.map(row => rankCalibrationFace(row, model, reference).indexOf(row.animal) + 1);
  return { total: rows.length, top1: ranks.filter(rank => rank === 1).length, top3: ranks.filter(rank => rank <= 3).length, meanRank: mean(ranks), ranks };
}
export function inspectNatural(rows: readonly CalibrationFace[], model?: FittedCalibration, reference?: CalibrationReference) {
  const predictions = rows.map(row => ({ ...row, ranking: rankCalibrationFace(row, model, reference) }));
  const counts = Object.fromEntries(ANIMAL_IDS.map(id => [id, predictions.filter(row => row.ranking[0] === id).length]));
  const pairs = predictions.filter(row => row.smiling === 1).map(smile => {
    const neutral = predictions.find(row => row.person === smile.person && row.smiling === 0);
    if (!neutral) throw new Error('검사 자료의 무표정·미소 쌍이 맞지 않아요.');
    return [neutral, smile] as const;
  });
  return { total: rows.length, firstPlaceCounts: counts, distinctWinners: Object.values(counts).filter(Boolean).length,
    maxShare: Math.max(...Object.values(counts)) / rows.length, smilePairs: pairs.length,
    stableFirst: pairs.filter(([a, b]) => a.ranking[0] === b.ranking[0]).length,
    neutralWinnerInSmileTop3: pairs.filter(([a, b]) => b.ranking.slice(0, 3).includes(a.ranking[0])).length };
}
export const CALIBRATION_METHODS: CalibrationMethod[] = [
  ...(['raw', 'standardized'] as const).flatMap(displacement =>
    [0.5, 1].flatMap(shrink => (['legacy', 'balanced'] as const).map(scale => ({ displacement, shrink, scale, keep: 0 })))),
  ...[0.25, 0.5, 0.65, 0.75, 0.85, 1].map(keep => ({ displacement: 'standardized' as const, shrink: 1, scale: 'legacy' as const, keep })),
];
/** Minimum behaviour on the natural faces; their animal names are not used here. */
export const meetsStability = (result: ReturnType<typeof inspectNatural>): boolean =>
  result.maxShare <= 0.2 && result.distinctWinners >= 13 && result.stableFirst >= 32 && result.neutralWinnerInSmileTop3 >= 50;
export function crossValidate(fresh: readonly CalibrationFace[], natural: readonly CalibrationFace[], reference: CalibrationReference, method: CalibrationMethod) {
  const folds = (['m', 'f'] as const).map(trainGender => {
    const training = fresh.filter(row => row.gender === trainGender), testing = fresh.filter(row => row.gender !== trainGender);
    const model = fitCalibration(training, natural, reference, method), baseline = evaluateLabeled(testing, undefined, reference);
    return { trainGender, testGender: trainGender === 'm' ? 'f' : 'm', baseline, ...evaluateLabeled(testing, model) };
  });
  return { method, folds, top3: folds.reduce((sum, fold) => sum + fold.top3, 0), top1: folds.reduce((sum, fold) => sum + fold.top1, 0), meanRank: mean(folds.map(fold => fold.meanRank)),
    worstFoldImprovement: Math.min(...folds.map(fold => fold.top3 - fold.baseline.top3)) };
}
