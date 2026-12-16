# ANIMAL VIBE LAB

성별 선택과 사진 한 장으로 즐기는, 서버 없는 16종 동물상 웹 앱입니다. 얼굴의 기하학적 비율을 MediaPipe로 측정하고 수작업 프로필과 비교합니다. **실제 성격·성별을 추론하지 않으며 의학적·과학적 판별이 아닙니다.**

## 실행

Node.js 22.12 이상을 권장합니다. 이 작업은 Node.js 24에서 검증했습니다.

```bash
npm ci
npm run dev
```

실행 후 터미널에 표시되는 `http://127.0.0.1:5173/animal-vibe-lab/`을 여세요. 모델, WASM, 글꼴과 예시 이미지를 모두 저장소 안에 포함했습니다. 앱에는 API 키나 백엔드가 필요하지 않습니다.

```bash
npm test             # 순수 함수 단위 테스트
npm run typecheck    # TypeScript 검사
npm run build        # 타입 검사 + dist 프로덕션 빌드
npm run preview      # 빌드 결과 미리보기
npm run test:browser # 실제 모델을 사용하는 Playwright 테스트 (Microsoft Edge)
```

브라우저 테스트 기본값은 설치된 Microsoft Edge입니다. 다른 환경에서는 `playwright.config.ts`의 `channel`을 조정하고 Playwright 브라우저를 설치해 주세요.

## 구현

- `src/data/animals.ts`: `male | female`, 16종 메타데이터, 각 3줄 특징, 32개 이미지 경로, 성별 프로필.
- `src/lib/image.ts`: MIME/15MB 검사, 이미지 디코딩, 최대 긴 변 1280px의 canvas 전처리. 6,000만 화소 초과 해상도는 거부합니다.
- `src/lib/geometry.ts`: 이미지 픽셀 좌표로 변환한 뒤 눈 중심선으로 roll 보정. 눈꼬리 각도, 눈·얼굴·턱·입·눈 사이 비율 측정.
- `src/lib/scoring.ts`: 표준화 거리, 프로필 가중치, 안정적 소프트맥스, 정렬. 최대 나머지 방식으로 소수점 한 자리 분포의 합을 100.0%로 유지합니다.
- `src/lib/face-landmarker.ts`: 지연 로딩되는 로컬 모델과 WASM, CPU 단일 이미지 분석, 최대 5개 얼굴 검출. 두 개 이상이면 분석 결과를 만들지 않습니다.
- `src/lib/analysis-session.ts`: 기본 2초 스캔 연출과 추론을 함께 기다리는 세션. 윤곽 → 눈매 → 코·입 상태 전환, 취소 시 타이머·프레임 정리.
- `src/components/FaceScan.tsx`, `src/lib/scan-geometry.ts`: 실제 업로드 사진 위에 검출 좌표의 점·연결선·스캔라인 표시. 모션 감소 설정에서는 정적인 점·선과 상태 문구를 사용합니다.
- `src/components/`: 업로드, 공유 성별 선택, 결과 카드, 측정값, 분포, 도감과 키보드를 지원하는 상세 dialog.
- `src/lib/share.ts`, `src/components/ShareResult.tsx`: 카카오톡·인스타그램·페이스북·스레드·X 공유와 링크 복사. 기기의 공유 창을 지원하면 `더보기`도 표시합니다.
- `src/lib/result-image.ts`, `src/components/ResultImageDialog.tsx`: 1080×1920 결과 이미지를 canvas로 만들어 저장·공유. 얼굴 위치를 기준으로 사진을 자르며, 내 사진을 뺄 수 있습니다.
- `src/tests/`, `e2e/`: 단위 테스트와 실제 브라우저 통합 테스트.

성별은 자동 추정하지 않습니다. 사용자가 고른 성별을 캐릭터 이미지·문구·도감과 결과에 공유합니다. `scoreAnimals(features, gender)`는 해당 성별 프로필을 읽습니다. 현재 두 프로필의 점수 기준은 동일합니다. 검증된 성별 보정 데이터가 없는 상태에서 임의의 성별 편향을 추가하지 않기 위한 선택입니다. 성별별 프로필은 추후 근거 있는 데이터로 교체할 수 있습니다.

점수는 6개 얼굴 지표와 임의의 동물상 프로필 사이의 상대 유사도입니다. 학습된 동물상 분류 모델의 정확도나 검증된 확률이 아니며, 표정·촬영 각도·얼굴 가림·조명에 영향을 받습니다. roll만 보정하며 큰 yaw/pitch와 원근을 복원하지는 않습니다.

분석 시작부터 최소 2초가 지나고 실제 추론도 완료되어야 결과로 전환합니다. 첫 모델 로딩이 오래 걸리면 진행 표시를 유지하며, 검출 이후에는 실제 점·선을 볼 수 있도록 최소 600ms를 확보합니다. 검출 전에는 얼굴 좌표를 임의로 만들지 않습니다. 사진 교체·분석 취소·다시하기·언마운트 시 이전 세션을 취소합니다. 로딩 중인 공용 모델 자체는 재사용하지만 취소한 사진의 추론·결과는 적용하지 않습니다. 스캔의 코 위치 표시는 시각적 안내이며, 기존 6개 점수 지표를 변경하지 않습니다.

## 개인정보

사진은 `createObjectURL`로 브라우저에서 열고 canvas로 축소합니다. 원본 object URL은 처리가 끝나면 해제합니다. 축소된 미리보기와 측정값은 React 메모리에만 있습니다. 사진·측정값의 네트워크 전송, 쿠키, localStorage, IndexedDB, 분석 추적 도구를 사용하지 않습니다. 다시하기·사진 교체 시 관련 상태를 해제하고 새로고침·창 닫기 시 메모리가 사라집니다. 배포된 페이지와 정적 모델은 호스팅 서버에서 내려받지만 사진은 전송하지 않습니다. 운영체제 수준의 즉시 메모리 소거까지 보장하는 기능은 아닙니다.

## SNS 공유 카드

SNS는 JavaScript를 실행하지 않고 메타 태그만 읽으므로, 빌드할 때 `vite.config.ts`가 동물상·성별마다 정적 페이지 `share/{동물}-{성별}/`(32개)를 만듭니다. 각 페이지는 "내 얼굴상은 ○○상!" 제목과 1200×630 카드 이미지를 갖습니다. 공유 링크에는 동물상과 캐릭터 성별만 들어가며, 업로드한 사진과 측정값은 포함하지 않습니다.

카드 이미지는 `public/share-cards/`에 커밋합니다. 캐릭터 이미지나 동물 문구를 바꾸면 `npm run setup:share-cards`(Microsoft Edge 필요)로 다시 만들고, SNS 캐시가 갱신되도록 `src/lib/share.ts`의 `CARD_REVISION`을 올리세요. 사이트 주소가 바뀌면 같은 파일의 `SITE_URL`도 바꿔야 합니다.

### 휴대폰 앱 안에서의 저장과 앱 연결

카카오톡 안의 브라우저는 안드로이드에서 서버 파일만, 아이폰에서 data URL만 저장합니다([카카오 안내](https://devtalk.kakao.com/t/topic/146168)). 그래서 안드로이드 카카오톡에서는 `src/lib/handoff.ts`가 결과와 줄인 얼굴 사진을 URL의 `#` 뒤에 담아 휴대폰 브라우저로 넘기고, 열린 페이지가 이미지를 한 번 자동 저장합니다. `#` 뒤의 내용은 서버 요청에 포함되지 않고 받은 즉시 주소창에서 지우지만, 휴대폰 브라우저의 방문 기록에는 남을 수 있습니다.

페이스북·스레드·X는 안드로이드에서 `intent://` 링크로 설치된 앱을 지정해 열고, 앱이 없으면 웹으로 엽니다. 아이폰은 일반 https 링크를 앱이 이어받습니다.

### 카카오톡 공유 설정

카카오톡 공유에는 카카오 JavaScript 키가 필요합니다. 키가 없으면 카카오톡 버튼은 기기의 공유 창을 열거나 링크를 복사합니다.

1. [카카오 디벨로퍼스](https://developers.kakao.com/console/app)에서 앱을 만듭니다.
2. **[앱] > [플랫폼 키] > [JavaScript 키]** 의 JavaScript SDK 도메인에 `https://jaehoonv.github.io`를 등록합니다.
3. **[앱] > [제품 링크 관리] > [웹 도메인]** 에도 같은 주소를 등록합니다.
4. GitHub 저장소 **Settings > Secrets and variables > Actions > Variables**에 `KAKAO_JS_KEY`로 JavaScript 키를 추가하고 다시 배포합니다. 로컬에서는 `.env.local`에 `VITE_KAKAO_JS_KEY=키`를 넣고, 1·2번에 로컬 주소도 등록합니다.

공유 메시지 아래의 앱 아이콘은 **[앱] > [일반] > [앱 기본 정보]** 에서 `docs/kakao-app-icon.png`(128×128)를 올려 설정합니다.

JavaScript 키는 웹페이지에 공개되는 키이며 등록한 도메인에서만 동작합니다. REST API 키나 어드민 키는 넣지 마세요. 카카오 SDK는 카카오톡 버튼을 누를 때만 불러옵니다.

## 이미지 교체

16종 × 남자·여자, 총 32개의 실사풍 캐릭터 이미지를 제공합니다. 모든 인물은 AI로 만든 가상의 성인입니다. 기존 고양이상 여자·여우상 남자 예시는 유지했습니다. 이미지 교체는 아래 경로의 PNG 파일만 바꾸면 됩니다. 파일 손상·네트워크 오류 시에는 성별과 동물 정보를 담은 디자인 폴백을 표시합니다.

2026-12-16 보정본은 기존의 잘생기고 예쁜 20~30대 인상과 색감을 유지하면서 눈매·턱선·미소의 차이를 강화했습니다. 상세·결과에 외형 포인트를 추가하고 도감은 세로 사진 비율을 사용합니다. 거친 피부를 강조했던 실험본은 적용하지 않았습니다.

```text
public/characters/{male,female}/{cat,fox,dog,rabbit,snake,owl,alpaca,hamster,leopard,bear,tiger,deer,wolf,quokka,horse,otter}.png
```

배포 빌드는 정적 파일을 복사하므로 파일 추가 후 다시 빌드하세요. 이미지 슬롯 전체와 제작 프롬프트는 [docs/assets.md](docs/assets.md)를 참고하세요.

## 배포

배포 대상은 **GitHub Pages**이며 주소는 **https://jaehoonv.github.io/animal-vibe-lab/** 입니다. Vite의 `base`는 `/animal-vibe-lab/`이고 캐릭터·모델·WASM은 `BASE_URL`을 기준으로 불러옵니다. 별도 클라이언트 라우터 없이 해시 링크로 화면 내에서 이동합니다.

`.github/workflows/deploy.yml`은 `main` 푸시 또는 수동 실행 시 의존성 설치 → 로컬 MediaPipe 에셋 준비 → 단위 테스트 → 타입 검사 → 프로덕션 빌드 → `dist` 아티팩트 배포를 수행합니다. Node.js 24와 lockfile을 사용하며 빌드가 실패하면 배포하지 않습니다.

저장소 **Settings → Pages → Build and deployment → Source: GitHub Actions**를 선택합니다. 이후에는 `main`에 푸시하면 자동 갱신됩니다. 저장소와 워크플로 링크, 검증 절차는 [배포 안내](docs/deployment.md)에 있습니다.

외부 CDN, Google Fonts, 실시간 이미지 생성에 의존하지 않습니다. 카카오 JavaScript 키를 설정한 경우에만 카카오톡 버튼을 누를 때 카카오 SDK를 불러옵니다. 다른 호스트의 루트 경로로 배포할 때는 `npm run build -- --base=/`로 빌드 경로를 바꿀 수 있습니다. 정적 서버는 `.wasm`을 `application/wasm`으로 제공해야 합니다.

## 모델 관리와 라이선스

실행용 파일은 `public/wasm/`, `public/models/`에 있습니다. npm lockfile을 함께 보관하고 MediaPipe 패키지 버전 변경 시 다음 명령으로 해당 버전의 WASM을 다시 복사하세요.

```bash
npm run setup:assets
```

이 명령만 개발 시 네트워크를 사용하며, 고정 버전 `float16/1`의 공식 모델이 없으면 다운로드합니다. 모델을 읽을 수 없을 때는 오류 안내와 재시도를 제공합니다.

- MediaPipe: [공식 Face Landmarker 안내](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker), [소스 및 라이선스](https://github.com/google-ai-edge/mediapipe).
- Pretendard v1.3.9: SIL Open Font License. `src/assets/Pretendard-LICENSE.txt` 포함.
- lucide-react: ISC 라이선스, npm 패키지 라이선스 참고.
- 예시 인물은 실제 사용자가 아닌 AI로 만든 성인 캐릭터입니다.

기획과 테스트 기록은 [docs/plan.md](docs/plan.md), [docs/testing.md](docs/testing.md)에 있습니다.
