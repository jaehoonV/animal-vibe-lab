import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { ANIMALS, GENDER_LABEL, type Animal, type Gender } from '../data/animals';
import { CharacterImage } from './CharacterImage';
import { GenderSelector } from './GenderSelector';
import { AppearanceSummary } from './AppearanceSummary';

export function Encyclopedia({ gender, onGender }: { gender: Gender; onGender: (gender: Gender) => void }) {
  const [selected, setSelected] = useState<Animal | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (selected) dialogRef.current?.showModal(); }, [selected]);
  const close = () => { dialogRef.current?.close(); setSelected(null); };
  return <section id="collection" className="collection-section section-anchor">
    <div className="section-heading"><div><span className="eyebrow">THE VIBE COLLECTION</span><h2>{ANIMALS.length}가지 모습, 저마다의 매력<span className="heading-dot">.</span></h2><p>어떤 분위기가 나를 닮았을까요? 캐릭터를 눌러 만나 보세요.</p></div><GenderSelector value={gender} onChange={onGender} compact label="도감 캐릭터 성별" /></div>
    <div className="animal-grid">{ANIMALS.map((animal, index) => <button className="animal-card" key={animal.id} onClick={() => setSelected(animal)} aria-label={`${animal.name} ${GENDER_LABEL[gender]} 자세히 보기`}>
      <div className="animal-card-art"><CharacterImage animal={animal} gender={gender} /><span className="animal-number">{String(index + 1).padStart(2, '0')}</span><span className="animal-open"><ArrowUpRight size={17} /></span></div>
      <div className="animal-card-copy"><div><h3>{animal.name}</h3><span>{animal.english}</span></div><span className="animal-mini-emoji" aria-hidden="true">{animal.emoji}</span></div><p>{animal.appearance[0]}</p>
    </button>)}</div>
    <dialog ref={dialogRef} className="animal-dialog" onCancel={() => setSelected(null)} onClick={(event) => { if (event.target === event.currentTarget) close(); }} aria-labelledby="dialog-animal-title">
      {selected && <div className="dialog-content"><button className="icon-button dialog-close" onClick={close} aria-label="도감 상세 닫기"><X size={20} /></button><CharacterImage animal={selected} gender={gender} eager sizes="(max-width: 700px) calc(100vw - 42px), 340px" /><div className="dialog-copy"><div className="dialog-top"><span className="eyebrow">{selected.english} TYPE</span><GenderSelector value={gender} onChange={onGender} compact label="상세 캐릭터 성별" /></div><p>{selected.headline}</p><h2 id="dialog-animal-title">{selected.emoji} {selected.name}</h2><p className="dialog-gender-copy">{selected.copy[gender]}</p><AppearanceSummary points={selected.appearance} /><ul className="trait-list">{selected.traits.map((trait, index) => <li key={trait}><span>0{index + 1}</span>{trait}</li>)}</ul><small>성격 설명은 재미를 위한 캐릭터 설정입니다.</small></div></div>}
    </dialog>
  </section>;
}
