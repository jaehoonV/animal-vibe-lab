import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, ScanFace } from 'lucide-react';
import { SCAN_PHASES, type ScanPhase } from '../lib/analysis-session';
import { scanFaceBox, scanRegionGeometry, SCAN_REGIONS, zoomToFace, type FaceScanData, type ScanRegion } from '../lib/scan-geometry';
import type { Measurements } from '../lib/geometry';
import type { PreparedImage } from '../lib/image';

/** `anchor` is the landmark a value points at; the values are the same ones listed with the result. */
const REGION: Record<ScanRegion, { short: string; name: string; value: (m: Measurements) => string; anchor: number; side: 'left' | 'right' }> = {
  outline: { short: '얼굴 윤곽', name: '얼굴 세로/가로', value: (m) => m.faceAspect.toFixed(2), anchor: 127, side: 'left' },
  eyes: { short: '눈매', name: '눈꼬리 각도', value: (m) => `${m.eyeTilt.toFixed(1)}°`, anchor: 263, side: 'right' },
  nose: { short: '코', name: '코/얼굴 길이', value: (m) => m.noseLength.toFixed(2), anchor: 98, side: 'left' },
  mouth: { short: '입', name: '입/얼굴 너비', value: (m) => m.mouthRatio.toFixed(2), anchor: 291, side: 'right' },
};
const phaseIndex = (phase: ScanPhase) => SCAN_PHASES.findIndex(({ id }) => id === phase);

export function FaceScan({ image, data, phase }: { image: PreparedImage; data: readonly FaceScanData[] | null; phase: ScanPhase }) {
  const { width, height } = image.canvas;
  const portrait = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(1.35);
  useLayoutEffect(() => { const box = portrait.current; if (box?.clientHeight) setAspect(box.clientWidth / box.clientHeight); }, []);
  /** The visible area in photo pixels: the whole photo plus the bars beside it. */
  const view = useMemo(() => { const visible = Math.max(height, width / aspect); return { width: visible * aspect, height: visible }; }, [width, height, aspect]);
  const faces = useMemo(() => (data ?? []).map((face) => ({
    box: scanFaceBox(face, width, height), mesh: scanRegionGeometry(face, 'mesh', width, height).paths.join(''),
    regions: SCAN_REGIONS.map((id) => ({ id, ...scanRegionGeometry(face, id, width, height) })),
  })), [data, width, height]);
  // Zooming and values only suit one person; a group stays fully visible.
  const single = data?.length === 1 ? data[0] : null;
  const zoom = zoomToFace(single ? faces[0].box : null, width, height, view);
  const current = data ? phaseIndex(phase) : -1;
  const state = (region: ScanRegion) => phase === 'done' || current > phaseIndex(region) ? 'seen' : current === phaseIndex(region) ? 'active' : '';
  const dot = view.height * (faces.length > 2 ? 0.002 : 0.0045) / zoom.scale;
  const toScreen = (value: number, size: number, visible: number) => ((value - size / 2) / visible + 0.5) * 100;
  const values = single ? SCAN_REGIONS.flatMap((id) => {
    const point = single.landmarks[REGION[id].anchor];
    if (!state(id) || !point) return [];
    return [{ ...REGION[id], id, text: REGION[id].value(single.measurements), x: toScreen(point.x * width * zoom.scale + zoom.x, width, view.width), y: Math.min(90, Math.max(18, toScreen(point.y * height * zoom.scale + zoom.y, height, view.height))) }];
  }) : [];
  return <figure className={`face-scan ${faces.length > 1 ? 'group' : ''}`} data-testid="face-scan" data-phase={phase} data-detected={!!data}>
    <div className="scan-portrait" aria-busy="true" ref={portrait}>
      <svg className="scan-stage" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="얼굴 부위를 분석 중인 업로드 사진">
        <g className="scan-camera" style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` }}>
          <image href={image.preview} width={width} height={height} />
          {data && <rect className="scan-shade" x={-width} y={-height} width={width * 3} height={height * 3} />}
          {!data && <g className="scan-search"><rect width={width} height={height * 0.1} /><line x1="0" y1={height * 0.1} x2={width} y2={height * 0.1} vectorEffect="non-scaling-stroke" /></g>}
          {faces.map(({ box, mesh, regions }, index) => <g key={index}>
            <path className="scan-mesh" d={mesh} vectorEffect="non-scaling-stroke" />
            {box && <>
              <path className="scan-corners" d={corners(box.x - box.width * 0.14, box.y - box.height * 0.1, box.width * 1.28, box.height * 1.2)} vectorEffect="non-scaling-stroke" />
              <g className="scan-sweep" style={{ '--face-height': `${box.height}px` } as CSSProperties}><rect x={box.x - box.width * 0.14} y={box.y - box.height * 0.16} width={box.width * 1.28} height={box.height * 0.16} /><line x1={box.x - box.width * 0.14} y1={box.y} x2={box.x + box.width * 1.14} y2={box.y} vectorEffect="non-scaling-stroke" /></g>
            </>}
            {regions.map(({ id, paths, points }) => <g key={id} data-region={id} className={`scan-region ${state(id)}`}>
              {paths.map((path, line) => <path key={line} d={path} pathLength={1} vectorEffect="non-scaling-stroke" />)}
              {points.map((point, spot) => <circle key={spot} cx={point.x} cy={point.y} r={dot} />)}
            </g>)}
          </g>)}
        </g>
      </svg>
      <div className="scan-values" aria-hidden="true">{values.map(({ id, name, text, side, x, y }) => <div key={id} className={`scan-value ${side}`} style={{ top: `${y}%`, [side === 'left' ? 'right' : 'left']: `${Math.min(85, side === 'left' ? 100 - x : x)}%` }}><i /><span><small>{name}</small>{text}</span></div>)}</div>
      <span className="scan-label"><ScanFace size={13} />LOCAL FACE SCAN</span>
    </div>
    <figcaption className="scan-feedback">
      <p role="status" aria-live="polite" aria-atomic="true">{data ? (data.length > 1 ? `${data.length}명 · ` : '') + SCAN_PHASES[current].label : '사진에서 얼굴 위치를 찾는 중…'}</p>
      <div className="scan-steps" aria-hidden="true">{SCAN_REGIONS.map((id) => <span key={id} className={state(id) && 'active'}>{state(id) === 'seen' ? <Check size={10} /> : <i />}{REGION[id].short}</span>)}</div>
      <small>사진은 기기 안에서만 분석돼요</small>
    </figcaption>
  </figure>;
}

/** Four corner marks around a face. */
function corners(x: number, y: number, width: number, height: number): string {
  const size = Math.min(width, height) * 0.16, right = x + width, bottom = y + height;
  return `M${x} ${y + size}V${y}H${x + size}M${right - size} ${y}H${right}V${y + size}M${right} ${bottom - size}V${bottom}H${right - size}M${x + size} ${bottom}H${x}V${bottom - size}`;
}
