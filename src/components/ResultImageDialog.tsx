import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, LoaderCircle, Share2, X } from 'lucide-react';
import { getAnimal, type Animal, type Gender } from '../data/animals';
import type { AnimalScore } from '../lib/scoring';
import { createResultImage, RESULT_IMAGE_HEIGHT, RESULT_IMAGE_WIDTH, type Box } from '../lib/result-image';
import { appLink, canShareFile, isInAppBrowser, isPhone, kakaoExternalUrl, saveMethod, shareFile } from '../lib/share';
import { encodeHandoff, packPhoto } from '../lib/handoff';

const readDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(new Error('이미지를 만들지 못했어요. 다시 시도해 주세요.'));
  reader.readAsDataURL(blob);
});

interface Props { animal: Animal; gender: Gender; scores: AnimalScore[]; photo: HTMLCanvasElement | null; face: Box | null; forInstagram: boolean; autoSave?: boolean; onClose: () => void }
export function ResultImageDialog({ animal, gender, scores, photo, face, forInstagram, autoSave = false, onClose }: Props) {
  const method = saveMethod(navigator.userAgent);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [includePhoto, setIncludePhoto] = useState(photo !== null);
  const [result, setResult] = useState<{ file: File; url: string; saveUrl: string } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { const dialog = dialogRef.current; if (dialog && !dialog.open) dialog.showModal(); }, []);
  useEffect(() => {
    let active = true, url = '';
    setResult(null); setMessage(''); setError('');
    const top = scores.slice(0, 3).map((score) => ({ score, animal: getAnimal(score.id) }));
    createResultImage({ animal, gender, top, photo: includePhoto && photo ? { canvas: photo, face } : null }).then(async (blob) => {
      const dataUrl = method === 'data-url' ? await readDataUrl(blob) : null;
      if (!active) return;
      url = URL.createObjectURL(blob);
      let saveUrl = dataUrl ?? url;
      if (method === 'handoff') {
        const hash = encodeHandoff({ animal: animal.id, gender, scores, photo: includePhoto && photo ? packPhoto(photo, face) : null });
        saveUrl = kakaoExternalUrl(navigator.userAgent, new URL(import.meta.env.BASE_URL, window.location.href).href + hash) ?? url;
      }
      setResult({ file: new File([blob], `animal-vibe-${animal.id}.jpg`, { type: 'image/jpeg' }), url, saveUrl });
    }, (cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '이미지를 만들지 못했어요. 다시 시도해 주세요.'); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [animal, gender, scores, photo, face, includePhoto, method]);

  // A result handed over from KakaoTalk saves itself once; the button stays for browsers that block this.
  const saveLink = useRef<HTMLAnchorElement>(null);
  const autoSavePending = useRef(autoSave);
  useEffect(() => {
    if (!result || !autoSavePending.current || !saveLink.current) return;
    autoSavePending.current = false;
    saveLink.current.click();
    setMessage('이미지를 자동으로 저장했어요. 저장되지 않았다면 이미지 저장을 눌러 주세요.');
  }, [result]);

  const inApp = isInAppBrowser(navigator.userAgent);
  const shareable = result !== null && canShareFile(result.file);
  const share = async () => { if (result && await shareFile(result.file) === 'failed') setMessage('공유 창을 열지 못했어요. 이미지를 저장한 뒤 올려 주세요.'); };
  const saved = () => setMessage(inApp ? '저장되지 않았다면 위 이미지를 길게 눌러 저장해 주세요.' : '이미지를 저장했어요. 다운로드한 파일을 확인해 주세요.');
  return <dialog ref={dialogRef} className="animal-dialog image-dialog" aria-labelledby="image-dialog-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) dialogRef.current?.close(); }}>
    <div className="image-dialog-content">
      <button type="button" className="icon-button dialog-close" onClick={() => dialogRef.current?.close()} aria-label="결과 이미지 닫기"><X size={20} /></button>
      <div className="image-preview" aria-busy={!result && !error}>
        {result ? <img src={result.url} width={RESULT_IMAGE_WIDTH} height={RESULT_IMAGE_HEIGHT} alt={`내 얼굴상은 ${animal.name} 결과 이미지`} /> : error ? <p role="alert">{error}</p> : <p role="status"><LoaderCircle className="spin" size={18} />이미지를 만들고 있어요</p>}
      </div>
      <div className="image-dialog-copy">
        <h2 id="image-dialog-title">{forInstagram ? '인스타그램에 올리기' : '내 결과 이미지'}</h2>
        {forInstagram && <p>인스타그램은 링크 대신 이미지로 올려요. {shareable ? '이미지 공유를 누르고 인스타그램을 골라 주세요.' : '이미지를 저장한 뒤 인스타그램 앱에서 올려 주세요.'}</p>}
        {photo && <label className="photo-toggle"><input type="checkbox" checked={includePhoto} onChange={(event) => setIncludePhoto(event.target.checked)} />내 사진 넣기</label>}
        <p>{includePhoto ? '이미지를 받는 사람에게 내 사진이 보여요.' : '캐릭터만 들어간 이미지예요.'} 이미지는 이 기기에서만 만들어요.</p>
        <div className="image-actions">
          {!result ? <button type="button" className="button button-primary" disabled><Download size={17} />이미지 저장</button>
            : method === 'handoff' ? <a className="button button-primary" href={result.saveUrl}><ExternalLink size={17} />브라우저에서 이미지 저장</a>
              : <a ref={saveLink} className="button button-primary" href={result.saveUrl} download={result.file.name} onClick={saved}><Download size={17} />이미지 저장</a>}
          {shareable && <button type="button" className="button button-light" onClick={share}><Share2 size={17} />이미지 공유</button>}
        </div>
        <p className="share-status" role="status">{message}</p>
        {method === 'handoff' && <p>누르면 휴대폰 브라우저가 열리고 이미지가 자동으로 저장돼요.{includePhoto && ' 사진은 서버에 올리지 않고 링크에 담아 넘겨서, 휴대폰 브라우저 방문 기록에는 남을 수 있어요.'}</p>}
        {forInstagram && isPhone(navigator.userAgent) && <a className="instagram-open" href={appLink('instagram', 'https://www.instagram.com/', navigator.userAgent)}>저장했다면 인스타그램 열기<ExternalLink size={14} /></a>}
      </div>
    </div>
  </dialog>;
}
