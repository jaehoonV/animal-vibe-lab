import { describe, expect, it, vi } from 'vitest';
import { ANIMALS, getAnimal } from '../data/animals';
import { copyLink, homeMeta, renderSharePage, SHARE_GENDERS, shareCardPath, sharePagePath, shareResult, shareSlug, shareText, SITE_URL } from '../lib/share';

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
    expect(html).toContain('href="../../#test"');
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
