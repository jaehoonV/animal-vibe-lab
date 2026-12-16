import { useEffect, useState } from 'react';
import { getAnimal } from '../data/animals';
import { takeHandoff, unpackPhoto } from '../lib/handoff';
import { ResultImageDialog } from './ResultImageDialog';

const handoff = takeHandoff();
/** Shows a result handed over from KakaoTalk so it can be saved here. Renders nothing on a normal visit. */
export function HandoffResult() {
  const [open, setOpen] = useState(handoff !== null);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(!handoff?.photo);
  useEffect(() => {
    if (!handoff?.photo) return;
    let active = true;
    unpackPhoto(handoff.photo).then((canvas) => { if (active) setPhoto(canvas); }, () => undefined).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  return handoff && open && ready && <ResultImageDialog animal={getAnimal(handoff.animal)} gender={handoff.gender} scores={handoff.scores} photo={photo} face={null} forInstagram={false} autoSave onClose={() => setOpen(false)} />;
}
