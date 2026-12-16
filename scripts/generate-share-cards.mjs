// Renders the 1200x630 social cards into public/share-cards. Run after changing portraits or animal copy.
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { runnerImport } from 'vite';

const root = process.cwd();
const { module: { ANIMALS } } = await runnerImport(resolve(root, 'src/data/animals.ts'));
const { module: share } = await runnerImport(resolve(root, 'src/lib/share.ts'));
const dataUrl = async (path, type) => `data:${type};base64,${(await readFile(resolve(root, path))).toString('base64')}`;
const portrait = (id, gender) => dataUrl(`public/characters/${gender}/${id}.png`, 'image/png');
const font = await dataUrl('src/assets/pretendard-variable.woff2', 'font/woff2');
const out = resolve(root, 'public/share-cards');
await mkdir(out, { recursive: true });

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

const browser = await chromium.launch({ channel: process.env.CARD_BROWSER ?? 'msedge' });
try {
  const page = await browser.newPage({ viewport: { width: share.CARD_WIDTH, height: share.CARD_HEIGHT } });
  const render = async (slug, html) => {
    await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8">${html}</html>`);
    await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((image) => image.decode())); });
    await page.screenshot({ path: resolve(out, `${slug}.jpg`), type: 'jpeg', quality: 86 });
  };
  await render('home', await homeCard());
  for (const animal of ANIMALS) for (const gender of share.SHARE_GENDERS) await render(share.shareSlug(animal, gender), await resultCard(animal, gender));
} finally { await browser.close(); }
console.log(`Share cards ready: ${ANIMALS.length * share.SHARE_GENDERS.length + 1} files in public/share-cards.`);
