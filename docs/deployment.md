# GitHub Pages 배포

- 저장소: https://github.com/jaehoonV/animal-vibe-lab
- 사이트: https://jaehoonv.github.io/animal-vibe-lab/
- 브랜치: `main`
- 배포 소스: **GitHub Actions**
- 워크플로: [.github/workflows/deploy.yml](../.github/workflows/deploy.yml)
- 실행 내역: https://github.com/jaehoonV/animal-vibe-lab/actions

## 최초 설정

저장소 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 선택합니다. 브랜치의 소스 파일을 직접 배포하는 방식 대신, 워크플로가 빌드한 `dist` 폴더만 배포합니다. 별도 사용자 토큰을 저장소 Secrets에 등록할 필요가 없습니다. 카카오톡 공유를 쓰려면 저장소 Variables에 `KAKAO_JS_KEY`를 추가하세요([설정 방법](sharing.md#카카오톡-공유-설정)).

`main` 푸시와 Actions의 **Run workflow**가 배포를 시작합니다. Node.js 24 환경에서 `npm ci`, `npm run setup:assets`, `npm test`, `npm run typecheck`, `npm run build`를 순서대로 수행하고, 하나라도 실패하면 배포하지 않습니다. 빌드 작업에는 소스 읽기만 허용하고, 배포 작업에만 Pages 쓰기와 OIDC 권한을 부여합니다.

## 경로와 파일

`vite.config.ts`의 `base`는 `/animal-vibe-lab/`입니다. JavaScript·CSS·글꼴·아이콘은 빌드 경로를 사용하고, 인물 PNG는 `import.meta.env.BASE_URL`을 앞에 붙입니다. 모델과 WASM은 `new URL(BASE_URL, document.baseURI)`를 기준으로 읽습니다. 따라서 모델 다운로드 주소가 사이트 루트 `/models/`로 빠지지 않습니다.

32개 캐릭터 PNG, 얼굴 모델, WASM과 라이선스는 `public`에 포함합니다. 가장 큰 개별 파일은 약 15MB로 GitHub의 100MB 제한 이내입니다. `node_modules`, `dist`, 테스트 산출물, `.env`와 이미지 작업용 `output`은 커밋하지 않습니다.

## 확인

```bash
npm test
npm run typecheck
npm run build
npm run test:browser
```

브라우저 테스트는 `http://127.0.0.1:4173/animal-vibe-lab/`에서 프로덕션 빌드를 확인합니다. 32개 이미지 로딩, 실제 모델·WASM 추론, 스캔 연출과 취소, 모션 감소, 모바일 화면을 포함합니다. 정적 리소스가 모두 `/animal-vibe-lab/` 하위에서 요청되며 오류 응답이 없는지도 확인합니다.

배포 후에는 사이트 첫 화면·도감·남녀 전환·얼굴 사진 분석을 확인하세요. 사진은 서버로 보내지 않으며, 브라우저가 사이트의 정적 모델 파일을 내려받아 기기에서 분석합니다.

로컬 개발 URL은 `http://127.0.0.1:5173/animal-vibe-lab/`입니다. 하위 경로를 바꾸면 Vite `base`와 Playwright `baseURL`을 함께 변경하세요. 다른 호스트의 루트 경로로 배포할 때는 `npm run build -- --base=/`로 빌드 경로를 바꿀 수 있습니다. 정적 서버는 `.wasm`을 `application/wasm`으로 제공해야 합니다. 별도 클라이언트 라우터 없이 해시 링크로 화면 내에서 이동하므로 경로 재작성 설정은 필요하지 않습니다.

공식 문서: [Vite의 GitHub Pages 배포](https://vite.dev/guide/static-deploy.html#github-pages), [GitHub Pages 사용자 지정 워크플로](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
