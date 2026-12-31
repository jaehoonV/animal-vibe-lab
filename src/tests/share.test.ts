import { describe, expect, it, vi } from 'vitest';
import { ANIMALS, getAnimal } from '../data/animals';
import { kakaoFeed } from '../lib/kakao';
import { canShareFile, copyLink, homeMeta, isInAppBrowser, kakaoExternalUrl, renderSharePage, SHARE_GENDERS, shareCardPath, sharePagePath, shareResult, shareSlug, shareText, SITE_URL, socialLinks } from '../lib/share';

const cards = Object.keys(import.meta.glob('../../public/share-cards/*.jpg')).map((path) => path.split('/').pop());
const payload = { title: 't', text: 'x', url: 'https://example.test/share/cat-female/' };
const nav = (parts: object) => parts as Navigator;

describe('share pages', () => {
  it('has a generated card for the home page and every animal and gender', () => {
    const expected = ANIMALS.flatMap((animal) => SHARE_GENDERS.map((gender) => `${shareSlug(animal, gender)}.jpg`));
    expect([...cards].sort()).toEqual(['home.jpg', ...expected].sort());
  });
  it('states the result and uses absolute card and page URLs', () => {
    const cat = getAnimal('cat');
    const html = renderSharePage(cat, 'female');
    expect(html).toContain('<meta property="og:title" content="내 얼굴상은 고양이상!" />');
    expect(html).toContain(`<meta property="og:image" content="${SITE_URL}share-cards/cat-female.jpg?v=`);
    expect(html).toContain(`<meta property="og:url" content="${SITE_URL}share/cat-female/" />`);
    expect(html).toContain('content="summary_large_image"');
    expect(html).toContain('href="../../?from=share#test"');
    expect(shareText(cat)).toContain('내 얼굴상은 고양이상!');
    expect(homeMeta()).toContain(SITE_URL + shareCardPath('home'));
  });
  it('escapes markup and gives every result its own page', () => {
    expect(renderSharePage({ ...getAnimal('cat'), name: '<b>"' }, 'male')).not.toContain('<b>');
    expect(new Set(ANIMALS.flatMap((a) => SHARE_GENDERS.map((g) => sharePagePath(a, g)))).size).toBe(32);
  });
});

describe('sharing', () => {
  it('uses the share sheet when available', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    expect(await shareResult(payload, nav({ share }))).toBe('shared');
    expect(share).toHaveBeenCalledWith(payload);
  });
  it('treats a closed sheet as cancelled without touching the clipboard', async () => {
    const writeText = vi.fn();
    const share = vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError'));
    expect(await shareResult(payload, nav({ share, clipboard: { writeText } }))).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });
  it('copies the link when sharing is missing or blocked, and reports a blocked clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await shareResult(payload, nav({ clipboard: { writeText } }))).toBe('copied');
    expect(await shareResult(payload, nav({ share: vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError')), clipboard: { writeText } }))).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(payload.url);
    expect(await copyLink(payload.url, nav({}))).toBe('failed');
  });
});

describe('social services', () => {
  it('encodes the page address and text for each service', () => {
    const url = `${SITE_URL}share/cat-female/`;
    const links = socialLinks({ text: '내 얼굴상은 고양이상! & 너는?', url });
    expect(new URL(links.facebook).searchParams.get('u')).toBe(url);
    for (const link of [links.threads, links.x]) {
      expect(new URL(link).searchParams.get('url')).toBe(url);
      expect(new URL(link).searchParams.get('text')).toBe('내 얼굴상은 고양이상! & 너는?');
      expect(link).not.toContain('+');
    }
  });
  it('builds a KakaoTalk card from deployed addresses', () => {
    const feed = kakaoFeed({ title: 't', description: 'd', url: `${SITE_URL}share/cat-female/`, cardPath: 'share-cards/cat-female.jpg?v=1' });
    expect(feed.content.imageUrl).toBe(`${SITE_URL}share-cards/cat-female.jpg?v=1`);
    expect(feed.content.link.mobileWebUrl).toBe(`${SITE_URL}share/cat-female/`);
    expect(feed.buttons).toHaveLength(1);
  });
  it('detects in-app browsers and file sharing support', () => {
    const kakao = 'Mozilla/5.0 (Linux; Android 15; wv) Chrome/140 Mobile Safari/537.36 KAKAOTALK/25.9.1 (INAPP)';
    const chrome = 'Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537.36';
    expect(isInAppBrowser(kakao)).toBe(true); expect(isInAppBrowser(chrome)).toBe(false);
    expect(kakaoExternalUrl(kakao, SITE_URL)).toBe(`kakaotalk://web/openExternal?url=${encodeURIComponent(SITE_URL)}`);
    expect(kakaoExternalUrl(chrome, SITE_URL)).toBeNull();
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    expect(canShareFile(file, nav({}))).toBe(false);
    expect(canShareFile(file, nav({ share: vi.fn(), canShare: () => true }))).toBe(true);
  });
});
