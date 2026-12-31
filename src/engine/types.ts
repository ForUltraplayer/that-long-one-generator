/**
 * @file src/engine/types.ts
 * @brief Shared types for the auto-mode Korean emoji meme transformation engine.
 */

export type StyleId = 'madness' | 'promo' | 'hype' | 'mild';

export type StyleMode = 'auto' | StyleId;

export interface CustomRule {
  id: string;
  keyword: string;
  emoji: string;
}

export interface TransformOptions {
  seed?: number;
  customRules?: readonly CustomRule[];
  style?: StyleMode;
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

export interface InputAnalysis {
  theme: ThemeProfile;
  style: StyleId;
  persona: string;
}
