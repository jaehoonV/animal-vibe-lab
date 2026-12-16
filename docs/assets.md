# 캐릭터 에셋 · 16종 × 2성별, 총 32개

성별 선택은 아래의 `public/characters` 경로와 연결됩니다. 현재 버전은 **2026-12-16 미형 유지 보정본(v3) + 16종 확장본(v4)**입니다. 20~30대의 잘생기고 예쁜 인물이라는 기존 분위기를 유지하면서 눈매·얼굴형·미소로 유형 차이를 강화했습니다. PNG는 모두 1086×1448이며 도감과 결과 카드에 세로 3:4 비율로 표시합니다.

과한 잡티, 거친 피부, 수염과 노화 표현으로 자연스러움을 강조한 실험본(v2)은 사용하지 않았습니다. 원본 28장은 `output/character-archive/v1/`에 별도 보관하고, 수정본 26장과 기존 예시 2장, 신규 말상·수달상 4장을 서비스에 연결합니다. 이미지 경로에는 버전 쿼리 `20261216-16types-v4`를 붙여 이전 캐시와 구분합니다.

| 동물상 | 남자 | 여자 |
|---|---|---|
| 고양이 | `male/cat.png` · 제공 | `female/cat.png` · 기존 예시 유지 |
| 여우 | `male/fox.png` · 기존 예시 유지 | `female/fox.png` · 제공 |
| 강아지 | `male/dog.png` · 제공 | `female/dog.png` · 제공 |
| 토끼 | `male/rabbit.png` · 제공 | `female/rabbit.png` · 제공 |
| 뱀 | `male/snake.png` · 제공 | `female/snake.png` · 제공 |
| 부엉이 | `male/owl.png` · 제공 | `female/owl.png` · 제공 |
| 알파카 | `male/alpaca.png` · 제공 | `female/alpaca.png` · 제공 |
| 햄스터 | `male/hamster.png` · 제공 | `female/hamster.png` · 제공 |
| 표범 | `male/leopard.png` · 제공 | `female/leopard.png` · 제공 |
| 곰 | `male/bear.png` · 제공 | `female/bear.png` · 제공 |
| 호랑이 | `male/tiger.png` · 제공 | `female/tiger.png` · 제공 |
| 사슴 | `male/deer.png` · 제공 | `female/deer.png` · 제공 |
| 늑대 | `male/wolf.png` · 제공 | `female/wolf.png` · 제공 |
| 쿼카 | `male/quokka.png` · 제공 | `female/quokka.png` · 제공 |
| 말 | `male/horse.png` · 제공 | `female/horse.png` · 제공 |
| 수달 | `male/otter.png` · 제공 | `female/otter.png` · 제공 |

32개 경로에 각각 독립적인 인물·동물 PNG를 제공합니다. 말상·수달상의 추가 4장은 기존의 미형 유지 스타일에 맞춘 v4 확장입니다. `CharacterImage`의 `onError`는 손상 파일이나 로딩 실패에 대비해 유지합니다. 실패 시 동물 이름을 포함한 접근성 레이블, 동물 이모지와 성별 배지를 렌더링합니다. 성별을 바꾸면 새 경로를 시도하며 카드 비율은 유지됩니다. 이미지 교체 후 페이지 새로고침과 재빌드 시 반영됩니다.

## 이미지 교체

아래 경로의 PNG 파일을 바꾸고 다시 빌드합니다. 공유 카드에도 같은 이미지가 들어가므로 [공유 카드](sharing.md#sns-공유-카드)도 다시 만드세요.

```text
public/characters/{male,female}/{cat,fox,dog,rabbit,snake,owl,alpaca,hamster,leopard,bear,tiger,deer,wolf,quokka,horse,otter}.png
```

## 도감 미리보기

실제 프로덕션 빌드에서 캡처한 [남자 16종](previews/collection-male.png) · [여자 16종](previews/collection-female.png).

# 예시 이미지 제작 기록

기존 28개와 추가 말상·수달상 4개, 총 32개는 모두 내장 `image_gen` 도구로 생성한 가상 인물입니다. 기존 고양이상 여자·여우상 남자 2개는 유지하고, 26개는 각 원본 이미지를 참조해 미형을 유지하며 보정했습니다. 신규 4장의 최종 프롬프트와 경로는 [character-prompts-v4.json](character-prompts-v4.json)에 있습니다. 최종 파일은 위 표의 `public/characters/` 경로에 저장했습니다. 사용자의 업로드 사진을 사용하지 않았습니다.

보정본 26개의 **최종 프롬프트·참조 원본·저장 경로**는 [character-prompts-v3.json](character-prompts-v3.json)에 있습니다. 최초 생성 기록은 [character-prompts.json](character-prompts.json)에 있습니다. 공통 기준은 성인 인물과 해당 동물 한 마리, 매력적인 프로필 사진 스타일, 깨끗하고 건강한 피부와 절제된 실제 사진 질감입니다. 실제 사진 촬영의 기록이 아닌 AI로 만든 가상 스튜디오 장면입니다. 도감·상세·결과에는 유형별 외형 포인트도 표시합니다.

## female/cat.png 최종 프롬프트

> Use case: photorealistic-natural. Asset type: static character portrait for a Korean playful animal-face web app. Create a very natural photorealistic editorial portrait of a fictional Korean woman age 25 with subtly feline almond eyes, long dark brown hair, a cream knit top, and an actual small beautiful gray tabby cat nestled against her right shoulder at lower right. Medium closeup head and upper torso, front facing, relaxed confident expression, not glamour or sexy. Soft lavender studio background with warm diffused daylight, analog film feel, rich realistic skin and fur texture. Contemporary Korean lifestyle magazine aesthetic, elegant, understated, slight dreamy softness. Compose portrait 3:4 with complete head in upper 2/3, shoulders visible. All people are fictional adults. No human animal ears, no costume, no graphic text, no typography, no logos, no borders, no watermark.

## male/fox.png 최종 프롬프트

> Use case: photorealistic-natural. Asset type: static character portrait for a Korean playful animal-face web app. Create a very natural photorealistic editorial portrait of a fictional Korean man age 27 with refined slightly narrow eyes, short textured dark brown hair, a warm tan collared shirt, and a beautiful actual small red fox sitting alongside his shoulder at lower left. Medium closeup head and upper torso, looking at camera, gentle self-assured expression. Warm pale peach studio background, soft diffused daylight, analog film feel, realistic skin and fur texture. Contemporary Korean lifestyle magazine aesthetic, understated and approachable. Compose portrait 3:4 with complete head in upper 2/3, shoulders visible. All people are fictional adults. No human animal ears, no costume, no graphic text, no typography, no logos, no borders, no watermark.
