# 익명 측정

서비스가 실제로 쓰이고 공유되는지 확인하려고 횟수만 셉니다. [GoatCounter](https://www.goatcounter.com/)를 사용하며, 사이트 코드를 설정하지 않으면 아무것도 보내지 않습니다.

## 세는 것

| 이름 | 시점 |
|---|---|
| `/` | 홈페이지를 열 때 |
| `visit-from-share` | 공유 페이지나 카카오톡 카드의 **나도 동물상 찾기**로 들어왔을 때 |
| `visit-from-match` | 궁합 공유 페이지나 카카오톡 카드의 **우리 궁합도 보기**로 들어왔을 때 |
| `analysis-complete` | 분석 결과가 나왔을 때 |
| `share-click` | 결과의 카카오톡·페이스북·스레드·X·링크 복사·더보기를 누를 때 |
| `match-view` | 궁합 보기를 누를 때 |
| `match-share` | 궁합 결과의 공유 버튼을 누를 때 |

GoatCounter는 같은 방문자의 같은 이름을 약 8시간 동안 한 번만 셉니다. 그래서 각 숫자는 누른 횟수보다 사람 수에 가깝습니다. 같은 통신망에서 같은 브라우저를 쓰는 사람은 한 명으로 합쳐질 수 있습니다.

`share-click`은 버튼을 누른 것이며 실제로 공유를 마쳤다는 뜻은 아닙니다. 공유 페이지만 보고 나간 사람과 **결과 이미지 만들기**는 세지 않습니다.

## 보내지 않는 것

- 사진, 얼굴 측정값, 동물상, 성별, 페이지 주소, 이전 페이지 주소는 보내지 않습니다. 위 이름과 캐시 방지용 임의 문자만 보냅니다.
- 쿠키와 브라우저 저장소를 쓰지 않습니다. GoatCounter 스크립트도 불러오지 않습니다.
- 요청을 받는 GoatCounter는 접속 IP와 브라우저 정보를 볼 수 있습니다. [GoatCounter 설명](https://www.goatcounter.com/help/privacy)에 따르면 IP와 전체 User-Agent는 저장하지 않고 브라우저 종류·운영체제·지역 같은 집계를 남깁니다.
- 추적 거부(Do Not Track, Global Privacy Control)를 켠 사람, 자동화 브라우저, 로컬 주소, 카카오톡에서 저장하려고 넘어온 화면은 세지 않습니다.

## 켜는 방법

1. [GoatCounter](https://www.goatcounter.com/signup)에 가입하고 사이트 코드를 정합니다. 주소가 `https://my-code.goatcounter.com`이면 코드는 `my-code`입니다.
2. GitHub 저장소 **Settings > Secrets and variables > Actions > Variables**에 `GOATCOUNTER_CODE`로 코드를 추가합니다. 공개되는 값이라 Secret일 필요는 없습니다.
3. **Actions**에서 배포 워크플로를 다시 실행합니다.

끄려면 변수를 지우고 다시 배포합니다. CSP는 설정한 코드의 집계 주소만 허용합니다.

## 판단 기준

업계 표준이 아니라 이 서비스의 시험용 기준입니다. 200~300명이 방문한 뒤 봅니다.

| 지표 | 계산 | 계속 진행 | 재검토 |
|---|---|---|---|
| 분석 완료율 | `analysis-complete` ÷ `/` | 50% 이상 | 30% 미만 |
| 공유 클릭률 | `share-click` ÷ `analysis-complete` | 15% 이상 | 5% 미만 |
| 완료자 100명당 공유 유입 | `visit-from-share` ÷ `analysis-complete` × 100 | 30명 이상 | 10명 미만 |

궁합이 공유에 도움이 되는지는 아래처럼 비교합니다. 궁합은 두 명 이상 나온 사진에서만 볼 수 있으므로 `match-view`가 작게 나오는 것은 자연스럽습니다.

| 비교 | 개인 결과 | 궁합 |
|---|---|---|
| 공유 클릭률 | `share-click` ÷ `analysis-complete` | `match-share` ÷ `match-view` |
| 공유 클릭 1명당 유입 | `visit-from-share` ÷ `share-click` | `visit-from-match` ÷ `match-share` |

전체 공유 유입은 `visit-from-share`와 `visit-from-match`를 더해서 봅니다.

코드는 `src/lib/metrics.ts`, 검사는 `src/tests/metrics.test.ts`와 `e2e/metrics.spec.ts`에 있습니다.
