import { useState, type CSSProperties } from 'react';
import { Mars, Venus, Sparkles } from 'lucide-react';
import { GENDER_LABEL, type Animal, type Gender } from '../data/animals';

export function CharacterImage({ animal, gender, className = '', eager = false, sizes = '(max-width: 700px) 50vw, 230px' }: { animal: Animal; gender: Gender; className?: string; eager?: boolean; sizes?: string }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const source = animal.images[gender];
  const GenderIcon = gender === 'male' ? Mars : Venus;
  return <div className={`character-image ${className}`} style={{ '--animal-color': animal.color, '--animal-bg': animal.background } as CSSProperties}>
    {failedSource !== source ? <img src={source} srcSet={animal.imageSrcSets[gender]} sizes={sizes} width={1086} height={1448} alt={`${animal.name} ${GENDER_LABEL[gender]} 캐릭터`} style={{ objectPosition: animal.imagePosition?.[gender] }} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailedSource(source)} />
      : <div className="character-fallback" role="img" aria-label={`${animal.name} ${GENDER_LABEL[gender]} 캐릭터 이미지 준비 중`}>
        <Sparkles className="fallback-sparkle" size={22} strokeWidth={1} />
        <span className="fallback-orbit" />
        <span className="fallback-animal" aria-hidden="true">{animal.emoji}</span>
        <span className="fallback-gender"><GenderIcon size={12} />{GENDER_LABEL[gender]} 캐릭터</span>
        <span className="fallback-note">새로운 모습을 준비하고 있어요</span>
      </div>}
  </div>;
}
