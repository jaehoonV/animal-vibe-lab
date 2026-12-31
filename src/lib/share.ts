import { ANIMAL_IDS, type Animal, type Gender } from '../data/animals';
import { matchAnimals } from '../data/matches';
import { securityMeta } from './security';

/** Social crawlers need absolute URLs and do not run JavaScript, so the deployed address is fixed here. */
export const SITE_URL = 'https://jaehoonv.github.io/animal-vibe-lab/';
/** Marks visits that start from a shared result. It says nothing about who shared it or which result it was. */
export const FROM_SHARE = 'share';
export const FROM_MATCH = 'match';
export type VisitSource = typeof FROM_SHARE | typeof FROM_MATCH;
export const SHARE_GENDERS: readonly Gender[] = ['female', 'male'];
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
/** Bump after regenerating the cards: social apps cache preview images by URL. */
const CARD_REVISION = '4';
const MATCH_CARD_REVISION = '1';

export const shareSlug = (animal: Pick<Animal, 'id'>, gender: Gender): string => `${animal.id}-${gender}`;
export const sharePagePath = (animal: Pick<Animal, 'id'>, gender: Gender): string => `share/${shareSlug(animal, gender)}/`;
export const shareCardPath = (slug: string): string => `share-cards/${slug}.jpg?v=${CARD_REVISION}`;
export const shareTitle = (animal: Pick<Animal, 'name'>): string => `내 얼굴상은 ${animal.name}!`;
export const shareText = (animal: Pick<Animal, 'name' | 'emoji'>): string => `${animal.emoji} ${shareTitle(animal)} 너는 어떤 동물상이야?`;

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function socialMeta({ title, description, url, image, imageAlt }: { title: string; description: string; url: string; image: string; imageAlt: string }): string {
  const tags: [attribute: 'property' | 'name', key: string, content: string][] = [
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', 'ANIMAL VIBE LAB'],
    ['property', 'og:locale', 'ko_KR'],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:url', url],
    ['property', 'og:image', image],
    ['property', 'og:image:type', 'image/jpeg'],
    ['property', 'og:image:width', String(CARD_WIDTH)],
    ['property', 'og:image:height', String(CARD_HEIGHT)],
    ['property', 'og:image:alt', imageAlt],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', title],
    ['name', 'twitter:description', description],
    ['name', 'twitter:image', image],
  ];
  return tags.map(([attribute, key, content]) => `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`).join('\n    ');
}

export const homeMeta = (): string => socialMeta({
  title: '나는 어떤 동물상일까? · ANIMAL VIBE LAB',
  description: '사진 한 장으로 찾는 16가지 동물상. 사진은 전송되지 않아요.',
  url: SITE_URL,
  image: SITE_URL + shareCardPath('home'),
  imageAlt: '나는 어떤 동물상일까? ANIMAL VIBE LAB',
});

interface StaticPage { path: string; card: string; cardAlt: string; title: string; description: string; line: string; background: string; from: VisitSource; start: string }
/** A small static page per result: crawlers read its card, people see the result and a link to the test. */
function renderPage({ path, card, cardAlt, title, description, line, background, from, start }: StaticPage): string {
  const e = escapeHtml;
  return `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    ${securityMeta(true)}
    <meta name="referrer" content="no-referrer" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="${e(background)}" />
    <meta name="description" content="${e(description)}" />
    ${socialMeta({ title, description, url: SITE_URL + path, image: SITE_URL + card, imageAlt: `${title} ${line}` })}
    <link rel="icon" type="image/svg+xml" href="../../favicon.svg" />
    <title>${e(title)} · ANIMAL VIBE LAB</title>
    <style>
      *{box-sizing:border-box}
      body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px;background:${e(background)};color:#2d2933;font-family:Pretendard,'Noto Sans KR',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;text-align:center;word-break:keep-all}
      main{width:min(640px,100%)}
      img{display:block;width:100%;height:auto;border-radius:16px;box-shadow:0 18px 50px #3a274526}
      h1{margin:28px 0 6px;font-size:28px;line-height:1.35}
      p{margin:0;font-size:15px;line-height:1.7;color:#625b69}
      a{display:inline-block;margin-top:24px;padding:15px 28px;border-radius:11px;background:#7851c9;color:#fff;font-size:16px;font-weight:650;text-decoration:none}
      a:focus-visible{outline:3px solid #2d2933;outline-offset:3px}
    </style>
  </head>
  <body>
    <main>
      <img src="../../${e(card)}" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" alt="${e(cardAlt)}" />
      <h1>${e(title)}</h1>
      <p>${e(line)}</p>
      <a href="../../?from=${from}#test">${e(start)}</a>
    </main>
  </body>
</html>
`;
}

export const renderSharePage = (animal: Animal, gender: Gender): string => renderPage({
  path: sharePagePath(animal, gender), card: shareCardPath(shareSlug(animal, gender)), cardAlt: `${animal.name} 결과 카드`,
  title: shareTitle(animal), description: `${animal.headline} · 사진 한 장으로 나의 동물상도 찾아보세요.`, line: animal.headline,
  background: animal.background, from: FROM_SHARE, start: '나도 동물상 찾기',
});

/** One of the 32 characters. Two of them make a match, always written in the same order so that each pair has one page. */
export interface Character { animal: Animal; gender: Gender }
export const orderPair = (pair: readonly [Character, Character]): [Character, Character] => {
  const rank = ({ animal, gender }: Character) => ANIMAL_IDS.indexOf(animal.id) * 2 + SHARE_GENDERS.indexOf(gender);
  return rank(pair[0]) <= rank(pair[1]) ? [pair[0], pair[1]] : [pair[1], pair[0]];
};
export function allPairs(animals: readonly Animal[]): [Character, Character][] {
  const characters = animals.flatMap((animal) => SHARE_GENDERS.map((gender) => ({ animal, gender })));
  return characters.flatMap((first, index) => characters.slice(index).map((second): [Character, Character] => orderPair([first, second])));
}
export const matchSlug = (pair: readonly [Character, Character]): string => orderPair(pair).map(({ animal, gender }) => shareSlug(animal, gender)).join('-');
export const matchPagePath = (pair: readonly [Character, Character]): string => `match/${matchSlug(pair)}/`;
export const matchCardPath = (pair: readonly [Character, Character]): string => `match-cards/${matchSlug(pair)}.jpg?v=${MATCH_CARD_REVISION}`;
export const matchTitle = (pair: readonly [Character, Character]): string => {
  const [a, b] = orderPair(pair);
  return `${a.animal.name} × ${b.animal.name} 궁합 ${matchAnimals(a.animal.id, b.animal.id).score}점!`;
};
export const matchText = (pair: readonly [Character, Character]): string => `${matchTitle(pair)} 너희 둘은 몇 점일까?`;
export function renderMatchPage(pair: readonly [Character, Character]): string {
  const [a, b] = orderPair(pair);
  const { title: line } = matchAnimals(a.animal.id, b.animal.id);
  return renderPage({
    path: matchPagePath(pair), card: matchCardPath(pair), cardAlt: `${a.animal.name}과 ${b.animal.name} 궁합 카드`,
    title: matchTitle(pair), description: `${line} · 둘이 함께 나온 사진으로 동물상 궁합을 확인해 보세요.`, line,
    background: '#f1eaf9', from: FROM_MATCH, start: '우리 궁합도 보기',
  });
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';
export interface SharePayload { title: string; text: string; url: string }

export async function copyLink(url: string, nav: Navigator = navigator): Promise<ShareOutcome> {
  try { await nav.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}

/** Use the device share sheet when there is one; otherwise copy the link. Closing the sheet is not an error. */
export async function shareResult(payload: SharePayload, nav: Navigator = navigator): Promise<ShareOutcome> {
  if (typeof nav.share === 'function') {
    try { await nav.share(payload); return 'shared'; } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return 'cancelled';
    }
  }
  return copyLink(payload.url, nav);
}

/** Services with a public share URL. KakaoTalk needs its SDK (see kakao.ts). */
export function socialLinks({ text, url }: Pick<SharePayload, 'text' | 'url'>): Record<'facebook' | 'threads' | 'x', string> {
  const query = (values: Record<string, string>) => new URLSearchParams(values).toString().replace(/\+/g, '%20');
  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?${query({ u: url })}`,
    threads: `https://www.threads.com/intent/post?${query({ text, url })}`,
    x: `https://x.com/intent/post?${query({ text, url })}`,
  };
}

export const canShareFile = (file: File, nav: Navigator = navigator): boolean => typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] });
export async function shareFile(file: File, nav: Navigator = navigator): Promise<'shared' | 'cancelled' | 'failed'> {
  try { await nav.share({ files: [file] }); return 'shared'; } catch (cause) { return cause instanceof Error && cause.name === 'AbortError' ? 'cancelled' : 'failed'; }
}

export const isAndroid = (userAgent: string): boolean => /Android/i.test(userAgent);
export const isPhone = (userAgent: string): boolean => /Android|iPhone|iPad|iPod/i.test(userAgent);
const ANDROID_APPS = { facebook: 'com.facebook.katana', threads: 'com.instagram.barcelona', x: 'com.twitter.android' };
/** On Android, names the installed app to open and falls back to the web page without it. iPhones open apps from the https link itself. */
export function appLink(service: keyof typeof ANDROID_APPS, url: string, userAgent: string): string {
  if (!isAndroid(userAgent)) return url;
  return `intent://${url.replace(/^https:\/\//, '')}#Intent;scheme=https;package=${ANDROID_APPS[service]};S.browser_fallback_url=${encodeURIComponent(url)};end`;
}

/** KakaoTalk saves only server files on Android and only data URLs on iPhones (Kakao DevTalk 146168). */
export function saveMethod(userAgent: string): 'file' | 'data-url' | 'handoff' {
  if (!/KAKAOTALK/i.test(userAgent)) return 'file';
  return isAndroid(userAgent) ? 'handoff' : 'data-url';
}

/** Browsers inside apps often block downloads and the share sheet. */
export const isInAppBrowser = (userAgent: string): boolean => /KAKAOTALK|Instagram|FBAN|FBAV|Barcelona|NAVER\(inapp|Line\//i.test(userAgent);
export const kakaoExternalUrl = (userAgent: string, url: string): string | null => /KAKAOTALK/i.test(userAgent) ? `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}` : null;
