import { mkdir, copyFile, readdir, access, writeFile } from 'node:fs/promises';
import { resolve, basename } from 'node:path';

const root = process.cwd();
await mkdir(resolve(root, 'public/wasm'), { recursive: true });
await mkdir(resolve(root, 'public/models'), { recursive: true });
await mkdir(resolve(root, 'public/licenses'), { recursive: true });
const wasmDir = resolve(root, 'node_modules/@mediapipe/tasks-vision/wasm');
for (const name of await readdir(wasmDir)) {
  if (/\.(js|wasm)$/.test(name)) await copyFile(resolve(wasmDir, name), resolve(root, 'public/wasm', name));
}
for (const name of ['LICENSE', 'NOTICE']) {
  await copyFile(resolve(root, 'node_modules/@mediapipe/tasks-vision', name), resolve(root, 'public/licenses', `MediaPipe-${name}.txt`));
}
await copyFile(resolve(root, 'src/assets/Pretendard-LICENSE.txt'), resolve(root, 'public/licenses/Pretendard-LICENSE.txt'));
const modelPath = resolve(root, 'public/models/face_landmarker.task');
try { await access(modelPath); } catch {
  const response = await fetch('https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task');
  if (!response.ok) throw new Error(`Model download failed: ${response.status}`);
  await writeFile(modelPath, new Uint8Array(await response.arrayBuffer()));
}
console.log(`Local model ready: ${basename(modelPath)}. WASM files copied from the installed package.`);
