import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { createServer } from 'vite';

// Pass files to the local browser as in-memory File objects, never via HTTP upload.
const root = process.cwd(), directory = resolve(root, '.claude/calibration');
const ids = ['cat','fox','dog','rabbit','snake','owl','alpaca','hamster','leopard','bear','tiger','deer','wolf','quokka','horse','otter'];
const names = ids.flatMap(id => ['male','female'].flatMap(gender => ['neutral','smile'].map(expression => [id,gender,expression].join('-'))));
const sourcePaths = ['src/lib/face-landmarker.ts','src/lib/geometry.ts','src/lib/people.ts','src/lib/image.ts','src/lib/scoring.ts','src/data/animals.ts','public/models/face_landmarker.task'];
const sha = data => createHash('sha256').update(data).digest('hex');
const sourceHashes = Object.fromEntries(await Promise.all(sourcePaths.map(async path => [path, sha(await readFile(resolve(root,path)))])));
const server = await createServer({ root, server: { host: '127.0.0.1', port: 5176, strictPort: true } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel:'msedge', headless:true });
  const context = await browser.newContext({ viewport:{width:1280,height:1000} });
  const externalRequests = [], pageErrors = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['http:','https:'].includes(url.protocol) && !['127.0.0.1','localhost'].includes(url.hostname)) {
      externalRequests.push(url.href); return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('http://127.0.0.1:5176/animal-vibe-lab/');
  const baseline = await page.evaluate(async () => {
    const { ANIMALS, FEATURE_KEYS, FEATURE_CENTERS, FEATURE_SCALES } = await import('/animal-vibe-lab/src/data/animals.ts');
    return { animals:ANIMALS, keys:FEATURE_KEYS, centers:FEATURE_CENTERS, scales:FEATURE_SCALES };
  });
  const baselineFile = resolve(directory,'baseline/profiles.json');
  try { await readFile(baselineFile); } catch {
    await mkdir(resolve(directory,'baseline'),{recursive:true});
    await writeFile(baselineFile, JSON.stringify(baseline,null,2)+'\n');
  }
  const records = [];
  for (const name of names) {
    const buffer = await readFile(resolve(directory,'photos/'+name+'.png'));
    const reading = await page.evaluate(async ({name,base64}) => {
      const { prepareImage } = await import('/animal-vibe-lab/src/lib/image.ts');
      const { analyzeFaces } = await import('/animal-vibe-lab/src/lib/face-landmarker.ts');
      const { scoreAnimals } = await import('/animal-vibe-lab/src/lib/scoring.ts');
      const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
      const photo = await prepareImage(new File([bytes],name+'.png',{type:'image/png'}));
      const {faces,scans} = await analyzeFaces(photo.canvas,()=>{},new AbortController().signal);
      return {
        name, originalSize:[photo.originalWidth,photo.originalHeight],
        preparedSize:[photo.canvas.width,photo.canvas.height], faceCount:faces.length, scanCount:scans.length,
        faces:faces.map(face=>({...face,rankingUncorrected:scoreAnimals(face.measurements,'female').map(score=>score.id)})),
      };
    },{name,base64:buffer.toString('base64')});
    records.push({...reading,imageSha256:sha(buffer)});
    console.log(name+': faces='+reading.faceCount+', smile='+reading.faces[0]?.measurements.smile.toFixed(3));
  }
  // The site portraits only set the reference average and spread of the nose and brows. Dog and bear also show an animal's face, so they are left out.
  const portraits = [];
  for (const id of ids) for (const gender of ['male','female']) {
    const base64 = (await readFile(resolve(root,'public/characters/'+gender+'/'+id+'.png'))).toString('base64');
    const faces = await page.evaluate(async base64 => {
      const { prepareImage } = await import('/animal-vibe-lab/src/lib/image.ts');
      const { analyzeFaces } = await import('/animal-vibe-lab/src/lib/face-landmarker.ts');
      const photo = await prepareImage(new File([Uint8Array.from(atob(base64), character => character.charCodeAt(0))],'portrait.png',{type:'image/png'}));
      return (await analyzeFaces(photo.canvas,()=>{},new AbortController().signal)).faces.map(face => face.measurements);
    }, base64);
    if (faces.length === 1) portraits.push([gender==='male'?'m':'f',id,faces[0].noseLength,faces[0].browShape,faces[0].browSlope,faces[0].smile]);
  }
  await writeFile(resolve(directory,'portrait-reference.json'),'[\n'+portraits.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n]\n');
  const pairs = [];
  for (const id of ids) for (const gender of ['male','female']) {
    const person = id+'-'+gender;
    const neutral = records.find(row=>row.name===person+'-neutral'), smile = records.find(row=>row.name===person+'-smile');
    if (neutral.faceCount!==1 || smile.faceCount!==1 || neutral.scanCount!==1 || smile.scanCount!==1) throw new Error('Exactly one face required: '+person);
    const a=neutral.faces[0].measurements,b=smile.faces[0].measurements;
    const relativeChangePercent=Object.fromEntries(['faceAspect','jawRatio','eyeSpacing'].map(key=>[key,100*(b[key]-a[key])/a[key]]));
    pairs.push({person,relativeChangePercent,maxAbsoluteChangePercent:Math.max(...Object.values(relativeChangePercent).map(Math.abs)),smileChange:b.smile-a.smile});
  }
  const invalidDimensions=records.filter(row=>row.originalSize[0]*4!==row.originalSize[1]*3 || row.originalSize[1]<1024).map(row=>row.name);
  const report={measuredAt:new Date().toISOString(),method:'Actual application prepareImage + analyzeFaces with blendshapes; uncorrected scoreAnimals only.',browser:browser.version(),sourceHashes,externalRequests,pageErrors,invalidDimensions,records,pairs};
  await writeFile(resolve(directory,'measurements.json'),JSON.stringify(report,null,2)+'\n');
  const rows=records.map(record=>{
    const [animal,gender,expression]=record.name.split('-'), m=record.faces[0].measurements;
    return ['characters',gender==='male'?'m':'f',animal,expression==='smile'?1:0,...baseline.keys.map(key=>m[key]),m.smile];
  });
  await writeFile(resolve(directory,'measured-faces.json'),'[\n'+rows.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n]\n');
  console.log(JSON.stringify({photos:records.length,invalidDimensions,externalRequests,pageErrors,pairsByLargestChange:[...pairs].sort((a,b)=>b.maxAbsoluteChangePercent-a.maxAbsoluteChangePercent).slice(0,8)},null,2));
  if (invalidDimensions.length || externalRequests.length || pageErrors.length) throw new Error('Measurement validation failed; inspect measurements.json');
} finally {
  await browser?.close();
  await server.close();
}
