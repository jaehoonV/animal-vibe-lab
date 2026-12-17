# 공유와 결과 이미지

- `src/lib/share.ts`, `src/components/ShareResult.tsx`: 카카오톡·페이스북·스레드·X 공유와 링크 복사. 기기의 공유 창을 지원하면 `더보기`도 표시합니다.
- `src/lib/kakao.ts`: 카카오 SDK 로딩과 카카오톡 공유.
- `src/lib/result-image.ts`, `src/components/ResultImageDialog.tsx`: 1080×1920 결과 이미지를 canvas로 만들어 저장·공유. 얼굴 위치를 기준으로 사진을 자르며, 내 사진을 뺄 수 있습니다.
- `src/lib/handoff.ts`, `src/components/HandoffResult.tsx`: 안드로이드 카카오톡에서 휴대폰 브라우저로 결과 전달.

## SNS 공유 카드

SNS는 JavaScript를 실행하지 않고 메타 태그만 읽으므로, 빌드할 때 `vite.config.ts`가 동물상·성별마다 정적 페이지 `share/{동물}-{성별}/`(32개)를 만듭니다. 각 페이지는 "내 얼굴상은 ○○상!" 제목과 1200×630 카드 이미지를 갖습니다. 공유 링크에는 동물상과 캐릭터 성별만 들어가며, 업로드한 사진과 측정값은 포함하지 않습니다.

카드 이미지는 홈 1장·동물상별 32장, 총 33장을 `public/share-cards/`에 커밋합니다. 현재 `CARD_REVISION`은 `2`이고, v5 교체 24장·v4 유지 8장의 실제 적용 조합으로 생성했습니다. 캐릭터 이미지·동물 이름·헤드라인·색상·카드 구도를 바꾸면 다음 명령(Microsoft Edge 필요)으로 다시 만들고, SNS 캐시가 갱신되도록 `src/lib/share.ts`의 `CARD_REVISION`을 올리세요. 사이트 주소가 바뀌면 같은 파일의 `SITE_URL`도 바꿔야 합니다.

```bash
npm run setup:share-cards
```

일반 빌드와 배포 워크플로는 JPG 카드를 다시 만들지 않습니다. 카드에 인쇄하지 않는 태그·외형 포인트·3줄 특징만 고쳤다면 카드 재생성은 필요하지 않습니다. 최신 문구 목록은 [content.md](content.md), 이미지별 적용 내역은 [assets.md](assets.md)에 있습니다.

| 표시 위치 | 이미지·문구를 읽는 방식 |
|---|---|
| 메인 카드·도감·상세·분석 결과 | `ANIMALS`의 캐릭터 이미지 경로 사용. 메인 인물은 여자 고양이·남자 여우이며 둘 다 v5 교체본. 동물상별 상세 문구도 같은 데이터에서 읽음. |
| 다운로드·기기 공유 결과 이미지 | 요청할 때 `result-image.ts`가 같은 캐릭터와 이름·헤드라인·상위 결과를 canvas에 그림. 1080×1920px. |
| SNS 링크 미리보기 | 미리 생성한 `public/share-cards/*.jpg`와 빌드한 정적 공유 HTML 사용. 업로드 사진·측정값은 들어가지 않음. |

## 카카오톡 안에서의 저장

카카오톡 안의 브라우저는 안드로이드에서 서버 파일만, 아이폰에서 data URL만 저장합니다([카카오 안내](https://devtalk.kakao.com/t/topic/146168)). 그래서 안드로이드 카카오톡에서는 `src/lib/handoff.ts`가 결과와 줄인 얼굴 사진을 URL의 `#` 뒤에 담아 휴대폰 브라우저로 넘기고, 열린 페이지가 이미지를 한 번 자동 저장합니다. `#` 뒤의 내용은 서버 요청에 포함되지 않고 받은 즉시 주소창에서 지우지만, 휴대폰 브라우저의 방문 기록에는 남을 수 있습니다.

전달받는 사진은 Base64 최대 48,000자, 최대 450×600px로 제한합니다. JPEG 헤더를 먼저 검사해 큰 이미지를 디코딩 전에 거부하고, 실제 디코딩된 크기도 canvas 할당 전에 다시 확인합니다. 손상되거나 잘못된 사진 링크는 결과 창과 자동 저장을 실행하지 않습니다. 정상 결과의 사진 포함 기본값·자동 저장과 아이폰 data URL 저장은 유지합니다. 수신한 Base64 사진은 디코딩 후, 사진 canvas는 결과 창을 닫을 때 상태에서 해제합니다.

URL의 사진은 암호화되지 않으므로 링크를 가진 사람은 복원할 수 있습니다. 서버 비전송과 별개로 방문 기록 등에서의 URL 보관 위험은 남습니다. 이 전달 URL은 SNS 공유용 정적 카드 링크와 구분해야 합니다.

## 설치된 앱으로 연결

페이스북·스레드·X는 안드로이드에서 `intent://` 링크로 설치된 앱을 지정해 열고, 앱이 없으면 웹으로 엽니다. 아이폰은 일반 https 링크를 앱이 이어받습니다.

## 카카오톡 공유 설정

카카오톡 공유에는 카카오 JavaScript 키가 필요합니다. 키가 없으면 카카오톡 버튼은 기기의 공유 창을 열거나 링크를 복사합니다.

1. [카카오 디벨로퍼스](https://developers.kakao.com/console/app)에서 앱을 만듭니다.
2. **[앱] > [플랫폼 키] > [JavaScript 키]** 의 JavaScript SDK 도메인에 `https://jaehoonv.github.io`를 등록합니다.
3. **[앱] > [제품 링크 관리] > [웹 도메인]** 에도 같은 주소를 등록합니다.
4. GitHub 저장소 **Settings > Secrets and variables > Actions > Variables**에 `KAKAO_JS_KEY`로 JavaScript 키를 추가하고 다시 배포합니다. 로컬에서는 `.env.local`에 `VITE_KAKAO_JS_KEY=키`를 넣고, 2·3번에 로컬 주소도 등록합니다.

공유 메시지 아래의 앱 아이콘은 **[앱] > [일반] > [앱 기본 정보]** 에서 [kakao-app-icon.png](kakao-app-icon.png)(128×128)를 올려 설정합니다.

JavaScript 키는 웹페이지에 공개되는 키이며 등록한 도메인에서만 동작합니다. REST API 키나 어드민 키는 넣지 마세요. 카카오 SDK는 카카오톡 버튼을 누를 때만 불러옵니다.

프로덕션 CSP는 고정 카카오 SDK URL, 카카오 API·공유 창·인증 iframe·form과 앱 연결 스킴을 허용합니다. SDK 버전을 바꾸면 `src/lib/kakao.ts`의 URL·SRI와 `src/lib/security.ts`의 허용 URL을 함께 갱신하고 저장·공유 회귀 검사를 실행하세요. 실제 키 없이 수행하는 로컬 테스트는 공유 창·링크 복사 폴백을 확인합니다.
