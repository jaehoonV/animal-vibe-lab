import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const SITE = 'https://jaehoonv.github.io/animal-vibe-lab/';
let dist: string;
// One worker shares one build made with a test site code. The regular build under test has no code.
test.describe.configure({ mode: 'default' });
test.beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), 'animal-metrics-'));
  execFileSync(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], { env: { ...process.env, VITE_GOATCOUNTER_CODE: 'metrics-test' }, stdio: 'ignore' });
});
test.afterAll(() => rmSync(dist, { recursive: true, force: true }));

/** Serves the build at the deployed address without touching the real site, and records what would be counted. */
async function serve(page: Page, { blocked = false, privacyControl = false } = {}) {
  const counted: { url: URL; headers: Record<string, string> }[] = [];
  await page.addInitScript((gpc) => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => false });
    if (gpc) Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { configurable: true, get: () => true });
  }, privacyControl);
  await page.route('https://jaehoonv.github.io/**', (route) => {
    let path = new URL(route.request().url()).pathname.replace('/animal-vibe-lab/', '');
    if (!path || path.endsWith('/')) path += 'index.html';
    const file = join(dist, path);
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.route('https://metrics-test.goatcounter.com/**', async (route) => {
    counted.push({ url: new URL(route.request().url()), headers: await route.request().allHeaders() });
    return blocked ? route.abort() : route.fulfill({ contentType: 'image/gif', body: '' });
  });
  return counted;
}
const names = (counted: { url: URL }[]) => counted.map(({ url }) => url.searchParams.get('p'));
async function analyze(page: Page) {
  await page.locator('.upload-panel').getByRole('radio', { name: '여자', exact: true }).click();
  await page.locator('#photo-upload').setInputFiles(resolve('assets/characters/female/cat.png'));
  await page.getByRole('button', { name: '내 동물상 분석하기' }).click();
  await expect(page.getByTestId('result-panel')).toBeVisible();
}

test('counts a shared visit, an analysis and a share with fixed names only', async ({ page }) => {
  const counted = await serve(page);
  await page.goto(`${SITE}share/cat-female/`);
  expect(counted).toHaveLength(0);
  await page.getByRole('link', { name: '나도 동물상 찾기' }).click();
  await expect.poll(() => names(counted).sort()).toEqual(['/', 'visit-from-share']);
  expect(page.url()).toBe(`${SITE}#test`);
  await expect(page.locator('.metrics-note')).toContainText('사진과 분석 결과는 보내지 않아요');
  await analyze(page);
  await expect.poll(() => names(counted)).toContain('analysis-complete');
  await page.getByRole('button', { name: '링크 복사' }).click();
  await expect.poll(() => names(counted)).toContain('share-click');
  expect(counted).toHaveLength(4);
  for (const { url, headers } of counted) {
    expect([...url.searchParams.keys()].every((key) => ['p', 'e', 'rnd'].includes(key))).toBe(true);
    expect(headers.referer).toBeUndefined(); expect(headers.cookie).toBeUndefined();
  }
  expect(await page.context().cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('counts looking at a match, sharing it and coming from it', async ({ page }) => {
  const counted = await serve(page);
  await page.goto(`${SITE}match/cat-female-dog-male/`);
  await page.getByRole('link', { name: '우리 궁합도 보기' }).click();
  await expect.poll(() => names(counted).sort()).toEqual(['/', 'visit-from-match']);
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 600;
    for (const [i, person] of ['female/tiger', 'male/deer'].entries()) { const image = new Image(); image.src = `./characters/${person}.webp`; await image.decode(); canvas.getContext('2d')!.drawImage(image, i * 450, 0, 450, 600); }
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.locator('.upload-panel').getByRole('radio', { name: '여자', exact: true }).click();
  await page.locator('#photo-upload').setInputFiles({ name: 'two.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
  await page.getByRole('button', { name: '내 동물상 분석하기' }).click();
  await page.getByRole('button', { name: '두 사람의 궁합 보기' }).click();
  await page.getByTestId('match-result').getByRole('button', { name: '링크 복사' }).click();
  await expect.poll(() => names(counted).sort()).toEqual(['/', 'analysis-complete', 'match-share', 'match-view', 'visit-from-match']);
});

test('a blocked counter does not disturb the analysis', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const counted = await serve(page, { blocked: true });
  await page.goto(SITE);
  await analyze(page);
  await expect.poll(() => names(counted)).toEqual(['/', 'analysis-complete']);
  expect(errors).toEqual([]);
});

test('privacy signals and results handed over from KakaoTalk are not counted', async ({ page, context }) => {
  const optedOut = await serve(page, { privacyControl: true });
  await page.goto(`${SITE}?from=share`);
  await expect(page.locator('.upload-panel')).toBeVisible();
  expect(page.url()).toBe(SITE);
  const received = await context.newPage();
  const handedOver = await serve(received);
  await received.goto(`${SITE}#result=cat.female.${Buffer.from('cat-100').toString('base64url')}.`);
  await expect(received.getByRole('dialog')).toBeVisible();
  expect(optedOut).toHaveLength(0); expect(handedOver).toHaveLength(0);
});
