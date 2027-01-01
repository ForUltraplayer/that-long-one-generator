/**
 * @file src/engine/types.ts
 * @brief Shared types for the auto-mode Korean and Japanese emoji meme transformation engine.
 */

export type StyleId = 'madness' | 'promo' | 'hype' | 'mild';

export type StyleMode = 'auto' | StyleId;

export type Language = 'ko' | 'ja';

export type LanguageMode = 'auto' | Language;

export interface CustomRule {
  id: string;
  keyword: string;
  emoji: string;
}

export interface TransformOptions {
  seed?: number;
  customRules?: readonly CustomRule[];
  style?: StyleMode;
  /** Conversion language; `auto` (default) decides from the input alone. */
  language?: LanguageMode;
  density?: number;
  enablePuns?: boolean;
  splitWords?: boolean;
  fullwidthNumbers?: boolean;
  stackEmojis?: boolean;
  persona?: string | null;
}

export interface TransformStats {
  charCount: number;
  emojiCount: number;
  appliedPersona: string;
  detectedTheme: string;
  detectedStyle: StyleId;
  /** Language the text was converted as: the requested one, or the detected one in `auto` mode. */
  detectedLanguage: Language;
}

export interface TransformResult {
  text: string;
  stats: TransformStats;
}

export interface ThemeProfile {
  id: string;
  emoji: string;
  openerEmoji?: string;
  keywords: readonly string[];
  beats: readonly string[];
}

export interface SingleSyllablePun {
  syllable: string;
  emoji: string;
  position: 'initial' | 'any';
}

export interface EndingReactionRule {
  endings: readonly string[];
  emojis: readonly string[];
}

/**
 * Internally detected text genres. They never appear as UI styles.
 */
export type RhetoricId = 'spec' | 'patch' | 'manifesto' | 'apology' | 'news';

export interface RhetoricProfile {
  id: RhetoricId;
  theme: ThemeProfile;
  cues: readonly (readonly [RegExp, number])[];
  threshold: number;
  /** When set, the genre also needs this cue; the weighted cues alone are everyday words. */
  anchor?: RegExp;
  lexicon: Readonly<Record<string, readonly string[]>>;
}

export interface InputAnalysis {
  theme: ThemeProfile;
  rhetoric: RhetoricId | null;
  style: StyleId;
  persona: string;
  detectedLanguage: Language;
}
