import { ANIMAL_IDS, type AnimalId } from './animals';

/** Playful temperaments taken from each animal's own copy. Pairs of temperaments share their main text and base score. */
const MOODS = ['cool', 'bold', 'sunny', 'gentle', 'quirky'] as const;
type Mood = (typeof MOODS)[number];
const MOOD: Record<AnimalId, Mood> = {
  cat: 'cool', snake: 'cool', wolf: 'cool',
  fox: 'bold', leopard: 'bold', tiger: 'bold',
  dog: 'sunny', quokka: 'sunny', horse: 'sunny', otter: 'sunny',
  rabbit: 'gentle', hamster: 'gentle', bear: 'gentle', deer: 'gentle',
  owl: 'quirky', alpaca: 'quirky',
};
/** What each animal brings to the other person. Reads after "고양이상이 주는". */
const GIFT: Record<AnimalId, string> = {
  cat: '적당한 거리에서 오는 편안함', fox: '분위기를 읽는 빠른 센스', dog: '숨기지 않는 솔직한 마음', rabbit: '작은 것까지 챙기는 다정함',
  snake: '한 번 정하면 변치 않는 마음', owl: '놓치지 않는 세심한 관찰', alpaca: '뜻밖의 순간에 터지는 웃음', hamster: '곁에만 있어도 풀리는 마음',
  leopard: '함께 당당해지는 자신감', bear: '언제든 기댈 수 있는 든든함', tiger: '망설일 때 이끌어 주는 결단력', deer: '마음을 가라앉히는 차분한 온기',
  wolf: '내 편을 끝까지 지키는 의리', quokka: '하루를 바꾸는 환한 미소', horse: '답답함을 날리는 시원함', otter: '지루할 틈 없는 장난기',
};
interface MoodMatch { base: number; title: string; good: string; caution: string; tip: string }
const MOOD_MATCH: Record<string, MoodMatch> = {
  'cool-cool': { base: 80, title: '말 없이도 통하는 사이', good: '서로의 거리와 혼자만의 시간을 자연스럽게 지켜 줘요.', caution: '둘 다 속마음을 늦게 꺼내서 오해가 길어질 수 있어요.', tip: '서운한 일은 그날 한마디라도 먼저 꺼내 보세요.' },
  'cool-bold': { base: 84, title: '조용한 긴장감이 흐르는 사이', good: '취향이 뚜렷해서 서로를 인정하고 좋은 자극을 받아요.', caution: '둘 다 고집이 있어 양보가 늦어질 수 있어요.', tip: '중요한 결정은 번갈아 맡아 보세요.' },
  'cool-sunny': { base: 90, title: '온도 차이가 매력인 사이', good: '한쪽은 분위기를 열고 한쪽은 중심을 잡아 줘요.', caution: '연락과 만남의 속도가 달라 서운할 수 있어요.', tip: '혼자 쉬는 시간과 함께 노는 시간을 미리 정해 보세요.' },
  'cool-gentle': { base: 88, title: '천천히 스며드는 사이', good: '따뜻한 배려에 마음이 풀리고, 조용한 곁이 힘이 돼요.', caution: '표현이 적은 쪽과 눈치를 보는 쪽으로 나뉠 수 있어요.', tip: '고맙다는 말은 아끼지 말고 소리 내어 해 주세요.' },
  'cool-quirky': { base: 85, title: '알아 갈수록 궁금한 사이', good: '남다른 생각과 깊은 집중력이 만나 대화가 끊기지 않아요.', caution: '각자의 세계에 빠지면 연락이 뜸해질 수 있어요.', tip: '둘만 아는 취미를 하나 만들어 보세요.' },
  'bold-bold': { base: 78, title: '불꽃이 튀는 사이', good: '목표가 같으면 누구보다 빠르게 해내요.', caution: '둘 다 이끌고 싶어 해서 주도권 다툼이 생길 수 있어요.', tip: '이기려 하기 전에 역할부터 나눠 보세요.' },
  'bold-sunny': { base: 91, title: '함께라면 어디든 가는 사이', good: '추진력과 밝은 에너지가 만나 계획이 바로 현실이 돼요.', caution: '둘 다 달리기만 하다 쉴 때를 놓칠 수 있어요.', tip: '하루쯤은 일정을 비워 두고 느긋하게 보내 보세요.' },
  'bold-gentle': { base: 92, title: '서로의 빈 곳을 채우는 사이', good: '단단한 결단력과 부드러운 배려가 균형을 이뤄요.', caution: '한쪽이 정하고 한쪽이 맞추는 일이 굳어질 수 있어요.', tip: '정하기 전에 “너는 어때?”를 먼저 물어보세요.' },
  'bold-quirky': { base: 83, title: '예측할 수 없어 재미있는 사이', good: '기발한 생각을 실행으로 옮겨 줄 사람이 곁에 있어요.', caution: '속도가 달라 한쪽은 답답하고 한쪽은 벅찰 수 있어요.', tip: '결론을 내기 전에 이야기를 끝까지 들어 주세요.' },
  'sunny-sunny': { base: 92, title: '웃음이 끊이지 않는 사이', good: '장난도 맞장구도 잘 통해 언제 만나도 즐거워요.', caution: '분위기를 깨기 싫어 진지한 이야기를 미룰 수 있어요.', tip: '가끔은 장난을 멈추고 속마음을 나눠 보세요.' },
  'sunny-gentle': { base: 93, title: '햇살과 담요 같은 사이', good: '밝은 기운과 포근한 배려가 만나 함께 있으면 편안해요.', caution: '서로 괜찮다고만 하다 지친 마음을 놓칠 수 있어요.', tip: '힘든 날에는 힘들다고 먼저 말해 주세요.' },
  'sunny-quirky': { base: 89, title: '매일이 새로운 사이', good: '엉뚱한 생각에 신나게 맞장구쳐 주는 짝이에요.', caution: '하고 싶은 일이 많아 마무리가 흐려질 수 있어요.', tip: '이번 주에 꼭 할 일 하나만 함께 골라 보세요.' },
  'gentle-gentle': { base: 90, title: '마음이 편히 쉬는 사이', good: '작은 변화도 알아채고 서로를 세심하게 챙겨요.', caution: '배려하다가 하고 싶은 말을 삼킬 수 있어요.', tip: '“아무거나” 대신 원하는 것을 하나씩 말해 보세요.' },
  'gentle-quirky': { base: 87, title: '다름을 포근히 안아 주는 사이', good: '엉뚱한 이야기도 끝까지 들어 주니 더 솔직해져요.', caution: '돌려 말한 마음이 제대로 전해지지 않을 수 있어요.', tip: '부탁과 서운함은 쉬운 말로 또렷하게 전해 보세요.' },
  'quirky-quirky': { base: 84, title: '둘만의 세계가 있는 사이', good: '남들은 모르는 웃음 포인트가 신기할 만큼 통해요.', caution: '이야기에 빠져 현실적인 약속을 잊을 수 있어요.', tip: '약속은 잡는 순간 함께 적어 두세요.' },
};
const SPREAD = 6;
export const MATCH_SCORES = { min: 72, max: 99 } as const;
export interface AnimalMatch { score: number; title: string; good: string; caution: string; tip: string }

/** The same two animals always get the same playful result, in either order. It does not judge a real relationship. */
export function matchAnimals(first: AnimalId, second: AnimalId): AnimalMatch {
  const [a, b] = [first, second].sort((x, y) => ANIMAL_IDS.indexOf(x) - ANIMAL_IDS.indexOf(y));
  const moods = [MOOD[a], MOOD[b]].sort((x, y) => MOODS.indexOf(x) - MOODS.indexOf(y));
  const { base, title, good, caution, tip } = MOOD_MATCH[moods.join('-')];
  let hash = 7;
  for (const char of `${a}+${b}`) hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  const score = Math.min(MATCH_SCORES.max, base + hash % (SPREAD * 2 + 1) - SPREAD);
  return { score, title: a === b ? '거울을 보는 듯한 사이' : title, good, caution, tip };
}
export const animalGift = (id: AnimalId): string => GIFT[id];
