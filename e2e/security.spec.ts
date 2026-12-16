import { test, expect } from '@playwright/test';
import { readdirSync } from 'node:fs';

const handoff = (photo = '') => `#result=cat.female.${Buffer.from('cat-100').toString('base64url')}.${photo}`;

test('production CSP blocks injected scripts and unapproved connections, and sends no referrer', async ({ page, baseURL }) => {
  await page.goto('./');
  let probeReferrer: string | undefined = 'not requested';
  let externalRequests = 0;
  await page.route('**/referrer-probe', route => {
    probeReferrer = route.request().headers().referer;
    return route.fulfill({ body: 'ok' });
  });
  await page.route('https://example.invalid/**', route => { externalRequests++; return route.fulfill({ body: 'unexpected' }); });
  await page.evaluate(async () => {
    const script = document.createElement('script');
    script.textContent = 'document.documentElement.dataset.injected = "yes"';
    document.head.append(script);
    await fetch('./referrer-probe');
    await fetch('https://example.invalid/photo').catch(() => undefined);
  });
  expect(await page.locator('html').getAttribute('data-injected')).toBeNull();
  expect(probeReferrer).toBeUndefined();
  expect(externalRequests).toBe(0);
  const home = await (await page.request.get(baseURL!)).text();
  expect(home.indexOf('Content-Security-Policy')).toBeLessThan(home.indexOf('<script'));
  expect(home).toContain("'wasm-unsafe-eval'");
  expect(home).not.toContain("'unsafe-eval'");
});

test('all static share pages enforce a script-free policy and retain their cards', async ({ page, baseURL }) => {
  const cards = readdirSync('public/share-cards').filter(name => name !== 'home.jpg' && name.endsWith('.jpg'));
  expect(cards).toHaveLength(32);
  for (const card of cards) {
    const slug = card.slice(0, -4);
    const html = await (await page.request.get(`${baseURL}share/${slug}/`)).text();
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("script-src 'none'");
    expect(html).toContain('<meta name="referrer" content="no-referrer" />');
    expect(html).toContain(`share-cards/${slug}.jpg`);
  }
  await page.goto('./share/cat-female/');
  await expect.poll(() => page.locator('main img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(1200);
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'document.documentElement.dataset.injected = "yes"';
    document.head.append(script);
  });
  expect(await page.locator('html').getAttribute('data-injected')).toBeNull();
  await page.getByRole('link', { name: '나도 동물상 찾기' }).click();
  await expect(page.locator('.upload-panel')).toBeVisible();
});

test('rejects oversized and corrupt handed-over photos without decoding large pixels or downloading', async ({ page, context, baseURL }) => {
  await page.goto('./');
  const jpeg = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 10; canvas.height = 10;
    canvas.getContext('2d')!.fillRect(0, 0, 10, 10);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  }), 'base64');
  const large = Buffer.from(jpeg);
  const frame = large.indexOf(Buffer.from([0xff, 0xc0]));
  expect(frame).toBeGreaterThan(0);
  large.writeUInt16BE(2048, frame + 5); large.writeUInt16BE(2048, frame + 7);
  // Bounded frame dimensions, but an invalid zero sampling factor fails Edge's decoder.
  const corrupt = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 10, 0, 10, 1, 1, 0, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0xff, 0xd9]);
  for (const [photo, expectedDecodes] of [[large.toString('base64url'), 0], [`_9j_${'A'.repeat(48_000)}`, 0], [corrupt.toString('base64url'), 1]] as const) {
    const received = await context.newPage();
    let downloads = 0;
    received.on('download', () => downloads++);
    await received.addInitScript(() => {
      document.documentElement?.removeAttribute('data-photo-decodes');
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = function () {
        if (this.src.startsWith('data:image/jpeg')) document.documentElement.dataset.photoDecodes = String(Number(document.documentElement.dataset.photoDecodes ?? 0) + 1);
        return decode.call(this);
      };
    });
    await received.goto(baseURL! + handoff(photo));
    await expect(received.locator('.upload-panel')).toBeVisible();
    // Allow a rejected image's asynchronous decode handler to finish.
    await expect.poll(() => received.locator('html').getAttribute('data-photo-decodes')).toBe(expectedDecodes ? '1' : null);
    await expect(received.getByRole('dialog')).toHaveCount(0);
    expect(new URL(received.url()).hash).toBe('');
    expect(downloads).toBe(0);
    await received.close();
  }
});

test('a photo-free handoff still downloads once and releases the dialog on close', async ({ page, baseURL }) => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.goto(baseURL! + handoff())]);
  expect(download.suggestedFilename()).toBe('animal-vibe-cat.jpg');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: '내 사진 넣기' })).toHaveCount(0);
  await page.getByRole('button', { name: '결과 이미지 닫기' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe('');
});

test('photo controls cannot be embedded by either the same or a different origin', async ({ page, baseURL }) => {
  for (const host of ['127.0.0.1', 'localhost']) {
    const parent = new URL('frame-probe', baseURL); parent.hostname = host;
    await page.route(parent.href, route => route.fulfill({ contentType: 'text/html', body: `<iframe src="${baseURL}#test"></iframe>` }));
    await page.goto(parent.href);
    const frame = page.frameLocator('iframe');
    await expect(frame.getByRole('heading', { name: '사이트를 직접 열어 주세요' })).toBeVisible();
    await expect(frame.locator('#photo-upload')).toHaveCount(0);
    const open = frame.getByRole('link', { name: 'ANIMAL VIBE LAB 열기' });
    await expect(open).toHaveAttribute('href', baseURL!);
    await expect(open).toHaveAttribute('rel', 'noopener noreferrer');
  }
});

test('CSP permits Kakao API, share frames, script origin and form submissions', async ({ page }) => {
  await page.goto('./');
  const violations: string[] = [];
  await page.exposeFunction('recordViolation', (directive: string) => violations.push(directive));
  await page.evaluate(() => document.addEventListener('securitypolicyviolation', e => {
    (window as unknown as { recordViolation: (value: string) => void }).recordViolation(e.effectiveDirective);
  }));
  await page.route('https://kapi.kakao.com/**', route => route.fulfill({ body: '{}', headers: { 'access-control-allow-origin': '*' } }));
  await page.route('https://sharer.kakao.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Kakao share frame</p>' }));
  await page.route('https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js', route => route.fulfill({ contentType: 'application/javascript', body: 'document.documentElement.dataset.kakaoScript = "loaded"' }));
  await page.evaluate(async () => {
    await fetch('https://kapi.kakao.com/csp-probe');
    const script = document.createElement('script');
    script.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js'; document.head.append(script);
    const iframe = document.createElement('iframe'); iframe.name = 'kakao-probe'; iframe.src = 'https://sharer.kakao.com/csp-probe'; document.body.append(iframe);
  });
  await expect(page.locator('html')).toHaveAttribute('data-kakao-script', 'loaded');
  await expect(page.frameLocator('iframe[name="kakao-probe"]').getByText('Kakao share frame')).toBeVisible();
  const submitted = page.waitForRequest(r => r.url().includes('sharer.kakao.com/form-probe') && r.method() === 'POST');
  await page.evaluate(() => {
    const form = document.createElement('form'); form.action = 'https://sharer.kakao.com/form-probe'; form.method = 'POST'; form.target = 'kakao-probe';
    document.body.append(form); form.submit();
  });
  await submitted;
  expect(violations).toEqual([]);
});
