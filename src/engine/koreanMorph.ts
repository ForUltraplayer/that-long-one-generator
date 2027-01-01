/**
 * @file src/engine/koreanMorph.ts
 * @brief Hangul morphological utilities backed by es-hangul for tokenization, suffix stripping, inner matching, and metrics.
 */
import { disassemble, hasBatchim } from 'es-hangul';

export type TokenType = 'space' | 'punct' | 'word' | 'other';

export interface TextToken {
  type: TokenType;
  value: string;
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
  /(\s+)|([?!.,;:~'"“”‘’()[\]{}…·—–-]+)|((?:\d+(?:,\d{3})*(?:\.\d+)?(?:[가-힣A-Za-z0-9%]+)?|[가-힣A-Za-z0-9]+)(?!\uFE0F?\u20E3))|((?:[0-9#*]\uFE0F?\u20E3)+|[^\s?!.,;:~'"“”‘’()[\]{}…·—–\-가-힣A-Za-z0-9]+)/g;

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

/**
 * Splits input text into ordered tokens while preserving whitespace, newlines, and punctuation verbatim.
 */
export function tokenize(input: string): TextToken[] {
  const tokens: TextToken[] = [];
  for (const match of input.matchAll(TOKEN_RE)) {
    if (match[1] !== undefined) {
      tokens.push({ type: 'space', value: match[1] });
    } else if (match[2] !== undefined) {
      tokens.push({ type: 'punct', value: match[2] });
    } else if (match[3] !== undefined) {
      tokens.push({ type: 'word', value: match[3] });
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
