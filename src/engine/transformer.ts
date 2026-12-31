/**
 * @file src/engine/transformer.ts
 * @brief Three-pass Korean emoji meme engine with auto style/theme detection, budgeted slots, gap repair, and human texture rules.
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
} from '../data/memePack';
import {
  countTextStats,
  findInnerMatches,
  hasPastTenseBatchim,
  isEmojiGrapheme,
  isHangulSyllable,
  splitGraphemes,
  stripKoreanSuffix,
  tokenize,
  type TextToken,
} from './koreanMorph';
import { createPrng, pickOne } from './prng';
import type {
  CustomRule,
  InputAnalysis,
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

const NON_REPEAT_CHECK_EMOJIS: ReadonlySet<string> = new Set([
  '‼️', '❗', '❓', '❓‼️', '❓❗',
]);

const PRICE_UNIT_RE = /^(?:만|억)?(?:원|달러|엔|%)/;
const KEYCAP_COUNTER_RE = /^(?:회|시간|개|번|명|배|차|단계|종|가지|일|개월|주|년|살|점)/;
const AN_NEG_BLOCK_RE = /^안(?:경|녕|개|정|전|내|주|기|쪽|방|부|심|타|락|위|식|마|장|과|면|도|목|치|배|건)/;
const MOT_NEG_BLOCK_RE = /^못(?:난|지)/;
const QUESTION_PREFIX_RE = /^(?:왜|뭘|뭐|무엇|누구|어디|어떻게|어째서|얼마나|무슨|어떤)/;
const PROMO_PRICE_GLOBAL_RE = /(?:\d[\d,]*\s*(?:만|억)?(?:원|달러|엔)|\d+%)/g;
const PURE_HANGUL_RE = /[가-힣]/;
const DIGIT_RE = /[0-9]/;

interface SlotCandidate {
  tokenIndex: number;
  syllablePos: number;
  offset: number;
  spanStart: number;
  spanEnd: number;
  emoji: string;
  emojiCount: number;
  score: number;
  jitteredScore: number;
  kind: 'custom' | 'number' | 'pun' | 'word' | 'persona' | 'grammar' | 'punct' | 'filler';
  replacement?: string;
  insertions?: readonly (readonly [number, string])[];
  isPunct?: boolean;
  isTightPromo?: boolean;
  stackable?: boolean;
  isOrnament?: boolean;
  ornamentKey?: string;
  repeatCheckEmojis: readonly string[];
}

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

/**
 * Automatically selects the meme style profile from the input text without user presets.
 */
export function detectAutoStyle(input: string, theme: ThemeProfile): StyleId {
  const priceMatches = input.match(PROMO_PRICE_GLOBAL_RE);
  const priceScore = Math.min(5, (priceMatches?.length ?? 0) * 2.5);
  const exclusivePromo = PROMO_EXCLUSIVE_CUES.reduce(
    (sum, cue) => sum + (input.includes(cue) ? 2 : 0),
    0
  );
  const secondaryPromo = PROMO_SECONDARY_CUES.reduce(
    (sum, cue) => sum + (input.includes(cue) ? 1 : 0),
    0
  );
  const promoScore = priceScore + exclusivePromo + secondaryPromo;
  if (promoScore >= 4) {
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
 * Inspects input text and returns detected theme, style, and default speaker persona.
 */
export function analyzeInput(input: string): InputAnalysis {
  const theme = detectTheme(input);
  const style = detectAutoStyle(input, theme);
  return {
    theme,
    style,
    persona: theme.emoji,
  };
}

function toFullwidthDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) =>
    String.fromCharCode(0xff10 + Number(digit))
  );
}

function extractCheckEmojis(text: string, persona: string): string[] {
  return splitGraphemes(text).filter(
    (g) => isEmojiGrapheme(g) && g !== persona && !NON_REPEAT_CHECK_EMOJIS.has(g)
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
  return false;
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

function isKnownDictKey(candidate: string): boolean {
  return Object.hasOwn(SEMANTIC_MEME_DICT, candidate) || Object.hasOwn(KO_EMOJI_INDEX, candidate);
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

function pickWeightedEmoji(candidates: readonly string[], rand: () => number): string {
  if (candidates.length === 1) {
    return candidates[0];
  }
  return rand() < 0.7 ? candidates[0] : pickOne(candidates, rand);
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
  windowSyllables: number
): boolean {
  if (a.repeatCheckEmojis.length === 0 || b.repeatCheckEmojis.length === 0) {
    return false;
  }
  const dist = Math.abs(a.syllablePos - b.syllablePos);
  if (dist >= windowSyllables) {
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

function renderToken(
  token: TextToken,
  selected: readonly SlotCandidate[],
  style: StyleId,
  splitWords: boolean,
  stackEmojis: boolean,
  rand: () => number
): string {
  if (selected.length === 0) {
    return token.value;
  }

  const wholeReplacement = selected.find((c) => c.replacement !== undefined);
  if (wholeReplacement) {
    return wholeReplacement.replacement ?? token.value;
  }

  const insertions = selected.flatMap((c) => {
    const rawList: readonly (readonly [number, string])[] =
      c.insertions ?? [[c.offset, c.emoji]];
    if (style !== 'hype' && !stackEmojis) {
      return rawList;
    }
    if (c.kind === 'pun') {
      return rawList;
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

  const chars = Array.from(token.value);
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

interface LineOptions {
  style: StyleId;
  density: number;
  enablePuns: boolean;
  splitWords: boolean;
  fullwidthNumbers: boolean;
  stackEmojis: boolean;
  persona: string;
  theme: ThemeProfile;
  customRules: readonly CustomRule[];
  isFirstLiveLine: boolean;
  isLastLiveLine: boolean;
  lockedTokens?: ReadonlySet<number>;
  initialTokens?: readonly TextToken[];
}

function collectLineCandidates(
  tokens: readonly TextToken[],
  opts: LineOptions,
  rand: () => number
): { candidates: SlotCandidate[]; totalSyllables: number; hasAlert: boolean } {
  const { style, enablePuns, fullwidthNumbers, persona, theme, customRules, lockedTokens } = opts;
  const isMad = style === 'madness';
  const isPromo = style === 'promo';
  const isHype = style === 'hype';
  const isMild = style === 'mild';

  const candidates: SlotCandidate[] = [];
  let syl = 0;
  let hasAlert = false;

  tokens.forEach((token, ti) => {
    const tokenStartSyl = syl;
    const isLocked = lockedTokens?.has(ti) ?? false;

    if (token.type === 'punct') {
      if (!isLocked) {
        const prevToken = tokens[ti - 1];
        const nextToken = tokens[ti + 1];
        const v = token.value;
        let rep: string | null = null;
        let sc = 70;
        let checkEmojis: string[] = [];
        let isOrnament = false;
        let ornamentKey: string | undefined;

        if (v.includes('?') && v.includes('!')) {
          rep = isMad || isHype ? '❓‼️' : '❓❗';
          sc = 95;
        } else if (v.includes('!')) {
          if (isHype) {
            rep = '‼️‼️';
          } else {
            rep = v.length > 1 || rand() < 0.6 ? '‼️' : '❗';
          }
          sc = 95;
        } else if (v.includes('?')) {
          rep = '❓';
          sc = 92;
        } else if (!isMild && /^(\.{2,}|…)/.test(v)) {
          const ellipsisPool =
            theme.id === 'obsession'
              ? ['🥀', '🥀', '💧', '😶']
              : ['💧', '🥀', '😶'];
          const picked = pickOne(ellipsisPool, rand);
          rep = `${v}${picked}`;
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
          const picked = isMad
            ? pickOne(['‼️', '❗'], rand)
            : isHype
              ? rand() < 0.35
                ? pickOne(['💓💓💓', '😭😭😭', '‼️‼️'], rand)
                : pickOne(['‼️', '✨', '💓'], rand)
              : pickOne(['❗', '✨'], rand);
          rep = picked;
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
            repeatCheckEmojis: checkEmojis,
          });
        }
      }
      return;
    }

    if (token.type !== 'word') {
      return;
    }

    const w = token.value;
    const n = w.length;
    const hangulCount = (w.match(/[가-힣]/g) ?? []).length;

    if (!isLocked) {
      const { stem } = stripKoreanSuffix(w, isKnownDictKey);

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
      const matchedCustom = customRules.find(
        (rule) => rule.keyword.length > 0 && w.includes(rule.keyword)
      );
      if (matchedCustom) {
        const idx = w.indexOf(matchedCustom.keyword);
        pushCandidate(
          idx + matchedCustom.keyword.length,
          idx,
          idx + matchedCustom.keyword.length,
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

      // 2. Numbers & price brackets
      const numMatch = w.match(/^(\d[\d,]*)(.*)$/);
      if (numMatch) {
        const rawDigits = numMatch[1].replace(/,/g, '');
        const rest = numMatch[2];
        const unitMatch = rest.match(PRICE_UNIT_RE);
        if (fullwidthNumbers && (unitMatch !== null || rawDigits.length >= 4)) {
          const unit = unitMatch ? unitMatch[0] : '';
          const tail = rest.slice(unit.length);
          const wrapped = `⚠️ ${toFullwidthDigits(numMatch[1])}${unit} ⚠️${tail}`;
          pushCandidate(0, 0, n, wrapped, 97, 'number', {
            replacement: wrapped,
            emojiCount: 2,
            repeatCheckEmojis: [],
          });
        } else if (!isMild && rawDigits.length === 1 && KEYCAP_COUNTER_RE.test(rest)) {
          const keycapped = `${numMatch[1]}\uFE0F\u20E3${rest}`;
          pushCandidate(0, 0, n, keycapped, 74, 'number', {
            replacement: keycapped,
            emojiCount: 1,
            repeatCheckEmojis: [],
          });
        }
      } else if (!isMild && enablePuns && /\d/.test(w)) {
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
          Object.hasOwn(SEMANTIC_MEME_DICT, w) ||
          Object.hasOwn(SEMANTIC_MEME_DICT, stem) ||
          Array.from({ length: Math.min(6, n) }, (_, i) => Math.min(6, n) - i).some(
            (len) => len >= 2 && Object.hasOwn(SEMANTIC_MEME_DICT, w.slice(0, len))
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
          const insertions = parsePunInsertions(w, idx, rawTemplate);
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
      if (Object.hasOwn(SEMANTIC_MEME_DICT, w)) {
        firstHit = { key: w, start: 0, end: n, score: 88 };
      } else if (stem.length > 0 && Object.hasOwn(SEMANTIC_MEME_DICT, stem)) {
        firstHit = { key: stem, start: 0, end: stem.length, score: 88 };
      } else {
        for (let len = Math.min(6, n); len >= 2; len -= 1) {
          const pref = w.slice(0, len);
          if (Object.hasOwn(SEMANTIC_MEME_DICT, pref) && !isBlockedMimeticGeori(w, 0, len)) {
            firstHit = { key: pref, start: 0, end: len, score: 86 };
            break;
          }
        }
      }

      const semanticHits: { key: string; start: number; end: number; score: number }[] = [];
      if (firstHit) {
        semanticHits.push(firstHit);
      }
      if (!isMild && !isHype) {
        const startFrom = firstHit ? firstHit.end : 0;
        const innerHits = findInnerMatches(
          w,
          (sub, s, e) => Object.hasOwn(SEMANTIC_MEME_DICT, sub) && !isBlockedInnerMatch(w, s, e),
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
        const pool = SEMANTIC_MEME_DICT[hit.key];
        const picked = pickWeightedEmoji(pool, rand);
        const boost = isHype && HYPE_INTENSIFIERS.has(hit.key) ? 90 : hit.score;
        pushCandidate(hit.end, hit.start, hit.end, picked, boost, 'word', {
          isTightPromo: isPromo && PROMO_TIGHT_STEMS.has(hit.key),
          stackable: isHype && HYPE_INTENSIFIERS.has(hit.key),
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

        if (QUESTION_WORDS.has(w) || QUESTION_PREFIX_RE.test(w)) {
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
          pushCandidate(n, 0, n, picked, 64, 'word');
        } else if (stem.length >= 1 && Object.hasOwn(KO_EMOJI_INDEX, stem)) {
          const picked = pickOne(KO_EMOJI_INDEX[stem].slice(0, 2), rand);
          pushCandidate(stem.length, 0, stem.length, picked, 64, 'word');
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
    }

    syl += hangulCount || 1;
  });

  return { candidates, totalSyllables: syl, hasAlert };
}

function transformLine(
  src: string,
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

  const { style, persona, theme, isFirstLiveLine, isLastLiveLine } = opts;
  const isMad = style === 'madness';
  const isPromo = style === 'promo';
  const isMild = style === 'mild';

  const tokens = opts.initialTokens ?? tokenize(src);
  const { candidates, totalSyllables, hasAlert } = collectLineCandidates(
    tokens,
    opts,
    rand
  );

  // Custom user rules are always applied unconditionally
  const customCandidates = candidates.filter((c) => c.kind === 'custom');
  const pool = candidates
    .filter((c) => c.kind !== 'custom')
    .map((c) => ({ ...c, jitteredScore: c.score + rand() * 10 }))
    .sort((a, b) => b.jitteredScore - a.jitteredScore);

  const ceilingTarget = Math.max(1, Math.round((DENSITY_AT_100[style] * d * totalSyllables) / 10));
  const ceilingAt100 = Math.max(1, Math.round((DENSITY_AT_100[style] * totalSyllables) / 10));
  const maxGap = Math.round(MAX_GAP_AT_100[style] / d ** 1.3);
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
      if (hasRepeatConflict(u, c, repeatWindow)) {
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
    let usedCount = chosen.reduce((sum, item) => sum + item.emojiCount, 0);

    // Pass 2: Budgeted spend (no filler candidates exist)
    for (const c of pool) {
      if (usedCount >= budget && !(c.score >= 80 && usedCount < sigLimit)) {
        continue;
      }
      if (canSelect(chosen, c, minDist, 9)) {
        chosen.push(c);
        usedCount += c.emojiCount;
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
      MAX_GAP_AT_100[style]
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

  // Pass 4: Render tokens
  let out = tokens
    .map((token, ti) =>
      renderToken(
        token,
        selected.filter((c) => c.tokenIndex === ti),
        style,
        opts.splitWords,
        opts.stackEmojis,
        rand
      )
    )
    .join('');

  if (isPromo && d >= 0.4) {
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
 * Pure Korean emoji meme converter.
 * Defaults to zero-config auto-mode (auto-detects style, theme, and speaker persona).
 */
export function transformText(
  input: string,
  options: TransformOptions = {}
): TransformResult {
  const analysis = analyzeInput(input);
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

  const transformed = lines
    .map((line, i) =>
      transformLine(
        line,
        {
          style,
          density,
          enablePuns,
          splitWords,
          fullwidthNumbers,
          stackEmojis,
          persona,
          theme: analysis.theme,
          customRules,
          isFirstLiveLine: i === firstLive,
          isLastLiveLine: i === lastLive,
        },
        rand
      )
    )
    .join('\n');

  const stats = countTextStats(transformed);
  return {
    text: transformed,
    stats: {
      ...stats,
      appliedPersona: persona,
      detectedTheme: analysis.theme.id,
      detectedStyle: style,
    },
  };
}

/**
 * Reinforces an under-saturated LLM output using the offline engine while keeping
 * existing emoji-bearing tokens untouched and preserving every Hangul syllable.
 */
export function repairLowDensityOutput(
  llmText: string,
  sourceInput: string,
  style: StyleId,
  seed = 42026
): string {
  const analysis = analyzeInput(sourceInput);
  const rand = createPrng(seed);
  const lines = llmText.split('\n');

  return lines
    .map((line) => {
      if (!line.trim()) {
        return line;
      }
      // Split on whitespace preserving spaces, keeping tokens that already contain emojis locked
      const segments = line.split(/(\s+)/);
      const tokens: TextToken[] = [];
      const locked = new Set<number>();

      for (const seg of segments) {
        if (!seg) {
          continue;
        }
        if (/^\s+$/.test(seg)) {
          tokens.push({ type: 'space', value: seg });
          continue;
        }
        if (splitGraphemes(seg).some(isEmojiGrapheme)) {
          locked.add(tokens.length);
          tokens.push({ type: 'other', value: seg });
          continue;
        }
        for (const sub of tokenize(seg)) {
          tokens.push(sub);
        }
      }

      return transformLine(
        line,
        {
          style,
          density: 100,
          enablePuns: style !== 'mild',
          splitWords: style === 'madness',
          fullwidthNumbers: style === 'promo',
          stackEmojis: style === 'hype',
          persona: analysis.persona,
          theme: analysis.theme,
          customRules: [],
          isFirstLiveLine: false,
          isLastLiveLine: false,
          lockedTokens: locked,
          initialTokens: tokens,
        },
        rand
      );
    })
    .join('\n');
}
