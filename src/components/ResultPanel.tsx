import { useState } from 'react';
import { ArrowUpRight, HeartHandshake, RotateCcw, ScanFace, Sparkles } from 'lucide-react';
import { ANIMALS, getAnimal, GENDER_LABEL, type Gender } from '../data/animals';
import type { FaceResult } from '../lib/face-landmarker';
import type { AnimalScore } from '../lib/scoring';
import { CharacterImage } from './CharacterImage';
import { GenderAsk } from './GenderAsk';
import { GenderSelector } from './GenderSelector';
import { AppearanceSummary } from './AppearanceSummary';
import { ShareResult } from './ShareResult';
import { MatchResult } from './MatchResult';
import { countEvent } from '../lib/metrics';
import type { PreparedImage } from '../lib/image';

export interface PersonResult extends FaceResult { thumbnail: string; scores: AnimalScore[] }
/** A person whose character is known, picked from the photo or by hand. */
export type ChosenPerson = PersonResult & { gender: Gender };
const isChosen = (person: PersonResult): person is ChosenPerson => person.gender !== null;
export function ResultPanel({ people, selected, onSelect, onGender, image, onReset }: {
  people: readonly PersonResult[]; selected: number; onSelect: (index: number) => void;
  onGender: (gender: Gender, index?: number) => void; image: PreparedImage; onReset: () => void;
}) {
  /** The two people being compared, or null while looking at one person. */
  const [pair, setPair] = useState<[number, number] | null>(null);
  const openMatch = () => { setPair([0, 1]); countEvent('match-view'); };
  // With three or more people, picking someone new replaces the person picked first.
  const pick = (index: number) => { if (!pair) onSelect(index); else if (!pair.includes(index)) setPair([pair[1], index]); };
  const { gender, scores, measurements, box, thumbnail } = people[selected];
  const group = people.length > 1;
  const winner = getAnimal(scores[0].id);
  const matched = pair?.map((index) => people[index]).filter(isChosen) ?? [];
  /** Nothing is shown for someone until their character is known. */
  const unanswered = (pair ?? [selected]).find((index) => !isChosen(people[index]));
  return <div className="result-panel" data-testid="result-panel">
    <div className="result-topline"><span><Sparkles size={15} />{group ? `${people.length}명의 분위기를 찾았어요` : '당신만의 분위기를 찾았어요'}</span>{!pair && gender && <GenderSelector value={gender} onChange={onGender} compact label="결과 캐릭터 성별" />}</div>
    {!pair && gender && <p className="gender-note">어울리는 캐릭터를 골랐어요. 남자·여자 버튼으로 바꿀 수 있어요.</p>}
    {group && <div className="people-picker" role="group" aria-label={pair ? '궁합을 볼 두 사람 선택' : '결과를 볼 사람 선택'}>{people.map((person, index) => { const animal = getAnimal(person.scores[0].id); const active = pair ? pair.includes(index) : index === selected; return <button type="button" key={index} className={active ? 'selected' : ''} aria-pressed={active} onClick={() => pick(index)}><img src={person.thumbnail} alt="" width={64} height={64} /><span>{index + 1}번</span><strong>{animal.emoji} {animal.name}</strong></button>; })}</div>}
    {group && <div className="match-switch">{pair
      ? <>{people.length > 2 && <p>궁합을 볼 두 사람을 위에서 골라 주세요.</p>}<button type="button" className="button button-light" onClick={() => setPair(null)}>한 명씩 결과 보기</button></>
      : <button type="button" className="button button-primary" onClick={openMatch}><HeartHandshake size={18} />{people.length > 2 ? '두 사람 골라 궁합 보기' : '두 사람의 궁합 보기'}</button>}</div>}
    {unanswered !== undefined && <GenderAsk key={unanswered} number={group ? unanswered + 1 : null} thumbnail={people[unanswered].thumbnail} onGender={(next) => onGender(next, unanswered)} />}
    {pair && matched.length === 2 && <MatchResult key={pair.join('-')} people={[matched[0], matched[1]]} photo={image.canvas} indexes={pair} onGender={onGender} />}
    {!pair && gender && <>
    <div className="result-grid">
      <div className="result-art"><CharacterImage animal={winner} gender={gender} eager sizes="(max-width: 700px) calc(100vw - 80px), 500px" /><span className="result-animal-sticker">{winner.emoji}</span><div className="result-photo"><img src={group ? thumbnail : image.preview} alt={group ? `${selected + 1}번 얼굴` : '내가 선택한 분석 사진'} /><span>MY PHOTO</span></div><span className="art-serial">VIBE NO. {String(ANIMALS.findIndex((animal) => animal.id === winner.id) + 1).padStart(2, '0')}</span></div>
      <div className="result-copy"><div className="eyebrow">YOUR ANIMAL VIBE · {GENDER_LABEL[gender]} 캐릭터</div><h3><small>{group ? `${selected + 1}번 얼굴상은` : '내 얼굴상은'}</small>{winner.name}<span>{winner.english} TYPE</span></h3><p className="result-headline">{winner.headline}</p><div className="result-tags">{winner.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div><AppearanceSummary points={winner.appearance} /><ul className="trait-list">{winner.traits.map((trait, i) => <li key={trait}><span>0{i + 1}</span>{trait}</li>)}</ul></div>
    </div>
    <ShareResult key={`${selected}-${winner.id}-${gender}`} animal={winner} gender={gender} scores={scores} photo={image.canvas} face={box} />
    <div className="result-details">
      <div className="distribution"><h4>내 얼굴 속 {ANIMALS.length}가지 분위기 <span>유사도 분포</span></h4><div className="score-list">{scores.map((score, index) => { const animal = getAnimal(score.id); return <div key={score.id} className={`score-row ${index === 0 ? 'top-score' : ''}`}><span className="score-animal">{animal.emoji} {animal.name}</span><span className="score-track"><span style={{ width: `${score.percent}%`, background: index === 0 ? '#805bd1' : '#d6caeb' }} /></span><span className="score-percent">{score.percent.toFixed(1)}%</span></div>; })}</div><p className="subtle-note">비율 기반 프로필 간 상대 유사도이며, 진단 확률이나 정확도가 아니에요.</p></div>
      <div className="measurements"><h4><ScanFace size={17} /> 이렇게 살펴봤어요</h4><dl><div><dt>눈꼬리 각도</dt><dd>{measurements.eyeTilt.toFixed(1)}°</dd></div><div><dt>눈 세로 / 가로</dt><dd>{measurements.eyeAspect.toFixed(3)}</dd></div><div><dt>얼굴 세로 / 가로</dt><dd>{measurements.faceAspect.toFixed(3)}</dd></div><div><dt>턱 너비 / 얼굴 너비</dt><dd>{measurements.jawRatio.toFixed(3)}</dd></div><div><dt>입 너비 / 얼굴 너비</dt><dd>{measurements.mouthRatio.toFixed(3)}</dd></div><div><dt>눈 사이 / 얼굴 너비</dt><dd>{measurements.eyeSpacing.toFixed(3)}</dd></div><div><dt>코 길이 / 얼굴 길이</dt><dd>{measurements.noseLength.toFixed(3)}</dd></div><div><dt>눈썹 모양 (폭 / 얼굴 길이)</dt><dd>{measurements.browShape.toFixed(4)}</dd></div><div><dt>눈썹 기울기</dt><dd>{measurements.browSlope.toFixed(1)}°</dd></div><div><dt>보정한 미소 정도</dt><dd>{Math.round(measurements.smile * 100)}%</dd></div><div><dt>보정한 고개 기울기</dt><dd>{measurements.roll.toFixed(1)}°</dd></div></dl><p className="subtle-note">위 비율은 측정값이며, 점수는 고개 방향과 미소의 영향을 줄여 비교했어요. 큰 표정·옆모습·조명에 따라 결과가 달라질 수 있어요.</p></div>
    </div>
    {!group && <p className="match-hint"><HeartHandshake size={17} />둘이 함께 나온 사진을 올리면 동물상 궁합도 볼 수 있어요.</p>}
    </>}
    <div className="result-actions"><button className="button button-primary" onClick={onReset}><RotateCcw size={16} />다른 사진으로 다시하기</button><a className="button button-light" href="#collection">다른 동물상도 둘러보기<ArrowUpRight size={16} /></a></div>
  </div>;
}
