import { FROM_SHARE, SITE_URL, type VisitSource } from './share';

/**
 * KakaoTalk has no plain share URL: its official SDK needs a JavaScript key (public by design, limited to registered domains).
 * Set VITE_KAKAO_JS_KEY at build time. The SDK loads only when someone presses the KakaoTalk button.
 */
export const KAKAO_KEY: string = import.meta.env.VITE_KAKAO_JS_KEY ?? '';
const SDK_URL = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js';
const SDK_INTEGRITY = 'sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj';

interface KakaoSdk { init(key: string): void; isInitialized(): boolean; Share: { sendDefault(settings: object): void } }
declare global { interface Window { Kakao?: KakaoSdk } }

let sdk: Promise<KakaoSdk> | null = null;
function loadSdk(key: string): Promise<KakaoSdk> {
  sdk ??= new Promise<KakaoSdk>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SDK_URL; script.integrity = SDK_INTEGRITY; script.crossOrigin = 'anonymous';
    script.onload = () => {
      if (!window.Kakao) { reject(new Error('Kakao SDK unavailable')); return; }
      try { if (!window.Kakao.isInitialized()) window.Kakao.init(key); resolve(window.Kakao); } catch (cause) { reject(cause); }
    };
    script.onerror = () => { script.remove(); reject(new Error('Kakao SDK failed to load')); };
    document.head.append(script);
  }).catch((cause: unknown) => { sdk = null; throw cause; });
  return sdk;
}

export interface KakaoCard { title: string; description: string; url: string; cardPath: string; from?: VisitSource; start?: string }
export const kakaoFeed = ({ title, description, url, cardPath, from = FROM_SHARE, start = '나도 동물상 찾기' }: KakaoCard) => {
  const link = { mobileWebUrl: url, webUrl: url };
  const test = `${SITE_URL}?from=${from}#test`;
  const home = { mobileWebUrl: test, webUrl: test };
  return { objectType: 'feed', content: { title, description, imageUrl: SITE_URL + cardPath, imageWidth: 1200, imageHeight: 630, link }, buttons: [{ title: start, link: home }] };
};
export async function shareToKakao(card: KakaoCard, key = KAKAO_KEY): Promise<void> { (await loadSdk(key)).Share.sendDefault(kakaoFeed(card)); }
