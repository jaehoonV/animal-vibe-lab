import { Mars, Venus, Check } from 'lucide-react';
import { GENDER_LABEL, type Gender } from '../data/animals';

interface Props { value: Gender | null; onChange: (gender: Gender) => void; compact?: boolean; label?: string; disabled?: boolean }
export function GenderSelector({ value, onChange, compact = false, label = '캐릭터 성별', disabled = false }: Props) {
  return <div className={compact ? 'gender-toggle' : 'gender-options'} role="radiogroup" aria-label={label}>
    {(['male', 'female'] as const).map((gender) => {
      const Icon = gender === 'male' ? Mars : Venus;
      return <button key={gender} type="button" role="radio" aria-checked={value === gender} disabled={disabled}
        className={value === gender ? 'selected' : ''} onClick={() => onChange(gender)}>
        <Icon size={compact ? 15 : 25} strokeWidth={1.7} />
        <span>{GENDER_LABEL[gender]}</span>
        {!compact && <span className="radio-check">{value === gender && <Check size={11} />}</span>}
      </button>;
    })}
  </div>;
}
