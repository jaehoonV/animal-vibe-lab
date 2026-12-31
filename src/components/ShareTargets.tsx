import { useState, type MouseEvent } from 'react';
import { AtSign, Link2, Share2 } from 'lucide-react';
import { KAKAO_KEY, shareToKakao } from '../lib/kakao';
import { countEvent, type MetricEvent } from '../lib/metrics';
import { appLink, copyLink, isInAppBrowser, shareResult, SITE_URL, socialLinks, type VisitSource } from '../lib/share';

const KakaoIcon = () => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 4C6.9 4 2.8 7.2 2.8 11.2c0 2.6 1.7 4.8 4.3 6.1l-.9 3.4c-.1.3.3.6.6.4l4-2.7 1.2.1c5.1 0 9.2-3.3 9.2-7.3S17.1 4 12 4z" /></svg>;
const FacebookIcon = () => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.7 21v-8h2.700l.4-3.200h-3.100V7.800c0-.9.3-1.5 1.6-1.500H17V3.400A22 22 0 0 0 14.6 3.300c-2.4 0-4.1 1.5-4.1 4.200v2.300H7.800V13h2.700v8z" /></svg>;
const XIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M5 4.500h3.200L19 19.500h-3.200z" strokeWidth="1.7" /><path d="M18.5 4.500l-5.9 6.600M11 13l-5.8 6.5" strokeWidth="1.9" /></svg>;

interface Props { path: string; cardPath: string; title: string; text: string; description: string; metric: MetricEvent; from: VisitSource; start: string }
/** The row of places a result page can be shared to, with its status message. */
export function ShareTargets({ path, cardPath, title, text, description, metric, from, start }: Props) {
  const [message, setMessage] = useState('');
  const [manualLink, setManualLink] = useState(false);
  const url = new URL(`${import.meta.env.BASE_URL}${path}`, window.location.href).href;
  const payload = { title, text, url };
  // Outside services must be able to reach the page, so they always get the deployed address.
  const links = socialLinks({ text: payload.text, url: SITE_URL + path });

  const copy = async (success = '링크를 복사했어요. 원하는 곳에 붙여 넣어 주세요.') => {
    const copied = await copyLink(url) === 'copied';
    setManualLink(!copied);
    setMessage(copied ? success : '링크를 복사하지 못했어요. 아래 주소를 직접 복사해 주세요.');
  };
  const sheet = async (copiedMessage?: string) => {
    const outcome = await shareResult(payload);
    if (outcome === 'copied' || outcome === 'failed') { setManualLink(outcome === 'failed'); setMessage(outcome === 'copied' ? copiedMessage ?? '링크를 복사했어요. 원하는 곳에 붙여 넣어 주세요.' : '링크를 복사하지 못했어요. 아래 주소를 직접 복사해 주세요.'); } else setMessage('');
  };
  const kakao = async () => {
    if (KAKAO_KEY) {
      try { await shareToKakao({ title, description, url: SITE_URL + path, cardPath, from, start }); setMessage(''); return; } catch (cause) { console.error('KakaoTalk share failed', cause); }
    }
    await sheet('링크를 복사했어요. 카카오톡 대화방에 붙여 넣으면 카드가 보여요.');
  };
  const countShare = (event: MouseEvent) => { if ((event.target as Element).closest('a, button')) countEvent(metric); };
  // In-app browsers hand app links over only from the current page, not from a new tab.
  const external = isInAppBrowser(navigator.userAgent) ? {} : { target: '_blank', rel: 'noopener noreferrer' };
  return <>
      <div className="share-targets" onClickCapture={countShare}>
        <button type="button" onClick={kakao}><span className="share-icon kakao"><KakaoIcon /></span>카카오톡</button>
        <a href={appLink('facebook', links.facebook, navigator.userAgent)} {...external}><span className="share-icon facebook"><FacebookIcon /></span>페이스북</a>
        <a href={appLink('threads', links.threads, navigator.userAgent)} {...external}><span className="share-icon threads"><AtSign /></span>스레드</a>
        <a href={appLink('x', links.x, navigator.userAgent)} {...external}><span className="share-icon x"><XIcon /></span>X</a>
        <button type="button" onClick={() => copy()}><span className="share-icon"><Link2 /></span>링크 복사</button>
        {typeof navigator.share === 'function' && <button type="button" onClick={() => sheet()}><span className="share-icon"><Share2 /></span>더보기</button>}
      </div>
      <p className="share-status" role="status">{message}</p>
      {manualLink && <input className="share-url" readOnly value={url} aria-label="공유 링크" onFocus={(event) => event.currentTarget.select()} />}
  </>;
}
