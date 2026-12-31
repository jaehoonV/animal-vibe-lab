// Renders the 1200x630 social cards into public/share-cards, and the parts of the pair cards into assets/match-cards. Run after changing portraits or animal copy.
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { runnerImport } from 'vite';

const root = process.cwd();
const { module: { ANIMALS } } = await runnerImport(resolve(root, 'src/data/animals.ts'));
const { module: share } = await runnerImport(resolve(root, 'src/lib/share.ts'));
const { module: { matchAnimals } } = await runnerImport(resolve(root, 'src/data/matches.ts'));
const dataUrl = async (path, type) => `data:${type};base64,${(await readFile(resolve(root, path))).toString('base64')}`;
const portrait = (id, gender) => dataUrl(`assets/characters/${gender}/${id}.png`, 'image/png');
const font = await dataUrl('src/assets/pretendard-variable.woff2', 'font/woff2');
const out = resolve(root, 'public/share-cards');
const parts = resolve(root, 'assets/match-cards');
await mkdir(out, { recursive: true });
await mkdir(parts, { recursive: true });

const style = `@font-face{font-family:Card;src:url(${font});font-weight:100 900}
*{box-sizing:border-box;margin:0}
body{width:${share.CARD_WIDTH}px;height:${share.CARD_HEIGHT}px;overflow:hidden;font-family:Card;color:#2d2933;background:var(--bg);word-break:keep-all;position:relative}
.copy{position:absolute;left:72px;top:60px;bottom:60px;width:610px;display:flex;flex-direction:column}
.brand{font-size:22px;font-weight:750;letter-spacing:.04em;color:var(--color)}
.lead{margin-top:auto;font-size:46px;font-weight:600;line-height:1.3}
.name{font-size:124px;font-weight:800;line-height:1.15;letter-spacing:-.045em;color:var(--color);white-space:nowrap}
.headline{margin-top:20px;font-size:31px;font-weight:500;line-height:1.45;color:#57505e}
.ask{margin-top:auto;font-size:27px;font-weight:700}
.photo{position:absolute;overflow:hidden;background:#fff}
.photo img{width:100%;height:100%;object-fit:cover;display:block}
.main{right:0;top:0;width:472px;height:630px}`;

const resultCard = async (animal, gender) => `<style>${style}body{--bg:${animal.background};--color:${animal.color}}</style>
<div class="copy"><div class="brand">ANIMAL VIBE LAB</div><div class="lead">내 얼굴상은</div><div class="name">${animal.name}</div><div class="headline">${animal.headline}</div><div class="ask">너는 어떤 동물상이야?</div></div>
<div class="photo main"><img src="${await portrait(animal.id, gender)}"></div>`;
const homeCard = async () => `<style>${style}body{--bg:#f1eaf9;--color:#7851c9}.name{font-size:98px}.half{top:0;width:290px;height:630px}</style>
<div class="copy" style="width:540px"><div class="brand">ANIMAL VIBE LAB</div><div class="lead">나는 어떤</div><div class="name">동물상일까?</div><div class="headline">사진 한 장으로 찾는 16가지 동물상</div><div class="ask">사진은 전송되지 않아요</div></div>
<div class="photo half" style="right:290px"><img src="${await portrait('cat', 'female')}"></div><div class="photo half" style="right:0"><img src="${await portrait('fox', 'male')}"></div>`;

// The build joins two of these halves, the frame and a score badge (see match-card.ts).
const partStyle = `${style}body{width:600px;background:none}
.half{inset:0}.half img{object-position:50% 20%}
.shade{position:absolute;inset:auto 0 0;height:300px;background:linear-gradient(#1d122900,#1d1229d9)}
.who{position:absolute;inset:auto 0 72px;text-align:center;color:#fff;font-size:72px;font-weight:800;letter-spacing:-.04em;line-height:1.2}
.frame{position:absolute;inset:0;width:1200px}
.frame .line{position:absolute;left:597px;top:0;width:6px;height:630px;background:#fff}
.frame .brand{position:absolute;left:40px;top:34px;padding:9px 18px;border-radius:30px;background:#fffffff0;color:#7851c9}
.frame .ask{position:absolute;left:50%;bottom:22px;translate:-50%;margin:0;padding:7px 22px;border-radius:30px;background:#fff;color:#4b3a63;font-size:25px;white-space:nowrap}
.badge{position:absolute;inset:0;border:7px solid #fff;border-radius:50%;background:#7851c9;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center}
.badge small{font-size:30px;font-weight:650;line-height:1.2}.badge b{font-size:78px;font-weight:800;letter-spacing:-.04em;line-height:1.05}.badge b span{font-size:36px}`;
const half = async (animal, gender) => `<style>${partStyle}</style><div class="photo half"><img src="${await portrait(animal.id, gender)}"></div><div class="shade"></div><div class="who">${animal.name}</div>`;
const frame = `<style>${partStyle}body{width:1200px}</style><div class="frame"><div class="line"></div><div class="brand">ANIMAL VIBE LAB</div><div class="ask">너희 둘은 몇 점일까?</div></div>`;
const badge = (score) => `<style>${partStyle}body{width:220px;height:220px}</style><div class="badge"><small>궁합</small><b>${score}<span>점</span></b></div>`;

const browser = await chromium.launch({ channel: process.env.CARD_BROWSER ?? 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: share.CARD_WIDTH, height: share.CARD_HEIGHT } });
  const load = async (html) => {
    await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8">${html}</html>`);
    await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((image) => image.decode())); });
  };
  const render = async (slug, html) => { await load(html); await page.screenshot({ path: resolve(out, `${slug}.jpg`), type: 'jpeg', quality: 86 }); };
  const renderPart = async (name, html, width, height) => {
    await load(html);
    await page.screenshot({ path: resolve(parts, name), clip: { x: 0, y: 0, width, height }, ...(name.endsWith('.jpg') ? { type: 'jpeg', quality: 92 } : { omitBackground: true }) });
  };
  for (const animal of ANIMALS) for (const gender of share.SHARE_GENDERS) await renderPart(`${share.shareSlug(animal, gender)}.jpg`, await half(animal, gender), 600, share.CARD_HEIGHT);
  await renderPart('frame.png', frame, share.CARD_WIDTH, share.CARD_HEIGHT);
  const scores = new Set(ANIMALS.flatMap((a) => ANIMALS.map((b) => matchAnimals(a.id, b.id).score)));
  for (const score of scores) await renderPart(`score-${score}.png`, badge(score), 220, 220);
  if (process.argv.includes('--parts-only')) { console.log(`Pair card parts ready: ${ANIMALS.length * 2 + 1 + scores.size} files in assets/match-cards.`); }
  else {
  await render('home', await homeCard());
  for (const animal of ANIMALS) for (const gender of share.SHARE_GENDERS) await render(share.shareSlug(animal, gender), await resultCard(animal, gender));
  console.log(`Share cards ready: ${ANIMALS.length * share.SHARE_GENDERS.length + 1} files in public/share-cards.`);
  }
} finally { await browser.close(); }
