import { useRef, useState, type DragEvent } from 'react';
import { ArrowRight, ImagePlus, LockKeyhole, ScanFace, Check, X, LoaderCircle, AlertCircle } from 'lucide-react';
import type { Gender } from '../data/animals';
import type { PreparedImage } from '../lib/image';
import { GenderSelector } from './GenderSelector';
import { FaceScan } from './FaceScan';
import { InAppNotice } from './InAppNotice';
import type { FaceScanData } from '../lib/scan-geometry';
import type { ScanPhase } from '../lib/analysis-session';

export type AnalysisStage = 'idle' | 'preparing' | 'loading' | 'analyzing';
const STAGE_LABEL = { idle: '내 동물상 분석하기', preparing: '사진을 준비하고 있어요', loading: '로컬 분석 모델을 불러오는 중', analyzing: '얼굴의 비율과 분위기를 살펴보는 중' };
interface Props {
  gender: Gender | null; onGender: (gender: Gender) => void;
  image: PreparedImage | null; onFile: (file: File) => void; onClear: () => void;
  stage: AnalysisStage; error: string | null; onAnalyze: () => void;
  scan: FaceScanData | null; scanPhase: ScanPhase;
}
export function UploadPanel({ gender, onGender, image, onFile, onClear, stage, error, onAnalyze, scan, scanPhase }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);
  const busy = stage !== 'idle';
  const scanning = stage === 'loading' || stage === 'analyzing';
  const handleDrop = (event: DragEvent) => {
    event.preventDefault(); dragDepth.current = 0; setIsDragging(false);
    if (event.dataTransfer.files[0]) onFile(event.dataTransfer.files[0]);
  };
  return <div className="upload-panel" aria-busy={stage === 'preparing'}>
    <InAppNotice>휴대폰 브라우저로 열면 이미지를 저장하고 공유하기 더 편해요.</InAppNotice>
    <div className="upload-grid">
      <div className="gender-step">
        <div className="step-label"><span>01</span> 캐릭터 성별을 골라 주세요</div>
        <p className="step-description">나와 닮은 캐릭터를 만나기 위한 첫 단계</p>
        <GenderSelector value={gender} onChange={onGender} disabled={busy} />
        <div className="photo-tip"><ScanFace size={23} strokeWidth={1.4} /><div><strong>이런 사진이면 더 좋아요</strong><p>얼굴이 잘 보이는 밝은 정면 사진<br />안경과 마스크 없이, 한 명만 나오게</p></div></div>
      </div>
      <div className="photo-step">
        <div className="step-label"><span>02</span> 얼굴 사진을 올려 주세요</div>
        <input ref={inputRef} id="photo-upload" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="얼굴 사진 파일 선택" disabled={stage === 'preparing'}
          onChange={(event) => { const file = event.target.files?.[0]; if (file) onFile(file); event.target.value = ''; }} />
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
