// @file src/engine/language.ts
// @brief Chooses the conversion language from the input alone; UI locale is never consulted here.
import type { Language } from './types';

const countMatches = (text: string, pattern: RegExp): number => (text.match(pattern) ?? []).length;

/**
 * Korean unless the text has kana and no more Hangul than kana, or only CJK ideographs.
 * A tie stays Korean, so `회의ㅋㅋ 会議です` and `美 대통령, 中 반도체` keep the Korean path.
 */
export function detectLanguage(input: string): Language {
  const hangul = countMatches(input, /[가-힣]/g);
  // `・` sits in the katakana block but is punctuation shared with Korean and Latin text.
  const kana = countMatches(input, /[\u3041-\u309F\u30A1-\u30FA\u30FC-\u30FF\uFF66-\uFF9F]/g);
  if (kana > 0) {
    return kana > hangul ? 'ja' : 'ko';
  }
  return hangul === 0 && /\p{Script=Han}/u.test(input) ? 'ja' : 'ko';
}
