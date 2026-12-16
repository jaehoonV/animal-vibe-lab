import { useMemo } from 'react';
import { Check, ScanFace } from 'lucide-react';
import { SCAN_PHASES, type ScanPhase } from '../lib/analysis-session';
import { scanRegionGeometry, type FaceScanData } from '../lib/scan-geometry';
import type { PreparedImage } from '../lib/image';

export function FaceScan({ image, data, phase }: { image: PreparedImage; data: readonly FaceScanData[] | null; phase: ScanPhase }) {
  const { width, height } = image.canvas;
  const regions = useMemo(() => data ? SCAN_PHASES.map((item) => ({ ...item, faces: data.map((face) => scanRegionGeometry(face, item.id, width, height)) })) : [], [data, width, height]);
  const current = SCAN_PHASES.findIndex((item) => item.id === phase);
  return <figure className="face-scan" data-testid="face-scan" data-phase={phase} data-detected={!!data}>
    <div className="scan-portrait" aria-busy="true">
      <img src={image.preview} alt="얼굴 부위를 분석 중인 업로드 사진" />
      <svg className="scan-overlay" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        {regions.map((region) => <g key={region.id} data-region={region.id} className={`scan-region ${region.id === phase ? 'active' : ''}`}>
          {region.faces.flatMap((face) => face.lines).map((line, index) => <line key={index} x1={line.start.x} y1={line.start.y} x2={line.end.x} y2={line.end.y} vectorEffect="non-scaling-stroke" />)}
          {region.faces.flatMap((face) => face.points).map((point, index) => <circle key={index} cx={point.x} cy={point.y} r={Math.max(width, height) * (data && data.length > 2 ? 0.002 : 0.0045)} />)}
        </g>)}
        <g className="scan-sweep"><rect x="0" y="0" width={width} height={height * 0.1} /><line x1="0" y1={height * 0.1} x2={width} y2={height * 0.1} vectorEffect="non-scaling-stroke" /></g>
      </svg>
      <span className="scan-label"><ScanFace size={13} />LOCAL FACE SCAN</span>
    </div>
    <figcaption className="scan-feedback">
      <p role="status" aria-live="polite" aria-atomic="true">{data ? (data.length > 1 ? `${data.length}명 · ` : '') + SCAN_PHASES[current].label : '사진에서 얼굴 위치를 찾는 중…'}</p>
      <div className="scan-steps" aria-hidden="true">{SCAN_PHASES.map((item, index) => <span key={item.id} className={index <= current && data ? 'active' : ''}>{index < current && data ? <Check size={10} /> : <i />}{item.short}</span>)}</div>
      <small>사진은 기기 안에서만 분석돼요</small>
    </figcaption>
  </figure>;
}
