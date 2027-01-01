/**
 * @file src/engine/koreanMorph.ts
 * @brief Hangul morphological utilities backed by es-hangul for tokenization, suffix stripping, inner matching, and metrics.
 */
import { disassemble, hasBatchim } from 'es-hangul';
import { findAddresses, maskAddresses, type TextSpan } from './addresses';

export type TokenType = 'space' | 'punct' | 'word' | 'other';

export interface TextToken {
  type: TokenType;
  value: string;
  /** Length in pacing units when the tokenizer measured it; otherwise Hangul syllables are counted. */
  weight?: number;
  /** A whole URL or email. Nothing may be added to it or read out of it. */
  isAddress?: boolean;
  /** Part of a name such as `RTX4090` or an amount such as `5000円`, whose digits are not Korean numbers. */
  isForeignNumber?: boolean;
}

export interface InnerMatch {
  key: string;
  start: number;
  end: number;
}

export interface MemeMetrics {
  hangulSyllables: number;
  emojiCount: number;
  emojiPer10Syllables: number;
  maxSilentGap: number;
}

interface SuffixRule {
  suffix: string;
  requiresBatchim?: boolean;
}

const SUFFIX_RULES: readonly SuffixRule[] = [
  { suffix: '이었어요' },
  { suffix: '았어야' },
  { suffix: '었어야' },
  { suffix: '했어요' },
  { suffix: '했는데' },
  { suffix: '었는데' },
  { suffix: '았는데' },
  { suffix: '에서도' },
  { suffix: '에서는' },
  { suffix: '으로는' },
  { suffix: '으로도' },
  { suffix: '에게서' },
  { suffix: '한테서' },
  { suffix: '까지는' },
  { suffix: '부터는' },
  { suffix: '이라도' },
  { suffix: '네요' },
  { suffix: '어요' },
  { suffix: '아요' },
  { suffix: '에요' },
  { suffix: '예요' },
  { suffix: '하오' },
  { suffix: '시오' },
  { suffix: '당한' },
  { suffix: '하지' },
  { suffix: '하는' },
  { suffix: '하고' },
  { suffix: '하면' },
  { suffix: '해서' },
  { suffix: '들은' },
  { suffix: '들이' },
  { suffix: '들을' },
  { suffix: '님은' },
  { suffix: '님이' },
  { suffix: '님을' },
  { suffix: '속에' },
  { suffix: '속의' },
  { suffix: '에서' },
  { suffix: '에게' },
  { suffix: '한테' },
  { suffix: '까지' },
  { suffix: '부터' },
  { suffix: '처럼' },
  { suffix: '보다' },
  { suffix: '만큼' },
  { suffix: '밖에' },
  { suffix: '조차' },
  { suffix: '마저' },
  { suffix: '이나' },
  { suffix: '라도' },
  { suffix: '인데' },
  { suffix: '는데' },
  { suffix: '으로', requiresBatchim: true },
  { suffix: '이여', requiresBatchim: true },
  { suffix: '은', requiresBatchim: true },
  { suffix: '는', requiresBatchim: false },
  { suffix: '이', requiresBatchim: true },
  { suffix: '가', requiresBatchim: false },
  { suffix: '을', requiresBatchim: true },
  { suffix: '를', requiresBatchim: false },
  { suffix: '과', requiresBatchim: true },
  { suffix: '와', requiresBatchim: false },
  { suffix: '로', requiresBatchim: false },
  { suffix: '여', requiresBatchim: false },
  { suffix: '님' },
  { suffix: '에' },
  { suffix: '의' },
  { suffix: '도' },
  { suffix: '만' },
  { suffix: '한' },
  { suffix: '된' },
  { suffix: '지' },
  { suffix: '게' },
  { suffix: '고' },
  { suffix: '서' },
  { suffix: '죠' },
  { suffix: '야' },
  { suffix: '워' },
];

const BLOCKED_AFTER_STRIP: ReadonlySet<string> = new Set([
  '지', '고', '서', '도', '만', '한', '로', '과', '와',
]);

const MIN_TWO_SYL_STEM_SUFFIXES: ReadonlySet<string> = new Set([
  '지', '고', '서', '한', '된', '게', '죠', '야', '워',
]);

// The hyphen in the last group must stay escaped: `–-가` would be a range that silently drops jamo and arrows.
// Keycap emojis come first, and words stop before one, so its digit never reads as a number.
const TOKEN_RE =
  /(\s+)|([?!.,;:~'"“”‘’()[\]{}…·—–-]+)|((?:[A-Za-z]+(?:\d+(?:\.\d+)+|\.\d+(?:\.\d+)*)[가-힣A-Za-z0-9]*|\d+(?:,\d{3})*(?:\.\d+)?(?:[가-힣A-Za-z0-9%]+)?|[가-힣A-Za-z0-9]+)(?!\uFE0F?\u20E3))|((?:[0-9#*]\uFE0F?\u20E3)+|[^\s?!.,;:~'"“”‘’()[\]{}…·—–\-가-힣A-Za-z0-9]+)/g;

// Latin names/versions with digits (`RTX4090`, `RTX-4090`, `v2.4.1`), Korean phone numbers, and Japanese amounts.
const FOREIGN_NUMBER_RE =
  /(?<![A-Za-z0-9]|[A-Za-z0-9][-_])[A-Za-z](?=[A-Za-z_-]*\d|\.\d)[A-Za-z0-9]*(?:[-_][A-Za-z0-9]+|\.[0-9][A-Za-z0-9]*)*|(?<!\d)(?:0\d{1,2}-\d{3,4}-\d{4}|1[568]\d{2}-\d{4})(?!\d)|\d+(?:,\d{3})*(?:\.\d+)?(?:\p{Script=Han}+|[ァ-ヺー]+|[ぁ-ゖ]+|[ \u3000]+(?:円|秒|ミリ秒|倍|回|個|人|名|万|億|ポイント))|[¥￥][ \u3000]?\d+(?:,\d{3})*/gu;

/** Names and amounts that stay in one piece whatever a custom rule matches, including `4090Ti` and `5000mAh`. */
const WHOLE_NAME_RE = new RegExp(
  `${FOREIGN_NUMBER_RE.source}|(?<![A-Za-z0-9])\\d+(?:[.,]\\d+)*[A-Za-z][A-Za-z0-9]*`,
  'gu'
);

const EMOJI_GRAPHEME_RE = /\p{Extended_Pictographic}|\u20E3|\p{RI}/u;

const GRAPHEME_SEGMENTER =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('ko', { granularity: 'grapheme' })
    : null;

/**
 * Splits a string into user-perceived grapheme clusters (preserving ZWJ and keycap emojis).
 */
export function splitGraphemes(text: string): string[] {
  if (GRAPHEME_SEGMENTER) {
    return Array.from(GRAPHEME_SEGMENTER.segment(text), (seg) => seg.segment);
  }
  return Array.from(text);
}

/**
 * Checks whether a single grapheme cluster represents an emoji (non-global, stateless).
 */
export function isEmojiGrapheme(grapheme: string): boolean {
  return EMOJI_GRAPHEME_RE.test(grapheme);
}

const ONE_EMOJI_RE =
  /^(?:\p{RI}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0F\p{EMod}]?(?:[\u{E0020}-\u{E007E}]+\u{E007F})?(?:\u200D\p{Extended_Pictographic}[\uFE0F\p{EMod}]?)*)$/u;

/**
 * True for one or more complete emojis and nothing else. Stricter than `isEmojiGrapheme`, because a stray
 * joiner or skin tone would fuse with the text it is inserted into.
 */
export function isEmojiOnly(text: string): boolean {
  return text.length > 0 && splitGraphemes(text).every((g) => ONE_EMOJI_RE.test(g));
}

/**
 * Extracts Hangul syllables only for strict source-text preservation checks.
 */
export function hangulOnly(text: string): string {
  return text.replace(/[^가-힣]/g, '');
}

/**
 * Checks whether a single character is a composed Hangul syllable (가-힣).
 */
export function isHangulSyllable(ch: string): boolean {
  if (ch.length === 0) {
    return false;
  }
  const code = ch.charCodeAt(0);
  return code >= 0xac00 && code <= 0xd7a3;
}

/**
 * Detects Korean past-tense ㅆ batchim (`었/았/였/했/줬/믿었`) via es-hangul disassembly,
 * excluding present/future stems `있` and `겠`.
 */
export function hasPastTenseBatchim(ch: string): boolean {
  if (!isHangulSyllable(ch) || ch === '있' || ch === '겠') {
    return false;
  }
  return disassemble(ch).endsWith('ㅆ');
}

/**
 * Strips Korean josa and common endings from the end of a word without over-stripping real nouns.
 * Stops early once `isKnownKey(stem)` succeeds after the first strip pass.
 */
export function stripKoreanSuffix(
  word: string,
  isKnownKey?: (candidate: string) => boolean
): { stem: string; suffix: string } {
  let stem = word;
  let suffix = '';

  for (let pass = 0; pass < 3; pass += 1) {
    if (pass > 0 && isKnownKey && isKnownKey(stem)) {
      break;
    }

    const matched = SUFFIX_RULES.find((rule) => {
      if (pass > 0 && BLOCKED_AFTER_STRIP.has(rule.suffix)) {
        return false;
      }
      if (!stem.endsWith(rule.suffix) || stem.length <= rule.suffix.length) {
        return false;
      }
      const nextStem = stem.slice(0, stem.length - rule.suffix.length);
      if (MIN_TWO_SYL_STEM_SUFFIXES.has(rule.suffix) && nextStem.length < 2) {
        return false;
      }
      const lastChar = nextStem[nextStem.length - 1];
      if (!isHangulSyllable(lastChar)) {
        return false;
      }
      if (rule.requiresBatchim === undefined) {
        return true;
      }
      return hasBatchim(lastChar) === rule.requiresBatchim;
    });

    if (!matched) {
      break;
    }
    suffix = matched.suffix + suffix;
    stem = stem.slice(0, stem.length - matched.suffix.length);
  }

  return { stem, suffix };
}

/**
 * Scans left to right for non-overlapping inner dictionary keys (>= 2 syllables),
 * preferring the longest match at each start index.
 */
export function findInnerMatches(
  word: string,
  has: (key: string, start: number, end: number) => boolean,
  from = 0,
  maxLen = 6
): InnerMatch[] {
  if (word.length - from < 2) {
    return [];
  }
  const starts = Array.from({ length: word.length - from }, (_, i) => i + from);
  return starts.reduce<InnerMatch[]>((found, start) => {
    const lastEnd = found.length > 0 ? found[found.length - 1].end : from;
    if (start < lastEnd) {
      return found;
    }
    const maxHere = Math.min(maxLen, word.length - start);
    if (maxHere < 2) {
      return found;
    }
    const length = Array.from({ length: maxHere - 1 }, (_, i) => maxHere - i).find(
      (len) => has(word.slice(start, start + len), start, start + len)
    );
    return length !== undefined
      ? [...found, { key: word.slice(start, start + length), start, end: start + length }]
      : found;
  }, []);
}

const KO_PRODUCTIVE_NEG_PREFIX_RE = /^[불비미무]/;
const KO_NON_NEG_PREFIX_EXCEPTIONS_RE =
  /^(?:불(?:고기|바다|구경|장난|화살|기둥|가마)|비(?:바람|구름|소리|방울|나이다)|무(?:김치|나물|생채)|미(?:대통령|정부|생물))/;
const KO_SPECIFIC_NEG_PREFIX_RE =
  /^(?:역(?:성장|효과|차별|진행|주행|수입|수출|발상)|저(?:득점|성장|수익|효율|성능|품질|임금|금리|화질|용량|예산|비용|평가|소득)|부(?:정확|적합|자연|적절|적격|동의|주의|충분)|반(?:사회|민주|인권|평화|자유|윤리|도덕|정부))/;
const KO_NEG_SPLIT_COMPOUNDS: readonly string[] = [
  '인사불성',
  '불만족',
  '부정확',
  '부적합',
  '부적격',
  '불안전',
  '불신임',
  '불안정',
  '부자연',
  '부적절',
  '비상식',
  '미사용',
  '무기력',
  '무기한',
  '반사회',
];
const KO_ANYWHERE_NEG_COMPOUND_RE = /불합격|미합격|미당첨|비추천|비공개/g;
const KO_POST_NEG_FULL_RE =
  /(?:불가능|불가|미(?:완료|확인|결제|배송|발송|배달|수신|환불|동의|승인|등록|제출|입금|처리|반영|적용|충족|달성|통과|인증|납부|정산|계약|사용|합격|당첨)|거절|취소(?!표))/g;
const KO_POST_NEG_SILPAE_RE = /실패/g;

export interface KoreanNegativeProtection {
  readonly blockedSpans: readonly TextSpan[];
  readonly postEopsIndex: number;
  readonly blocksPrefixInnerAt1: boolean;
  readonly hasAttachedNegation: boolean;
}

/**
 * Computes negative/antonym-protected spans on the original word before suffix stripping,
 * so inflected forms (`미동의`, `미동의입니다`, `무기한`) receive identical protection.
 */
export function getKoreanNegativeProtection(
  word: string,
  positiveKeys: ReadonlySet<string>,
  isKnownKey: (candidate: string) => boolean
): KoreanNegativeProtection {
  const blockedSpans: TextSpan[] = [];
  const withJa = (end: number): number => (word[end] === '자' ? end + 1 : end);
  let hasAttachedNegation = false;

  // 1. Attached negation (`안`/`못` + positive stem, e.g. `안좋아해`, `못이겼어`, `안기쁘네`, `안좋은`)
  if (word.length >= 3 && (word.startsWith('안') || word.startsWith('못'))) {
    const rest = word.slice(1);
    if ([...positiveKeys].some((key) => rest.startsWith(key))) {
      hasAttachedNegation = true;
      blockedSpans.push({ start: 0, end: word.length });
    }
  }

  // 2. Lexicalized word-split negative compounds (`인사불성`, `불만족`, `무기한`, `부자연`, ...)
  const splitCompound = KO_NEG_SPLIT_COMPOUNDS.find((compound) => word.startsWith(compound));
  if (splitCompound !== undefined) {
    blockedSpans.push({ start: 0, end: withJa(splitCompound.length) });
  }

  // 3. Specific negative-prefix compounds (`역성장`, `역효과`, `저득점`, `부정확`, `반사회`, ...)
  const specificMatch = word.match(KO_SPECIFIC_NEG_PREFIX_RE);
  if (specificMatch) {
    blockedSpans.push({ start: 0, end: withJa(specificMatch[0].length) });
  }

  // 4. Compound-embeddable failure/negative prefixes anywhere (`서류불합격`, `불합격자`, `강력비추천`, `전면비공개`, ...)
  for (const match of word.matchAll(KO_ANYWHERE_NEG_COMPOUND_RE)) {
    blockedSpans.push({ start: match.index, end: withJa(match.index + match[0].length) });
  }

  // 5. Post-negation compounds (`결제미완료`, `배송불가`, `교환불가`, `결제거절`, `당첨취소`, ...)
  // Require index >= 2 so `취소표`, `불가능`, `거절한다` at index 0 are never blocked.
  for (const match of word.matchAll(KO_POST_NEG_FULL_RE)) {
    if (match.index >= 2) {
      blockedSpans.push({ start: 0, end: match.index + match[0].length });
    }
  }
  for (const match of word.matchAll(KO_POST_NEG_SILPAE_RE)) {
    if (match.index >= 2) {
      blockedSpans.push({ start: 0, end: match.index });
    }
  }

  // 6. Post-negation `없` (`수익없어`, `효과없어`, `근본없네`): only blocks hits ending <= index of `없`,
  // so curated keys that include `없` (`어이없`, `끊임없`, `맛없`) stay completely intact.
  const eopsIdx = word.indexOf('없');
  const postEopsIndex = eopsIdx >= 2 ? eopsIdx : -1;

  // 7. Productive word-initial negative prefixes (`불`, `비`, `미`, `무`) block the full matched
  // inner negative compound span plus any trailing `자` (`불건강한`, `미동의자`, `미결제자가`, ...)
  // while keeping start === 0 words (`불행`, `불편`, `무대`, `무조건`, `무소과금`) and literal exceptions (`불고기`, `비바람`, `비나이다`, `미생물`).
  const blocksPrefixInnerAt1 =
    word.length >= 3 &&
    KO_PRODUCTIVE_NEG_PREFIX_RE.test(word) &&
    !KO_NON_NEG_PREFIX_EXCEPTIONS_RE.test(word);
  if (blocksPrefixInnerAt1) {
    for (let len = Math.min(5, word.length - 1); len >= 2; len -= 1) {
      if (isKnownKey(word.slice(1, 1 + len))) {
        blockedSpans.push({ start: 0, end: withJa(1 + len) });
        break;
      }
    }
  }

  return { blockedSpans, postEopsIndex, blocksPrefixInnerAt1, hasAttachedNegation };
}

/**
 * Returns true when a dictionary candidate span collides with a Korean negative-span guard.
 */
export function isBlockedByKoreanNegation(
  protection: KoreanNegativeProtection,
  start: number,
  end: number,
  key: string | undefined,
  allowedKeys: ReadonlySet<string>
): boolean {
  if (key !== undefined && allowedKeys.has(key)) {
    return false;
  }
  if (protection.blocksPrefixInnerAt1 && start === 1) {
    return true;
  }
  if (protection.postEopsIndex >= 2 && end <= protection.postEopsIndex) {
    return true;
  }
  return protection.blockedSpans.some((span) => start < span.end && end > span.start);
}

/**
 * Splits input text into ordered tokens while preserving whitespace, newlines, and punctuation verbatim.
 */
export function tokenize(input: string): TextToken[] {
  const addresses = findAddresses(input);
  return [...addresses, { start: input.length, end: input.length }].flatMap(({ start, end }, i) => [
    ...tokenizeText(input.slice(addresses[i - 1]?.end ?? 0, start)),
    ...(end > start
      ? [{ type: 'other', value: input.slice(start, end), isAddress: true } as const]
      : []),
  ]);
}

const toSpans = (text: string, pattern: RegExp): TextSpan[] =>
  [...text.matchAll(pattern)].map(({ index, 0: found }) => ({
    start: index,
    end: index + found.length,
  }));

export function findWholeNames(line: string): TextSpan[] {
  return toSpans(maskAddresses(line), WHOLE_NAME_RE);
}

/** True when a cut at `at` would split a run of letters or digits, or a number at its point or comma. */
export function cutsWord(text: string, at: number): boolean {
  return (
    /^(?:[A-Za-z]{2}|[0-9]{2})$/.test(text.slice(Math.max(0, at - 1), at + 1)) ||
    /^\d[.,]\d$/.test(text.slice(Math.max(0, at - 1), at + 2)) ||
    /^\d[.,]\d$/.test(text.slice(Math.max(0, at - 2), at + 1))
  );
}

function tokenizeText(input: string): TextToken[] {
  const tokens: TextToken[] = [];
  const foreign = toSpans(input, FOREIGN_NUMBER_RE);
  let nextForeign = 0;
  for (const match of input.matchAll(TOKEN_RE)) {
    if (match[1] !== undefined) {
      tokens.push({ type: 'space', value: match[1] });
    } else if (match[2] !== undefined) {
      tokens.push({ type: 'punct', value: match[2] });
    } else if (match[3] !== undefined) {
      const start = match.index;
      const end = start + match[3].length;
      while (foreign[nextForeign] && foreign[nextForeign].end <= start) {
        nextForeign += 1;
      }
      tokens.push(
        foreign[nextForeign] && foreign[nextForeign].start < end
          ? { type: 'word', value: match[3], isForeignNumber: true }
          : { type: 'word', value: match[3] }
      );
    } else if (match[4] !== undefined) {
      tokens.push({ type: 'other', value: match[4] });
    }
  }
  return tokens;
}

/**
 * Syllable weight of a token: Hangul syllables for words (at least 1), 0 for everything else.
 */
export function tokenSyllables(token: TextToken): number {
  if (token.weight !== undefined) {
    return token.weight;
  }
  return token.type === 'word' ? (token.value.match(/[가-힣]/g) ?? []).length || 1 : 0;
}

/**
 * Counts grapheme characters and emoji occurrences accurately for Korean + ZWJ/keycap emojis.
 */
export function countTextStats(text: string): { charCount: number; emojiCount: number } {
  const graphemes = splitGraphemes(text);
  return {
    charCount: graphemes.length,
    emojiCount: graphemes.filter(isEmojiGrapheme).length,
  };
}

/**
 * Measures Hangul syllable count, emoji density per 10 Hangul syllables,
 * and longest silent gap (in Hangul syllables) per line.
 */
export function measureMemeMetrics(text: string): MemeMetrics {
  const graphemes = splitGraphemes(text);
  let hangulSyllables = 0;
  let emojiCount = 0;
  let currentGap = 0;
  let maxSilentGap = 0;

  for (const g of graphemes) {
    if (g === '\n') {
      if (currentGap > maxSilentGap) {
        maxSilentGap = currentGap;
      }
      currentGap = 0;
      continue;
    }
    if (isEmojiGrapheme(g)) {
      emojiCount += 1;
      if (currentGap > maxSilentGap) {
        maxSilentGap = currentGap;
      }
      currentGap = 0;
    } else if (isHangulSyllable(g)) {
      hangulSyllables += 1;
      currentGap += 1;
    }
  }
  if (currentGap > maxSilentGap) {
    maxSilentGap = currentGap;
  }

  const emojiPer10Syllables =
    hangulSyllables > 0
      ? Number(((emojiCount / hangulSyllables) * 10).toFixed(2))
      : 0;

  return {
    hangulSyllables,
    emojiCount,
    emojiPer10Syllables,
    maxSilentGap,
  };
}
