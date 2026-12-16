import { describe, expect, it } from 'vitest';
import { decodeHandoff, encodeHandoff, type Handoff } from '../lib/handoff';
import { appLink, saveMethod } from '../lib/share';

const scores = [{ id: 'otter', percent: 14.9, probability: 14.9 / 100 }, { id: 'cat', percent: 13.7, probability: 13.7 / 100 }, { id: 'owl', percent: 100, probability: 1 }] as Handoff['scores'];
const result: Handoff = { animal: 'otter', gender: 'female', scores, photo: '/9j/4AAQ+Sk/ZJRg' };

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
