# 공유와 결과 이미지

- `src/lib/share.ts`, `src/components/ShareResult.tsx`: 카카오톡·인스타그램·페이스북·스레드·X 공유와 링크 복사. 기기의 공유 창을 지원하면 `더보기`도 표시합니다.
- `src/lib/kakao.ts`: 카카오 SDK 로딩과 카카오톡 공유.
- `src/lib/result-image.ts`, `src/components/ResultImageDialog.tsx`: 1080×1920 결과 이미지를 canvas로 만들어 저장·공유. 얼굴 위치를 기준으로 사진을 자르며, 내 사진을 뺄 수 있습니다.
- `src/lib/handoff.ts`, `src/components/HandoffResult.tsx`: 안드로이드 카카오톡에서 휴대폰 브라우저로 결과 전달.

## SNS 공유 카드

SNS는 JavaScript를 실행하지 않고 메타 태그만 읽으므로, 빌드할 때 `vite.config.ts`가 동물상·성별마다 정적 페이지 `share/{동물}-{성별}/`(32개)를 만듭니다. 각 페이지는 "내 얼굴상은 ○○상!" 제목과 1200×630 카드 이미지를 갖습니다. 공유 링크에는 동물상과 캐릭터 성별만 들어가며, 업로드한 사진과 측정값은 포함하지 않습니다.

카드 이미지는 `public/share-cards/`에 커밋합니다. 캐릭터 이미지나 동물 문구를 바꾸면 다음 명령(Microsoft Edge 필요)으로 다시 만들고, SNS 캐시가 갱신되도록 `src/lib/share.ts`의 `CARD_REVISION`을 올리세요. 사이트 주소가 바뀌면 같은 파일의 `SITE_URL`도 바꿔야 합니다.

```bash
npm run setup:share-cards
```

## 카카오톡 안에서의 저장

카카오톡 안의 브라우저는 안드로이드에서 서버 파일만, 아이폰에서 data URL만 저장합니다([카카오 안내](https://devtalk.kakao.com/t/topic/146168)). 그래서 안드로이드 카카오톡에서는 `src/lib/handoff.ts`가 결과와 줄인 얼굴 사진을 URL의 `#` 뒤에 담아 휴대폰 브라우저로 넘기고, 열린 페이지가 이미지를 한 번 자동 저장합니다. `#` 뒤의 내용은 서버 요청에 포함되지 않고 받은 즉시 주소창에서 지우지만, 휴대폰 브라우저의 방문 기록에는 남을 수 있습니다.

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
