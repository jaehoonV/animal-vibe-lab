import { useEffect, useRef, useState } from 'react';
import { Download, LoaderCircle, Share2, X } from 'lucide-react';
import { getAnimal, type Animal, type Gender } from '../data/animals';
import type { AnimalScore } from '../lib/scoring';
import { createMatchImage, createResultImage, RESULT_IMAGE_HEIGHT, RESULT_IMAGE_WIDTH, type Box, type MatchImagePerson } from '../lib/result-image';
import { canShareFile, isInAppBrowser, kakaoExternalUrl, saveMethod, shareFile } from '../lib/share';
import { encodeHandoff, encodeMatchHandoff, packPhoto, packPhotos } from '../lib/handoff';

const readDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(new Error('이미지를 만들지 못했어요. 다시 시도해 주세요.'));
  reader.readAsDataURL(blob);
});

interface ImageDialogProps {
  title: string; alt: string; fileName: string; hasPhoto: boolean; photoLabel: string; photoNotice: string;
  /** Read again only when the photo choice changes: what the image shows cannot change behind an open dialog. */
  create: (withPhoto: boolean) => Promise<Blob>;
  /** The link fragment that lets the phone's own browser make the same image. */
  handoff: (withPhoto: boolean) => string;
  autoSave?: boolean; onClose: () => void;
}
function ImageDialog({ title, alt, fileName, hasPhoto, photoLabel, photoNotice, create, handoff, autoSave = false, onClose }: ImageDialogProps) {
  const method = saveMethod(navigator.userAgent);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [includePhoto, setIncludePhoto] = useState(hasPhoto);
  const [result, setResult] = useState<{ file: File; url: string; saveUrl: string } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { const dialog = dialogRef.current; if (dialog && !dialog.open) dialog.showModal(); }, []);
  useEffect(() => {
    let active = true, url = '';
    setResult(null); setMessage(''); setError('');
    create(includePhoto).then(async (blob) => {
      const dataUrl = method === 'data-url' ? await readDataUrl(blob) : null;
      if (!active) return;
      url = URL.createObjectURL(blob);
      let saveUrl = dataUrl ?? url;
      if (method === 'handoff') {
        saveUrl = kakaoExternalUrl(navigator.userAgent, new URL(import.meta.env.BASE_URL, window.location.href).href + handoff(includePhoto)) ?? url;
      }
      setResult({ file: new File([blob], fileName, { type: 'image/jpeg' }), url, saveUrl });
    }, (cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '이미지를 만들지 못했어요. 다시 시도해 주세요.'); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [includePhoto, method]);

  // A result handed over from KakaoTalk saves itself once; the button stays for browsers that block this.
  const saveLink = useRef<HTMLAnchorElement>(null);
  const autoSavePending = useRef(autoSave);
  useEffect(() => {
    if (!result || !autoSavePending.current || !saveLink.current) return;
    autoSavePending.current = false;
    saveLink.current.click();
    setMessage('이미지를 자동으로 저장했어요.\n저장되지 않았다면 이미지 저장을 눌러 주세요.');
  }, [result]);

  const inApp = isInAppBrowser(navigator.userAgent);
  const shareable = result !== null && canShareFile(result.file);
  const share = async () => { if (result && await shareFile(result.file) === 'failed') setMessage('공유 창을 열지 못했어요.\n이미지를 저장한 뒤 올려 주세요.'); };
  const saved = () => setMessage(inApp ? '저장되지 않았다면 위 이미지를 길게 눌러 저장해 주세요.' : '이미지를 저장했어요.\n다운로드한 파일을 확인해 주세요.');
  return <dialog ref={dialogRef} className="animal-dialog image-dialog" aria-labelledby="image-dialog-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) dialogRef.current?.close(); }}>
    <div className="image-dialog-content">
      <button type="button" className="icon-button dialog-close" onClick={() => dialogRef.current?.close()} aria-label="결과 이미지 닫기"><X size={20} /></button>
      <div className="image-preview" aria-busy={!result && !error}>
        {result ? <img src={result.url} width={RESULT_IMAGE_WIDTH} height={RESULT_IMAGE_HEIGHT} alt={alt} /> : error ? <p role="alert">{error}</p> : <p role="status"><LoaderCircle className="spin" size={18} />이미지를 만들고 있어요</p>}
      </div>
      <div className="image-dialog-copy">
        <h2 id="image-dialog-title">{title}</h2>
        {hasPhoto && <label className="photo-toggle"><input type="checkbox" checked={includePhoto} onChange={(event) => setIncludePhoto(event.target.checked)} />{photoLabel}</label>}
        <p>{includePhoto ? photoNotice : '캐릭터만 들어간 이미지예요.'}{'\n이미지는 이 기기에서만 만들어요.'}</p>
        <div className="image-actions">
          {!result ? <button type="button" className="button button-primary" disabled><Download size={17} />이미지 저장</button>
            : method === 'handoff' ? <a className="button button-primary" href={result.saveUrl}><Download size={17} />이미지 저장</a>
              : <a ref={saveLink} className="button button-primary" href={result.saveUrl} download={result.file.name} onClick={saved}><Download size={17} />이미지 저장</a>}
          {shareable && <button type="button" className="button button-light" onClick={share}><Share2 size={17} />이미지 공유</button>}
        </div>
        <p className="share-status" role="status">{message}</p>
        {method === 'handoff' && <p>휴대폰 브라우저가 열리면서 자동으로 저장돼요.{includePhoto && '\n사진은 서버에 올리지 않아요.\n휴대폰 브라우저 방문 기록에는 남을 수 있어요.'}</p>}
      </div>
    </div>
  </dialog>;
}

interface Props { animal: Animal; gender: Gender; scores: AnimalScore[]; photo: HTMLCanvasElement | null; face: Box | null; autoSave?: boolean; onClose: () => void }
export function ResultImageDialog({ animal, gender, scores, photo, face, autoSave, onClose }: Props) {
  const top = scores.slice(0, 3).map((score) => ({ score, animal: getAnimal(score.id) }));
  return <ImageDialog title="내 결과 이미지" alt={`내 얼굴상은 ${animal.name} 결과 이미지`} fileName={`animal-vibe-${animal.id}.jpg`}
    hasPhoto={photo !== null} photoLabel="내 사진 넣기" photoNotice="이미지를 받는 사람에게 내 사진이 보여요."
    create={(withPhoto) => createResultImage({ animal, gender, top, photo: withPhoto && photo ? { canvas: photo, face } : null })}
    handoff={(withPhoto) => encodeHandoff({ animal: animal.id, gender, scores, photo: withPhoto && photo ? packPhoto(photo, face) : null })}
    autoSave={autoSave} onClose={onClose} />;
}

export function MatchImageDialog({ people, autoSave, onClose }: { people: [MatchImagePerson, MatchImagePerson]; autoSave?: boolean; onClose: () => void }) {
  const [first, second] = people;
  const shown = (withPhoto: boolean): typeof people => withPhoto ? people : [{ ...first, photo: null }, { ...second, photo: null }];
  return <ImageDialog title="우리 궁합 이미지" alt={`${first.animal.name} × ${second.animal.name} 궁합 결과 이미지`} fileName={`animal-vibe-match-${first.animal.id}-${second.animal.id}.jpg`}
    hasPhoto={people.every(({ photo }) => photo)} photoLabel="두 사람의 사진 넣기" photoNotice="이미지를 받는 사람에게 두 사람의 얼굴이 보여요. 함께 찍은 사람에게 먼저 물어봐 주세요."
    create={(withPhoto) => createMatchImage(shown(withPhoto))}
    handoff={(withPhoto) => {
      const photos = withPhoto && first.photo && second.photo ? packPhotos([first.photo, second.photo]) : [null, null];
      return encodeMatchHandoff([{ animal: first.animal.id, gender: first.gender, photo: photos[0] }, { animal: second.animal.id, gender: second.gender, photo: photos[1] }]);
    }}
    autoSave={autoSave} onClose={onClose} />;
}
