import { useEffect, useState } from 'react';
import { getAnimal } from '../data/animals';
import { takeHandoff, unpackPhoto, type Handoff, type MatchHandoff } from '../lib/handoff';
import { MatchImageDialog, ResultImageDialog } from './ResultImageDialog';

const linkedPhotos = (handoff: Handoff | MatchHandoff | null) => (Array.isArray(handoff) ? handoff : handoff ? [handoff] : []).flatMap(({ photo }) => photo ?? []);

let pendingHandoff = takeHandoff();
/** Shows a result handed over from KakaoTalk so it can be saved here. Renders nothing on a normal visit. */
export function HandoffResult() {
  const [handoff, setHandoff] = useState(pendingHandoff);
  const [photos, setPhotos] = useState<HTMLCanvasElement[] | null>(() => linkedPhotos(handoff).length ? null : []);
  useEffect(() => {
    pendingHandoff = null;
    if (!handoff || photos) return;
    let active = true;
    Promise.all(linkedPhotos(handoff).map(unpackPhoto)).then((canvases) => {
      if (!active) return;
      setPhotos(canvases);
      // The encoded photos are no longer needed once they are drawn.
      setHandoff(Array.isArray(handoff) ? [{ ...handoff[0], photo: null }, { ...handoff[1], photo: null }] : { ...handoff, photo: null });
    }, () => { if (active) setHandoff(null); });
    return () => { active = false; };
  }, []);
  if (!handoff || !photos) return null;
  const close = () => { setHandoff(null); setPhotos([]); };
  if (!Array.isArray(handoff)) return <ResultImageDialog animal={getAnimal(handoff.animal)} gender={handoff.gender} scores={handoff.scores} photo={photos[0] ?? null} face={null} autoSave onClose={close} />;
  const person = (index: 0 | 1) => ({ animal: getAnimal(handoff[index].animal), gender: handoff[index].gender, photo: photos[index] ? { canvas: photos[index], face: null, other: null } : null });
  return <MatchImageDialog people={[person(0), person(1)]} autoSave onClose={close} />;
}
