import { useState } from 'react';
import { ImageDown } from 'lucide-react';
import type { Animal, Gender } from '../data/animals';
import type { AnimalScore } from '../lib/scoring';
import type { Box } from '../lib/result-image';
import { CARD_HEIGHT, CARD_WIDTH, FROM_SHARE, shareCardPath, sharePagePath, shareSlug, shareText, shareTitle } from '../lib/share';
import { ResultImageDialog } from './ResultImageDialog';
import { ShareTargets } from './ShareTargets';

interface Props { animal: Animal; gender: Gender; scores: AnimalScore[]; photo: HTMLCanvasElement; face: Box | null }
export function ShareResult({ animal, gender, scores, photo, face }: Props) {
  const [imageOpen, setImageOpen] = useState(false);
  const cardPath = shareCardPath(shareSlug(animal, gender));
  return <section className="share-result" aria-labelledby="share-heading">
    <img src={`${import.meta.env.BASE_URL}${cardPath}`} width={CARD_WIDTH} height={CARD_HEIGHT} alt={`${shareTitle(animal)} 공유 카드 미리보기`} />
    <div className="share-copy">
      <h4 id="share-heading">내 얼굴상은 {animal.name}! 친구에게 알려 주세요</h4>
      <p>링크를 공유하면 이 카드가 보여요. 내 사진은 들어가지 않아요.</p>
      <ShareTargets path={sharePagePath(animal, gender)} cardPath={cardPath} title={shareTitle(animal)} text={shareText(animal)} description={animal.headline} metric="share-click" from={FROM_SHARE} start="나도 동물상 찾기" />
      <button type="button" className="button button-primary make-image" onClick={() => setImageOpen(true)}><ImageDown size={18} />결과 이미지 만들기</button>
    </div>
    {imageOpen && <ResultImageDialog animal={animal} gender={gender} scores={scores} photo={photo} face={face} onClose={() => setImageOpen(false)} />}
  </section>;
}
