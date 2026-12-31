import { useState } from 'react';
import { ImageDown } from 'lucide-react';
import { animalGift, matchAnimals } from '../data/matches';
import { getAnimal, type Gender } from '../data/animals';
import { CARD_HEIGHT, CARD_WIDTH, FROM_MATCH, matchCardPath, matchPagePath, matchText, matchTitle, type Character } from '../lib/share';
import { CharacterImage } from './CharacterImage';
import { GenderSelector } from './GenderSelector';
import { MatchImageDialog } from './ResultImageDialog';
import type { ChosenPerson } from './ResultPanel';
import { ShareTargets } from './ShareTargets';

/** Two people from the same photo. Everything here follows from their two animals, not from their faces or their relationship. */
export function MatchResult({ people, photo, indexes, onGender }: { people: [ChosenPerson, ChosenPerson]; photo: HTMLCanvasElement; indexes: [number, number]; onGender: (gender: Gender, index: number) => void }) {
  const [imageOpen, setImageOpen] = useState(false);
  const pair = people.map(({ gender, scores }) => ({ animal: getAnimal(scores[0].id), gender })) as [Character, Character];
  const [first, second] = pair.map(({ animal }) => animal);
  const match = matchAnimals(first.id, second.id);
  const gifts = first.id === second.id ? [first] : [first, second];
  return <div className="match-result" data-testid="match-result">
    <div className="match-hero">
      {pair.map(({ animal, gender }, index) => <figure key={index}><CharacterImage animal={animal} gender={gender} eager sizes="(max-width: 700px) 46vw, 300px" /><figcaption><img src={people[index].thumbnail} alt="" width={64} height={64} /><span><small>{indexes[index] + 1}번</small>{animal.name}</span></figcaption></figure>)}
      <p className="match-score"><small>궁합</small><strong>{match.score}<span>점</span></strong></p>
    </div>
    <div className="match-genders">
      <p>어울리는 캐릭터를 골랐어요. 바꿀 수 있어요.</p>
      {indexes.map((person, index) => <GenderSelector key={person} value={pair[index].gender} onChange={(gender) => onGender(gender, person)} compact label={`${person + 1}번 캐릭터 성별`} />)}
    </div>
    <div className="match-copy">
      <h3><small>{first.name} × {second.name}</small>{match.title}</h3>
      <dl>
        <div><dt>잘 맞는 점</dt><dd><p>{match.good}</p><ul>{gifts.map((animal) => <li key={animal.id}><b>{animal.name}이 주는</b> {animalGift(animal.id)}</li>)}</ul></dd></div>
        <div><dt>조심할 점</dt><dd>{match.caution}</dd></div>
        <div><dt>이렇게 해 보세요</dt><dd>{match.tip}</dd></div>
      </dl>
      <p className="subtle-note">동물상 조합마다 정해 둔 재미용 점수예요. 실제 성격이나 관계를 판단하지 않아요.</p>
    </div>
    <section className="share-result" aria-labelledby="match-share-heading">
      <img src={`${import.meta.env.BASE_URL}${matchCardPath(pair)}`} width={CARD_WIDTH} height={CARD_HEIGHT} alt={`${matchTitle(pair)} 공유 카드 미리보기`} />
      <div className="share-copy">
        <h4 id="match-share-heading">우리 궁합 {match.score}점! 함께 찍은 친구에게 알려 주세요</h4>
        <p>링크를 공유하면 이 카드가 보여요. 두 사람의 사진은 들어가지 않아요.</p>
        <ShareTargets key={matchPagePath(pair)} path={matchPagePath(pair)} cardPath={matchCardPath(pair)} title={matchTitle(pair)} text={matchText(pair)} description={match.title} metric="match-share" from={FROM_MATCH} start="우리 궁합도 보기" />
        <button type="button" className="button button-primary make-image" onClick={() => setImageOpen(true)}><ImageDown size={18} />궁합 이미지 만들기</button>
      </div>
      {imageOpen && <MatchImageDialog people={[{ ...pair[0], photo: { canvas: photo, face: people[0].box, other: people[1].box } }, { ...pair[1], photo: { canvas: photo, face: people[1].box, other: people[0].box } }]} onClose={() => setImageOpen(false)} />}
    </section>
  </div>;
}
