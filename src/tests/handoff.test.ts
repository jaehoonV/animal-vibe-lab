import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeHandoff, decodeMatchHandoff, encodeHandoff, encodeMatchHandoff, MAX_PHOTO_CHARS, unpackPhoto, type Handoff, type MatchHandoff } from '../lib/handoff';
import { appLink, saveMethod } from '../lib/share';

const scores = [{ id: 'otter', percent: 14.9, probability: 14.9 / 100 }, { id: 'cat', percent: 13.7, probability: 13.7 / 100 }, { id: 'owl', percent: 100, probability: 1 }] as Handoff['scores'];
const base64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes)).replace(/=+$/, '');
// Header-only fixture; real JPEG decoding and canvas-generated photos are covered in Edge.
const jpegHeader = (width = 450, height = 600, marker = 0xc0) => [
  0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0,
  0xff, marker, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3,
  1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0,
  0xff, 0xda, 0, 12, 3, 1, 0, 2, 0, 3, 0, 0, 63, 0, 0, 0xff, 0xd9,
];
const result: Handoff = { animal: 'otter', gender: 'female', scores, photo: base64(jpegHeader()) };
afterEach(() => vi.unstubAllGlobals());

describe('handing a result to the phone browser', () => {
  it('round-trips the result inside the fragment, with and without a photo', () => {
    const hash = encodeHandoff(result);
    expect(hash).toMatch(/^#result=[\w.-]+$/);
    expect(decodeHandoff(hash)).toEqual(result);
    expect(decodeHandoff(encodeHandoff({ ...result, photo: null }))).toEqual({ ...result, photo: null });
  });
  it('rejects anything malformed', () => {
    const [animal, gender, top, photo] = encodeHandoff(result).slice(8).split('.');
    const link = (...parts: string[]) => `#result=${parts.join('.')}`;
    expect(decodeHandoff(link(animal, gender, top, photo))).not.toBeNull();
    for (const bad of ['', '#test', '#result=', link('dragon', gender, top, photo), link(animal, 'other', top, photo), link(animal, gender, '%%%', photo), link(animal, gender, btoa('otter-999'), photo),
      link(animal, gender, btoa('cat-10'), photo), link(animal, gender, btoa('<b>-10'), photo), link(animal, gender, top, 'PHN2Zz4'), link(animal, gender, top, '_9j_"x'), link(animal, gender, top, photo, 'extra'), link(animal, gender, top, `_9j_${'A'.repeat(70_000)}`)]) expect(decodeHandoff(bad), bad.slice(0, 60)).toBeNull();
  });
  it('accepts bounded baseline/progressive headers and rejects oversized or malformed JPEGs', () => {
    const decodePhoto = (photo: string) => decodeHandoff(encodeHandoff({ ...result, photo }));
    for (const [width, height] of [[450, 600], [360, 480], [270, 360]]) for (const marker of [0xc0, 0xc1, 0xc2]) {
      expect(decodePhoto(base64(jpegHeader(width, height, marker)))).not.toBeNull();
    }
    for (const [width, height] of [[451, 600], [450, 601], [2048, 2048], [0, 600], [450, 0]]) {
      expect(decodePhoto(base64(jpegHeader(width, height)))).toBeNull();
    }
    const header = jpegHeader();
    for (const bytes of [header.slice(0, -2), [0xff, 0xd8, 0xff, 0xda, 0, 2, 0xff, 0xd9],
      [...header.slice(0, 8), 0xff, 0xe1, 0xff, 0xff, ...header.slice(8)],
      [...header.slice(0, 27), ...header.slice(8)], jpegHeader(450, 600, 0xc3)]) {
      expect(decodePhoto(base64(bytes))).toBeNull();
    }
    const hash = encodeHandoff({ ...result, photo: `/9j/${'A'.repeat(MAX_PHOTO_CHARS)}` });
    expect(hash.length).toBeLessThan(60_000);
    expect(decodeHandoff(hash)).toBeNull();
  });
  it('hands over a match with both photos or none, and rejects anything else', () => {
    const photo = result.photo!;
    const both: MatchHandoff = [{ animal: 'tiger', gender: 'female', photo }, { animal: 'dog', gender: 'male', photo }];
    const none: MatchHandoff = [{ ...both[0], photo: null }, { ...both[1], photo: null }];
    for (const people of [both, none]) { const hash = encodeMatchHandoff(people); expect(hash).toMatch(/^#match=[\w.-]+$/); expect(decodeMatchHandoff(hash)).toEqual(people); expect(decodeHandoff(hash)).toBeNull(); }
    expect(decodeMatchHandoff(encodeHandoff(result))).toBeNull();
    const huge = base64(jpegHeader(2048, 2048));
    for (const bad of ['', '#match=', '#match=tiger.female..dog.male', '#match=tiger.female..dog.male..extra', '#match=dragon.female..dog.male.', '#match=tiger.other..dog.male.', '#match=tiger.female.PHN2Zz4.dog.male.PHN2Zz4',
      encodeMatchHandoff([both[0], none[1]]), encodeMatchHandoff([both[0], { ...both[1], photo: huge }]), encodeMatchHandoff([{ ...both[0], photo: `/9j/${'A'.repeat(MAX_PHOTO_CHARS)}` }, both[1]])]) expect(decodeMatchHandoff(bad), bad.slice(0, 60)).toBeNull();
  });
  it('rejects dangerous input before constructing a browser image', async () => {
    const image = vi.fn();
    vi.stubGlobal('Image', image);
    for (const photo of [base64(jpegHeader(2048, 2048)), '/9j/broken', `/9j/${'A'.repeat(MAX_PHOTO_CHARS)}`]) {
      await expect(unpackPhoto(photo)).rejects.toThrow();
    }
    expect(image).not.toHaveBeenCalled();
  });
  it('checks decoded dimensions again before allocating a canvas', async () => {
    vi.stubGlobal('Image', class { naturalWidth = 2048; naturalHeight = 2048; decode = () => Promise.resolve(); });
    const createElement = vi.fn();
    vi.stubGlobal('document', { createElement });
    await expect(unpackPhoto(result.photo!)).rejects.toThrow('해상도');
    expect(createElement).not.toHaveBeenCalled();
  });
});

describe('phone behaviour', () => {
  const android = 'Mozilla/5.0 (Linux; Android 15; wv) Chrome/140 Mobile Safari/537.36', iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Mobile/15E148';
  it('picks the save method KakaoTalk supports on each system', () => {
    expect(saveMethod(`${android} KAKAOTALK/25.9.1`)).toBe('handoff');
    expect(saveMethod(`${iphone} KAKAOTALK 25.9.1`)).toBe('data-url');
    expect(saveMethod(android)).toBe('file'); expect(saveMethod(iphone)).toBe('file');
  });
  it('opens the installed app on Android with a web fallback, and keeps https elsewhere', () => {
    const url = 'https://x.com/intent/post?text=%EB%82%B4%20a&url=https%3A%2F%2Fa.test%2F';
    expect(appLink('x', url, android)).toBe(`intent://x.com/intent/post?text=%EB%82%B4%20a&url=https%3A%2F%2Fa.test%2F#Intent;scheme=https;package=com.twitter.android;S.browser_fallback_url=${encodeURIComponent(url)};end`);
    expect(appLink('x', url, iphone)).toBe(url);
    expect(appLink('threads', url, 'Mozilla/5.0 (Windows NT 10.0)')).toBe(url);
  });
});
