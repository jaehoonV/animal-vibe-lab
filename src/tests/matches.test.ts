import { describe, expect, it } from 'vitest';
import { ANIMAL_IDS, ANIMALS, getAnimal } from '../data/animals';
import { animalGift, MATCH_SCORES, matchAnimals } from '../data/matches';
import { kakaoFeed } from '../lib/kakao';
import { allPairs, FROM_MATCH, matchCardPath, matchPagePath, matchText, matchTitle, renderMatchPage, SITE_URL, type Character } from '../lib/share';

const cat: Character = { animal: getAnimal('cat'), gender: 'female' }, dog: Character = { animal: getAnimal('dog'), gender: 'male' };
const badges = Object.keys(import.meta.glob('../../assets/match-cards/score-*.png')).map((path) => Number(path.match(/score-(\d+)/)![1]));
const halves = Object.keys(import.meta.glob('../../assets/match-cards/*male.jpg'));

describe('animal matches', () => {
  it('gives every two animals complete copy and the same result in either order', () => {
    for (const a of ANIMAL_IDS) for (const b of ANIMAL_IDS) {
      const match = matchAnimals(a, b);
      expect(match).toEqual(matchAnimals(b, a));
      expect(match.score).toBeGreaterThanOrEqual(MATCH_SCORES.min); expect(match.score).toBeLessThanOrEqual(MATCH_SCORES.max);
      for (const text of [match.title, match.good, match.caution, match.tip, animalGift(a)]) expect(text.length).toBeGreaterThan(5);
    }
    expect(new Set(ANIMAL_IDS.map(animalGift)).size).toBe(16);
  });
  it('has a card part for every character and every score in use', () => {
    const scores = new Set(ANIMAL_IDS.flatMap((a) => ANIMAL_IDS.map((b) => matchAnimals(a, b).score)));
    expect(halves).toHaveLength(32);
    expect(badges.sort()).toEqual([...scores].sort());
  });
  it('gives each pair of characters one page whatever the order', () => {
    const pairs = allPairs(ANIMALS);
    expect(pairs).toHaveLength(528);
    expect(new Set(pairs.map(matchPagePath)).size).toBe(528);
    expect(matchPagePath([dog, cat])).toBe('match/cat-female-dog-male/');
    expect(matchCardPath([dog, cat])).toBe(matchCardPath([cat, dog]));
  });
  it('states the match on its page and card, and leads back to the test', () => {
    const html = renderMatchPage([dog, cat]), { score } = matchAnimals('cat', 'dog');
    expect(matchTitle([dog, cat])).toBe(`고양이상 × 강아지상 궁합 ${score}점!`);
    expect(matchText([dog, cat])).toContain(matchTitle([cat, dog]));
    expect(html).toContain(`<meta property="og:title" content="${matchTitle([cat, dog])}" />`);
    expect(html).toContain(`content="${SITE_URL}match-cards/cat-female-dog-male.jpg?v=`);
    expect(html).toContain("script-src 'none'"); expect(html).toContain('href="../../?from=match#test"');
    const feed = kakaoFeed({ title: 't', description: 'd', url: SITE_URL, cardPath: 'c.jpg', from: FROM_MATCH, start: '우리 궁합도 보기' });
    expect(feed.buttons[0]).toEqual({ title: '우리 궁합도 보기', link: { mobileWebUrl: `${SITE_URL}?from=match#test`, webUrl: `${SITE_URL}?from=match#test` } });
  });
});
