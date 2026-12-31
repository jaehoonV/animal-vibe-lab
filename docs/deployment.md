# GitHub Pages 배포

- 저장소: [jaehoonV/animal-vibe-lab](https://github.com/jaehoonV/animal-vibe-lab)
- 사이트: [ANIMAL VIBE LAB](https://jaehoonv.github.io/animal-vibe-lab/)
- 브랜치: `main`
- 배포 소스: **GitHub Actions**
- 워크플로: [.github/workflows/deploy.yml](../.github/workflows/deploy.yml)
- 실행 내역: [GitHub Actions](https://github.com/jaehoonV/animal-vibe-lab/actions)

## 최초 설정

저장소 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 선택합니다. 브랜치의 소스 파일을 직접 배포하는 방식 대신, 워크플로가 빌드한 `dist` 폴더만 배포합니다. 별도 사용자 토큰을 저장소 Secrets에 등록할 필요가 없습니다. 카카오톡 공유를 쓰려면 저장소 Variables에 `KAKAO_JS_KEY`를 추가하세요([설정 방법](sharing.md#카카오톡-공유-설정)).

`main` 푸시와 Actions의 **Run workflow**가 배포를 시작합니다. Node.js 24 환경에서 `npm ci`, `npm run setup:assets`, `npm test`, `npm run typecheck`, `npm run build`를 순서대로 수행하고, 하나라도 실패하면 배포하지 않습니다. 빌드 작업에는 소스 읽기만 허용하고, 배포 작업에만 Pages 쓰기와 OIDC 권한을 부여합니다.

워크플로에는 브라우저 테스트와 공유 JPG 재생성이 없습니다. 푸시 전에 로컬에서 브라우저 테스트를 수행하고, 캐릭터나 카드에 인쇄하는 내용을 바꿨다면 [공유 카드 재생성](sharing.md#sns-공유-카드)도 완료해야 합니다. 문서·문구를 로컬에서 고친 것만으로 서비스가 갱신되지는 않습니다.

## 경로와 파일

`vite.config.ts`의 `base`는 `/animal-vibe-lab/`입니다. JavaScript·CSS·글꼴·아이콘은 빌드 경로를 사용하고, 인물 WebP는 `import.meta.env.BASE_URL`을 앞에 붙입니다. 모델과 WASM은 `new URL(BASE_URL, document.baseURI)`를 기준으로 읽습니다. 따라서 모델 다운로드 주소가 사이트 루트 `/models/`로 빠지지 않습니다.

캐릭터 32종의 크기별 WebP 96개(원본 크기는 무손실, 작은 크기는 품질 90), 공유 카드 33장, 얼굴 모델과 캐릭터 선택 모델, WASM과 라이선스는 `public`에 포함합니다. 캐릭터 PNG 원본은 `assets/characters`에 보관하며 배포하지 않습니다. 원본을 바꾸면 `npm run setup:characters`로 WebP를 먼저 갱신합니다. 가장 큰 개별 파일은 약 15MB로 GitHub의 100MB 제한 이내입니다. `node_modules`, `dist`, 테스트 산출물, `.env`, `.claude/`와 이미지 작업용 `output`은 커밋하지 않습니다. 기준값 보정용 인물 사진 64장은 배포하지 않습니다.

## 확인

```bash
npm test
npm run typecheck
npm run build
npm run test:browser
```

브라우저 테스트는 `http://127.0.0.1:4173/animal-vibe-lab/`에서 프로덕션 빌드를 확인합니다. 32개 이미지 로딩, 실제 모델·WASM 추론, 스캔 연출과 취소, 모션 감소, 모바일 화면을 포함합니다. 정적 리소스가 모두 `/animal-vibe-lab/` 하위에서 요청되며 오류 응답이 없는지도 확인합니다.

배포 후에는 사이트 첫 화면·도감·남녀 전환·얼굴 사진 분석을 확인하세요. 사진은 서버로 보내지 않으며, 브라우저가 사이트의 정적 모델 파일을 내려받아 기기에서 분석합니다.

로컬 개발 URL은 `http://127.0.0.1:5173/animal-vibe-lab/`입니다. 하위 경로를 바꾸면 Vite `base`, Playwright `baseURL`, `src/lib/share.ts`의 `SITE_URL`을 함께 확인하고 공유 카드·정적 공유 페이지도 새 주소로 재생성해야 합니다. 다른 호스트의 루트 경로로 배포할 때 `npm run build -- --base=/`로 빌드 경로를 바꿀 수 있지만 공유 주소까지 자동 변경되지는 않습니다. 카카오 허용 도메인도 새 origin에 맞춰야 합니다. 정적 서버는 `.wasm`을 `application/wasm`으로 제공해야 합니다. 별도 클라이언트 라우터 없이 해시 링크로 화면 내에서 이동하므로 경로 재작성 설정은 필요하지 않습니다.

## 배포 확인 기록 (2026-12-18)

08:20(KST) 문서 점검 시점의 로컬 HEAD와 원격 `main`은 `3f0b5e4ceb310525a908e514bb020ff777fcb0e2`였으며 해당 푸시의 GitHub Pages 워크플로는 성공했습니다. 실제 홈페이지 JavaScript에 캐릭터 버전 `20261217-16types-v5`가 있고, 홈·여자 고양이 공유 페이지가 카드 버전 `2`를 참조하는 것을 HTTP 응답으로 확인했습니다. 홈페이지 CSP와 공유 페이지의 스크립트 차단 정책도 확인했습니다.

이때 서비스 번들에는 고양이의 이전 표현인 `깔끔함 속 가끔은 변덕도`가 남아 있었고, 로컬에서 다듬은 `자신만의 취향이 또렷한 매력`은 없었습니다. [content.md](content.md)는 수정한 소스와 함께 반영하는 문구 목록입니다. 이 절은 문서 점검 당시의 비교 기록이며, 이후 문구·문서 커밋의 배포 상태를 뜻하지 않습니다. 최신 배포는 Actions의 대상 커밋·성공 여부와 실제 서비스 응답으로 확인합니다.

공식 문서: [Vite의 GitHub Pages 배포](https://vite.dev/guide/static-deploy.html#github-pages), [GitHub Pages 사용자 지정 워크플로](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## 페이지 보안 정책

프로덕션 빌드의 홈페이지, 개인 결과 공유 페이지 32개, 궁합 공유 페이지 528개에는 CSP meta와 `referrer=no-referrer`가 포함됩니다. 홈페이지 정책은 로컬 MediaPipe 모델·WASM 실행과 카카오 SDK·공유, 설정한 경우 [익명 측정](metrics.md) 주소를 허용하며 임의의 외부 연결·인라인 JavaScript를 차단합니다. 공유 페이지는 JavaScript를 실행하지 않습니다. 이 정책은 MediaPipe가 구글로 보내려는 사용 통계도 막으므로 `connect-src`에 구글 주소를 추가하지 않습니다([설명](security.md#mediapipe-사용-통계-차단)). 개발 서버에는 프로덕션 CSP를 삽입하지 않아 Vite HMR을 유지합니다.

`netlify.toml`의 응답 헤더는 GitHub Pages에 적용되지 않습니다. CSP meta의 `frame-ancestors`도 동작하지 않으므로 이를 추가하지 않았습니다. 대신 앱은 iframe 안에서 사진 업로드·분석 UI를 렌더링하지 않고 사이트를 직접 여는 링크를 표시합니다. 이는 HTTP 프레임 차단 헤더와 동일한 기능이 아니며, 응답 헤더를 제어할 수 있는 호스팅에서는 `frame-ancestors`·`X-Frame-Options` 등을 추가할 수 있습니다.

저장소의 브랜치 보호·ruleset과 카카오 콘솔의 허용 도메인은 별도 운영 설정이며 코드 변경으로 적용되지 않습니다. [보안 검토와 코드 보완](security.md)을 참고하세요.
