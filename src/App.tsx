import { useEffect, useMemo, useRef, useState } from 'react';
import { PawPrint, ArrowDown, ArrowUpRight, Sparkles, ShieldCheck, ScanFace, Fingerprint, Heart, ChevronDown } from 'lucide-react';
import { ANIMALS, getAnimal, type Gender } from './data/animals';
import { CharacterImage } from './components/CharacterImage';
import { UploadPanel, type AnalysisStage } from './components/UploadPanel';
import { ResultPanel } from './components/ResultPanel';
import { Encyclopedia } from './components/Encyclopedia';
import { HandoffResult } from './components/HandoffResult';
import { prepareImage, type PreparedImage } from './lib/image';
import { analyzeFaces, type FaceResult } from './lib/face-landmarker';
import { faceThumbnail } from './lib/people';
import { scoreAnimals, withoutSmile } from './lib/scoring';
import { runScanAnalysis, type ScanPhase } from './lib/analysis-session';
import { countEvent, METRICS_ENABLED } from './lib/metrics';
import type { FaceScanData } from './lib/scan-geometry';

/** Identical copies side by side: the track moves by exactly one copy and repeats without a visible seam, even on very wide screens. */
const TICKER_COPIES = [0, 1, 2, 3];

/** Each person keeps their own character gender. It starts as the suggestion from the photo, and is null until chosen when that was unclear. */
interface Person extends FaceResult { thumbnail: string }

export default function App() {
  /** Shown in the encyclopedia; follows the person being looked at. */
  const [gender, setGender] = useState<Gender>('female');
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [stage, setStage] = useState<AnalysisStage>('idle');
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [selected, setSelected] = useState(0);
  const [scan, setScan] = useState<FaceScanData[] | null>(null);
  const [scanPhase, setScanPhase] = useState<ScanPhase>('mesh');
  const operation = useRef(0);
  const busy = useRef(false);
  const analysisController = useRef<AbortController | null>(null);
  const scrollFrame = useRef<number | null>(null);
  const cancelPending = () => {
    analysisController.current?.abort(); analysisController.current = null;
    if (scrollFrame.current !== null) { cancelAnimationFrame(scrollFrame.current); scrollFrame.current = null; }
  };
  useEffect(() => () => { operation.current++; cancelPending(); }, []);
  const results = useMemo(() => people?.map((person) => ({ ...person, scores: scoreAnimals(withoutSmile(person.measurements, person.measurements.smile), person.gender ?? 'female') })) ?? null, [people]);
  const chooseGender = (next: Gender, of = selected) => {
    if (busy.current) return;
    if (of === selected) setGender(next);
    setPeople((current) => current?.map((person, index) => index === of ? { ...person, gender: next } : person) ?? null);
  };
  const choosePerson = (index: number) => { const person = people?.[index]; if (person) { setSelected(index); if (person.gender) setGender(person.gender); } };
  const receiveFile = async (file: File) => {
    cancelPending();
    busy.current = true;
    const current = ++operation.current;
    setStage('preparing'); setError(null); setPeople(null); setScan(null); setImage(null);
    try { const prepared = await prepareImage(file); if (current === operation.current) setImage(prepared); }
    catch (cause) { if (current === operation.current) setError(cause instanceof Error ? cause.message : '사진을 처리하지 못했어요. 다시 시도해 주세요.'); }
    finally { if (current === operation.current) { busy.current = false; setStage('idle'); } }
  };
  const runAnalysis = async () => {
    if (busy.current) return;
    if (!image) { setError('분석할 얼굴 사진을 먼저 올려 주세요.'); return; }
    busy.current = true;
    const current = ++operation.current;
    const controller = new AbortController();
    analysisController.current = controller;
    setStage('loading'); setError(null); setScan(null); setScanPhase('mesh');
    try {
      const result = await runScanAnalysis(async (signal) => {
        const detected = await analyzeFaces(image.canvas, () => { if (current === operation.current) setStage('analyzing'); }, signal);
        if (current === operation.current && !signal.aborted) setScan(detected.scans);
        return detected.faces;
      }, { signal: controller.signal, onPhase: (phase) => { if (current === operation.current) setScanPhase(phase); } });
      if (current === operation.current) {
        setSelected(0); setPeople(result.map((face) => ({ ...face, thumbnail: faceThumbnail(image.canvas, face.box) })));
        if (result[0].gender) setGender(result[0].gender);
        countEvent('analysis-complete');
        scrollFrame.current = requestAnimationFrame(() => {
          scrollFrame.current = null;
          if (current === operation.current) document.getElementById('test')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        });
      }
    } catch (cause) { if (current === operation.current && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : '분석하지 못했어요. 다른 사진으로 다시 시도해 주세요.'); }
    finally { if (current === operation.current) { analysisController.current = null; busy.current = false; setStage('idle'); setScan(null); } }
  };
  const reset = () => { operation.current++; cancelPending(); setPeople(null); setImage(null); setScan(null); setError(null); setStage('idle'); busy.current = false; };

  return <>
    <HandoffResult />
    <a className="skip-link" href="#test">동물상 테스트로 건너뛰기</a>
    <header className="site-header"><div className="header-inner"><a className="brand" href="#" aria-label="Animal Vibe Lab 홈"><span className="brand-mark"><PawPrint size={23} fill="currentColor" strokeWidth={1.3} /></span><span>ANIMAL VIBE<span className="brand-lab">LAB</span></span></a><nav aria-label="주 메뉴"><a className="nav-test" href="#test">동물상 테스트</a><a href="#collection">동물상 도감</a><a href="#how-it-works">이용 안내</a></nav><span className="header-privacy"><span />사진 전송 없는, 프라이빗 AI</span><a className="header-cta" href="#test">내 동물상 찾기<ArrowUpRight size={16} /></a></div></header>
    <main>
      <section className="hero page-width">
        <div className="hero-copy"><div className="hero-kicker"><span><Sparkles size={13} /> AI로 발견하는 또 다른 나</span><span>JUST FOR FUN</span></div><h1>당신의 얼굴에<br />숨어 있는 <span>동물은?<svg viewBox="0 0 280 15" aria-hidden="true"><path d="M4 11C75 2 181 2 275 7" /></svg></span></h1><p className="hero-description">고양이의 시크함부터 강아지의 다정함까지.<br />사진 한 장으로 나만의 특별한 분위기를 만나 보세요.</p><a className="hero-link" href="#test">나의 동물상 발견하기<span><ArrowDown size={16} /></span></a><div className="hero-trust"><span><ShieldCheck size={14} />사진은 내 기기에만</span><span><ScanFace size={14} />브라우저에서 AI 분석</span></div></div>
        <div className="hero-visual" aria-label="고양이상 여자와 여우상 남자 캐릭터 예시"><div className="hero-orbit" /><div className="hero-star star-one">✳</div><div className="hero-star star-two">✦</div><div className="hero-caption">A little wild. A lot like you.</div><div className="hero-character hero-cat"><CharacterImage animal={getAnimal('cat')} gender="female" eager sizes="(max-width: 360px) 173px, (max-width: 700px) 189px, (max-width: 900px) 185px, (max-width: 1150px) 213px, (min-width: 1500px) 255px, 239px" /><div className="hero-card-label"><div><span>도도한 눈빛, 반전 매력</span><strong>고양이상 <small>CAT TYPE</small></strong></div><span>🐈</span></div><span className="hero-card-chip">COOL & CHARMING</span></div><div className="hero-character hero-fox"><CharacterImage animal={getAnimal('fox')} gender="male" eager sizes="(max-width: 360px) 161px, (max-width: 900px) 174px, (max-width: 1150px) 200px, (min-width: 1500px) 240px, 226px" /><div className="hero-card-label"><div><span>숨길 수 없는 센스</span><strong>여우상 <small>FOX TYPE</small></strong></div><span>🦊</span></div></div><div className="floating-label"><span>✦</span> 나를 닮은 매력 발견!</div><span className="hero-bottom-label">{ANIMALS.length} ANIMALS. YOUR UNIQUE VIBE.</span></div>
      </section>
      <div className="animal-ticker" aria-label={`${ANIMALS.length}가지 동물상`}><div className="ticker-track">{TICKER_COPIES.map((copy) => <div className="ticker-group" key={copy} aria-hidden={copy > 0 || undefined}>{ANIMALS.map((animal) => <a href="#collection" key={animal.id} tabIndex={copy > 0 ? -1 : undefined}><span>{animal.emoji}</span>{animal.name}<span className="ticker-dot">✦</span></a>)}</div>)}</div></div>
      <section id="test" className="test-section page-width section-anchor"><div className="section-heading"><div><span className="eyebrow">FIND YOUR ANIMAL VIBE</span><h2>{results ? '당신의 동물상 연구 결과' : '나의 동물상 찾기'}<span className="heading-dot">.</span></h2><p>{results ? '얼굴의 비율에서 발견한, 당신을 닮은 작은 힌트.' : '있는 그대로의 나, 어떤 동물의 분위기를 닮았을까요?'}</p></div><span className="local-badge"><span />100% 브라우저 분석</span></div>
        {results && image ? <ResultPanel people={results} selected={selected} onSelect={choosePerson} onGender={chooseGender} image={image} onReset={reset} /> : <UploadPanel image={image} onFile={receiveFile} onClear={reset} stage={stage} error={error} onAnalyze={runAnalysis} scan={scan} scanPhase={scanPhase} />}
        <p className="fun-note"><Heart size={12} />나를 알아가는 가벼운 즐거움!</p>
      </section>
      <div className="page-width"><Encyclopedia gender={gender} onGender={chooseGender} /></div>
      <section id="how-it-works" className="how-section page-width section-anchor"><div className="section-heading"><div><span className="eyebrow">A LITTLE SCIENCE, A LITTLE FUN</span><h2>가볍게 즐기고, 안심하고 발견해요<span className="heading-dot">.</span></h2></div><span className="how-handnote">오직, 나를 위한 작은 실험 ↗</span></div><div className="how-grid"><article><span className="how-icon"><Fingerprint size={25} strokeWidth={1.4} /></span><span className="how-number">01 / PRIVATE</span><h3>사진은 당신 곁에만</h3><p>사진은 서버에 전송하거나 저장하지 않아요. 내 브라우저의 메모리에서만 처리하고, 다시하기나 창을 닫으면 사라져요.</p></article><article><span className="how-icon"><ScanFace size={25} strokeWidth={1.4} /></span><span className="how-number">02 / ON-DEVICE AI</span><h3>얼굴의 작은 힌트를 찾아요</h3><p>눈의 비율, 눈꼬리 각도, 눈썹 모양과 기울기, 코 길이, 얼굴 윤곽을 측정해요. 고개 방향과 미소의 영향을 줄여 {ANIMALS.length}가지 동물상 프로필과 비교해요.</p></article><article><span className="how-icon"><Sparkles size={25} strokeWidth={1.4} /></span><span className="how-number">03 / JUST FOR FUN</span><h3>정답보다, 새로운 즐거움</h3><p>당신을 하나의 유형으로 정할 수는 없죠. 조명과 표정에 따라 달라지는 결과를 가벼운 재미로 즐겨 주세요.</p></article></div><details className="faq"><summary>분석이 잘되지 않거나 결과가 달라져요<ChevronDown size={17} /></summary><ul><li>얼굴이 또렷하게 나온 정면 사진을 사용해 주세요.</li><li>여러 명이 나온 사진은 얼굴마다 따로 분석해요. 작거나 가려진 얼굴은 찾지 못할 수 있어요.</li><li>둘 이상 나온 사진에서는 두 사람의 궁합도 볼 수 있어요. 동물상 조합으로 정한 재미용 점수예요.</li><li>JPG·PNG·WEBP 사진을 최대 15MB까지 지원합니다.</li><li>미소의 영향을 줄여 비교하지만, 큰 옆모습·강한 표정·얼굴 가림·조명은 결과를 바꿀 수 있어요.</li><li>남자·여자 캐릭터는 이 브라우저 안의 AI가 사진을 보고 골라요. 틀릴 수 있고 특히 아이 얼굴은 잘 맞지 않을 수 있어요. 결과에서 바로 바꿀 수 있어요.</li><li>남자·여자 캐릭터에는 같은 점수 기준을 적용해요.</li></ul></details>{METRICS_ENABLED && <p className="metrics-note">서비스를 개선하려고 방문, 분석 완료, 궁합 보기, 공유 버튼 클릭 수를 쿠키 없이 익명으로 세요. 사진과 분석 결과는 보내지 않아요.</p>}</section>
    </main>
    <footer className="site-footer page-width"><a className="brand footer-brand" href="#"><PawPrint size={20} fill="currentColor" /><span>ANIMAL VIBE LAB</span></a><span>모든 얼굴에는, 저마다의 매력이 있으니까.</span><span>© {new Date().getFullYear()} ANIMAL VIBE LAB</span></footer>
  </>;
}
