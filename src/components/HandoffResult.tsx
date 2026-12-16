import { useEffect, useState } from 'react';
import { getAnimal } from '../data/animals';
import { takeHandoff, unpackPhoto } from '../lib/handoff';
import { ResultImageDialog } from './ResultImageDialog';

let pendingHandoff = takeHandoff();
/** Shows a result handed over from KakaoTalk so it can be saved here. Renders nothing on a normal visit. */
export function HandoffResult() {
  const [handoff, setHandoff] = useState(pendingHandoff);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(!handoff?.photo);
  useEffect(() => {
    pendingHandoff = null;
    if (!handoff?.photo) return;
    let active = true;
    unpackPhoto(handoff.photo).then((canvas) => {
      if (active) {
        setPhoto(canvas); setReady(true);
        setHandoff((current) => current ? { ...current, photo: null } : null);
      }
    }, () => { if (active) setHandoff(null); });
    return () => { active = false; };
  }, []);
  return handoff && ready && <ResultImageDialog animal={getAnimal(handoff.animal)} gender={handoff.gender} scores={handoff.scores} photo={photo} face={null} forInstagram={false} autoSave onClose={() => { setHandoff(null); setPhoto(null); }} />;
}
