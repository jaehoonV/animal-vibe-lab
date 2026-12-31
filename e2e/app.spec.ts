import { test, expect, type Page } from '@playwright/test';
import { resolve } from 'node:path';

const faceFile = resolve('assets/characters/female/cat.png');
const maleFile = resolve('assets/characters/male/fox.png');
const genderGroup = (page: Page) => page.locator('.upload-panel').getByRole('radiogroup');
async function upload(page: Page, file = faceFile) {
  await page.locator('#photo-upload').setInputFiles(file);
  await expect(page.getByText('사진 준비 완료')).toBeVisible();
}
async function analyze(page: Page) { await page.getByRole('button', { name: '내 동물상 분석하기' }).click(); }
async function generatedImage(page: Page, mode: 'blank' | 'tilted') {
  const base64 = await page.evaluate(async (mode) => {
    const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 1200;
    const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#f0e7f5'; ctx.fillRect(0, 0, 1200, 1200);
    if (mode !== 'blank') {
      const image = new Image(); image.src = './characters/female/cat.webp'; await image.decode();
      ctx.translate(600, 600); ctx.rotate(18 * Math.PI / 180); ctx.drawImage(image, -390, -520, 780, 1040);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  }, mode);
  await page.locator('#photo-upload').setInputFiles({ name: `${mode}.png`, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
  await expect(page.getByText('사진 준비 완료')).toBeVisible();
}

test.beforeEach(async ({ page }) => { await page.goto('./'); });

test('requires gender and a photo, with no default selection', async ({ page }) => {
  await expect(genderGroup(page).getByRole('radio', { checked: true })).toHaveCount(0);
  await analyze(page); await expect(page.getByRole('alert')).toContainText('먼저 남자 또는 여자');
  await genderGroup(page).getByRole('radio', { name: '남자', exact: true }).click();
  await analyze(page); await expect(page.getByRole('alert')).toContainText('사진을 먼저');
});

test('renders all sixteen animals and handles an intentionally missing portrait', async ({ page }) => {
  await page.route('**/characters/male/cat*.webp*', (route) => route.abort());
  await expect(page.locator('.animal-card')).toHaveCount(16);
  await page.getByRole('radiogroup', { name: '도감 캐릭터 성별' }).getByRole('radio', { name: '남자', exact: true }).click();
  await page.locator('.animal-card').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('img', { name: '고양이상 남자 캐릭터 이미지 준비 중' })).toBeVisible();
  await page.getByRole('radiogroup', { name: '상세 캐릭터 성별' }).getByRole('radio', { name: '여자', exact: true }).click();
  await expect(page.getByRole('dialog').locator('img')).toHaveAttribute('src', /female\/cat.webp/);
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('rejects unsupported, oversized, empty and corrupt images', async ({ page }) => {
  const input = page.locator('#photo-upload');
  await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('test') });
  await expect(page.getByRole('alert')).toContainText('JPG, PNG, WEBP');
  await input.setInputFiles({ name: 'huge.png', mimeType: 'image/png', buffer: Buffer.alloc(15 * 1024 * 1024 + 1) });
  await expect(page.getByRole('alert')).toContainText('최대 15MB');
  await input.setInputFiles({ name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) });
  await expect(page.getByRole('alert')).toContainText('비어 있는');
  await input.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await expect(page.getByRole('alert')).toContainText('사진을 열지 못했어요');
});

for (const gender of ['남자', '여자']) {
  test(`real local model analyzes a portrait for ${gender}, switches character, resets and sends no remote requests`, async ({ page }) => {
    const externalRequests: string[] = [];
    const pageErrors: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (['http:', 'https:'].includes(url.protocol) && !['127.0.0.1', 'localhost'].includes(url.hostname)) externalRequests.push(request.url());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await genderGroup(page).getByRole('radio', { name: gender, exact: true }).click();
    await upload(page, gender === '남자' ? maleFile : faceFile);
    // Recorded inside the page: the last phase is shorter than the interval at which assertions look.
    await page.evaluate(() => {
      const phases: string[] = []; (window as unknown as { phases: string[] }).phases = phases;
      new MutationObserver(() => { const scan = document.querySelector<HTMLElement>('.face-scan'); if (scan?.dataset.detected === 'true' && phases.at(-1) !== scan.dataset.phase) phases.push(scan.dataset.phase!); }).observe(document.body, { subtree: true, childList: true, attributes: true });
    });
    const started = Date.now();
    await analyze(page);
    const scan = page.getByTestId('face-scan');
    await expect(scan).toBeVisible();
    await expect(scan.locator('image')).toHaveAttribute('href', /^data:image\/jpeg/);
    await expect(scan).toHaveAttribute('data-detected', 'true');
    expect(await scan.locator('circle').count()).toBeGreaterThan(30);
    for (const [region, strokes] of [['outline', 1], ['eyes', 4], ['nose', 1], ['mouth', 2]] as const) expect(await scan.locator(`[data-region="${region}"] path`).count()).toBeGreaterThanOrEqual(strokes);
    await expect(scan.locator('.scan-value')).toHaveCount(4);
    const tilt = (await scan.locator('.scan-value', { hasText: '눈꼬리 각도' }).innerText()).split('\n').at(-1)!;
    await page.screenshot({ fullPage: true, path: `test-results/scan-${gender === '남자' ? 'male' : 'female'}.png` });
    const result = page.getByTestId('result-panel');
    await expect(result).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { phases: string[] }).phases)).toEqual(['mesh', 'outline', 'eyes', 'nose', 'mouth', 'done']);
    expect(Date.now() - started).toBeGreaterThanOrEqual(3500);
    await expect(result.locator('.measurements dl>div').filter({ has: page.getByText('눈꼬리 각도', { exact: true }) }).locator('dd')).toHaveText(tilt);
    await expect(scan).toHaveCount(0);
    await expect(result.locator('.eyebrow')).toContainText(`${gender} 캐릭터`);
    await expect(result.locator('.result-art').getByRole('img', { name: new RegExp(`${gender} 캐릭터`) })).toBeVisible();
    await expect(result.locator('.score-row')).toHaveCount(16);
    await expect(result.locator('.score-list')).toContainText('말상');
    await expect(result.locator('.score-list')).toContainText('수달상');
    const total = await result.locator('.score-percent').allTextContents();
    expect(total.reduce((sum, text) => sum + parseFloat(text), 0)).toBeCloseTo(100, 6);
    await expect(result.locator('.measurements dl>div')).toHaveCount(11);
    await expect(result.locator('.measurements dl>div').filter({ has: page.getByText('눈썹 기울기', { exact: true }) }).locator('dd')).toHaveText(/^-?\d{1,2}\.\d°$/);
    await expect(result.locator('.measurements dl>div').filter({ has: page.getByText('눈썹 모양 (폭 / 얼굴 길이)', { exact: true }) }).locator('dd')).toHaveText(/^0\.0[2-5]\d{2}$/);
    await expect(result.locator('.measurements dl>div').filter({ has: page.getByText('코 길이 / 얼굴 길이', { exact: true }) }).locator('dd')).toHaveText(/^0\.[23]\d{2}$/);
    const smile = result.locator('.measurements dl>div').filter({ has: page.getByText('보정한 미소 정도', { exact: true }) });
    await expect(smile.locator('dd')).toHaveText(/^(100|[1-9]?\d)%$/);
    const other = gender === '남자' ? '여자' : '남자';
    await result.getByRole('radio', { name: other, exact: true }).click();
    await expect(result.locator('.eyebrow')).toContainText(`${other} 캐릭터`);
    await expect(page.getByRole('radiogroup', { name: '도감 캐릭터 성별' }).getByRole('radio', { name: other, exact: true })).toBeChecked();
    await page.screenshot({ path: `test-results/result-${gender === '남자' ? 'male' : 'female'}.png`, fullPage: true });
    if (gender === '여자') {
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await page.screenshot({ path: 'test-results/result-mobile.png', fullPage: true });
    }
    await page.getByRole('button', { name: '다른 사진으로 다시하기' }).click();
    await expect(page.locator('.upload-panel')).toBeVisible();
    await expect(page.locator('.upload-preview')).toHaveCount(0);
    expect(externalRequests).toEqual([]); expect(pageErrors).toEqual([]);
  });
}

test('no-face photo gives guidance without inventing a result', async ({ page }) => {
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await generatedImage(page, 'blank'); await analyze(page);
  await expect(page.getByRole('alert')).toContainText('얼굴을 찾지 못했어요');
  await expect(page.getByTestId('result-panel')).toHaveCount(0);
});

/** A group photo made of the bundled portraits, in rows of five. */
async function groupImage(page: Page, people: string[]) {
  const base64 = await page.evaluate(async (people) => {
    const rows = Math.ceil(people.length / 5), columns = Math.min(5, people.length), size = 256;
    const canvas = document.createElement('canvas'); canvas.width = columns * size; canvas.height = rows * size * 4 / 3;
    for (const [i, person] of people.entries()) { const image = new Image(); image.src = `./characters/${person}.webp`; await image.decode(); canvas.getContext('2d')!.drawImage(image, i % 5 * size, Math.floor(i / 5) * size * 4 / 3, size, size * 4 / 3); }
    return canvas.toDataURL('image/png').split(',')[1];
  }, people);
  await page.locator('#photo-upload').setInputFiles({ name: 'group.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
  await expect(page.getByText('사진 준비 완료')).toBeVisible();
}

test('every person in a group photo gets their own result, gender and image', async ({ page }) => {
  const pageErrors: string[] = []; page.on('pageerror', (error) => pageErrors.push(error.message));
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await groupImage(page, ['female/tiger', 'male/deer', 'female/wolf', 'male/horse', 'female/quokka']); await analyze(page);
  await expect(page.getByTestId('face-scan')).toContainText('5명');
  await expect(page.locator('.scan-mesh')).toHaveCount(5); await expect(page.locator('.scan-value')).toHaveCount(0);
  const result = page.getByTestId('result-panel'), people = result.locator('.people-picker button');
  await expect(people).toHaveCount(5);
  await expect(people.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(result.locator('.result-topline')).toContainText('5명의 분위기');
  await expect(result.locator('.result-copy h3')).toContainText('1번 얼굴상은');
  expect(new Set(await people.locator('img').evaluateAll((images) => images.map((image) => (image as HTMLImageElement).src))).size).toBe(5);
  const measured = new Set<string>();
  for (let i = 0; i < 5; i++) {
    await people.nth(i).click();
    const animal = (await people.nth(i).locator('strong').innerText()).split(' ').at(-1)!;
    await expect(result.locator('.result-copy h3')).toContainText(`${i + 1}번 얼굴상은`); await expect(result.locator('.result-copy h3')).toContainText(animal);
    await expect(result.locator('#share-heading')).toContainText(animal);
    measured.add(await result.locator('.measurements dl').innerText());
  }
  expect(measured.size).toBe(5);
  await people.nth(1).click();
  await result.getByRole('radio', { name: '남자', exact: true }).click();
  await expect(result.locator('.eyebrow')).toContainText('남자 캐릭터');
  await people.nth(0).click(); await expect(result.locator('.eyebrow')).toContainText('여자 캐릭터');
  await people.nth(1).click(); await expect(result.locator('.eyebrow')).toContainText('남자 캐릭터');
  await page.screenshot({ path: 'test-results/group-desktop.png', fullPage: true });
  await page.getByRole('button', { name: '결과 이미지 만들기', exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog').getByRole('link', { name: '이미지 저장' }).click()]);
  await download.saveAs('test-results/group-person-image.jpg');
  await page.keyboard.press('Escape');
  for (const width of [390, 320]) { await page.setViewportSize({ width, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width); if (width === 390) await result.screenshot({ path: 'test-results/group-mobile.png' }); }
  await page.getByRole('button', { name: '다른 사진으로 다시하기' }).click();
  await upload(page); await analyze(page);
  await expect(result).toBeVisible(); await expect(people).toHaveCount(0);
  await expect(result.locator('.result-copy h3')).toContainText('내 얼굴상은');
  expect(pageErrors).toEqual([]);
});

test('two people can see and share their match, and go back to single results', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const pageErrors: string[] = []; page.on('pageerror', (error) => pageErrors.push(error.message));
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await groupImage(page, ['female/tiger', 'male/deer']); await analyze(page);
  const result = page.getByTestId('result-panel'), match = page.getByTestId('match-result'), people = result.locator('.people-picker button');
  await expect(people).toHaveCount(2);
  await people.nth(1).click();
  await result.getByRole('button', { name: '두 사람의 궁합 보기' }).click();
  await expect(match).toBeVisible();
  // Everyone starts with the gender chosen before the analysis; each person can be changed right here.
  const portraits = (gender: string) => match.locator('figure').getByRole('img', { name: new RegExp(`${gender} 캐릭터`) });
  await expect(portraits('여자')).toHaveCount(2);
  const choice = (person: number, gender: string) => match.getByRole('radiogroup', { name: `${person}번 캐릭터 성별` }).getByRole('radio', { name: gender, exact: true });
  await choice(1, '남자').click(); await expect(portraits('남자')).toHaveCount(1);
  await expect(match.locator('figure').first().getByRole('img', { name: /남자 캐릭터/ })).toBeVisible();
  await choice(1, '여자').click(); await choice(2, '남자').click();
  await expect(match.locator('figure').first().getByRole('img', { name: /여자 캐릭터/ })).toBeVisible();
  await expect(result.locator('.result-grid')).toHaveCount(0);
  for (const i of [0, 1]) {
    await expect(people.nth(i)).toHaveAttribute('aria-pressed', 'true');
    const animal = (await people.nth(i).locator('strong').innerText()).split(' ').at(-1)!;
    await expect(match.locator('figure').nth(i)).toContainText(animal);
    await expect(match.locator('.match-copy h3')).toContainText(animal);
  }
  await expect(match.locator('figure').nth(1).getByRole('img', { name: /남자 캐릭터/ })).toBeVisible();
  const score = (await match.locator('.match-score strong').innerText()).replace(/\s/g, '');
  expect(score).toMatch(/^\d{2}점$/);
  const card = match.locator('.share-result>img');
  await expect.poll(() => card.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(1200);
  await match.getByRole('button', { name: '링크 복사' }).click();
  await expect(match.getByRole('status')).toContainText('링크를 복사했어요');
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toMatch(new RegExp(`^${baseURL}match/[a-z]+-(fe)?male-[a-z]+-(fe)?male/$`));
  await page.evaluate(() => document.fonts.ready);
  await result.screenshot({ path: 'test-results/match-desktop.png' });
  for (const width of [390, 320]) { await page.setViewportSize({ width, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width); await result.screenshot({ path: `test-results/match-mobile-${width}.png` }); }
  await result.getByRole('button', { name: '한 명씩 결과 보기' }).click();
  await expect(match).toHaveCount(0);
  await expect(result.locator('.result-copy h3')).toContainText('2번 얼굴상은');
  await expect(result.locator('.eyebrow')).toContainText('남자 캐릭터');
  await page.goto(url);
  await expect(page.getByRole('heading')).toContainText(`궁합 ${score}!`);
  await expect.poll(() => page.locator('main img').evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(1200);
  await page.getByRole('link', { name: '우리 궁합도 보기' }).click();
  await expect(page.locator('.upload-panel')).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('any two people in a bigger group can be matched, and one person sees only a hint', async ({ page }) => {
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await groupImage(page, ['female/tiger', 'male/deer', 'female/wolf']); await analyze(page);
  const result = page.getByTestId('result-panel'), people = result.locator('.people-picker button');
  await expect(people).toHaveCount(3);
  await result.getByRole('button', { name: '두 사람 골라 궁합 보기' }).click();
  const numbers = () => result.locator('.match-hero figcaption small').allInnerTexts();
  expect(await numbers()).toEqual(['1번', '2번']);
  await people.nth(2).click(); expect(await numbers()).toEqual(['2번', '3번']);
  await people.nth(2).click(); expect(await numbers()).toEqual(['2번', '3번']);
  await expect(people.first()).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '다른 사진으로 다시하기' }).click();
  await upload(page); await analyze(page);
  await expect(result.locator('.match-hint')).toContainText('궁합도 볼 수 있어요');
  await expect(result.getByRole('button', { name: /궁합 보기/ })).toHaveCount(0);
});

test('ten small faces are all found', async ({ page }) => {
  await genderGroup(page).getByRole('radio', { name: '남자', exact: true }).click();
  await groupImage(page, ['tiger', 'deer', 'wolf', 'quokka', 'horse'].flatMap((id) => [`female/${id}`, `male/${id}`])); await analyze(page);
  await expect(page.locator('.people-picker button')).toHaveCount(10);
});

test('cancelling a group analysis leaves no result behind', async ({ page }) => {
  await genderGroup(page).getByRole('radio', { name: '남자', exact: true }).click();
  await groupImage(page, ['female/tiger', 'male/deer', 'female/wolf', 'male/horse', 'female/quokka']); await analyze(page);
  await page.getByRole('button', { name: '분석 취소' }).click();
  await page.waitForTimeout(5000);
  await expect(page.getByTestId('result-panel')).toHaveCount(0); await expect(page.getByRole('alert')).toHaveCount(0);
});

test('tilted portrait is detected and roll correction is reported', async ({ page }) => {
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await generatedImage(page, 'tilted'); await analyze(page);
  await expect(page.getByTestId('result-panel')).toBeVisible();
  const roll = parseFloat(await page.locator('.measurements dl>div').last().locator('dd').innerText());
  expect(Math.abs(roll)).toBeGreaterThan(10); expect(Math.abs(roll)).toBeLessThan(35);
});

test('model failure displays a recoverable error and a retry succeeds', async ({ page }) => {
  await page.route('**/models/face_landmarker.task', (route) => route.abort());
  await genderGroup(page).getByRole('radio', { name: '남자', exact: true }).click();
  await upload(page); await analyze(page);
  await expect(page.getByRole('alert')).toContainText('분석 모델을 불러오지 못했어요');
  await page.unroute('**/models/face_landmarker.task');
  await analyze(page); await expect(page.getByTestId('result-panel')).toBeVisible();
});

test('drag and drop prepares an image', async ({ page }) => {
  const transfer = await page.evaluateHandle(async () => {
    const blob = await (await fetch('./characters/female/cat.webp')).blob();
    const data = new DataTransfer(); data.items.add(new File([blob], 'dropped.webp', { type: 'image/webp' })); return data;
  });
  await page.locator('.dropzone').dispatchEvent('drop', { dataTransfer: transfer });
  await expect(page.getByText('사진 준비 완료')).toBeVisible();
  await expect(page.locator('.preview-info')).toContainText('dropped.webp');
});

test('desktop and mobile layouts have no horizontal overflow', async ({ page }) => {
  for (const width of [1440, 900, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `test-results/home-${width}.png`, fullPage: true });
    const layout = await page.evaluate(() => ({
      width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth,
      outside: Array.from(document.querySelectorAll('body *')).filter((el) => el.getBoundingClientRect().right > innerWidth + 1).map((el) => ({ tag: el.tagName, cls: el.className, right: el.getBoundingClientRect().right })).slice(0, 20),
    }));
    expect(layout.scrollWidth, JSON.stringify(layout)).toBeLessThanOrEqual(width);
  }
});

test('responsive portraits stay sharp on desktop and high-density phones without loading PNG masters', async ({ browser, baseURL }) => {
  for (const { width, density, imageWidth } of [{ width: 1440, density: 1, imageWidth: 384 }, { width: 390, density: 3, imageWidth: 648 }]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: density });
    try {
      const page = await context.newPage();
      const portraits: string[] = [];
      page.on('request', (request) => { if (request.url().includes('/characters/')) portraits.push(request.url()); });
      await page.goto(baseURL!);
      const images = await page.locator('.hero-character img').evaluateAll(async (nodes) => Promise.all(nodes.map(async (node) => {
        const image = node as HTMLImageElement;
        await image.decode();
        const original = new Image(); original.src = image.currentSrc; await original.decode();
        return { source: image.currentSrc, width: original.naturalWidth, needed: Math.max(image.clientWidth, image.clientHeight * 3 / 4) * devicePixelRatio };
      })));
      expect(images).toHaveLength(2);
      for (const image of images) {
        expect(image.source).toContain(`-${imageWidth}.webp`);
        expect(image.width).toBeGreaterThanOrEqual(image.needed);
      }
      expect(portraits.length).toBeGreaterThanOrEqual(2);
      expect(portraits.every((source) => new URL(source).pathname.endsWith('.webp'))).toBe(true);
    } finally { await context.close(); }
  }
});

test('GitHub Pages subpath loads static assets and the real model without root-path requests', async ({ page }) => {
  const assetPaths: string[] = [];
  const failedAssets: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && /\/(assets|characters|models|wasm)\//.test(url.pathname)) assetPaths.push(url.pathname);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedAssets.push(`${response.status()} ${response.url()}`);
  });
  await page.reload();
  await expect(page).toHaveURL(/\/animal-vibe-lab\/$/);
  await expect.poll(() => page.locator('.hero-cat img').evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const icon = await page.request.get('./favicon.svg');
  expect(icon.ok()).toBe(true);
  expect(icon.headers()['content-type']).toContain('image/svg+xml');
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await upload(page); await analyze(page);
  await expect(page.getByTestId('result-panel')).toBeVisible();
  expect(assetPaths.some((path) => path.includes('/wasm/'))).toBe(true);
  expect(assetPaths.some((path) => path.endsWith('/face_landmarker.task'))).toBe(true);
  expect(assetPaths.every((path) => path.startsWith('/animal-vibe-lab/'))).toBe(true);
  expect(failedAssets).toEqual([]);
});

test('all thirty-two portraits load and the six added animals open for both genders', async ({ page }) => {
  const ids = ['cat', 'fox', 'dog', 'rabbit', 'snake', 'owl', 'alpaca', 'hamster', 'leopard', 'bear', 'tiger', 'deer', 'wolf', 'quokka', 'horse', 'otter'];
  for (const [gender, label] of [['male', '남자'], ['female', '여자']]) {
    await page.getByRole('radiogroup', { name: '도감 캐릭터 성별' }).getByRole('radio', { name: label, exact: true }).click();
    for (let i = 0; i < ids.length; i++) {
      const card = page.locator('.animal-card').nth(i);
      await card.scrollIntoViewIfNeeded();
      const portrait = card.locator('img');
      await expect(portrait).toHaveAttribute('src', new RegExp(`${gender}/${ids[i]}\\.webp`));
      await expect.poll(() => portrait.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      if (i >= 10) {
        await card.click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('img')).toHaveAttribute('src', new RegExp(`${gender}/${ids[i]}\\.webp`));
        await expect(dialog.locator('.trait-list li')).toHaveCount(3);
        await expect(dialog.locator('.appearance-summary')).toContainText('외형 포인트');
        await page.keyboard.press('Escape');
      }
    }
    await expect(page.locator('.animal-grid .character-fallback')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await page.locator('.animal-grid').screenshot({ path: `test-results/collection-${gender}.png` });
  }
});

test('horse and otter keep gender-aware fallbacks and portrait layout when images fail', async ({ page }) => {
  await page.route('**/characters/**/horse*.webp*', (route) => route.abort());
  await page.route('**/characters/**/otter*.webp*', (route) => route.abort());
  await page.reload();
  for (const gender of ['남자', '여자']) {
    await page.getByRole('radiogroup', { name: '도감 캐릭터 성별' }).getByRole('radio', { name: gender, exact: true }).click();
    for (const name of ['말상', '수달상']) {
      const card = page.getByRole('button', { name: `${name} ${gender} 자세히 보기`, exact: true });
      await card.scrollIntoViewIfNeeded();
      await expect(card.getByRole('img', { name: `${name} ${gender} 캐릭터 이미지 준비 중` })).toBeVisible();
      const box = await card.locator('.character-image').boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height / box!.width).toBeCloseTo(4 / 3, 1);
      await card.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('img', { name: `${name} ${gender} 캐릭터 이미지 준비 중` })).toBeVisible();
      await expect(dialog.locator('.trait-list li')).toHaveCount(3);
      await page.keyboard.press('Escape');
    }
  }
  await expect(page.locator('.animal-card')).toHaveCount(16);
});

test('replacing a photo and cancelling a scan discard pending work and allow a fresh analysis', async ({ page }) => {
  let releaseModel!: () => void;
  const modelGate = new Promise<void>((resolve) => { releaseModel = resolve; });
  await page.route('**/models/face_landmarker.task', async (route) => { await modelGate; await route.continue(); });
  await genderGroup(page).getByRole('radio', { name: '남자', exact: true }).click();
  await upload(page); await analyze(page);
  await expect(page.getByTestId('face-scan')).toBeVisible();
  // A pending model load has no invented facial points.
  await expect(page.getByTestId('face-scan').locator('circle')).toHaveCount(0);
  await upload(page, maleFile);
  await expect(page.getByTestId('face-scan')).toHaveCount(0);
  await expect(page.locator('.preview-info')).toContainText('fox.png');
  releaseModel();
  await analyze(page);
  await expect(page.getByTestId('face-scan')).toHaveAttribute('data-detected', 'true');
  await page.getByRole('button', { name: '분석 취소', exact: true }).click();
  await expect(page.getByTestId('face-scan')).toHaveCount(0);
  await expect(page.locator('.upload-preview')).toHaveCount(0);
  await expect(page.getByTestId('result-panel')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await upload(page); await analyze(page);
  await expect(page.getByTestId('result-panel')).toBeVisible();
});

test('reduced motion keeps static landmark feedback and the scan fits a narrow mobile screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 900 });
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await upload(page); await analyze(page);
  const scan = page.getByTestId('face-scan');
  await expect(scan).toBeVisible();
  await expect(scan.locator('.scan-sweep')).toHaveCSS('display', 'none');
  await expect(scan.getByRole('status')).toContainText('중');
  await expect(scan).toHaveAttribute('data-detected', 'true');
  expect(await scan.evaluate((element) => element.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator('.upload-panel').screenshot({ path: 'test-results/scan-reduced-mobile.png' });
  await expect(page.getByTestId('result-panel')).toBeVisible();
});

test('result can be shared as a link whose page carries its own card', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: (data: ShareData) => { (window as unknown as { shared: ShareData }).shared = data; return Promise.resolve(); } }); });
  await page.reload();
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await upload(page); await analyze(page);
  const result = page.getByTestId('result-panel');
  await expect(result.locator('.result-copy h3')).toContainText('내 얼굴상은');
  const card = result.locator('.share-result>img');
  await expect.poll(() => card.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(1200);
  await result.getByRole('button', { name: '더보기', exact: true }).click();
  const shared = await page.evaluate(() => (window as unknown as { shared: ShareData }).shared);
  expect(shared.text).toMatch(/내 얼굴상은 .+상!/);
  expect(shared.url).toMatch(new RegExp(`^${baseURL}share/[a-z]+-female/$`));
  await result.getByRole('button', { name: '링크 복사' }).click();
  await expect(result.getByRole('status')).toContainText('링크를 복사했어요');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shared.url);
  const published = `https://jaehoonv.github.io/animal-vibe-lab/${new URL(shared.url!).pathname.split('/animal-vibe-lab/')[1]}`;
  for (const [name, parameter] of [['페이스북', 'u'], ['스레드', 'url'], ['X', 'url']]) {
    const link = result.getByRole('link', { name, exact: true });
    await expect(link).toHaveAttribute('target', '_blank');
    expect(new URL((await link.getAttribute('href'))!).searchParams.get(parameter)).toBe(published);
  }
  await page.evaluate(() => document.fonts.ready);
  await result.screenshot({ path: 'test-results/share-desktop.png' });
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 390, height: 844 });
  await result.screenshot({ path: 'test-results/share-mobile.png' });

  const html = await (await page.request.get(shared.url!)).text();
  expect(html).toContain(`<meta property="og:title" content="${shared.title}" />`);
  const image = html.match(/property="og:image" content="([^"]+)"/)![1];
  const local = await page.request.get(new URL(image).pathname + new URL(image).search);
  expect(local.headers()['content-type']).toContain('image/jpeg');
  await page.goto(shared.url!);
  await expect(page.getByRole('heading', { name: shared.title! })).toBeVisible();
  await page.screenshot({ path: 'test-results/share-page.png' });
  await page.getByRole('link', { name: '나도 동물상 찾기' }).click();
  await expect(page.locator('.upload-panel')).toBeVisible();
});

test('result image is made on request, with or without the photo, and can be saved or shared', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: (data: ShareData) => { (window as unknown as { shared: string }).shared = data.files![0].type; return Promise.resolve(); } });
  });
  await page.reload();
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await upload(page); await analyze(page);
  await page.getByRole('button', { name: '결과 이미지 만들기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const preview = dialog.getByRole('img', { name: /내 얼굴상은 .+상 결과 이미지/ });
  await expect.poll(() => preview.evaluate((img) => `${(img as HTMLImageElement).naturalWidth}x${(img as HTMLImageElement).naturalHeight}`)).toBe('1080x1920');
  const withPhoto = await preview.getAttribute('src');
  const save = async (path: string) => {
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('link', { name: '이미지 저장' }).click()]);
    expect(download.suggestedFilename()).toMatch(/^animal-vibe-[a-z]+\.jpg$/); await download.saveAs(path);
  };
  await save('test-results/result-image-photo.jpg');
  await expect(dialog.getByText('이미지를 저장했어요')).toBeVisible();
  await page.screenshot({ path: 'test-results/image-dialog-desktop.png' });
  await dialog.getByRole('button', { name: '이미지 공유' }).click();
  expect(await page.evaluate(() => (window as unknown as { shared: string }).shared)).toBe('image/jpeg');
  await dialog.getByRole('checkbox', { name: '내 사진 넣기' }).uncheck();
  await expect(preview).not.toHaveAttribute('src', withPhoto!);
  await save('test-results/result-image-character.jpg');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.share-targets').getByText('인스타그램')).toHaveCount(0);
  await page.locator('.share-result').screenshot({ path: 'test-results/share-desktop.png' });
});

test('match image is made with or without the two photos and can be saved', async ({ page }) => {
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await groupImage(page, ['female/tiger', 'male/deer']); await analyze(page);
  await page.getByRole('button', { name: '두 사람의 궁합 보기' }).click();
  await page.getByRole('radiogroup', { name: '2번 캐릭터 성별' }).getByRole('radio', { name: '남자', exact: true }).click();
  await page.getByRole('button', { name: '궁합 이미지 만들기', exact: true }).click();
  const dialog = page.getByRole('dialog'), preview = dialog.getByRole('img', { name: /.+상 × .+상 궁합 결과 이미지/ });
  await expect.poll(() => preview.evaluate((img) => `${(img as HTMLImageElement).naturalWidth}x${(img as HTMLImageElement).naturalHeight}`)).toBe('1080x1920');
  const save = async (path: string) => {
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('link', { name: '이미지 저장' }).click()]);
    expect(download.suggestedFilename()).toMatch(/^animal-vibe-match-[a-z]+-[a-z]+\.jpg$/); await download.saveAs(path);
  };
  await save('test-results/match-image-photo.jpg');
  await expect(dialog.getByText('두 사람의 얼굴이 보여요')).toBeVisible();
  await page.screenshot({ path: 'test-results/match-dialog-desktop.png' });
  const withPhotos = await preview.getAttribute('src');
  await dialog.getByRole('checkbox', { name: '두 사람의 사진 넣기' }).uncheck();
  await expect(preview).not.toHaveAttribute('src', withPhotos!);
  await save('test-results/match-image-character.jpg');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test.describe('KakaoTalk in-app browser on a phone', () => {
  test('hands a match with both photos to the phone browser', async ({ page, browser }) => {
    await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
    await groupImage(page, ['female/tiger', 'male/deer']); await analyze(page);
    await page.getByRole('button', { name: '두 사람의 궁합 보기' }).click();
    await page.getByRole('button', { name: '궁합 이미지 만들기', exact: true }).click();
    const href = (await page.getByRole('dialog').getByRole('link', { name: '이미지 저장', exact: true }).getAttribute('href'))!;
    await page.screenshot({ path: 'test-results/match-dialog-kakao.png' });
    expect(href).toMatch(/^kakaotalk:\/\/web\/openExternal\?url=/); expect(href.length).toBeLessThan(61_000);
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
    const received = await phone.newPage();
    const requested: string[] = [];
    received.on('request', (request) => requested.push(request.url().split('#')[0] + (request.postData() ?? '') + JSON.stringify(request.headers())));
    const [automatic] = await Promise.all([received.waitForEvent('download'), received.goto(new URL(href).searchParams.get('url')!)]);
    await automatic.saveAs('test-results/match-image-handoff.jpg');
    const dialog = received.getByRole('dialog');
    await expect(dialog.getByRole('img', { name: /궁합 결과 이미지/ })).toBeVisible();
    await expect(dialog.getByRole('checkbox', { name: '두 사람의 사진 넣기' })).toBeChecked();
    expect(new URL(received.url()).hash).toBe('');
    expect(requested.filter((entry) => entry.startsWith('http') && (entry.includes('_9j_') || entry.includes('match=')))).toEqual([]);
    await phone.close();
  });

  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S931N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 KAKAOTALK/25.9.1 (INAPP)' });
  test('centres the gender check, saves through the phone browser and falls back to copying for KakaoTalk', async ({ page, context, browser }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); });
    await page.reload();
    await expect(page.getByText('다른 브라우저로 열기')).toHaveCount(0);
    for (const width of [390, 320, 820]) {
      await page.setViewportSize({ width, height: 844 });
      for (const gender of ['남자', '여자']) {
        await genderGroup(page).getByRole('radio', { name: gender, exact: true }).click();
        const offset = await page.locator('.gender-options .selected .radio-check').evaluate((circle) => {
          const a = circle.getBoundingClientRect(), b = circle.querySelector('svg')!.getBoundingClientRect();
          return { x: Math.abs(a.x + a.width / 2 - b.x - b.width / 2), y: Math.abs(a.y + a.height / 2 - b.y - b.height / 2), fits: b.width <= a.width };
        });
        expect(offset.x).toBeLessThan(0.6); expect(offset.y).toBeLessThan(0.6); expect(offset.fits).toBe(true);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.upload-panel').screenshot({ path: 'test-results/upload-kakao.png' });
    await upload(page); await analyze(page);
    const share = page.locator('.share-result');
    await expect(share.getByRole('button', { name: '더보기' })).toHaveCount(0);
    await share.getByRole('button', { name: '카카오톡' }).click();
    await expect(share.getByRole('status')).toContainText('카카오톡 대화방에 붙여 넣으면');
    await share.screenshot({ path: 'test-results/share-kakao.png' });
    await share.getByRole('button', { name: '결과 이미지 만들기', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('img')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '이미지 공유' })).toHaveCount(0);
    const facebook = share.locator('a', { hasText: '페이스북' });
    await expect(facebook).toHaveAttribute('href', /^intent:\/\/www\.facebook\.com\/.+package=com\.facebook\.katana;S\.browser_fallback_url=https/);
    await expect(facebook).not.toHaveAttribute('target', '_blank');
    const save = dialog.getByRole('link', { name: '이미지 저장', exact: true });
    const href = (await save.getAttribute('href'))!;
    expect(href).toMatch(/^kakaotalk:\/\/web\/openExternal\?url=/); expect(href.length).toBeLessThan(60_000);
    await page.screenshot({ path: 'test-results/image-dialog-kakao.png' });

    // What the phone's own browser receives: a fresh browser without any shared state.
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
    const received = await phone.newPage();
    const requested: string[] = [];
    received.on('request', (request) => requested.push(request.url().split('#')[0] + (request.postData() ?? '') + JSON.stringify(request.headers())));
    const downloads: string[] = [];
    received.on('download', (file) => downloads.push(file.suggestedFilename()));
    const [automatic] = await Promise.all([received.waitForEvent('download'), received.goto(new URL(href).searchParams.get('url')!)]);
    await automatic.saveAs('test-results/result-image-handoff.jpg');
    const receivedDialog = received.getByRole('dialog');
    await expect(receivedDialog.getByRole('img', { name: /결과 이미지/ })).toBeVisible();
    await expect(receivedDialog.getByRole('checkbox', { name: '내 사진 넣기' })).toBeChecked();
    expect(new URL(received.url()).hash).toBe('');
    expect(requested.filter((entry) => entry.startsWith('http') && (entry.includes('_9j_') || entry.includes('result=')))).toEqual([]);
    await expect(receivedDialog.getByRole('status')).toContainText('자동으로 저장했어요');
    await received.screenshot({ path: 'test-results/handoff-received.png' });
    const preview = receivedDialog.getByRole('img', { name: /결과 이미지/ });
    const first = await preview.getAttribute('src');
    await receivedDialog.getByRole('checkbox', { name: '내 사진 넣기' }).uncheck();
    await expect(preview).not.toHaveAttribute('src', first!);
    expect(downloads).toHaveLength(1);
    await Promise.all([received.waitForEvent('download'), receivedDialog.getByRole('link', { name: '이미지 저장' }).click()]);
    await received.reload();
    await expect(received.locator('.upload-panel')).toBeVisible();
    await expect(receivedDialog).toHaveCount(0);
    expect(downloads).toHaveLength(2);
    await phone.close();
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});

test('KakaoTalk on an iPhone saves through a data URL', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 25.9.1' });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await genderGroup(page).getByRole('radio', { name: '여자', exact: true }).click();
  await upload(page); await analyze(page);
  await page.getByRole('button', { name: '결과 이미지 만들기', exact: true }).click();
  const save = page.getByRole('dialog').getByRole('link', { name: '이미지 저장' });
  await expect(save).toHaveAttribute('href', /^data:image\/jpeg;base64,/);
  await expect(save).toHaveAttribute('download', /\.jpg$/);
  await context.close();
});

test('animal marquee loops without a gap, pauses on hover and stays still for reduced motion', async ({ page }) => {
  const track = page.locator('.ticker-track');
  const left = () => track.evaluate((element) => element.getBoundingClientRect().left);
  const start = await left();
  await expect.poll(left).toBeLessThan(start - 5);
  for (const width of [320, 1440, 3840]) {
    await page.setViewportSize({ width, height: 900 });
    const seam = await track.evaluate((element) => {
      const animation = element.getAnimations()[0];
      const groups = [...element.children].map((group) => group.getBoundingClientRect().width);
      animation.pause(); animation.currentTime = 0; const from = element.getBoundingClientRect();
      animation.currentTime = Number(animation.effect!.getTiming().duration) - 0.001; const to = element.getBoundingClientRect();
      animation.play();
      return { shift: from.left - to.left, group: groups[0], rightEdge: to.right };
    });
    expect(Math.abs(seam.shift - seam.group)).toBeLessThan(1);
    expect(seam.rightEdge).toBeGreaterThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('.animal-ticker').hover();
  await expect(track).toHaveCSS('animation-play-state', 'paused');
  await expect(page.locator('.animal-ticker').getByRole('link')).toHaveCount(16);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(track).toHaveCSS('animation-name', 'none');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('.animal-ticker').screenshot({ path: 'test-results/ticker-mobile.png' });
  await page.locator('.faq summary').click();
  await expect(page.locator('.faq li')).toHaveCount(7);
  await page.locator('.faq').screenshot({ path: 'test-results/faq-mobile.png' });
});

test('phones can take a photo directly while computers only see the file picker', async ({ page, browser, baseURL }) => {
  await expect(page.getByRole('button', { name: '사진 찍기' })).toHaveCount(0);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 KAKAOTALK/25.9.1 (INAPP)' });
  const phone = await context.newPage();
  await phone.goto(baseURL!);
  await expect(phone.locator('#photo-camera')).toHaveAttribute('capture', 'user');
  await phone.locator('.upload-panel').screenshot({ path: 'test-results/upload-camera.png' });
  await genderGroup(phone).getByRole('radio', { name: '여자', exact: true }).click();
  const [chooser] = await Promise.all([phone.waitForEvent('filechooser'), phone.getByRole('button', { name: '사진 찍기' }).click()]);
  await chooser.setFiles('assets/characters/female/cat.png');
  await expect(phone.getByText('사진 준비 완료')).toBeVisible();
  await expect(phone.getByRole('button', { name: '다시 찍기' })).toBeVisible();
  await phone.locator('.upload-panel').screenshot({ path: 'test-results/upload-camera-ready.png' });
  await analyze(phone);
  await phone.setViewportSize({ width: 320, height: 700 });
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await context.close();
});
