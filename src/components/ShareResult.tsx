import { useState } from 'react';
import { Link2, Share2 } from 'lucide-react';
import type { Animal, Gender } from '../data/animals';
import { CARD_HEIGHT, CARD_WIDTH, copyLink, shareCardPath, sharePagePath, shareResult, shareSlug, shareText, shareTitle, type ShareOutcome } from '../lib/share';

const MESSAGE: Record<ShareOutcome, string> = {
  shared: '', cancelled: '',
  copied: '링크를 복사했어요. 원하는 곳에 붙여 넣어 주세요.',
  failed: '링크를 복사하지 못했어요. 아래 주소를 직접 복사해 주세요.',
};

export function ShareResult({ animal, gender }: { animal: Animal; gender: Gender }) {
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const url = new URL(`${import.meta.env.BASE_URL}${sharePagePath(animal, gender)}`, window.location.href).href;
  const share = async () => setOutcome(await shareResult({ title: shareTitle(animal), text: shareText(animal), url }));
  const copy = async () => setOutcome(await copyLink(url));
  return <section className="share-result" aria-labelledby="share-heading">
    <img src={`${import.meta.env.BASE_URL}${shareCardPath(shareSlug(animal, gender))}`} width={CARD_WIDTH} height={CARD_HEIGHT} alt={`${shareTitle(animal)} 공유 카드 미리보기`} />
    <div className="share-copy">
      <h4 id="share-heading">내 얼굴상은 {animal.name}! 친구에게 알려 주세요</h4>
      <p>SNS에 이 카드가 보여요. 내 사진은 공유되지 않아요.</p>
      <div className="share-buttons"><button type="button" className="button button-primary" onClick={share}><Share2 size={16} />공유하기</button><button type="button" className="button button-light" onClick={copy}><Link2 size={16} />링크 복사</button></div>
      <p className="share-status" role="status">{outcome && MESSAGE[outcome]}</p>
      {outcome === 'failed' && <input className="share-url" readOnly value={url} aria-label="공유 링크" onFocus={(event) => event.currentTarget.select()} />}
    </div>
  </section>;
}
