import type { Animal } from '../data/animals';

export function AppearanceSummary({ points }: { points: Animal['appearance'] }) {
  return <div className="appearance-summary"><span>외형 포인트</span><p>{points.join(' · ')}</p></div>;
}
