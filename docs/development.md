# 개발 안내

서버 없이 동작하는 Vite + React + TypeScript 정적 웹 앱입니다. 얼굴의 기하학적 비율을 MediaPipe로 측정하고 수작업 프로필과 비교합니다.

| 문서 | 내용 |
|---|---|
| 이 문서 | 실행 방법, 코드 구조, 점수 계산, 개인정보 처리, 모델과 라이선스 |
| [sharing.md](sharing.md) | SNS 공유 카드, 결과 이미지 저장, 카카오톡 설정 |
| [deployment.md](deployment.md) | GitHub Pages 배포 |
| [assets.md](assets.md) | 캐릭터 이미지 목록, 교체 방법, 제작 프롬프트 |
| [plan.md](plan.md) | 기획과 구현 계획 |
| [testing.md](testing.md) | 테스트 기록과 수동 점검 목록 |
| [security.md](security.md) | 공개 소스·사진 처리·배포 설정 보안 검토 |

## 실행

Node.js 22.12 이상을 권장합니다. 이 작업은 Node.js 24에서 검증했습니다.

```bash
npm ci
npm run dev
```

실행 후 터미널에 표시되는 `http://127.0.0.1:5173/animal-vibe-lab/`을 여세요. 모델, WASM, 글꼴과 예시 이미지를 모두 저장소 안에 포함했습니다. 백엔드나 API 키 없이 실행됩니다. 카카오톡 공유에만 [카카오 JavaScript 키](sharing.md#카카오톡-공유-설정)가 필요합니다.

```bash
npm test             # 순수 함수 단위 테스트
npm run typecheck    # TypeScript 검사
npm run build        # 타입 검사 + dist 프로덕션 빌드
npm run preview      # 빌드 결과 미리보기
npm run test:browser # 실제 모델을 사용하는 Playwright 테스트 (Microsoft Edge)
```

브라우저 테스트 기본값은 설치된 Microsoft Edge입니다. 다른 환경에서는 `playwright.config.ts`의 `channel`을 조정하고 Playwright 브라우저를 설치해 주세요.

## 코드 구조

- `src/data/animals.ts`: `male | female`, 16종 메타데이터, 각 3줄 특징, 32개 이미지 경로, 성별 프로필.
- `src/lib/image.ts`: MIME/15MB 검사, 이미지 디코딩, 최대 긴 변 1280px의 canvas 전처리. 6,000만 화소 초과 해상도는 거부합니다.
- `src/lib/geometry.ts`: 이미지 픽셀 좌표로 변환한 뒤 눈 중심선으로 roll 보정. 눈꼬리 각도, 눈·얼굴·턱·입·눈 사이 비율 측정.
- `src/lib/scoring.ts`: 표준화 거리, 프로필 가중치, 안정적 소프트맥스, 정렬. 최대 나머지 방식으로 소수점 한 자리 분포의 합을 100.0%로 유지합니다.
- `src/lib/face-landmarker.ts`: 지연 로딩되는 로컬 모델과 WASM, CPU 단일 이미지 분석, 최대 5개 얼굴 검출. 두 개 이상이면 분석 결과를 만들지 않습니다.
- `src/lib/analysis-session.ts`: 기본 2초 스캔 연출과 추론을 함께 기다리는 세션. 윤곽 → 눈매 → 코·입 상태 전환, 취소 시 타이머·프레임 정리.
- `src/components/FaceScan.tsx`, `src/lib/scan-geometry.ts`: 실제 업로드 사진 위에 검출 좌표의 점·연결선·스캔라인 표시. 모션 감소 설정에서는 정적인 점·선과 상태 문구를 사용합니다.
- `src/components/UploadPanel.tsx`의 `사진 찍기`: 휴대폰에서만 보이며 `<input capture="user">`로 휴대폰의 카메라 앱을 엽니다. 페이지가 카메라 권한을 요청하지 않습니다.
- `src/components/`: 업로드, 공유 성별 선택, 결과 카드, 측정값, 분포, 도감과 키보드를 지원하는 상세 dialog.
- `src/lib/share.ts`, `src/lib/kakao.ts`, `src/lib/result-image.ts`, `src/lib/handoff.ts`와 관련 컴포넌트: 공유와 결과 이미지 저장. [sharing.md](sharing.md)에서 설명합니다.
- `src/lib/security.ts`: 홈페이지·정적 공유 페이지의 프로덕션 CSP. `src/main.tsx`는 iframe 안에서 사진 UI를 렌더링하지 않습니다. [security.md](security.md)에 보완 내용과 한계를 기록합니다.
- `src/tests/`, `e2e/`: 단위 테스트와 실제 브라우저 통합 테스트.

## 성별과 점수

성별은 자동 추정하지 않습니다. 사용자가 고른 성별을 캐릭터 이미지·문구·도감과 결과에 공유합니다. `scoreAnimals(features, gender)`는 해당 성별 프로필을 읽습니다. 현재 두 프로필의 점수 기준은 동일합니다. 검증된 성별 보정 데이터가 없는 상태에서 임의의 성별 편향을 추가하지 않기 위한 선택입니다. 성별별 프로필은 추후 근거 있는 데이터로 교체할 수 있습니다.

점수는 6개 얼굴 지표와 임의의 동물상 프로필 사이의 상대 유사도입니다. 학습된 동물상 분류 모델의 정확도나 검증된 확률이 아니며, 표정·촬영 각도·얼굴 가림·조명에 영향을 받습니다. roll만 보정하며 큰 yaw/pitch와 원근을 복원하지는 않습니다.

### 기준값 조절 (2026-12-16)

`FEATURE_CENTERS`와 `FEATURE_SCALES`는 캐릭터 사진 32장 중 모델이 한 얼굴로 인식한 31장을 실제로 측정한 평균과 퍼진 정도(표준편차의 1.25배)입니다. 16종의 `target`은 이 평균을 중심으로 배치했습니다. 이전 기준은 실제 측정 범위를 벗어나 있어, 31장 중 24장이 호랑이상으로 나오고 토끼·뱀·사슴 등은 거의 나올 수 없었습니다.

측정값과 같은 분포로 만든 가상의 얼굴 4만 개에서는 동물별 1위 비율이 3.1~9.0%입니다. `src/tests/scoring.test.ts`가 한 동물로 쏠리거나 나오지 않는 동물이 생기는지 검사합니다. 실제 사람들의 사진으로 검증한 값은 아니며, AI로 만든 젊은 인물 사진에 맞춘 기준입니다.

## 분석 흐름

분석 시작부터 최소 2초가 지나고 실제 추론도 완료되어야 결과로 전환합니다. 첫 모델 로딩이 오래 걸리면 진행 표시를 유지하며, 검출 이후에는 실제 점·선을 볼 수 있도록 최소 600ms를 확보합니다. 검출 전에는 얼굴 좌표를 임의로 만들지 않습니다. 사진 교체·분석 취소·다시하기·언마운트 시 이전 세션을 취소합니다. 로딩 중인 공용 모델 자체는 재사용하지만 취소한 사진의 추론·결과는 적용하지 않습니다. 스캔의 코 위치 표시는 시각적 안내이며, 기존 6개 점수 지표를 변경하지 않습니다.

## 개인정보 처리

사진은 `createObjectURL`로 브라우저에서 열고 canvas로 축소합니다. 원본 object URL은 처리가 끝나면 해제합니다. 축소된 미리보기와 측정값은 React 메모리에만 있습니다. 사진·측정값의 네트워크 전송, 쿠키, localStorage, IndexedDB, 분석 추적 도구를 사용하지 않습니다. 다시하기·사진 교체 시 관련 상태를 해제하고 새로고침·창 닫기 시 메모리가 사라집니다. 배포된 페이지와 정적 모델은 호스팅 서버에서 내려받지만 사진은 전송하지 않습니다. 운영체제 수준의 즉시 메모리 소거까지 보장하는 기능은 아닙니다.

예외로, 안드로이드 카카오톡에서 이미지를 저장할 때는 결과를 URL의 `#` 뒤에 담아 휴대폰 브라우저로 넘깁니다. 자세한 내용은 [카카오톡 안에서의 저장](sharing.md#카카오톡-안에서의-저장)에 있습니다.

외부 CDN, Google Fonts, 실시간 이미지 생성에 의존하지 않습니다. 카카오 JavaScript 키를 설정한 경우에만 카카오톡 버튼을 누를 때 카카오 SDK를 불러옵니다.

## 모델 관리와 라이선스

실행용 파일은 `public/wasm/`, `public/models/`에 있습니다. npm lockfile을 함께 보관하고 MediaPipe 패키지 버전 변경 시 다음 명령으로 해당 버전의 WASM을 다시 복사하세요.

```bash
npm run setup:assets
```

이 명령은 고정 버전 `float16/1`의 공식 모델이 없으면 네트워크에서 다운로드합니다. 모델을 읽을 수 없을 때는 앱이 오류 안내와 재시도를 제공합니다.

- MediaPipe: [공식 Face Landmarker 안내](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker), [소스 및 라이선스](https://github.com/google-ai-edge/mediapipe).
- Pretendard v1.3.9: SIL Open Font License. `src/assets/Pretendard-LICENSE.txt` 포함.
- lucide-react: ISC 라이선스, npm 패키지 라이선스 참고.
- 예시 인물은 실제 사용자가 아닌 AI로 만든 성인 캐릭터입니다.
