import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

// Reads numbers only. The application does not import this script or its fixtures.
const { module: core } = await runnerImport(resolve('scripts/calibration-model.ts'));
const read = async path => JSON.parse(await readFile(resolve(path), 'utf8'));
const fresh = core.parseCalibrationRows(await read('src/tests/calibration-faces.json'));
const natural = core.parseCalibrationRows(await read('src/tests/natural-faces.json'));
const baseline = await read('src/tests/calibration-baseline.json');
const trials = core.CALIBRATION_METHODS.map(method => {
  const trial = core.crossValidate(fresh, natural, baseline, method), behaviour = core.inspectNatural(natural, core.fitCalibration(fresh, natural, baseline, method));
  return { ...trial, behaviour, eligible: method.keep > 0 && trial.worstFoldImprovement > 0 && core.meetsStability(behaviour) };
});
trials.sort((a,b) => Number(b.eligible)-Number(a.eligible) || a.meanRank-b.meanRank || b.top3-a.top3 || b.top1-a.top1);
if (!trials[0].eligible) throw new Error('No calibration method passes the minimum checks.');
const selected = trials[0], model = core.fitCalibration(fresh, natural, baseline, selected.method);
const parameters = { method:model.method, smileEffect:model.effect, centers:model.centers, scales:model.scales, targets:model.targets };
const baselineResult = { newPhotos:core.evaluateLabeled(fresh,undefined,baseline), natural:core.inspectNatural(natural,undefined,baseline) };
const finalFit = {
  warning:'Resubstitution on the same 64 training images. This is NOT held-out performance.',
  newPhotos:core.evaluateLabeled(fresh,model), natural:core.inspectNatural(natural,model),
};
const report = {
  selection:'Among fourteen simple methods, consider only those that retain part of the previous animal offsets (a product decision: new photos alone lose first places), keep those that improve top-three counts in both gender-held-out folds and pass the winner-share and smile-stability minimums on the natural faces, then take the lowest held-out mean rank. The natural faces have no nose or brow reading and are held at the average for both. These folds and checks select the method; no untouched final test set exists. The previous profiles were hand-placed around the average of the portraits the new photos imitate, so they are not fully independent of the held-out people. Natural-face animal names do not enter the selection.',
  baseline:baselineResult, trials, selected, finalFit, parameters,
  freshCenter:model.freshCenter, freshSpread:model.freshSpread,
};
const directory = resolve('.claude/calibration');
await mkdir(directory,{recursive:true});
await writeFile(resolve(directory,'calibration-report.json'),JSON.stringify(report,null,2)+'\n');
await writeFile(resolve(directory,'calibration-parameters.json'),JSON.stringify(parameters,null,2)+'\n');
for (const { method, folds, top1, top3, meanRank, behaviour, eligible } of trials) console.log([eligible ? 'ok  ' : 'fail', `${method.displacement} x${method.shrink} ${method.scale} keep ${method.keep}`, `top1 ${top1} top3 ${top3} (${folds.map(fold => fold.top3)}) rank ${meanRank.toFixed(3)}`, `max ${(behaviour.maxShare * 100).toFixed(1)}% winners ${behaviour.distinctWinners} smile ${behaviour.stableFirst}/${behaviour.smilePairs} in3 ${behaviour.neutralWinnerInSmileTop3}`].join(' | '));
console.log(JSON.stringify({selected: selected.method, folds:selected.folds.map(({trainGender,top1,top3,baseline})=>({trainGender,beforeTop1:baseline.top1,afterTop1:top1,beforeTop3:baseline.top3,afterTop3:top3})),naturalBefore:baselineResult.natural,naturalAfter:finalFit.natural,resubstitution:finalFit.newPhotos},null,2));
