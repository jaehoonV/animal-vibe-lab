export type Gender = 'male' | 'female';
export const GENDER_LABEL: Record<Gender, string> = { male: '남자', female: '여자' };
export const ANIMAL_IDS = ['cat', 'fox', 'dog', 'rabbit', 'snake', 'owl', 'alpaca', 'hamster', 'leopard', 'bear', 'tiger', 'deer', 'wolf', 'quokka', 'horse', 'otter'] as const;
export type AnimalId = (typeof ANIMAL_IDS)[number];
export type FeatureKey = 'eyeTilt' | 'eyeAspect' | 'faceAspect' | 'jawRatio' | 'mouthRatio' | 'eyeSpacing';
export type Features = Record<FeatureKey, number>;
export interface AnimalProfile { target: Features; weights: Features }
export interface Animal {
  id: AnimalId;
  name: string;
  english: string;
  emoji: string;
  color: string;
  background: string;
  headline: string;
  traits: readonly [string, string, string];
  appearance: readonly [string, string, string];
  tags: readonly [string, string];
  images: Record<Gender, string>;
  imagePosition?: Partial<Record<Gender, string>>;
  copy: Record<Gender, string>;
  profiles: Record<Gender, AnimalProfile>;
}

export const FEATURE_KEYS: FeatureKey[] = ['eyeTilt', 'eyeAspect', 'faceAspect', 'jawRatio', 'mouthRatio', 'eyeSpacing'];
/**
 * Typical values and spread of the six measurements, taken with the real model from the 32 bundled portraits, measured exactly as analyzeFaces does.
 * Profile targets below sit around this centre, so every animal is reachable. See docs/development.md before changing them.
 */
export const FEATURE_CENTERS: Features = { eyeTilt: 5.8, eyeAspect: 0.305, faceAspect: 1.208, jawRatio: 0.798, mouthRatio: 0.423, eyeSpacing: 0.441 };
export const FEATURE_SCALES: Features = { eyeTilt: 2.3, eyeAspect: 0.066, faceAspect: 0.049, jawRatio: 0.022, mouthRatio: 0.045, eyeSpacing: 0.014 };
const commonWeights: Features = { eyeTilt: 1.1, eyeAspect: 1.2, faceAspect: 0.95, jawRatio: 0.7, mouthRatio: 0.55, eyeSpacing: 0.4 };
const APPEARANCE: Record<AnimalId, Animal['appearance']> = {
  "cat": [
    "올라간 아몬드형 눈매",
    "짧고 갸름한 턱선",
    "차분하게 다문 입"
  ],
  "fox": [
    "길고 날렵한 눈매",
    "도드라진 광대와 뾰족한 턱",
    "한쪽만 살짝 올린 미소"
  ],
  "dog": [
    "살짝 내려간 둥근 눈매",
    "부드럽고 둥근 얼굴선",
    "편안하게 열린 미소"
  ],
  "rabbit": [
    "세로로 또렷한 동그란 눈",
    "작고 짧은 하관",
    "수줍게 보이는 앞니 미소"
  ],
  "snake": [
    "길고 가느다란 수평 눈매",
    "길게 뻗은 중안부",
    "표정 변화가 적은 얇은 입술"
  ],
  "owl": [
    "간격이 여유로운 둥근 눈",
    "짧고 넓은 중안부",
    "차분하게 집중한 시선"
  ],
  "alpaca": [
    "길고 둥근 세로형 얼굴",
    "표정이 잘 드러나는 입매",
    "살짝 엉뚱한 비대칭 미소"
  ],
  "hamster": [
    "짧고 동그란 얼굴",
    "도톰한 볼과 작은 코",
    "작게 다문 편안한 입"
  ],
  "leopard": [
    "높게 드러나는 광대선",
    "또렷한 아몬드형 눈매",
    "성숙하고 선명한 입술선"
  ],
  "bear": [
    "넓고 묵직한 턱과 볼",
    "작고 깊이 자리한 눈",
    "든든하고 부드러운 미소"
  ],
  "tiger": [
    "굵고 힘 있는 눈썹과 눈매",
    "각이 선명한 사각 턱",
    "정면을 향한 단단한 시선"
  ],
  "deer": [
    "맑고 길게 내려가는 눈매",
    "길고 가느다란 얼굴선",
    "섬세한 턱과 긴 목선"
  ],
  "wolf": [
    "깊고 날카로운 눈매",
    "긴 콧대와 마른 광대선",
    "단단하게 닫힌 입매"
  ],
  "quokka": [
    "웃을 때 접히는 초승달 눈",
    "넓고 활짝 열린 미소",
    "위로 올라가는 볼과 입꼬리"
  ],
  "horse": [
    "길고 시원한 얼굴선",
    "또렷한 콧대와 넓은 입매",
    "탁 트인 밝은 미소"
  ],
  "otter": [
    "반짝이는 또렷한 눈",
    "부드럽고 짧은 얼굴선",
    "장난기 섞인 생기 있는 미소"
  ]
};
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const CHARACTER_IMAGE_REVISION = '20261216-16types-v4';

function animal(
  id: AnimalId, name: string, english: string, emoji: string, color: string, background: string,
  headline: string, traits: Animal['traits'], tags: Animal['tags'], target: Features,
  weightOverrides: Partial<Features> = {},
): Animal {
  const weights: Features = { ...commonWeights, ...weightOverrides };
  return {
    id, name: `${name}상`, english, emoji, color, background, headline, traits, tags,
    appearance: APPEARANCE[id],
    images: { male: asset(`characters/male/${id}.png?v=${CHARACTER_IMAGE_REVISION}`), female: asset(`characters/female/${id}.png?v=${CHARACTER_IMAGE_REVISION}`) },
    copy: { male: `${name}의 분위기를 담은 남자 캐릭터`, female: `${name}의 분위기를 담은 여자 캐릭터` },
    // No validated gender-specific calibration exists. Both profiles intentionally use the same criteria.
    profiles: {
      male: { target: { ...target }, weights: { ...weights } },
      female: { target: { ...target }, weights: { ...weights } },
    },
  };
}

export const ANIMALS: readonly Animal[] = [
  animal('cat', '고양이', 'CAT', '🐈', '#7855bc', '#eee7f6', '무심한 듯, 자꾸 눈길이 가는', ['도도하고 세련된 분위기', '혼자만의 시간을 소중하게', '깔끔함 속 가끔은 변덕도'], ['시크한 매력', '마이 페이스'], { eyeTilt: 8.22, eyeAspect: 0.262, faceAspect: 1.198, jawRatio: 0.782, mouthRatio: 0.392, eyeSpacing: 0.430 }),
  animal('fox', '여우', 'FOX', '🦊', '#b06c38', '#fae9da', '센스 있게, 모두를 사로잡는', ['일도 관계도 야무지게', '사람을 끌어당기는 매력', '화날 땐 누구보다 단호하게'], ['타고난 센스', '반전 매력'], { eyeTilt: 8.71, eyeAspect: 0.248, faceAspect: 1.223, jawRatio: 0.775, mouthRatio: 0.417, eyeSpacing: 0.439 }),
  animal('dog', '강아지', 'PUPPY', '🐶', '#9a763e', '#f5eddb', '같이 있으면, 기분이 좋아지는', ['누구와도 편안한 친화력', '마음을 솔직하게 표현', '외로울 땐 함께하는 시간'], ['햇살 같은', '솔직한 마음'], { eyeTilt: 3.20, eyeAspect: 0.343, faceAspect: 1.169, jawRatio: 0.804, mouthRatio: 0.433, eyeSpacing: 0.430 }),
  animal('rabbit', '토끼', 'RABBIT', '🐰', '#b36d86', '#f8e8ed', '사랑스러움이, 자연스럽게 묻어나는', ['자연스럽게 나오는 애교', '작은 것까지 챙기는 배려', '좋아할수록 살짝 질투도'], ['다정한 눈빛', '러블리'], { eyeTilt: 5.07, eyeAspect: 0.388, faceAspect: 1.213, jawRatio: 0.765, mouthRatio: 0.371, eyeSpacing: 0.438 }),
  animal('snake', '뱀', 'SNAKE', '🐍', '#627c5d', '#e8efe2', '알수록 더, 궁금해지는', ['쉽게 읽히지 않는 신비로움', '한 번 정하면 끝까지', '조용하지만 강한 집념'], ['미스터리', '깊은 집중력'], { eyeTilt: 6.83, eyeAspect: 0.227, faceAspect: 1.240, jawRatio: 0.779, mouthRatio: 0.405, eyeSpacing: 0.426 }),
  animal('owl', '부엉이', 'OWL', '🦉', '#807054', '#eee9dc', '조용한 눈빛 속, 반짝이는 생각', ['알아가는 즐거움을 아는', '밤에 살아나는 집중력', '놓치지 않는 세심한 관찰'], ['관찰의 달인', '나이트 아울'], { eyeTilt: 5.01, eyeAspect: 0.387, faceAspect: 1.192, jawRatio: 0.804, mouthRatio: 0.393, eyeSpacing: 0.462 }),
  animal('alpaca', '알파카', 'ALPACA', '🦙', '#aa7c65', '#f3e8df', '엉뚱해서, 더 빠져드는', ['엉뚱하고 귀여운 발상', '어디에서나 사랑받는 인기', '화날 땐 의외의 카리스마'], ['엉뚱한 매력', '인간 비타민'], { eyeTilt: 4.47, eyeAspect: 0.320, faceAspect: 1.288, jawRatio: 0.798, mouthRatio: 0.423, eyeSpacing: 0.446 }),
  animal('hamster', '햄스터', 'HAMSTER', '🐹', '#b48641', '#f8efd9', '바라보기만 해도, 마음이 포근한', ['곁에 있으면 느껴지는 힐링', '서두르지 않는 나만의 페이스', '잠을 아끼지 않는 여유'], ['작고 소중한', '힐링 메이트'], { eyeTilt: 4.53, eyeAspect: 0.336, faceAspect: 1.152, jawRatio: 0.816, mouthRatio: 0.364, eyeSpacing: 0.444 }),
  animal('leopard', '표범', 'LEOPARD', '🐆', '#966744', '#f0e4d5', '시선을 압도하는, 나만의 존재감', ['자연스럽게 드러나는 자신감', '시간이 쌓인 듯 성숙한 매력', '원하는 건 놓치지 않는 추진력'], ['독보적 아우라', '자신감'], { eyeTilt: 8.40, eyeAspect: 0.251, faceAspect: 1.211, jawRatio: 0.795, mouthRatio: 0.449, eyeSpacing: 0.451 }),
  animal('bear', '곰', 'BEAR', '🐻', '#856347', '#ede3d8', '언제든 기대고 싶은, 든든한 온기', ['마음을 품어주는 포용력', '흔들리지 않는 단단한 의지', '먹기 시작하면 멈추기 어려운'], ['든든한 편', '따뜻한 마음'], { eyeTilt: 3.68, eyeAspect: 0.281, faceAspect: 1.157, jawRatio: 0.837, mouthRatio: 0.457, eyeSpacing: 0.432 }),
  animal('tiger', '호랑이', 'TIGER', '🐯', '#ac733e', '#f4e4d0', '결정한 순간, 망설임 없이 나아가는', ['강한 카리스마와 결단력', '자연스러운 리더십의 분위기', '마음먹으면 거침없는 추진력'], ['타고난 리더', '단단한 결심'], { eyeTilt: 8.22, eyeAspect: 0.282, faceAspect: 1.194, jawRatio: 0.824, mouthRatio: 0.463, eyeSpacing: 0.433 }),
  animal('deer', '사슴', 'DEER', '🦌', '#9c8370', '#f0e9e0', '맑은 눈빛에, 다정함이 머무는', ['맑고 부드러운 눈매', '차분하고 우아한 분위기', '섬세하고 따뜻한 감성'], ['청아한 눈빛', '섬세한 온기'], { eyeTilt: 4.59, eyeAspect: 0.370, faceAspect: 1.219, jawRatio: 0.782, mouthRatio: 0.385, eyeSpacing: 0.449 }),
  animal('wolf', '늑대', 'WOLF', '🐺', '#687887', '#e5eaf0', '고요한 눈빛 속, 길들지 않는 소신', ['시크하고 야성적인 매력', '쉽게 드러내지 않는 속마음', '자기 영역과 소신을 지키는'], ['조용한 카리스마', '확고한 소신'], { eyeTilt: 7.37, eyeAspect: 0.256, faceAspect: 1.234, jawRatio: 0.792, mouthRatio: 0.423, eyeSpacing: 0.429 }),
  animal('quokka', '쿼카', 'QUOKKA', '🐾', '#a78656', '#f4ecd9', '작은 미소로, 세상을 환하게 만드는', ['미소로 전하는 긍정 에너지', '주변까지 밝아지는 친화력', '꾸밈없이 사랑스러운 매력'], ['스마일 메이커', '긍정 에너지'], { eyeTilt: 2.17, eyeAspect: 0.236, faceAspect: 1.149, jawRatio: 0.816, mouthRatio: 0.492, eyeSpacing: 0.438 }),
  animal('horse', '말', 'HORSE', '🐴', '#9e7451', '#f1e5d8', '시원한 미소로, 자유롭게 달려가는', ['시원시원하고 탁 트인 분위기', '자유롭고 활동적인 기질', '꾸밈없이 솔직한 매력'], ['자유로운 에너지', '시원한 매력'], { eyeTilt: 4.89, eyeAspect: 0.292, faceAspect: 1.295, jawRatio: 0.804, mouthRatio: 0.480, eyeSpacing: 0.439 }, { faceAspect: 1.5, mouthRatio: 0.8 }),
  animal('otter', '수달', 'OTTER', '🦦', '#5d8a81', '#e3eee8', '반짝이는 눈빛으로, 오늘을 더 즐겁게', ['반짝이는 눈빛과 개구쟁이 매력', '장난기 많고 친근한 분위기', '주변에 밝은 에너지를 주는 타입'], ['장난꾸러기', '밝은 에너지'], { eyeTilt: 5.26, eyeAspect: 0.349, faceAspect: 1.175, jawRatio: 0.801, mouthRatio: 0.461, eyeSpacing: 0.461 }, { eyeAspect: 1.4, eyeSpacing: 0.9, mouthRatio: 0.8 }),
];
export const getAnimal = (id: AnimalId): Animal => ANIMALS.find((item) => item.id === id)!;
