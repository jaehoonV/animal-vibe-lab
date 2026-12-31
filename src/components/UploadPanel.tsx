import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ArrowRight, Camera, HeartHandshake, ImagePlus, LockKeyhole, ScanFace, Sparkles, Check, X, LoaderCircle, AlertCircle } from 'lucide-react';
import type { PreparedImage } from '../lib/image';
import { FaceScan } from './FaceScan';
import type { FaceScanData } from '../lib/scan-geometry';
import type { ScanPhase } from '../lib/analysis-session';
import { isAndroid, isPhone } from '../lib/share';

export type AnalysisStage = 'idle' | 'preparing' | 'loading' | 'analyzing';
const STAGE_LABEL = { idle: '내 동물상 분석하기', preparing: '사진을 준비하고 있어요', loading: '로컬 분석 모델을 불러오는 중', analyzing: '얼굴의 비율과 분위기를 살펴보는 중' };
/**
 * Some Android browsers treat a list of types as "any file" and offer a camcorder but no gallery, so they get one general type.
 * Others keep the list: it greys out unsupported files, and iPhones convert HEIC photos to JPEG because of it.
 */
const PHOTO_TYPES = isAndroid(navigator.userAgent) ? 'image/*' : 'image/jpeg,image/png,image/webp';
interface Props {
  image: PreparedImage | null; onFile: (file: File) => void; onClear: () => void;
  stage: AnalysisStage; error: string | null; onAnalyze: () => void;
  scan: readonly FaceScanData[] | null; scanPhase: ScanPhase;
}
export function UploadPanel({ image, onFile, onClear, stage, error, onAnalyze, scan, scanPhase }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);
  const busy = stage !== 'idle';
  const scanning = stage === 'loading' || stage === 'analyzing';
  const handleDrop = (event: DragEvent) => {
    event.preventDefault(); dragDepth.current = 0; setIsDragging(false);
    if (event.dataTransfer.files[0]) onFile(event.dataTransfer.files[0]);
  };
  const handlePick = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (file) onFile(file); event.target.value = ''; };
  return <div className="upload-panel" aria-busy={stage === 'preparing'}>
    <div className="upload-grid">
      <div className="photo-step">
        <div className="step-label">얼굴 사진을 올려 주세요</div>
        <input ref={inputRef} id="photo-upload" type="file" accept={PHOTO_TYPES} className="sr-only" aria-label="얼굴 사진 파일 선택" disabled={stage === 'preparing'}
          onChange={handlePick} />
        <div className={`dropzone ${isDragging ? 'dragging' : ''} ${image ? 'has-image' : ''} ${scanning ? 'is-scanning' : ''}`}
          onDragEnter={(e) => { e.preventDefault(); dragDepth.current++; setIsDragging(true); }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={(e) => { e.preventDefault(); if (--dragDepth.current <= 0) setIsDragging(false); }} onDrop={handleDrop}>
          {image ? <>
            {scanning ? <FaceScan image={image} data={scan} phase={scanPhase} /> : <img className="upload-preview" src={image.preview} alt="분석할 사진 미리보기" />}
            <div className="preview-info"><span className="ready-check">{scanning ? <><ScanFace size={13} />사진 분석 중</> : <><Check size={13} />사진 준비 완료</>}</span><strong>{image.filename}</strong><span>{image.originalWidth} × {image.originalHeight} → {image.canvas.width} × {image.canvas.height}</span>
              <button className="text-button" onClick={() => inputRef.current?.click()} disabled={stage === 'preparing'}>다른 사진 선택</button></div>
            <button className="icon-button remove-photo" onClick={onClear} aria-label={scanning ? '분석 취소' : '사진 지우기'} disabled={stage === 'preparing'}><X size={16} /></button>
          </> : <button className="dropzone-button" type="button" onClick={() => inputRef.current?.click()} disabled={busy}>
            <span className="upload-symbol"><ImagePlus size={28} strokeWidth={1.5} /></span>
            <strong>사진을 여기에 놓아 주세요</strong>
            <span>또는 <b>파일 선택하기 <ArrowRight size={13} /></b></span>
            <small>JPG, PNG, WEBP · 최대 15MB</small>
          </button>}
        </div>
        {/* Opens the phone's own camera app, so this page never needs camera permission. Computers ignore `capture`. */}
        {isPhone(navigator.userAgent) && !scanning && <>
          <input ref={cameraRef} id="photo-camera" type="file" accept="image/*" capture="user" className="sr-only" tabIndex={-1} aria-hidden="true" disabled={busy} onChange={handlePick} />
          <button type="button" className="button button-light camera-button" onClick={() => cameraRef.current?.click()} disabled={busy}><Camera size={18} />{image ? '다시 찍기' : '사진 찍기'}</button>
        </>}
      </div>
      <div className="tip-step">
        <div className="photo-tip"><ScanFace size={23} strokeWidth={1.4} /><div><strong>이런 사진이면 더 좋아요</strong><p>얼굴이 잘 보이는 밝은 정면 사진</p></div></div>
        <div className="photo-tip"><HeartHandshake size={23} strokeWidth={1.4} /><div><strong>둘이 함께 나온 사진이라면</strong><p>두 사람의 동물상 궁합도 볼 수 있어요</p></div></div>
        <div className="photo-tip"><Sparkles size={23} strokeWidth={1.4} /><div><strong>어울리는 캐릭터는 AI가 골라요</strong><p>남자·여자 캐릭터는 결과에서 바꿀 수 있어요</p></div></div>
      </div>
    </div>
    {error && <div className="error-message" role="alert"><AlertCircle size={18} /><span>{error}</span></div>}
    <div className="upload-bottom">
      <span className="privacy-note"><LockKeyhole size={15} /><span>사진은 이 브라우저 안에서만 분석돼요.</span></span>
      <button className="button button-primary analyze-button" onClick={onAnalyze} disabled={busy}>
        {busy ? <LoaderCircle className="spin" size={18} /> : <ScanFace size={18} />}
        <span role={busy ? 'status' : undefined}>{STAGE_LABEL[stage]}</span>{!busy && <ArrowRight size={17} />}
      </button>
    </div>
  </div>;
}
