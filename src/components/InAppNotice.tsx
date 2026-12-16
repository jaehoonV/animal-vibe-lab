import { ExternalLink } from 'lucide-react';
import { kakaoExternalUrl } from '../lib/share';

/** KakaoTalk can hand the page to the phone's own browser, where saving and sharing images work. */
export function InAppNotice({ children }: { children: string }) {
  const external = kakaoExternalUrl(navigator.userAgent, window.location.href.split('#')[0]);
  return external && <p className="in-app-notice"><span>{children}</span><a href={external}>다른 브라우저로 열기<ExternalLink size={14} /></a></p>;
}
