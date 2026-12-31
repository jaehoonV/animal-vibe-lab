import type { Gender } from '../data/animals';
import { GenderSelector } from './GenderSelector';

/** Shown instead of a result when the photo alone was not clear enough to pick a character. */
export function GenderAsk({ number, thumbnail, onGender }: { number: number | null; thumbnail: string; onGender: (gender: Gender) => void }) {
  const who = number === null ? '' : `${number}번은 `;
  return <div className="gender-ask" data-testid="gender-ask">
    <img src={thumbnail} alt="" width={96} height={96} />
    <h3>{who}어떤 캐릭터로 보여 드릴까요?</h3>
    <p>사진만으로는 고르기 어려웠어요. 직접 골라 주세요.</p>
    <GenderSelector value={null} onChange={onGender} label={`${number === null ? '' : `${number}번 `}캐릭터 선택`} />
  </div>;
}
