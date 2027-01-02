// @file src/data/rhetoricPack.ts
// @brief Internal genre profiles (spec, patch, manifesto, apology, news), interjection cues, absolutes, and contrast slots.
import type { RhetoricId, RhetoricProfile } from '../engine/types';
import { parseSemanticBlocks } from './memePack';

// Words that only carry these meanings while the text is about a game.
export const GAME_LEXICON: Readonly<Record<string, readonly string[]>> = parseSemanticBlocks([
  '사기:👑|🐐 조정:🔧|⚖️ 상향:⬆️|📈 하향:⬇️|📉 버프:⬆️|💪 너프:⬇️|📉 증가:📈|⬆️ 감소:📉|⬇️ 상승:📈|⬆️ 하락:📉|⬇️ 계수:🧮|📐 확률:🎲 치명타:💥 데미지:💥 피해량:💥|🩸 피해:💥|🩸 마나:🔷 스탯:📋 사거리:🏹|🎯 이동:💨 이속:💨 공속:⚡ 범위:🎯 수정:🛠️|🔧 개선:✨|✅ 변경:🔄 보상:🎁 삭제:🗑️ 추가:🆕 미드:⚔️|🧙 정글:🌿|⚔️ 탑:🛡️|⚔️ 메타:🔄|👑 룬:🔮|⚡ 딜:⚔️|💥 강타:⚡|👊 넥서스:💎|🏰 방관:🗡️|💥 단차:🎲|🎰',
]);

// Words that carry theater/musical fandom meanings only in a theater/ticketing context.
export const THEATER_LEXICON: Readonly<Record<string, readonly string[]>> = parseSemanticBlocks([
  '자막:🎭💐 오케:🎻🎶 페어:🎭🤝 양도:🎟️🤝 본진:👑💖 퇴근길:🎭👋 단차:📐👀',
]);

export const FAN_LEXICON: Readonly<Record<string, readonly string[]>> = parseSemanticBlocks([
  '본진:👑💖',
]);

const CHILDCARE_CONTEXT_RE =
  /어린이집|유치원|돌봄|보육|방과후|초등|등원|하원|병설|원아|유아/;

const FRUIT_GRAPE_STRICT_RE =
  /씻|껍질|달콤|샤인머스캣|과일|송이|청포도|거봉|새콤|(?<![가-힣])씨(?=[가을를도만는은\s.,!?]|$)/;

const TICKETING_STRONG_RE =
  /티켓팅|피켓팅|취켓팅|이선좌|이결좌|취소표|(?<![가-힣])중블|예매|좌석/;

export function isChildcareContext(text: string): boolean {
  return CHILDCARE_CONTEXT_RE.test(text);
}

export function isFruitGrapeContext(text: string): boolean {
  return (
    FRUIT_GRAPE_STRICT_RE.test(text) ||
    (/(?:먹|맛있)/.test(text) && !TICKETING_STRONG_RE.test(text))
  );
}

export const THEATER_CONTEXT_RE =
  /연뮤|뮤지컬|연극|대학로|대극장|소극장|커튼콜|오페라글라스|회전문|회전러|이선좌|이결좌|피켓팅|티켓팅|취켓팅|취소표|시방석|시야방해|지연입장|앙상블|오케스트라|오케피트|프레스콜|프리뷰|캐스팅|페어막|관극|공연장|객석|공연(?!히|한|하|스)|(?<![가-힣])(?:자첫|자둘|자셋|자첫자막|관크|중블|총막|막공|캐슷)|(?<![가-힣])첫공(?=(?:$|[^가-힣]|(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|에는|에서는|에도|에게|한테|께|까지|부터|조차|마저|처럼|보다|이나|이라도|뿐|만큼|이야|이여|이다|입니다|이고|인데|들)(?:$|[^가-힣])))|(?<![가-힣])(?:(?:주연|조연|단역|아역|남|여|명|인기)?배우)(?!(?:자|러|고|는|려|기|게|지|면|며|다|니|네|던|시|셔|신|실|십|겠))/;

export function hasTheaterContextCue(text: string): boolean {
  if (THEATER_CONTEXT_RE.test(text)) {
    return true;
  }
  if (/(?<![가-힣])종일반/.test(text) && !isChildcareContext(text)) {
    return true;
  }
  if (text.includes('포도알') && !isFruitGrapeContext(text)) {
    return true;
  }
  return false;
}

/**
 * Genres are detected from two or more distinct weighted cues, never from a single word.
 * `spec` is scored structurally (stat nouns plus number slots), so it has no cue table.
 */
export const RHETORIC_PROFILES: Readonly<Record<RhetoricId, RhetoricProfile>> = {
  patch: {
    id: 'patch',
    theme: { id: 'patch', emoji: '🛠️', keywords: [], beats: ['🔧', '⚖️', '❗'] },
    cues: [
      [/패치\s?노트/, 2],
      [/핫픽스/, 2],
      [/(?:버그|오류)(?:를|가)?\s?수정/, 2],
      [/상향/, 1.5],
      [/하향/, 1.5],
      [/패치(?!\s?노트)/, 1],
      [/조정/, 1],
      [/업데이트/, 1],
      [/밸런스/, 0.5],
      [/너프|버프/, 0.5],
      [/변경|개선/, 0.5],
    ],
    threshold: 3,
    lexicon: GAME_LEXICON,
  },
  spec: {
    id: 'spec',
    theme: { id: 'spec', emoji: '🎮', keywords: [], beats: ['📊', '💥', '❗'] },
    cues: [],
    threshold: 1,
    lexicon: GAME_LEXICON,
  },
  manifesto: {
    id: 'manifesto',
    theme: { id: 'manifesto', emoji: '🖤', keywords: [], beats: ['⚖️', '🥀', '‼️'] },
    cues: [
      [/오늘부로/, 2],
      [/철회/, 2],
      [/간주(?:한다|하겠|합니다|될|된다)/, 1.5],
      [/결별/, 1.5],
      [/선언/, 1],
      [/일체(?![형감화])/, 1],
      [/영원히|평생(?!교육)/, 0.5],
    ],
    threshold: 3,
    lexicon: parseSemanticBlocks([
      '오늘부로:📜|⚖️ 지지:✊|🏴 지지철회:✋|💔 지지자:✊ 철회:✋|⚖️ 간주:⚖️ 선언:📜|📣 일체:⚖️|‼️ 전부:‼️|⚖️ 사랑:❤️‍🔥|💔 빛:✨|🕯️ 어둠:🌑|🖤 관계:🔗|✂️ 공격:⚔️|🛡️',
    ]),
  },
  apology: {
    id: 'apology',
    theme: { id: 'apology', emoji: '🧑‍💼', keywords: [], beats: ['🙏', '💧', '🙇'] },
    cues: [
      [/죄송/, 2],
      [/사과(?:문|드|의 말|를 드)|謝罪/, 2],
      [/불편을 (?:드|끼)/, 2],
      [/재발\s?방지/, 2],
      [/심려/, 1.5],
      [/실망을 드|송구/, 1.5],
      [/양해/, 1],
      [/점검/, 1],
      [/보상/, 1],
      [/유실|장애|누락/, 1],
      [/사고(?:에|로|가|를)/, 0.5],
      [/환불/, 0.5],
      [/고객|이용자/, 0.5],
    ],
    threshold: 3.5,
    lexicon: parseSemanticBlocks([
      '죄송:🙇|💦 사과:🙇|🙏 불편:😣|💦 재발:🔁|⚠️ 방지:🛡️ 심려:😟|💧 양해:🙏 보상:🎁|💳 점검:🔧|🛠️ 조치:🛠️|✅ 오류:⚠️|🐛 장애:⚠️|🔌 복구:🔧|✅ 안내:📢',
    ]),
  },
  news: {
    id: 'news',
    theme: { id: 'news', emoji: '🎙️', keywords: [], beats: ['‼️', '⚡', '📰'] },
    cues: [
      [/속보/, 2],
      [/단독(?!주택|으로|세대|범)/, 1.5],
      [/충격/, 1],
      [/긴급/, 1],
      [/전해졌|알려졌|밝혔|밝혀졌|포착/, 1],
      [/관계자|취재|기자/, 0.5],
      [/결국/, 0.5],
    ],
    threshold: 2.5,
    anchor: /속보|단독(?!주택|으로|세대|범)|전해졌|알려졌|밝혔|밝혀졌|포착/,
    lexicon: parseSemanticBlocks([
      '단독:🚨|🎯 속보:🚨|📢 충격:🤯|⚡😱 결국:💥|😱 발표:📢|🎤 공식:📢 입장:🎤|📄 관계자:🕴️|🗣️ 포착:📸 현장:📍|📸',
    ]),
  },
};

export const SPEC_STAT_RE =
  /체력|방어력|공격력|쿨타임|계수|확률|치명타|데미지|피해량|마나|스탯|사거리|이동\s?속도|공격\s?속도|이속|공속|지속\s?시간/g;

// One match per written number: sign, thousands groups, and decimals belong to it.
export const SPEC_NUMBER_RE = /(?:(?<!\d)[+\-−])?\d+(?:,\d{3}(?!\d))*(?:\.\d+)*/g;

/** Change arrows, shared by spec counting and change direction. */
export const ARROW_SOURCE = '(?:[→⇒>]|➡\\uFE0F?)';

// A number is a spec figure only next to a stat, an arrow, a sign, or a unit. `3일` and `2교시` are prose.
export const SPEC_FIGURE_RE = new RegExp(
  `(?:(${SPEC_STAT_RE.source})[은는이가을를도만]?\\s*:?\\s*|(${ARROW_SOURCE})\\s*)?(${SPEC_NUMBER_RE.source})(\\s?(?:초(?!등)|배|%))?`,
  'g'
);

export const ABSOLUTE_KEYS: ReadonlySet<string> = new Set([
  '평생', '영원', '절대', '무조건', '전부', '일체',
]);

// Letters that turn a dictionary key into an unrelated word (`전부터`, `일체형`, `평생교육원`).
export const UNRELATED_TAILS: Readonly<Record<string, RegExp>> = {
  평생: /^교육/,
  전부: /^터/,
  일체: /^[형감화]/,
  레알: /^마드/,
  재발: /^[견행]/,
  사기: /^(?:업|그릇|꾼|당|치)/,
  드립: /^니/,
  메모: /^리/,
  배우: /^(?:자|러|고|는|려|기|게|지|면|며|다|니|네|던|시|셔|신|실|십|겠)/,
  장검: /^[색사증토정찰역진문수열]/,
  성검: /^[색사증토정찰역진문수열]/,
  마검: /^[색사증토정찰역진문수열]/,
  단검: /^[색사증토정찰역진문수열]/,
  대검: /^[색사증토정찰역진문수열출]/,
  보검: /^[색사증토정찰역진문수열]/,
  명검: /^[색사증토정찰역진문수열]/,
  쌍검: /^[색사증토정찰역진문수열]/,
  안기: /^(?:쁘|뻐|뻤|쁜|쁨|대|관|능|구|술|준|간|록|억)/,
  안길: /^(?:어|었)/,
  파마: /^산/,
  단발: /^성/,
  염색: /^체/,
  머리: /^(?:말|맡|글)/,
  사고: /^(?:력|방식|과정|전환|체계|구조|능력|실험|유형|틀|법|술|회로|작용|활동|팔|파|싶|서$|무친|하|해|했|할|한|함|합)/,
  영구: /^(?:치|차)/,
  드림: /^(?:으로써|니다)/,
  조각: /^(?:상|가|품|보(?!다)|칼|공원|전|실|계|술|법|미|작품|미술|예술|작업|기법|기|사|배|퍼즐|케이크|케익|피자|빵|과일|수박|치즈|고기|두부|초콜릿|초코|파이|타르트|스콘|쿠키|감자|무|당근|구름|하|해|했|한|할|함|합|되|된|될|됨|됐|돼)/,
  피하지: /^방/,
  부정: /^(?:확|맥|교합|적분)/,
  부정적: /^분/,
  복사: /^(?:기(?!능)|뼈|열|꽃|냉방|난방|냉각|에너지|선|파|강도|평형|압|체|율|광|나무|밭|단)/,
  공유: /^(?:기|지|수면|림|재산|결합|전자쌍|경제|오피스|주방|숙박|모빌리티)/,
  공유기: /^능/,
  수정: /^(?:란|체|과(?!$)|구|궁|옥|탑|동굴|빛|처럼)/,
  자수: /^정/,
  전환: /^경/,
  변환: /^경/,
  기능: /^성/,
  문맥: /^압/,
  개선: /^(?:문|장군|행진|가|식|병|군|귀국|입성)/,
};

export interface InterjectionRule {
  pattern: RegExp;
  emojis: readonly string[];
}

export const INTERJECTION_RULES: readonly InterjectionRule[] = [
  { pattern: /[ㅋㅎ]{2,}/, emojis: ['🤣', '💀', '😂', '😭'] },
  { pattern: /[ㅠㅜ]+/, emojis: ['😭', '🥹', '💧'] },
  { pattern: /^(?:[아으끄꺄]+악+|꺅+|악{2,})$/, emojis: ['😱', '🤯', '🫨'] },
  { pattern: /;{2,}/, emojis: ['💦', '😅'] },
];

// Outside apologies, irony needs a workplace cue and a complaint cue together.
// Short cues count at word start only: `대회의`, `내부장치`, and `이상사태` are not about work.
export const WORKPLACE_CUE_RE =
  /직장|사무실|팀장|업무|보고서|야근|출근|퇴근|월급|(?<!사)회사|(?<![가-힣])(?:상사(?!병)|부장|연차|회의(?![적감론]|주의))/;
export const COMPLAINT_CUE_RE =
  /(?<!(?<![가-힣])안\s?)(?:짜증|열받|빡치|(?<!전)화나|화난다|미치겠|억울|답답|개같|환장|어이없|지긋지긋)(?!\S*(?:지(?:는|도|를)?|진|질)\s?않|[이은도]?\s안\s|\s?없이)/;

const NOUN_TAIL =
  '(?:은|는|이|가|을|를|의|도|만|와|과|랑|이랑|에|에서|에는|에서는|에도|까지|부터|조차|마저|처럼|보다|로|으로|라는|라고|이라|이라고|뿐|만큼|때문에|이다|입니다|이고|인데)?';
const HADA_TAIL =
  '(?:하(?:다|고|고요|며|면|면서|지|지만|게|는|는데|던|네|네요|기|니|니까|죠|자|거나|려고|려면|여|였다|겠다|겠습니다|신|셨던)|해|해서|해요|해도|해야|했다|했고|했어|했어요|했는데|했지만|했던|했습니다|한|한데|한다|할|함|합니다|합니다만)';

const contrastForms = (nouns: string, hada: string): RegExp =>
  new RegExp(`^(?:(?:${nouns})${NOUN_TAIL}|(?:${hada})${HADA_TAIL})$`);

/**
 * Irony slots. `keys` are dictionary hits; `forms` must match the whole written word, so a name or
 * compound that merely starts with a key (`회의테크`, `회의123과`) never qualifies.
 */
export const CONTRAST_SLOTS = {
  apology: {
    keys: new Set(['죄송', '사과', '불편', '재발', '심려', '양해', '점검']),
    forms: contrastForms('사과|불편|재발|심려|양해|점검', '죄송|사과|불편|재발|점검'),
    emojis: ['✨', '🌸', '🥺'],
  },
  workplace: {
    keys: new Set(['회의', '보고서', '야근', '마감', '출근', '업무', '월요일', '짜증', '답답', '억울']),
    forms: contrastForms(
      '회의|보고서|야근|마감|출근|업무|월요일|짜증',
      '회의|야근|마감|출근|답답|억울'
    ),
    emojis: ['⚖️', '👑', '🔥'],
  },
} as const satisfies Record<
  string,
  { keys: ReadonlySet<string>; forms: RegExp; emojis: readonly string[] }
>;
