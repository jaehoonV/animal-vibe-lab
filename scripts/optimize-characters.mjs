// Keeps the approved PNG masters outside public and generates WebP assets: lossless at full size, quality 90 for smaller display sizes.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { runnerImport } from 'vite';

const root = process.cwd();
const { module: { ANIMAL_IDS, CHARACTER_IMAGE_WIDTHS } } = await runnerImport(resolve(root, 'src/data/animals.ts'));
const originalWidth = CHARACTER_IMAGE_WIDTHS.at(-1);
const DISPLAY_QUALITY = 90;
const rows = [];

for (const gender of ['male', 'female']) {
  const destination = resolve(root, 'public/characters', gender);
  await mkdir(destination, { recursive: true });
  for (const id of ANIMAL_IDS) {
    const source = await readFile(resolve(root, 'assets/characters', gender, `${id}.png`));
    const metadata = await sharp(source).metadata();
    assert.equal(metadata.width, originalWidth, `${gender}/${id}: unexpected master width`);
    assert.equal(metadata.height, originalWidth * 4 / 3, `${gender}/${id}: unexpected master height`);
    const outputs = [];
    for (const width of CHARACTER_IMAGE_WIDTHS) {
      const pipeline = sharp(source);
      if (width !== originalWidth) pipeline.resize({ width, kernel: 'lanczos3', withoutEnlargement: true });
      const webp = await pipeline.webp(width === originalWidth ? { lossless: true, effort: 6 } : { quality: DISPLAY_QUALITY, effort: 6 }).toBuffer();
      const decoded = await sharp(webp).raw().toBuffer({ resolveWithObject: true });
      assert.equal(decoded.info.width, width);
      assert.equal(decoded.info.height, width * 4 / 3);
      if (width === originalWidth) {
        const original = await sharp(source).raw().toBuffer({ resolveWithObject: true });
        assert.equal(decoded.info.channels, original.info.channels);
        assert.ok(decoded.data.equals(original.data), `${gender}/${id}: lossless pixels differ`);
        assert.ok(webp.length < source.length, `${gender}/${id}: WebP is larger than the master`);
      }
      const filename = `${id}${width === originalWidth ? '' : `-${width}`}.webp`;
      await writeFile(resolve(destination, filename), webp);
      outputs.push({ width, bytes: webp.length, file: `public/characters/${gender}/${filename}` });
    }
    rows.push({ id, gender, pngBytes: source.length, pixelIdentical: true, outputs });
    console.log(`${gender}/${id}: ${outputs.map(({ width, bytes }) => `${width}px ${(bytes / 1024).toFixed(0)} KiB`).join(', ')}`);
  }
}

const sum = (values) => values.reduce((total, value) => total + value, 0);
const pngBytes = sum(rows.map((row) => row.pngBytes));
const fullSizeBytes = sum(rows.map((row) => row.outputs.at(-1).bytes));
const allVariantsBytes = sum(rows.flatMap((row) => row.outputs.map((output) => output.bytes)));
const report = { pngBytes, fullSizeBytes, allVariantsBytes, fullSizeSavingsPercent: 100 * (1 - fullSizeBytes / pngBytes), rows };
const reportDirectory = resolve(root, 'output/character-optimization');
await mkdir(reportDirectory, { recursive: true });
await writeFile(resolve(reportDirectory, 'asset-report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`Verified ${rows.length} pixel-identical full-size WebP images and ${rows.length * CHARACTER_IMAGE_WIDTHS.length} responsive assets.`);
console.log(`Full-size: ${(pngBytes / 1024 ** 2).toFixed(2)} → ${(fullSizeBytes / 1024 ** 2).toFixed(2)} MiB (${report.fullSizeSavingsPercent.toFixed(1)}% smaller).`);
console.log(`All deployed variants: ${(allVariantsBytes / 1024 ** 2).toFixed(2)} MiB. PNG masters are not deployed.`);
