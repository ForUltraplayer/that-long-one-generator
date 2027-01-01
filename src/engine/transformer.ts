/**
 * @file src/engine/transformer.ts
 * @brief Korean and Japanese emoji meme engine with auto style/theme/genre detection, budgeted slots, gap repair, document pacing, and human texture rules.
 */
import { disassemble } from 'es-hangul';
import koEmojiIndexRaw from '../data/koEmojiIndex.json';
import {
  CORE_MULTI_PUNS,
  DIRECTION_MARKERS,
  HYPE_INTENSIFIERS,
  MULTI_SYLLABLE_PUNS,
  NEGATION_MARKERS,
  PROMO_ALERT_WORDS,
  PROMO_PERSONA_WORDS,
  PROMO_TIGHT_STEMS,
  QUESTION_WORDS,
  SEMANTIC_MEME_DICT,
} from '../data/koreanMemeDict';
import {
  BARE_ONLY_PRONOUNS,
  CONNECTOR_WORDS,
  ENDING_REACTIONS,
  FALLBACK_THEME,
  FIRST_PERSON_PRONOUNS,
  ONE_SYLLABLE_VERBS,
  PLURAL_PRONOUNS,
  PRONOUN_SKIP_PREFIXES,
  SECOND_PERSON_PRONOUNS,
  THEME_PROFILES,
  TIME_CLOCK_WORDS,
  TIME_HOURGLASS_WORDS,
  VERB_ENDING_PATTERN,
  WORD_INITIAL_KEYS,
} from '../data/memePack';
import {
  ABSOLUTE_KEYS,
  ARROW_SOURCE,
  COMPLAINT_CUE_RE,
  CONTRAST_SLOTS,
  GAME_LEXICON,
  RHETORIC_PROFILES,
  SPEC_STAT_RE,
  WORKPLACE_CUE_RE,
} from '../data/rhetoricPack';
import type { TextSpan } from './addresses';
import {
  countTextStats,
  cutsWord,
  findInnerMatches,
  findWholeNames,
  hasPastTenseBatchim,
  isEmojiGrapheme,
  isHangulSyllable,
  splitGraphemes,
  stripKoreanSuffix,
  tokenize,
  tokenSyllables,
  type TextToken,
} from './koreanMorph';
import { analyzeJapanese, createJapanesePack } from './jaCollector';
import { detectLanguage } from './language';
import { createPrng, pickOne } from './prng';
import {
  detectRhetoric,
  findInterjection,
  hasUnrelatedTail,
  isAtOrAfter,
  KOREAN_RULES,
  PACING_ZONES,
  planDocument,
  refKey,
  scaleQuestionRuns,
  zoneAt,
  type PacingZone,
  type TokenRef,
} from './rhetoric';
import {
  extractCheckEmojis,
  pickWeightedEmoji,
  type LanguagePack,
  type LineCandidates,
  type LineOptions,
  type RhythmState,
  type SlotCandidate,
} from './slots';
import type {
  CustomRule,
  InputAnalysis,
  LanguageMode,
  StyleId,
  ThemeProfile,
  TransformOptions,
  TransformResult,
} from './types';

const KO_EMOJI_INDEX: Readonly<Record<string, readonly string[]>> = koEmojiIndexRaw;

const SORTED_MULTI_PUN_KEYS: readonly string[] = Object.keys(MULTI_SYLLABLE_PUNS).sort(
  (a, b) => b.length - a.length
);

const SORTED_NEG_KEYS: readonly string[] = Object.keys(NEGATION_MARKERS).sort(
  (a, b) => b.length - a.length
);

const DENSITY_AT_100: Readonly<Record<StyleId, number>> = {
  madness: 4.6,
  promo: 3.0,
  hype: 3.6,
  mild: 4.5,
};

const MAX_GAP_AT_100: Readonly<Record<StyleId, number>> = {
  madness: 4,
  promo: 7,
  hype: 7,
  mild: 999,
};

const PROMO_EXCLUSIVE_CUES: readonly string[] = [
  '한정', '판매가', '특전', '할인', '특가', '세일', '반값', '쿠폰',
  '선착순', '마감임박', '대방출', '사은품', '한정판', '추천하오', '키트',
  '전 품목', '단 하루', '신제품', '품절', '매진',
];

const PROMO_SECONDARY_CUES: readonly string[] = [
  '판매', '무료', '이벤트', '혜택', '구매', '주문', '배송', '신청',
  '서두르세요', '긴급', '속보', '보시오', '계약',
];

const HYPE_EXCLUSIVE_CUES: readonly string[] = [
  '최애', '덕질', '입덕', '콘서트', '무대', '레전드', '비주얼', '미모',
  '얼굴천재', '갓벽', '아이돌', '얼빡', '심쿵', '여신', '존예', '존잘',
];

const HYPE_PRAISE_CUES: readonly string[] = [
  '언니', '오빠', '사랑해', '귀여워', '귀엽', '예뻐', '예쁘', '잘생',
  '멋있', '멋지', '천사', '심장', '미쳤어요', '미쳤다', '미쳤어',
];

const HYPE_AMPLIFIER_CUES: readonly string[] = [
  '진짜', '너무', '완전', '대박', '역대급', '찐',
];

const HYPE_DARK_VETO_THEMES: ReadonlySet<string> = new Set([
  'villain', 'detective', 'gangster', 'obsession', 'rant',
]);

const HYPE_DARK_MARKERS: readonly string[] = [
  '배신', '죽여', '살인', '지옥', '복수', '답장', '읽씹', '짜증', '열받', '빡치', '억울', '답답',
];

const JOSA_CHAIN_RE =
  /^(?:은|는|이|가|을|를|의|도|만|와|과|랑|에게|한테|께|조차|마저|처럼|보다|까지|부터|로|으로|라는|라고|야|여|뿐|만큼|같은|들|들은|들이|들을|들도|님|님은|님이|이여)*$/;

const ONE_SYL_VERB_RE = new RegExp(
  `^(${Object.keys(ONE_SYLLABLE_VERBS).join('|')})(?=${VERB_ENDING_PATTERN})`
);

const TWO_TOKEN_MOM_RE =
  /^몸(?:은|는|이|가|을|를|의|도|만|에게|한테|께|으로|로|까지|부터|조차|마저)?$/;

const SINO_GEON_NOUNS: ReadonlySet<string> = new Set([
  '안건', '문건', '관건', '인건', '건건', '선건', '전건', '본건', '원건',
]);

const STREET_PREFIXES: readonly string[] = [
  '밤', '뒷', '앞', '길', '큰', '작은', '번화', '시장', '먹자', '대학',
  '가로수', '도심', '옛', '시내', '중심', '상가', '유흥', '명동', '홍대',
  '강남', '이태원', '서울', '동네', '골목',
];

const GEORI_VERB_ENDING_RE =
  /^(?:다|는|고|며|면|려|렸|린|릴|네|지|ㄴ다|던|자|기|니|나|군|는데|지만|니까|듯)/;

const NUMBER_WORD_RE = /^(\d[\d,]*(?:\.\d+)?)/;
const PRICE_UNIT_RE = /^(?:만|억)?(?:원|달러|엔|%)/;
const KEYCAP_COUNTER_RE = /^(?:회|시간|개|번|명|배|차|단계|종|가지|일|개월|주|년|살|점)/;
const AN_NEG_BLOCK_RE = /^안(?:경|녕|개|정|전|내|주|기|쪽|방|부|심|타|락|위|식|마|장|과|면|도|목|치|배|건)/;
const MOT_NEG_BLOCK_RE = /^못(?:난|지)/;
const QUESTION_PREFIX_RE = /^(?:왜|뭘|뭐|무엇|누구|어디|어떻게|어째서|얼마나|무슨|어떤)/;
const PROMO_PRICE_GLOBAL_RE = /(?:\d[\d,]*\s*(?:만|억)?(?:원|달러|엔)|\d+%)/g;
const PURE_HANGUL_RE = /[가-힣]/;
const DIGIT_RE = /[0-9]/;

const CALLBACK_RATE = 0.7;
const CALLBACK_WINDOW = 4;
const MOTIF_WINDOW = 6;
const MOTIF_RATE = 0.3;
const MOTIF_CAP = 3;
const CONTRAST_RATE = 0.05;
// Below this density nothing is guaranteed a slot, so question runs must not escalate either.
const PRIORITY_MIN_DENSITY = 50;
// Rhythm decisions draw from their own stream so they never shift the base emoji picks.
const RHYTHM_SEED_SALT = 0x5bd1e995;

function countOccurrences(text: string, keyword: string): number {
  if (!keyword) {
    return 0;
  }
  let count = 0;
  let pos = 0;
  while (pos < text.length) {
    const idx = text.indexOf(keyword, pos);
    if (idx === -1) {
      break;
    }
    count += 1;
    pos = idx + keyword.length;
  }
  return count;
}

/**
 * Scores the 16 curated themes by keyword matches and returns the best fit or fallback.
 */
export function detectTheme(input: string): ThemeProfile {
  const trimmedLen = input.trim().length;
  let best: ThemeProfile | null = null;
  let bestScore = 0;

  for (const theme of THEME_PROFILES) {
    const score = theme.keywords.reduce(
      (sum, kw) => sum + countOccurrences(input, kw) * (kw.length >= 3 ? 1.5 : 1),
      0
    );
    if (score > bestScore && (score >= 2 || (trimmedLen < 60 && score > 0))) {
      bestScore = score;
      best = theme;
    }
  }

  return best ?? FALLBACK_THEME;
}

// Longest first, so `한정판` is read once instead of also counting as `한정`.
const PROMO_CUE_RE = new RegExp(
  [...PROMO_EXCLUSIVE_CUES, ...PROMO_SECONDARY_CUES].sort((a, b) => b.length - a.length).join('|'),
  'g'
);

function scorePromoCues(input: string): { exclusive: number; secondary: number } {
  const cues = [...new Set(input.match(PROMO_CUE_RE) ?? [])];
  const exclusive = cues.filter((cue) => PROMO_EXCLUSIVE_CUES.includes(cue)).length;
  return { exclusive: exclusive * 2, secondary: cues.length - exclusive };
}

/**
 * Automatically selects the meme style profile from the input text without user presets.
 */
export function detectAutoStyle(input: string, theme: ThemeProfile): StyleId {
  const priceMatches = input.match(PROMO_PRICE_GLOBAL_RE);
  const priceScore = Math.min(5, (priceMatches?.length ?? 0) * 2.5);
  const { exclusive, secondary } = scorePromoCues(input);
  // Prices or percentages alone are ordinary prose; promo style would rewrite their digits.
  const cueScore = exclusive + secondary;
  if (cueScore > 0 && priceScore + cueScore >= 4) {
    return 'promo';
  }

  const exclusiveHype = HYPE_EXCLUSIVE_CUES.reduce(
    (sum, cue) => sum + (input.includes(cue) ? 2 : 0),
    0
  );
  const praiseHype = HYPE_PRAISE_CUES.reduce(
    (sum, cue) => sum + (input.includes(cue) ? 1.2 : 0),
    0
  );
  const hasCoreHype = exclusiveHype > 0 || praiseHype > 0;
  const ampHype = hasCoreHype
    ? HYPE_AMPLIFIER_CUES.reduce((sum, cue) => sum + (input.includes(cue) ? 0.8 : 0), 0)
    : 0;
  const hasDarkVeto =
    HYPE_DARK_VETO_THEMES.has(theme.id) ||
    HYPE_DARK_MARKERS.some((marker) => input.includes(marker));
  const hypeScore = exclusiveHype + praiseHype + ampHype - (hasDarkVeto ? 4 : 0);
  if (hypeScore >= 3.5) {
    return 'hype';
  }

  return 'madness';
}

/**
 * Inspects input text and returns detected theme, genre, style, and default speaker persona.
 * A detected genre keeps percentages and praise words from tipping the text into promo or hype.
 */
export function analyzeInput(input: string, language: LanguageMode = 'auto'): InputAnalysis {
  if ((language === 'auto' ? detectLanguage(input) : language) === 'ja') {
    return analyzeJapanese(input);
  }
  const rhetoric = scorePromoCues(input).exclusive >= 4 ? null : detectRhetoric(input);
  const theme = rhetoric?.theme ?? detectTheme(input);
  const style = rhetoric ? 'madness' : detectAutoStyle(input, theme);
  return {
    theme,
    rhetoric: rhetoric?.id ?? null,
    style,
    persona: theme.emoji,
    detectedLanguage: 'ko',
  };
}

function toFullwidthDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) =>
    String.fromCharCode(0xff10 + Number(digit))
  );
}

function isBlockedMimeticGeori(word: string, start: number, end: number): boolean {
  if (word.slice(start, end) !== '거리' || start === 0) {
    return false;
  }
  const before = word.slice(0, start);
  if (STREET_PREFIXES.some((prefix) => before.endsWith(prefix))) {
    return false;
  }
  const after = word.slice(end);
  return after.length === 0 ? false : GEORI_VERB_ENDING_RE.test(after);
}

function isBlockedInnerMatch(word: string, start: number, end: number): boolean {
  if (isBlockedMimeticGeori(word, start, end)) {
    return true;
  }
  const sub = word.slice(start, end);
  if (sub === '주의' && start > 0) {
    return true;
  }
  if (sub === '지도' && /^[자력부하원층]/.test(word.slice(end))) {
    return true;
  }
  if (sub === '져서' && start > 0) {
    return true;
  }
  return hasUnrelatedTail(word, sub, end);
}

/**
 * `사기` is game slang for overpowered, but `사기 위해` and `사기로 했다` are the verb "to buy".
 */
function isBuyingVerb(word: string, nextWord: string): boolean {
  return (
    (word === '사기' && /^(?:위|전|직전|힘|어|쉬|쉽|좋|싫|시작)/.test(nextWord)) ||
    (word === '사기로' && /^(?:했|한|하)/.test(nextWord)) ||
    word.startsWith('사기엔')
  );
}

interface NumberSlot {
  emoji: string;
  score: number;
  offset: number;
}

function readNumber(token: TextToken | undefined): number | null {
  const match = token?.type === 'word' ? token.value.match(NUMBER_WORD_RE) : null;
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

const ARROW_END_RE = new RegExp(`${ARROW_SOURCE}$`);
const ARROW_START_RE = new RegExp(`^=?${ARROW_SOURCE}`);
const SIGN_RE = /[+\-−]$/;
const UNIT_JOSA = '(?:으로|로|에서|까지|부터|은|는|이|가|을|를|의|도|씩|간)';
const UNIT_JOSA_RE = new RegExp(`${UNIT_JOSA}+$`);
const KNOWN_UNIT_RE = /^(?:만(?!큼)|억|초|분|시간|배|회|명|원)/;
// Units that may stand apart from their number (`50 초`, `500 ms`). Other words there are not units.
const SPACED_UNIT_RE = new RegExp(
  `^(?:만|억|초|분|시간|배|회|명|원|개|번|점|일|칸|턴|단계|레벨|%|%?[A-Za-z]+)${UNIT_JOSA}?$`
);
// Words after a changed number that describe the change or open the next stat: `10초 → 8 하향`.
const NOT_UNIT_RE = new RegExp(
  `^(?:상향|하향|증가|감소|상승|하락|버프|너프|강화|약화|조정|변경|수정|적용|${SPEC_STAT_RE.source})`
);

interface NumberSpan {
  value: number;
  /** Empty only when no unit was written; an unfamiliar one such as `ms` is kept as it is. */
  unit: string;
  sign: '+' | '-' | null;
  /** First and last token of the number, including its sign and a unit written apart from it. */
  start: number;
  end: number;
}

/** Steps over spaces, closing brackets or quotes, and the shaft of `->`. */
function skipBridge(tokens: readonly TextToken[], from: number, step: 1 | -1): number {
  let at = from;
  while (
    tokens[at]?.type === 'space' ||
    (tokens[at]?.type === 'punct' && /^[-)\]}"'’”]+$/.test(tokens[at].value))
  ) {
    at += step;
  }
  return at;
}

function isArrow(token: TextToken | undefined): boolean {
  return token?.type === 'other' && ARROW_START_RE.test(token.value);
}

function readUnit(written: string): string {
  return written.match(KNOWN_UNIT_RE)?.[0] ?? written.replace(UNIT_JOSA_RE, '').toLowerCase();
}

interface ChangeMark {
  /** Index of the arrow, or of the `에서` word. */
  at: number;
  kind: 'arrow' | 'from';
}

/**
 * Finds the arrow or `에서` right before a number that starts at `start` (sign included) and sits at `ti`.
 */
function findChangeMark(tokens: readonly TextToken[], start: number, ti: number): ChangeMark | null {
  // `→-5` and `→+5` glue the sign onto the arrow side, so look at what remains without it.
  if (start < ti && ARROW_END_RE.test(tokens[start].value.replace(SIGN_RE, ''))) {
    return { at: start, kind: 'arrow' };
  }
  let at = start - 1;
  while (tokens[at]?.type === 'space') {
    at -= 1;
  }
  if (tokens[at]?.type === 'other' && ARROW_END_RE.test(tokens[at].value)) {
    return { at, kind: 'arrow' };
  }
  return tokens[at]?.value.endsWith('에서') ? { at, kind: 'from' } : null;
}

/**
 * Reads a number with the sign glued to it and its unit, attached or spaced.
 * A hyphen between two numbers is a range, not a sign.
 */
function readSpan(tokens: readonly TextToken[], ti: number): NumberSpan | null {
  const value = readNumber(tokens[ti]);
  if (value === null) {
    return null;
  }
  const glued = tokens[ti - 1];
  const isRange = glued?.value.length === 1 && readNumber(tokens[ti - 2]) !== null;
  const mark =
    glued && glued.type !== 'word' && !isRange ? glued.value.match(SIGN_RE)?.[0] : undefined;
  const sign = mark === undefined ? null : mark === '+' ? '+' : '-';
  const start = sign === null ? ti : ti - 1;

  const attached = tokens[ti].value.replace(NUMBER_WORD_RE, '');
  const apart = tokens[ti + 1]?.type === 'space' ? tokens[ti + 2] : undefined;
  const isListedUnit = apart !== undefined && SPACED_UNIT_RE.test(apart.value);
  // On either side of a change, an unfamiliar word after the number is its unit: `5 스택 → 500 밀리초`.
  const isUnfamiliarUnit = (word: string): boolean => {
    const mark = findChangeMark(tokens, start, ti);
    return (
      !NOT_UNIT_RE.test(word) &&
      (mark?.kind === 'arrow' ||
        (mark?.kind === 'from' && word.endsWith('로')) ||
        word.endsWith('에서') ||
        isArrow(tokens[skipBridge(tokens, ti + 3, 1)]))
    );
  };
  const isApartUnit =
    attached === '' &&
    apart !== undefined &&
    (isListedUnit ||
      (apart.type === 'word' && readNumber(apart) === null && isUnfamiliarUnit(apart.value)));
  // Listed units are matched whole, so `회복` or `분노` is not cut down to `회` or `분`.
  const apartUnit = isListedUnit
    ? readUnit(apart.value)
    : apart?.value.replace(UNIT_JOSA_RE, '').toLowerCase();
  return {
    value: sign === '-' ? -value : value,
    unit: isApartUnit ? (apartUnit ?? '') : readUnit(attached),
    sign,
    start,
    end: isApartUnit ? ti + 2 : ti,
  };
}

/**
 * Finds the number a change started from: `A → B`, `A->B`, or `A에서 B로`.
 */
function readOrigin(tokens: readonly TextToken[], ti: number, target: NumberSpan): NumberSpan | null {
  const mark = findChangeMark(tokens, target.start, ti);
  if (!mark || (mark.kind === 'from' && !tokens[target.end].value.endsWith('로'))) {
    return null;
  }
  const last = mark.kind === 'arrow' ? skipBridge(tokens, mark.at - 1, -1) : mark.at;
  const attached = readSpan(tokens, last);
  if (attached) {
    return attached;
  }
  const spaced = readSpan(tokens, last - 2);
  return spaced?.end === last ? spaced : null;
}

/** `10 → 8초` shares one unit written once; `1만 → 9000` and `1초 → 500ms` do not compare directly. */
function hasSameUnit(a: NumberSpan, b: NumberSpan): boolean {
  return a.unit === b.unit || ((a.unit === '' || b.unit === '') && !/^[만억]$/.test(a.unit + b.unit));
}

/** True for the left side of a change, whose own sign is a value rather than a direction. */
function startsChange(tokens: readonly TextToken[], span: NumberSpan): boolean {
  return (
    tokens[span.end].value.endsWith('에서') || isArrow(tokens[skipBridge(tokens, span.end + 1, 1)])
  );
}

/**
 * Picks the emoji for a number in spec or patch text: change direction first, then sign, then unit.
 */
function pickSpecSlot(tokens: readonly TextToken[], ti: number, rand: () => number): NumberSlot {
  const word = tokens[ti].value;
  const target = readSpan(tokens, ti);
  const value = target?.value ?? 0;
  const before = tokens.slice(0, ti).filter((t) => t.type !== 'space');
  const origin = target && readOrigin(tokens, ti, target);
  const pointTo = (isUp: boolean, score: number): NumberSlot => ({
    emoji: pickOne(isUp ? ['⬆️', '📈'] : ['⬇️', '📉'], rand),
    score,
    offset: word.length,
  });
  if (origin && hasSameUnit(origin, target) && origin.value !== value) {
    return pointTo(value > origin.value, 93);
  }
  if (!origin && target?.sign && !startsChange(tokens, target)) {
    return pointTo(target.sign === '+', 91);
  }

  const digits = word.match(NUMBER_WORD_RE)?.[1] ?? '';
  const unit = word.slice(digits.length);
  const isChance = before.slice(-2).some((t) => t.value.startsWith('확률'));
  const unitEmoji = unit.startsWith('초')
    ? '⏱️'
    : unit.startsWith('배')
      ? '💥'
      : unit.startsWith('%')
        ? isChance ? '🎲' : value >= 100 ? '💥' : '📊'
        : null;
  return unitEmoji
    ? { emoji: unitEmoji, score: 84, offset: digits.length + 1 }
    : { emoji: '📊', score: 62, offset: word.length };
}

/**
 * Exaggerated quantities in prose (`70억 명`, `1000%`). Money amounts stay ordinary numbers.
 */
function pickHyperbolicNumber(word: string, nextWord: string, rand: () => number): NumberSlot | null {
  const match = word.match(/^(\d[\d,]*)(억|조|%)(.*)$/);
  if (!match || /^(?:원|달러|엔)/.test(match[3]) || /^(?:원|달러|엔)/.test(nextWord)) {
    return null;
  }
  const value = Number(match[1].replace(/,/g, ''));
  if (match[2] === '%' && value < 100) {
    return null;
  }
  const pool =
    match[2] === '%'
      ? value > 100 ? ['💯🔥', '🤯'] : ['💯']
      : match[2] === '억' && value >= 70 && value <= 82 ? ['🌍', '🤯'] : ['🤯', '💥'];
  return { emoji: pickOne(pool, rand), score: 95, offset: match[1].length + 1 };
}

/**
 * True when the written word is an allowed inflection standing on its own. `회의-테크`, `(주)회의`,
 * and `업무.com` are names even though one of their tokens is an ordinary noun.
 */
function isContrastWord(tokens: readonly TextToken[], ti: number, forms: RegExp): boolean {
  const [prev, next, afterNext] = [tokens[ti - 1], tokens[ti + 1], tokens[ti + 2]];
  return (
    forms.test(tokens[ti].value) &&
    (!prev || prev.type === 'space' || /^["'“‘]+$/.test(prev.value)) &&
    (!next ||
      next.type === 'space' ||
      /^[ㄱ-ㅎㅏ-ㅣ]+$/.test(next.value) ||
      (/^[.,!?~…"'”’]+$/.test(next.value) && afterNext?.type !== 'word'))
  );
}

function matchPronounLength(word: string, set: ReadonlySet<string>): number {
  if (PRONOUN_SKIP_PREFIXES.some((prefix) => word.startsWith(prefix))) {
    return 0;
  }
  const maxLen = Math.min(3, word.length);
  for (let len = maxLen; len > 0; len -= 1) {
    const head = word.slice(0, len);
    if (!set.has(head)) {
      continue;
    }
    if (BARE_ONLY_PRONOUNS.has(head) && word !== head && word !== `${head}가`) {
      continue;
    }
    if (JOSA_CHAIN_RE.test(word.slice(len))) {
      return len;
    }
  }
  return 0;
}

function isSafeFinalGeon(word: string): boolean {
  if (word.length < 2 || !word.endsWith('건')) {
    return false;
  }
  if (SINO_GEON_NOUNS.has(word)) {
    return false;
  }
  if (Object.hasOwn(SEMANTIC_MEME_DICT, word) || Object.hasOwn(KO_EMOJI_INDEX, word)) {
    return false;
  }
  const prev = word[word.length - 2];
  return isHangulSyllable(prev) && disassemble(prev).endsWith('ㄴ');
}

function parsePunInsertions(
  word: string,
  matchStart: number,
  template: string
): readonly (readonly [number, string])[] {
  const insertions: (readonly [number, string])[] = [];
  let cursor = matchStart;
  for (const g of splitGraphemes(template)) {
    if (isEmojiGrapheme(g)) {
      insertions.push([cursor, g]);
    } else if (cursor < word.length && g === word[cursor]) {
      cursor += 1;
    } else if (PURE_HANGUL_RE.test(g) || DIGIT_RE.test(g)) {
      cursor += 1;
    } else {
      insertions.push([cursor, g]);
    }
  }
  return insertions;
}

function hasSpanOverlap(a: SlotCandidate, b: SlotCandidate): boolean {
  if (a.spanEnd <= a.spanStart || b.spanEnd <= b.spanStart) {
    return false;
  }
  return Math.max(a.spanStart, b.spanStart) < Math.min(a.spanEnd, b.spanEnd);
}

function hasRepeatConflict(
  a: SlotCandidate,
  b: SlotCandidate,
  windowSyllables: number,
  signature: readonly string[]
): boolean {
  if (a.repeatCheckEmojis.length === 0 || b.repeatCheckEmojis.length === 0) {
    return false;
  }
  const dist = Math.abs(a.syllablePos - b.syllablePos);
  const isCallback = a.recurring && b.recurring && a.coreKey === b.coreKey;
  const isMotif = a.repeatCheckEmojis.every((emoji) => signature.includes(emoji));
  const window = Math.min(
    windowSyllables,
    isCallback ? CALLBACK_WINDOW : isMotif ? MOTIF_WINDOW : windowSyllables
  );
  if (dist >= window) {
    return false;
  }
  return a.repeatCheckEmojis.some((emoji) => b.repeatCheckEmojis.includes(emoji));
}

function shouldSuppressForHypeStack(emoji: string, isIntensifier: boolean, rand: () => number): string {
  const graphemes = splitGraphemes(emoji);
  if (graphemes.length !== 1) {
    return emoji;
  }
  if (isIntensifier) {
    return `${emoji}${emoji}`;
  }
  if (rand() < 0.35) {
    return `${emoji}${emoji}`;
  }
  return emoji;
}

function applyStacking(
  emoji: string,
  allowStack: boolean,
  isIntensifier: boolean,
  rand: () => number
): string {
  if (!allowStack) {
    return emoji;
  }
  return shouldSuppressForHypeStack(emoji, isIntensifier, rand);
}

/** Adds emojis at code-point offsets, so a surrogate pair such as `𠮷` counts as one character. */
function insertAt(text: string, insertions: readonly (readonly [number, string])[]): string {
  const chars = Array.from(text);
  let out = '';
  for (let i = 0; i <= chars.length; i += 1) {
    for (const [pos, em] of insertions) {
      if (pos === i) {
        out += em;
      }
    }
    if (i < chars.length) {
      out += chars[i];
    }
  }
  return out;
}

function renderToken(
  token: TextToken,
  selected: readonly SlotCandidate[],
  style: StyleId,
  splitWords: boolean,
  stackEmojis: boolean,
  insertOnly: boolean,
  rand: () => number
): string {
  if (selected.length === 0) {
    return token.value;
  }

  if (insertOnly) {
    const chars = Array.from(token.value);
    return insertAt(
      token.value,
      selected
        // An emoji right after a dangling joiner would fuse with the character before it.
        .filter((c) => chars[c.offset - 1] !== '\u200D')
        .map((c) => [
          c.offset,
          c.stackTimes
            ? c.emoji.repeat(c.stackTimes)
            : applyStacking(c.emoji, stackEmojis && c.kind === 'word', Boolean(c.stackable), rand),
        ])
    );
  }

  const wholeReplacement = selected.find((c) => c.replacement !== undefined);
  if (wholeReplacement) {
    return wholeReplacement.replacement ?? token.value;
  }

  const insertions = selected.flatMap((c) => {
    const rawList: readonly (readonly [number, string])[] =
      c.insertions ?? [[c.offset, c.emoji]];
    if (c.kind === 'pun' || c.kind === 'custom' || (style !== 'hype' && !stackEmojis && !c.stackTimes)) {
      return rawList;
    }
    if (c.stackTimes) {
      return rawList.map(([pos, em]) => [pos, em.repeat(c.stackTimes ?? 1)] as const);
    }
    return rawList.map(([pos, em]) => [
      pos,
      applyStacking(em, stackEmojis || style === 'hype', Boolean(c.stackable), rand),
    ] as const);
  });

  if (style === 'promo' && !selected.some((c) => c.kind === 'pun' || c.isTightPromo)) {
    return `${token.value} ${insertions.map(([, em]) => em).join('')}`;
  }

  if (style === 'mild' || style === 'hype' || !splitWords) {
    return `${token.value}${insertions.map(([, em]) => em).join('')}`;
  }

  return insertAt(token.value, insertions);
}

/**
 * Custom rules for tokens that hold part of a name or a foreign amount. A rule that ends inside one answers
 * after the whole of it (`RTX` in `RTX4090🦊`), and one that cuts its letters or digits (`5` in `5000円`) is skipped.
 */
function placeRulesByName(
  tokens: readonly TextToken[],
  rules: readonly CustomRule[]
): ReadonlyMap<number, { rule: CustomRule; offset: number } | null> {
  const line = tokens.map(({ value }) => value).join('');
  const names = rules.length > 0 ? findWholeNames(line) : [];
  const placed = new Map<number, { rule: CustomRule; offset: number } | null>();
  if (names.length === 0) {
    return placed;
  }
  let length = 0;
  const spans = tokens.map(({ value }) => {
    const start = length;
    length += value.length;
    return { start, end: length };
  });
  const nameAt = (at: number): TextSpan | undefined =>
    names.find(({ start, end }) => start < at && at < end);
  spans.forEach((span, ti) => {
    if (names.some(({ start, end }) => start < span.end && span.start < end)) {
      placed.set(ti, null);
    }
  });
  for (const rule of rules) {
    for (let at = line.indexOf(rule.keyword); at >= 0; at = line.indexOf(rule.keyword, at + 1)) {
      const stop = at + rule.keyword.length;
      const isCut = [at, stop].some((edge) => nameAt(edge) && cutsWord(line, edge));
      const end = nameAt(stop)?.end ?? stop;
      const ti = spans.findIndex((span) => span.start < end && end <= span.end);
      if (!isCut && placed.get(ti) === null) {
        placed.set(ti, { rule, offset: end - spans[ti].start });
      }
    }
  }
  return placed;
}

const KOREAN_PACK: LanguagePack = {
  rules: KOREAN_RULES,
  densityAt100: DENSITY_AT_100,
  maxGapAt100: MAX_GAP_AT_100,
  insertOnly: false,
  analyzeLine: (line) => {
    const tokens = tokenize(line);
    return { tokens, collect: (opts, rand) => collectLineCandidates(tokens, opts, rand) };
  },
  targetEnd: (word, dict) => stripKoreanSuffix(word, (key) => Object.hasOwn(dict, key)).stem.length,
};

function collectLineCandidates(
  tokens: readonly TextToken[],
  opts: LineOptions,
  rand: () => number
): LineCandidates {
  const { style, enablePuns, fullwidthNumbers, persona, theme, customRules, dict, plan, rhythm } = opts;
  const isSpecLike = opts.rhetoric === 'spec' || opts.rhetoric === 'patch';
  const isKnownKey = (candidate: string): boolean =>
    Object.hasOwn(dict, candidate) || Object.hasOwn(KO_EMOJI_INDEX, candidate);
  const isMad = style === 'madness';
  const isPromo = style === 'promo';
  const isHype = style === 'hype';
  const isMild = style === 'mild';

  const candidates: SlotCandidate[] = [];
  let syl = 0;
  let hasAlert = false;

  const namedRules = placeRulesByName(tokens, customRules);

  tokens.forEach((token, ti) => {
    const tokenStartSyl = syl;
    if (token.isAddress) {
      return;
    }
    const isFinal = plan.paced && isAtOrAfter({ line: opts.line, token: ti }, plan.finalStart);

    const named = namedRules.get(ti);
    const matchedCustom =
      named === undefined
        ? customRules.find((rule) => token.value.includes(rule.keyword))
        : named?.rule;

    // Laughter, crying, and screams keep their exact spelling; only the emoji burst after them grows.
    const interjection = isMild ? undefined : findInterjection(token);
    if (matchedCustom && token.type !== 'word' && (interjection || token.type === 'other')) {
      candidates.push({
        tokenIndex: ti,
        syllablePos: tokenStartSyl,
        // At the end, so a keyword such as `1` cannot split the keycap `1️⃣`.
        offset: Array.from(token.value.slice(0, named?.offset)).length,
        spanStart: 0,
        spanEnd: 0,
        emoji: matchedCustom.emoji,
        emojiCount: countTextStats(matchedCustom.emoji).emojiCount,
        score: 100,
        jitteredScore: 0,
        kind: 'custom',
        isPunct: true,
        repeatCheckEmojis: [],
      });
      return;
    }
    if (interjection && !matchedCustom) {
      const { emojis } = interjection;
      const nth = rhythm.interjections;
      rhythm.interjections += 1;
      const lead = emojis[nth % emojis.length];
      const isLong = plan.paced && token.value.length >= 4;
      const burst = isFinal
        ? lead.repeat(isLong ? 3 : 2)
        : isLong
          ? `${lead}${emojis[(nth + 1) % emojis.length]}`
          : lead;
      const cue = token.value.replace(/[?!]+/g, (stops) => (stops.includes('?') ? '❓' : '‼️'));
      const replacement = `${cue}${burst}`;
      const span = tokenSyllables(token);
      candidates.push({
        tokenIndex: ti,
        syllablePos: tokenStartSyl + span,
        offset: token.value.length,
        spanStart: 0,
        spanEnd: 0,
        emoji: burst,
        emojiCount: countTextStats(replacement).emojiCount,
        score: 90,
        jitteredScore: 0,
        kind: 'punct',
        replacement,
        isPunct: true,
        priority: 'pinned',
        repeatCheckEmojis: extractCheckEmojis(burst, persona),
      });
      syl += span;
      return;
    }

    if (token.type === 'punct') {
      const prevToken = tokens[ti - 1];
      const nextToken = tokens[ti + 1];
      const v = token.value;
      let rep: string | null = null;
      let sc = 70;
      let checkEmojis: string[] = [];
      let isOrnament = false;
      let ornamentKey: string | undefined;

      // Swap only the first `?`/`!` run so ellipses, quotes, brackets, and later stops survive.
      const swapStops = (burst: string): string => v.replace(/[?!]+/, burst);
      const questionSize = opts.questionSizes.get(refKey(opts.line, ti));

      if (v.includes('?') && v.includes('!')) {
        rep = swapStops(isMad || isHype ? '❓‼️' : '❓❗');
        sc = 95;
      } else if (v.includes('!')) {
        if (isHype) {
          rep = swapStops('‼️‼️');
        } else {
          rep = swapStops(v.length > 1 || rand() < 0.6 ? '‼️' : '❗');
        }
        sc = 95;
      } else if (v.includes('?')) {
        rep = swapStops(
          isMild
            ? '❓'
            : '❓'.repeat(questionSize ?? 1)
        );
        sc = 92;
      } else if (!isMild && /^(\.{2,}|…)/.test(v)) {
        const ellipsisPool =
          theme.id === 'obsession'
            ? ['🥀', '🥀', '💧', '😶']
            : ['💧', '🥀', '😶'];
        const picked = pickOne(ellipsisPool, rand);
        rep = `${v}${isFinal && picked !== '😶' ? picked.repeat(2) : picked}`;
        sc = 60;
        checkEmojis = extractCheckEmojis(picked, persona);
        isOrnament = true;
        ornamentKey = 'ellipsis';
      } else if (
        !isMild &&
        v.startsWith('.') &&
        !(prevToken?.type === 'word' && /^[A-Za-z]{1,2}$/.test(prevToken.value)) &&
        (nextToken === undefined || nextToken.type === 'space' || nextToken.type === 'punct')
      ) {
        const beats = theme.beats.filter((beat) => beat !== '😶');
        const usesMotif =
          isMad &&
          (opts.rhetoric !== null ||
            (plan.paced &&
              opts.signature.length > 0 &&
              rhythm.motifsUsed < MOTIF_CAP &&
              rhythm.rand() < MOTIF_RATE));
        const plain = isMad
          ? pickOne(['‼️', '❗'], rand)
          : isHype
            ? rand() < 0.35
              ? pickOne(['💓💓💓', '😭😭😭', '‼️‼️'], rand)
              : pickOne(['‼️', '✨', '💓'], rand)
            : pickOne(['❗', '✨'], rand);
        const picked = usesMotif ? beats[rhythm.motifsUsed % beats.length] : plain;
        rhythm.motifsUsed += usesMotif ? 1 : 0;
        rep = `${picked}${v.slice(1)}`;
        sc = 66;
        checkEmojis = extractCheckEmojis(picked, persona);
      } else if (!isMild && v === '~') {
        const picked = pickOne(['✨', '🎶', '😉'], rand);
        rep = `~${picked}`;
        sc = 50;
        checkEmojis = extractCheckEmojis(picked, persona);
      }

      if (rep !== null) {
        candidates.push({
          tokenIndex: ti,
          syllablePos: tokenStartSyl,
          offset: 0,
          spanStart: 0,
          spanEnd: 0,
          emoji: rep,
          emojiCount: countTextStats(rep).emojiCount,
          score: sc,
          jitteredScore: 0,
          kind: 'punct',
          replacement: rep,
          isPunct: true,
          isOrnament,
          ornamentKey,
          priority: questionSize === undefined ? undefined : 'pinned',
          repeatCheckEmojis: checkEmojis,
        });
      }
      return;
    }

    if (token.type !== 'word') {
      return;
    }

    const w = token.value;
    const n = w.length;
    const hangulCount = (w.match(/[가-힣]/g) ?? []).length;

    const { stem } = stripKoreanSuffix(w, isKnownKey);
    // `왜?` already gets its mark from the question mark when the run is scaled or emojis are sparse.
    const stop = tokens[ti + 1];
    const isMarkedByStop =
      stop?.type === 'punct' &&
      stop.value.includes('?') &&
      (opts.density < PRIORITY_MIN_DENSITY || opts.questionSizes.has(refKey(opts.line, ti + 1)));
    const following = tokens[ti + 1]?.type === 'space' ? tokens[ti + 2] : undefined;
    const nextValue = following?.type === 'word' ? following.value : '';

    const pushCandidate = (
      offset: number,
      spanStart: number,
      spanEnd: number,
      emoji: string,
      score: number,
      kind: SlotCandidate['kind'],
      extra: Partial<SlotCandidate> = {}
    ): void => {
      const repeatCheckEmojis =
        extra.repeatCheckEmojis ??
        (kind === 'persona' ? [] : extractCheckEmojis(emoji, persona));
      candidates.push({
        tokenIndex: ti,
        syllablePos: tokenStartSyl + Math.min(offset, Math.max(0, hangulCount)),
        offset,
        spanStart,
        spanEnd,
        emoji,
        emojiCount: countTextStats(emoji).emojiCount,
        score,
        jitteredScore: 0,
        kind,
        repeatCheckEmojis,
        ...extra,
      });
    };

    // 0. Custom user dictionary rules (highest priority, never budgeted)
    if (matchedCustom) {
      const end = named?.offset ?? w.indexOf(matchedCustom.keyword) + matchedCustom.keyword.length;
      pushCandidate(
        end,
        Math.max(0, end - matchedCustom.keyword.length),
        end,
        matchedCustom.emoji,
        100,
        'custom',
        { repeatCheckEmojis: [] }
      );
    }

    // 1. Promo alert brackets (긴급 / 속보 / 마감임박)
    if (isPromo && (PROMO_ALERT_WORDS.has(w) || PROMO_ALERT_WORDS.has(stem))) {
      hasAlert = true;
      pushCandidate(0, 0, n, `🚨 ${w} 🚨`, 96, 'number', {
        replacement: `🚨 ${w} 🚨`,
        emojiCount: 2,
        repeatCheckEmojis: [],
      });
    }

    if (opts.rhetoric === 'news' && /^(?:속보|단독|긴급)$/.test(w)) {
      pushCandidate(0, 0, n, '🚨🚨', 96, 'grammar', {
        insertions: [[0, '🚨'], [n, '🚨']],
        priority: 'pinned',
        repeatCheckEmojis: [],
      });
    }

    // 2. Numbers & price brackets
    // `RTX4090` and `5000円` keep their digits as they are.
    const numMatch = token.isForeignNumber ? null : w.match(/^(\d[\d,]*(?:\.\d+)?)(.*)$/);
    if (numMatch) {
      const rawDigits = numMatch[1].replace(/,|\.\d+/g, '');
      const rest = numMatch[2];
      const unitMatch = rest.match(PRICE_UNIT_RE);
      const isPriceTag = fullwidthNumbers && (unitMatch !== null || rawDigits.length >= 4);
      if (isPriceTag) {
        const unit = unitMatch ? unitMatch[0] : '';
        const tail = rest.slice(unit.length);
        const wrapped = `⚠️ ${toFullwidthDigits(numMatch[1])}${unit} ⚠️${tail}`;
        pushCandidate(0, 0, n, wrapped, 97, 'number', {
          replacement: wrapped,
          emojiCount: 2,
          repeatCheckEmojis: [],
        });
      } else if (!isMild && isSpecLike && !/^(?:패치|버전|시즌)/.test(nextValue)) {
        const slot = pickSpecSlot(tokens, ti, rhythm.rand);
        pushCandidate(slot.offset, 0, n, slot.emoji, slot.score, 'number', {
          syllablePos: tokenStartSyl + (hangulCount || 1),
        });
      } else if (!isMild && numMatch[1].length === 1 && KEYCAP_COUNTER_RE.test(rest)) {
        const keycapped = `${numMatch[1]}\uFE0F\u20E3${rest}`;
        pushCandidate(0, 0, n, keycapped, 74, 'number', {
          replacement: keycapped,
          emojiCount: 1,
          repeatCheckEmojis: [],
        });
      }
      const hyperbole =
        isMild || isSpecLike || isPriceTag ? null : pickHyperbolicNumber(w, nextValue, rhythm.rand);
      if (hyperbole) {
        pushCandidate(hyperbole.offset, 0, n, hyperbole.emoji, hyperbole.score, 'number', {
          syllablePos: tokenStartSyl + 1,
          priority: 'bypass',
        });
      }
    } else if (!token.isForeignNumber && !isMild && enablePuns && /\d/.test(w)) {
      const keycapped = w.replace(/[0-9]/g, (digit) => `${digit}\uFE0F\u20E3`);
      const digitCount = (w.match(/[0-9]/g) ?? []).length;
      pushCandidate(0, 0, n, keycapped, 96, 'number', {
        replacement: keycapped,
        emojiCount: digitCount,
        repeatCheckEmojis: [],
      });
    }

    // 3. Multi-syllable puns (core observed puns score 90)
    if (!isMild && enablePuns) {
      const hasMeaningAtStart =
        Object.hasOwn(dict, w) ||
        Object.hasOwn(dict, stem) ||
        Array.from({ length: Math.min(6, n) }, (_, i) => Math.min(6, n) - i).some(
          (len) => len >= 2 && Object.hasOwn(dict, w.slice(0, len))
        );
      const punKey = SORTED_MULTI_PUN_KEYS.find((key) => {
        if (/\d/.test(key)) {
          return false;
        }
        const idx = w.indexOf(key);
        if (idx === -1) {
          return false;
        }
        if (idx === 0) {
          return true;
        }
        return key.length >= 2 && !hasMeaningAtStart;
      });

      if (punKey) {
        const rawTemplate = MULTI_SYLLABLE_PUNS[punKey].replace(/\{P\}/g, persona);
        const idx = w.indexOf(punKey);
        const insertions = parsePunInsertions(w, idx, rawTemplate).filter(
          ([, emoji]) => !(isMarkedByStop && emoji === '❓')
        );
        if (insertions.length > 0) {
          const punEmojis = insertions.map(([, em]) => em).join('');
          const isCore =
            Object.hasOwn(CORE_MULTI_PUNS, punKey) || /^불[태타꽃]/.test(punKey);
          const punScore = isCore ? 90 : isPromo ? 52 : 79;
          candidates.push({
            tokenIndex: ti,
            syllablePos: tokenStartSyl + Math.min(insertions[0][0], Math.max(0, hangulCount)),
            offset: insertions[0][0],
            spanStart: idx,
            spanEnd: idx + punKey.length,
            emoji: punEmojis,
            emojiCount: insertions.reduce(
              (acc, [, em]) => acc + countTextStats(em).emojiCount,
              0
            ),
            score: punScore,
            jitteredScore: 0,
            kind: 'pun',
            insertions,
            repeatCheckEmojis: isCore ? [] : extractCheckEmojis(punEmojis, persona),
          });
        }
      }
    }

    // 4. Two-token pronoun rule (`이 몸[조사]`) at score 89 (beats semantic `몸: 💪` at 88)
    const isTwoTokenMom =
      ti >= 2 &&
      tokens[ti - 2].type === 'word' &&
      tokens[ti - 2].value === '이' &&
      tokens[ti - 1].type === 'space' &&
      TWO_TOKEN_MOM_RE.test(w);
    if (isTwoTokenMom && !isMild && persona) {
      pushCandidate(1, 0, 1, persona, 89, 'persona', { repeatCheckEmojis: [] });
    }

    // 5. Curated semantic meme dictionary (exact > stem > prefix > inner >= 2)
    let firstHit: { key: string; start: number; end: number; score: number } | null = null;
    const isBuying = isBuyingVerb(w, nextValue);
    if (isBuying) {
      firstHit = null;
    } else if (Object.hasOwn(dict, w)) {
      firstHit = { key: w, start: 0, end: n, score: 88 };
    } else if (stem.length > 0 && Object.hasOwn(dict, stem)) {
      firstHit = { key: stem, start: 0, end: stem.length, score: 88 };
    } else {
      for (let len = Math.min(6, n); len >= 2; len -= 1) {
        const pref = w.slice(0, len);
        if (
          Object.hasOwn(dict, pref) &&
          !isBlockedMimeticGeori(w, 0, len) &&
          !hasUnrelatedTail(w, pref)
        ) {
          firstHit = { key: pref, start: 0, end: len, score: 86 };
          break;
        }
      }
    }

    const semanticHits: { key: string; start: number; end: number; score: number }[] = [];
    if (firstHit) {
      semanticHits.push(firstHit);
    }
    if (!isMild && !isHype && !isBuying) {
      const startFrom = firstHit ? firstHit.end : 0;
      const innerHits = findInnerMatches(
        w,
        (sub, s, e) =>
          Object.hasOwn(dict, sub) &&
          !(s > 0 && WORD_INITIAL_KEYS.has(sub)) &&
          !isBlockedInnerMatch(w, s, e),
        startFrom
      );
      for (const match of innerHits) {
        semanticHits.push({
          key: match.key,
          start: match.start,
          end: match.end,
          score: firstHit ? 40 : 72,
        });
      }
    }

    for (const hit of semanticHits) {
      const pool = dict[hit.key];
      const picked = pickWeightedEmoji(pool, rand);
      const boost = isHype && HYPE_INTENSIFIERS.has(hit.key) ? 90 : hit.score;
      pushCandidate(hit.end, hit.start, hit.end, picked, boost, 'word', {
        isTightPromo: isPromo && PROMO_TIGHT_STEMS.has(hit.key),
        stackable: isHype && HYPE_INTENSIFIERS.has(hit.key),
        coreKey: hit.key,
        emojiPool: pool,
        priority:
          !isMild && hit.start === 0 && ABSOLUTE_KEYS.has(hit.key) ? 'bypass' : undefined,
      });
    }

    // 6. Promo standalone persona words
    if (isPromo && persona && PROMO_PERSONA_WORDS.has(w)) {
      pushCandidate(n, 0, n, persona, 80, 'persona', { repeatCheckEmojis: [] });
    }

    // 7. Pronouns, plural, time (clock / hourglass), direction, negation, questions, connectors, past, 1-syl verbs, endings
    if (!isMild && !isTwoTokenMom) {
      const nextWord = tokens[ti + 1]?.type === 'space' ? tokens[ti + 2] : undefined;
      const p1Len = matchPronounLength(w, FIRST_PERSON_PRONOUNS);
      const plLen = matchPronounLength(w, PLURAL_PRONOUNS);
      const p2Len = matchPronounLength(w, SECOND_PERSON_PRONOUNS);

      if (persona && p1Len > 0 && !(w === '저' && nextWord?.type === 'word')) {
        pushCandidate(p1Len, 0, p1Len, persona, 80, 'persona', { repeatCheckEmojis: [] });
      } else if (plLen > 0) {
        pushCandidate(plLen, 0, plLen, '👥', 76, 'grammar');
      } else if (p2Len > 0) {
        const secondEmoji =
          theme.id === 'detective' && w.startsWith('당신') ? persona || '🕵️' : '🫵';
        pushCandidate(p2Len, 0, p2Len, secondEmoji, 76, 'grammar', {
          repeatCheckEmojis: secondEmoji === persona ? [] : extractCheckEmojis(secondEmoji, persona),
        });
      }

      if (TIME_CLOCK_WORDS.has(w) || TIME_CLOCK_WORDS.has(stem)) {
        const end = TIME_CLOCK_WORDS.has(w) ? n : stem.length;
        pushCandidate(end, 0, end, '🕒', 78, 'grammar');
      } else if (TIME_HOURGLASS_WORDS.has(w) || TIME_HOURGLASS_WORDS.has(stem)) {
        const end = TIME_HOURGLASS_WORDS.has(w) ? n : stem.length;
        pushCandidate(end, 0, end, '⏳', 78, 'grammar');
      } else if (/^분(?=[은이을]$)/.test(w)) {
        pushCandidate(1, 0, 1, '🕒', 78, 'grammar');
      }

      if (Object.hasOwn(DIRECTION_MARKERS, w)) {
        pushCandidate(n, 0, n, DIRECTION_MARKERS[w], 78, 'grammar');
      }

      const negKey = SORTED_NEG_KEYS.find((key) => {
        if (!w.startsWith(key)) {
          return false;
        }
        if (key === '안' && AN_NEG_BLOCK_RE.test(w)) {
          return false;
        }
        if (key === '못' && MOT_NEG_BLOCK_RE.test(w)) {
          return false;
        }
        return true;
      });
      if (negKey) {
        pushCandidate(negKey.length, 0, negKey.length, NEGATION_MARKERS[negKey], 82, 'grammar');
      } else if (/^아니(?:다|야|라)?/.test(w)) {
        pushCandidate(2, 0, 2, '❌', 82, 'grammar');
      } else if (w.includes('않')) {
        const idx = w.indexOf('않');
        pushCandidate(idx + 1, idx, idx + 1, '❌', 82, 'grammar');
      } else if (w.includes('없')) {
        const idx = w.indexOf('없');
        if (!(firstHit && idx >= firstHit.start && idx < firstHit.end)) {
          pushCandidate(idx + 1, idx, idx + 1, '⛔', 82, 'grammar');
        }
      }

      if (!isMarkedByStop && (QUESTION_WORDS.has(w) || QUESTION_PREFIX_RE.test(w))) {
        pushCandidate(n, 0, n, '❓', 75, 'grammar', { repeatCheckEmojis: [] });
      }

      const nextNonSpace =
        tokens[ti + 1]?.type === 'space' ? tokens[ti + 2] : tokens[ti + 1];
      const hasFollowingStopPunct =
        nextNonSpace?.type === 'punct' && /[!?]/.test(nextNonSpace.value);
      if (CONNECTOR_WORDS.has(w) && !hasFollowingStopPunct) {
        const connEmoji = isMad || isHype ? '‼️' : '✨';
        const connScore = isMad ? 71 : isHype ? 55 : 45;
        pushCandidate(n, 0, n, connEmoji, connScore, 'grammar');
      }

      if (!firstHit) {
        const verbMatch = w.match(ONE_SYL_VERB_RE);
        if (verbMatch) {
          const verbStem = verbMatch[1];
          const pool = ONE_SYLLABLE_VERBS[verbStem];
          if (pool) {
            pushCandidate(verbStem.length, 0, verbStem.length, pickOne(pool, rand), 68, 'word');
          }
        }
      }

      const hasTrailingSentencePunct =
        tokens[ti + 1]?.type === 'punct' && /[.!?]/.test(tokens[ti + 1].value);
      if (isMad && !hasTrailingSentencePunct) {
        const endingRule = ENDING_REACTIONS.find((rule) =>
          rule.endings.some((ending) => w.length > ending.length && w.endsWith(ending))
        );
        if (endingRule) {
          const matchedEnding = endingRule.endings.find(
            (ending) => w.length > ending.length && w.endsWith(ending)
          );
          if (matchedEnding) {
            pushCandidate(
              n,
              n - matchedEnding.length,
              n,
              pickOne(endingRule.emojis, rand),
              42,
              'grammar',
              { isOrnament: true, ornamentKey: 'ending' }
            );
          }
        }
      }
    }

    // 8. Rebuilt offline koEmojiIndex fallback (exact/stem incl. 1-syl; inner >= 2 only)
    if (!firstHit) {
      if (Object.hasOwn(KO_EMOJI_INDEX, w)) {
        const picked = pickOne(KO_EMOJI_INDEX[w].slice(0, 2), rand);
        pushCandidate(n, 0, n, picked, 64, 'word', {
          coreKey: w,
          emojiPool: KO_EMOJI_INDEX[w].slice(0, 2),
        });
      } else if (stem.length >= 1 && Object.hasOwn(KO_EMOJI_INDEX, stem)) {
        const picked = pickOne(KO_EMOJI_INDEX[stem].slice(0, 2), rand);
        pushCandidate(stem.length, 0, stem.length, picked, 64, 'word', {
          coreKey: stem,
          emojiPool: KO_EMOJI_INDEX[stem].slice(0, 2),
        });
      } else if (!isMild && !isHype && stem.length >= 2) {
        const innerIdxMatches = findInnerMatches(
          stem,
          (sub, s, e) => Object.hasOwn(KO_EMOJI_INDEX, sub) && !isBlockedInnerMatch(w, s, e),
          0,
          5
        );
        if (innerIdxMatches.length > 0) {
          const match = innerIdxMatches[0];
          pushCandidate(match.end, match.start, match.end, KO_EMOJI_INDEX[match.key][0], 48, 'word');
        }
      }
    }

    // 9. Low-priority grammatical ornaments (past-tense ⏳ only when token has no meaning match; dash ➖)
    if (isMad) {
      const hasTokenMeaning = candidates.some(
        (c) =>
          c.tokenIndex === ti &&
          (c.kind === 'word' || c.kind === 'pun' || c.kind === 'custom')
      );
      if (n >= 2 && !hasTokenMeaning) {
        const chars = Array.from(w);
        const pastIdx = chars.findIndex((ch, idx) => idx < chars.length - 1 && hasPastTenseBatchim(ch));
        if (pastIdx >= 0) {
          pushCandidate(pastIdx + 1, pastIdx, pastIdx + 1, '⏳', 44, 'grammar', {
            isOrnament: true,
            ornamentKey: 'past_hourglass',
          });
        }
      }

      const dashMatch = w.match(/^같(?=은)|^정도로(?=는)|^뺏(?=어)/);
      if (dashMatch && dashMatch.index !== undefined && n > 1) {
        const pos = dashMatch.index + dashMatch[0].length;
        pushCandidate(pos, pos, pos, '➖', 28, 'grammar', {
          isOrnament: true,
          ornamentKey: 'dash',
        });
      } else if (isSafeFinalGeon(w)) {
        pushCandidate(n, n, n, '➖', 28, 'grammar', {
          isOrnament: true,
          ornamentKey: 'dash',
        });
      }
    }

    syl += hangulCount || 1;
  });

  return { candidates, totalSyllables: syl, hasAlert };
}

function withEmoji(
  c: SlotCandidate,
  emoji: string,
  persona: string,
  extra: Partial<SlotCandidate> = {}
): SlotCandidate {
  return {
    ...c,
    emoji,
    emojiCount: countTextStats(emoji).emojiCount,
    repeatCheckEmojis: emoji === persona ? [] : extractCheckEmojis(emoji, persona),
    ...extra,
  };
}

/**
 * Gives a keyword that recurs in the document the emoji it first received, about 70% of the time.
 */
function applyCallbacks(
  lines: readonly LineCandidates[],
  persona: string,
  rand: () => number
): LineCandidates[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const key of lines.flatMap(({ candidates }) => candidates.flatMap((c) => c.coreKey ?? []))) {
    (seen.has(key) ? repeated : seen).add(key);
  }
  const anchors = new Map<string, string>();
  return lines.map((line) => ({
    ...line,
    candidates: line.candidates.map((c) => {
      if (c.coreKey === undefined || !repeated.has(c.coreKey)) {
        return c;
      }
      const anchor = anchors.get(c.coreKey);
      if (anchor === undefined) {
        anchors.set(c.coreKey, c.emoji);
        return { ...c, score: c.score + 4, recurring: true, isFirstUse: true };
      }
      const others = (c.emojiPool ?? []).filter((emoji) => emoji !== anchor);
      const emoji = others.length === 0 || rand() < CALLBACK_RATE ? anchor : pickOne(others, rand);
      return withEmoji(c, emoji, persona, { score: c.score + 4, recurring: true });
    }),
  }));
}

/**
 * Aligns parallel phrases (`나의 X, 나의 Y`): every head gets the same emoji in the same slot,
 * and every target word gets one of its own.
 */
function applyParallels(
  lines: readonly LineCandidates[],
  lineTokens: readonly (readonly TextToken[])[],
  opts: Pick<LineOptions, 'plan' | 'persona' | 'dict' | 'signature' | 'pack'>
): LineCandidates[] {
  const result = lines.map((line) => ({ ...line, candidates: [...line.candidates] }));
  const at = ({ line, token }: TokenRef): SlotCandidate[] =>
    result[line].candidates.filter((c) => c.tokenIndex === token);
  const best = (ref: TokenRef): SlotCandidate | undefined =>
    at(ref)
      .filter((c) => !c.isOrnament)
      .sort((a, b) => b.score - a.score)[0];
  const replaceAt = (ref: TokenRef, next: readonly SlotCandidate[]): void => {
    result[ref.line].candidates = result[ref.line].candidates
      .filter((c) => c.tokenIndex !== ref.token)
      .concat(next);
  };

  for (const { heads, targets } of opts.plan.parallels) {
    if ([...heads, ...targets].some((ref) => at(ref).some((c) => c.kind === 'custom'))) {
      continue;
    }
    const lead = best(heads[0]);
    const aligned = heads.map((ref) =>
      at(ref).find((c) => lead && c.kind === lead.kind && c.offset === lead.offset)
    );
    heads.forEach((ref, i) => {
      const c = aligned[i];
      replaceAt(
        ref,
        lead && c && aligned.every(Boolean)
          ? [{
              ...c,
              emoji: lead.emoji,
              emojiCount: lead.emojiCount,
              replacement: lead.replacement,
              insertions: lead.insertions,
              repeatCheckEmojis: lead.repeatCheckEmojis,
              priority: 'pinned',
            }]
          : []
      );
    });

    const hits = targets.map(best);
    if (!hits.some(Boolean)) {
      continue;
    }
    targets.forEach((ref, i) => {
      const hit = hits[i];
      const tokens = lineTokens[ref.line];
      const word = tokens[ref.token].value;
      const end = opts.pack.targetEnd(word, opts.dict);
      const start = tokens.slice(0, ref.token).reduce((sum, t) => sum + tokenSyllables(t), 0);
      const motif = opts.signature[0] ?? '✨';
      replaceAt(ref, [
        hit
          ? { ...hit, priority: hit.priority ?? 'pinned' }
          : {
              tokenIndex: ref.token,
              syllablePos: start + end,
              offset: end,
              spanStart: 0,
              spanEnd: end,
              emoji: motif,
              emojiCount: 1,
              score: 70,
              jitteredScore: 0,
              kind: 'grammar',
              priority: 'pinned',
              repeatCheckEmojis: [],
            },
      ]);
    });
  }
  return result;
}

/**
 * In about 5% of apologies and workplace rants, gives one whitelisted word an ironically mismatched emoji.
 */
function applyContrast(
  lines: readonly LineCandidates[],
  lineTokens: readonly (readonly TextToken[])[],
  slots: (typeof CONTRAST_SLOTS)[keyof typeof CONTRAST_SLOTS],
  persona: string,
  rand: () => number
): LineCandidates[] {
  const eligible = lines.flatMap(({ candidates }, line) =>
    candidates.filter(
      (c) =>
        c.coreKey !== undefined &&
        c.spanStart === 0 &&
        slots.keys.has(c.coreKey) &&
        isContrastWord(lineTokens[line], c.tokenIndex, slots.forms)
    )
  );
  if (eligible.length === 0 || rand() >= CONTRAST_RATE) {
    return [...lines];
  }
  const target = pickOne(eligible, rand);
  const swapped = withEmoji(target, pickOne(slots.emojis, rand), persona, { priority: 'pinned' });
  return lines.map((line) => ({
    ...line,
    candidates: line.candidates.map((c) => (c === target ? swapped : c)),
  }));
}

function transformLine(
  src: string,
  tokens: readonly TextToken[],
  collected: LineCandidates,
  opts: LineOptions,
  rand: () => number
): string {
  if (!src.trim()) {
    return src;
  }

  const d = Math.max(0, Math.min(100, opts.density)) / 100;
  if (d <= 0) {
    return src;
  }

  const { style, persona, theme, plan, rhythm, isFirstLiveLine, isLastLiveLine } = opts;
  const { densityAt100, maxGapAt100, insertOnly } = opts.pack;
  const isMad = style === 'madness';
  const isPromo = style === 'promo';
  const isMild = style === 'mild';

  const { candidates, totalSyllables, hasAlert } = collected;

  // Custom user rules are always applied unconditionally
  const customCandidates = candidates.filter((c) => c.kind === 'custom');
  const pool = candidates
    .filter((c) => c.kind !== 'custom')
    .map((c) => ({ ...c, jitteredScore: c.score + rand() * 10 }))
    .sort((a, b) => b.jitteredScore - a.jitteredScore);
  const priorityPool =
    isMild || opts.density < PRIORITY_MIN_DENSITY
      ? []
      : pool.filter((c) => c.priority).sort((a, b) => a.syllablePos - b.syllablePos);
  const costOf = (c: SlotCandidate): number => (c.priority === 'bypass' ? 0 : c.emojiCount);

  const ceilingTarget = Math.max(1, Math.round((densityAt100[style] * d * totalSyllables) / 10));
  const ceilingAt100 = Math.max(1, Math.round((densityAt100[style] * totalSyllables) / 10));
  const maxGap = Math.round(maxGapAt100[style] / d ** 1.3);
  const ellipsisCap = Math.min(2, Math.max(1, Math.ceil(totalSyllables / 150)));

  const canSelect = (
    chosenList: readonly SlotCandidate[],
    c: SlotCandidate,
    dist: number,
    repeatWindow: number
  ): boolean => {
    if (c.ornamentKey === 'past_hourglass') {
      if (
        chosenList.some(
          (u) =>
            u.ornamentKey === 'past_hourglass' ||
            (!u.isOrnament && u.repeatCheckEmojis.includes('⏳'))
        )
      ) {
        return false;
      }
    } else if (c.ornamentKey === 'dash') {
      if (chosenList.some((u) => u.ornamentKey === 'dash')) {
        return false;
      }
    } else if (c.ornamentKey === 'ellipsis') {
      if (chosenList.filter((u) => u.ornamentKey === 'ellipsis').length >= ellipsisCap) {
        return false;
      }
      if (
        c.repeatCheckEmojis.includes('😶') &&
        chosenList.some((u) => u.repeatCheckEmojis.includes('😶'))
      ) {
        return false;
      }
    } else if (c.ornamentKey === 'ending') {
      const endings = chosenList.filter((u) => u.ornamentKey === 'ending');
      if (endings.length >= 2 || endings.some((u) => u.emoji === c.emoji)) {
        return false;
      }
    }

    return !chosenList.some((u) => {
      if (u.kind === 'custom' && u.tokenIndex === c.tokenIndex && c.kind !== 'custom') {
        return true;
      }
      if ((u.replacement !== undefined || c.replacement !== undefined) && u.tokenIndex === c.tokenIndex) {
        return true;
      }
      if (u.syllablePos === c.syllablePos && !(u.isPunct || c.isPunct)) {
        return true;
      }
      if (Math.abs(u.syllablePos - c.syllablePos) < dist && !(u.isPunct || c.isPunct)) {
        return true;
      }
      if (u.tokenIndex === c.tokenIndex) {
        if (hasSpanOverlap(u, c)) {
          return true;
        }
        const allowTwoHits =
          isMad &&
          d >= 0.8 &&
          u.kind !== 'pun' &&
          c.kind !== 'pun' &&
          !u.isOrnament &&
          !c.isOrnament;
        if (!allowTwoHits) {
          return true;
        }
        const hitsOnToken = chosenList.filter((item) => item.tokenIndex === c.tokenIndex).length;
        if (hitsOnToken >= 2) {
          return true;
        }
      }
      if (hasRepeatConflict(u, c, repeatWindow, opts.signature)) {
        return true;
      }
      return false;
    });
  };

  const selectForBudget = (
    budget: number,
    sigLimit: number,
    minDist: number,
    allowGapRepair: boolean,
    gapLimit: number
  ): { chosen: SlotCandidate[]; usedCount: number } => {
    const chosen: SlotCandidate[] = [...customCandidates];
    for (const c of priorityPool) {
      if (canSelect(chosen, c, 1, 0)) {
        chosen.push(c);
      }
    }
    let usedCount = chosen.reduce((sum, item) => sum + costOf(item), 0);

    // Pass 2: Budgeted spend (no filler candidates exist)
    for (const c of pool) {
      if (usedCount >= budget && !(c.score >= 80 && usedCount < sigLimit)) {
        continue;
      }
      // A keyword whose emoji was just used nearby takes another reading instead of going silent.
      const readings =
        c.emojiPool && c.score >= 86 && !c.recurring && !c.priority
          ? [c, ...c.emojiPool.filter((e) => e !== c.emoji).map((e) => withEmoji(c, e, persona))]
          : [c];
      const pick = readings.find((reading) => canSelect(chosen, reading, minDist, 9));
      if (pick) {
        chosen.push(pick);
        usedCount += pick.emojiCount;
      }
    }

    // Pass 3: Meaningful-only gap repair (relax gap rather than padding with filler or ornaments)
    if (allowGapRepair && !isMild) {
      for (let iter = 0; iter < 200; iter += 1) {
        const positions = [
          0,
          ...chosen.map((u) => u.syllablePos).sort((a, b) => a - b),
          totalSyllables,
        ];
        let bestGap = 0;
        let gapMid = 0;
        for (let i = 1; i < positions.length; i += 1) {
          const gap = positions[i] - positions[i - 1];
          if (gap > bestGap) {
            bestGap = gap;
            gapMid = (positions[i] + positions[i - 1]) / 2;
          }
        }
        if (bestGap <= gapLimit) {
          break;
        }

        const repairCandidate = pool
          .filter(
            (c) =>
              !chosen.includes(c) &&
              c.kind !== 'filler' &&
              !c.isOrnament &&
              (usedCount < budget || (bestGap > 7 && c.score >= 48 && usedCount + c.emojiCount <= sigLimit)) &&
              Math.abs(c.syllablePos - gapMid) < bestGap / 2 - 0.5 &&
              canSelect(chosen, c, 1, 6)
          )
          .sort(
            (a, b) =>
              b.jitteredScore -
              Math.abs(b.syllablePos - gapMid) * 3 -
              (a.jitteredScore - Math.abs(a.syllablePos - gapMid) * 3)
          )[0];

        if (!repairCandidate) {
          break;
        }
        chosen.push(repairCandidate);
        usedCount += repairCandidate.emojiCount;
      }
    }

    return { chosen, usedCount };
  };

  let selected: SlotCandidate[];
  if (d >= 0.99) {
    selected = selectForBudget(
      ceilingTarget,
      ceilingTarget * 1.5,
      isMad ? 1 : 2,
      !isMild,
      maxGap
    ).chosen;
  } else {
    const naturalCount = selectForBudget(
      ceilingAt100,
      ceilingAt100 * 1.5,
      isMad ? 1 : 2,
      !isMild,
      maxGapAt100[style]
    ).usedCount;
    const scaledBudget = Math.min(ceilingTarget, Math.max(1, Math.round(naturalCount * d)));
    selected = selectForBudget(
      scaledBudget,
      scaledBudget,
      isMad && d >= 0.85 ? 1 : 2,
      false,
      maxGap
    ).chosen;
  }

  // Pass 4: Shape the document-wide pacing curve around the unpaced selection
  if (plan.paced && !isMild) {
    const lineStart = plan.lineStarts[opts.line];
    const inZone = (zone: PacingZone) => (c: SlotCandidate): boolean =>
      zoneAt(plan, lineStart + c.syllablePos) === zone;
    const spent = (zone: PacingZone): number =>
      selected.filter(inZone(zone)).reduce((sum, c) => sum + costOf(c), 0);

    const openingSpent = spent('opening');
    let surplus = openingSpent * (1 - PACING_ZONES.opening) + rhythm.carry.opening;
    // Connectors, endings, and periods go first, then repeats, so one-off meaningful words survive.
    const keepRank = (c: SlotCandidate): number => {
      if (c.kind !== 'word' && c.kind !== 'pun' && c.score < 80) {
        return 0;
      }
      return c.recurring && !c.isFirstUse ? 1 : 2;
    };
    const removable = selected
      .filter((c) => inZone('opening')(c) && c.kind !== 'custom' && !c.priority)
      .sort(
        (a, b) => keepRank(a) - keepRank(b) || a.jitteredScore - b.jitteredScore
      );
    for (const c of removable) {
      if (surplus - c.emojiCount >= -0.5) {
        selected = selected.filter((u) => u !== c);
        surplus -= c.emojiCount;
      }
    }
    rhythm.carry.opening = Math.min(1, surplus);

    let headroom = spent('climax') * (PACING_ZONES.climax - 1) + rhythm.carry.climax;
    // Only an emphatic final sentence may stack one emoji, so calm prose ends calmly.
    if (plan.finalEmphatic) {
      const stackable = selected
        .filter(
          (c) =>
            c.kind === 'word' &&
            inZone('climax')(c) &&
            isAtOrAfter({ line: opts.line, token: c.tokenIndex }, plan.finalStart) &&
            splitGraphemes(c.emoji).length === 1
        )
        .sort((a, b) => b.syllablePos - a.syllablePos)
        .slice(0, 2);
      for (const c of stackable) {
        const extra = Math.min(2, Math.round(headroom));
        if (extra >= 1) {
          selected = selected.map((u) =>
            u === c ? { ...c, stackTimes: 1 + extra, emojiCount: 1 + extra } : u
          );
          headroom -= extra;
        }
      }
    }
    for (const c of pool.filter(inZone('climax'))) {
      if (
        headroom - c.emojiCount >= -0.5 &&
        !selected.some((u) => u.tokenIndex === c.tokenIndex && u.offset === c.offset) &&
        canSelect(selected, c, 1, 6)
      ) {
        selected = [...selected, c];
        headroom -= c.emojiCount;
      }
    }
    rhythm.carry.climax = Math.min(2, headroom);
  }

  // Pass 5: Render tokens
  let out = tokens
    .map((token, ti) =>
      renderToken(
        token,
        selected.filter((c) => c.tokenIndex === ti),
        style,
        opts.splitWords,
        opts.stackEmojis,
        opts.pack.insertOnly,
        rand
      )
    )
    .join('');

  if (isPromo && !insertOnly && d >= 0.4) {
    if (isFirstLiveLine) {
      const opener = theme.openerEmoji ?? (hasAlert ? '🚨' : theme.beats[0]);
      if (!isEmojiGrapheme(splitGraphemes(out.trimStart())[0] ?? '')) {
        out = `${opener} ${out}`;
      }
    }
    if (isLastLiveLine && persona) {
      const last = splitGraphemes(out.trimEnd()).at(-1) ?? '';
      if (!isEmojiGrapheme(last)) {
        out = `${out} ${persona}`;
      }
    }
  }

  return out;
}

/**
 * Emoji meme converter for Korean and Japanese.
 * Defaults to zero-config auto-mode (auto-detects language, style, theme, and speaker persona).
 */
export function transformText(
  input: string,
  options: TransformOptions = {}
): TransformResult {
  const analysis = analyzeInput(input, options.language);
  const { detectedLanguage } = analysis;
  const style: StyleId =
    options.style && options.style !== 'auto' ? options.style : analysis.style;
  const density = options.density ?? (style === 'mild' ? 45 : 100);
  const persona =
    options.persona === null
      ? ''
      : options.persona !== undefined
        ? options.persona
        : style === 'mild'
          ? ''
          : analysis.persona;
  const enablePuns = options.enablePuns ?? style !== 'mild';
  const splitWords = options.splitWords ?? style === 'madness';
  const fullwidthNumbers = options.fullwidthNumbers ?? style === 'promo';
  const stackEmojis = options.stackEmojis ?? style === 'hype';
  const seed = options.seed ?? 42026;
  const customRules = [...(options.customRules ?? [])]
    .filter((r) => r.keyword.trim().length > 0 && r.emoji.trim().length > 0)
    .sort((a, b) => b.keyword.length - a.keyword.length);

  if (input.length === 0 || density <= 0) {
    return {
      text: input,
      stats: {
        ...countTextStats(input),
        appliedPersona: persona,
        detectedTheme: analysis.theme.id,
        detectedStyle: style,
        detectedLanguage,
      },
    };
  }

  const rand = createPrng(seed);
  const lines = input.split('\n');
  const liveIndices = lines
    .map((line, i) => (line.trim().length > 0 ? i : -1))
    .filter((i) => i >= 0);
  const firstLive = liveIndices[0] ?? 0;
  const lastLive = liveIndices[liveIndices.length - 1] ?? lines.length - 1;

  const { theme, rhetoric } = analysis;
  const lexicon = rhetoric
    ? RHETORIC_PROFILES[rhetoric].lexicon
    : theme.id === 'gamer'
      ? GAME_LEXICON
      : {};
  const rhythm: RhythmState = {
    rand: createPrng((seed ^ RHYTHM_SEED_SALT) >>> 0),
    motifsUsed: 0,
    interjections: 0,
    carry: { opening: 0, middle: 0, climax: 0 },
  };
  rhythm.interjections = Math.floor(rhythm.rand() * 4);

  const pack =
    detectedLanguage === 'ja' ? createJapanesePack(lines, analysis, customRules) : KOREAN_PACK;
  const analyzed = lines.map(pack.analyzeLine);
  const lineTokens = analyzed.map(({ tokens }) => tokens);
  const plan = planDocument(input, lineTokens, rhetoric, pack.rules);
  const shared = {
    style,
    density,
    enablePuns,
    splitWords,
    fullwidthNumbers,
    stackEmojis,
    persona,
    theme,
    rhetoric,
    dict: { ...SEMANTIC_MEME_DICT, ...lexicon },
    signature: theme.id === 'fallback' ? [] : theme.beats.slice(0, 3),
    customRules,
    pack,
    plan,
    questionSizes: scaleQuestionRuns(
      plan.questionRuns,
      density < PRIORITY_MIN_DENSITY
        ? 0
        : (pack.densityAt100[style] * Math.min(100, density)) / 1000
    ),
    rhythm,
  };
  const lineOptions = lines.map((_, i) => ({
    ...shared,
    line: i,
    isFirstLiveLine: i === firstLive,
    isLastLiveLine: i === lastLive,
  }));

  const contrastSlots =
    rhetoric === 'apology'
      ? CONTRAST_SLOTS.apology
      : rhetoric === null &&
          (theme.id === 'worker' || theme.id === 'rant') &&
          WORKPLACE_CUE_RE.test(input) &&
          COMPLAINT_CUE_RE.test(input)
        ? CONTRAST_SLOTS.workplace
        : null;
  const collected = applyCallbacks(
    analyzed.map(({ collect }, i) => collect(lineOptions[i], rand)),
    persona,
    rhythm.rand
  );
  const contrasted =
    contrastSlots && plan.paced && style === 'madness'
      ? applyContrast(collected, lineTokens, contrastSlots, persona, rhythm.rand)
      : collected;
  const aligned =
    style === 'mild' ? contrasted : applyParallels(contrasted, lineTokens, shared);

  const transformed = lines
    .map((line, i) => transformLine(line, lineTokens[i], aligned[i], lineOptions[i], rand))
    .join('\n');

  const stats = countTextStats(transformed);
  return {
    text: transformed,
    stats: {
      ...stats,
      appliedPersona: persona,
      detectedTheme: analysis.theme.id,
      detectedStyle: style,
      detectedLanguage,
    },
  };
}
