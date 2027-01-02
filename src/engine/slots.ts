// @file src/engine/slots.ts
// @brief Slot candidate types, the per-language hooks of the shared slot selector, and emoji helpers both collectors use.
import { isEmojiGrapheme, splitGraphemes, type TextToken } from './koreanMorph';
import { pickOne } from './prng';
import type { DocumentPlan, DocumentRules, PacingZone } from './rhetoric';
import type { CustomRule, RhetoricId, StyleId, ThemeProfile } from './types';

export interface SlotCandidate {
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
  /** Dictionary key behind a word hit; recurring keys call back to their first emoji. */
  coreKey?: string;
  emojiPool?: readonly string[];
  recurring?: boolean;
  isFirstUse?: boolean;
  /** `bypass` is selected first and never charged to the budget; `pinned` is selected first but charged. */
  priority?: 'bypass' | 'pinned';
  stackTimes?: number;
  noClimaxStack?: boolean;
  /** Inserted right before `。` rather than after the stop token. */
  beforePeriod?: boolean;
}

export type MemeDict = Readonly<Record<string, readonly string[]>>;

/** Mutable state shared by every line of one document. */
export interface RhythmState {
  rand: () => number;
  motifsUsed: number;
  interjections: number;
  pastHourglassesUsed: number;
  /** Rounding remainder per zone, so short lines still add up to the curve. */
  carry: Record<PacingZone, number>;
}

export interface LineOptions {
  style: StyleId;
  density: number;
  enablePuns: boolean;
  splitWords: boolean;
  fullwidthNumbers: boolean;
  stackEmojis: boolean;
  persona: string;
  theme: ThemeProfile;
  rhetoric: RhetoricId | null;
  dict: MemeDict;
  cueText: string;
  signature: readonly string[];
  customRules: readonly CustomRule[];
  pack: LanguagePack;
  plan: DocumentPlan;
  questionSizes: ReadonlyMap<string, number>;
  rhythm: RhythmState;
  line: number;
  isFirstLiveLine: boolean;
  isLastLiveLine: boolean;
}

export interface ExistingAnchor {
  syllablePos: number;
  emojiCount: number;
}

export interface LineCandidates {
  candidates: SlotCandidate[];
  totalSyllables: number;
  hasAlert: boolean;
  existingSlots?: number;
  existingEmojiCount?: number;
  existingAnchors?: readonly ExistingAnchor[];
}

export interface AnalyzedLine {
  tokens: readonly TextToken[];
  collect: (opts: LineOptions, rand: () => number) => LineCandidates;
}

/** What a language supplies; slot selection, callbacks, pacing, and rendering are shared. */
export interface LanguagePack {
  rules: DocumentRules;
  /** Emojis per 10 weight units at 100% density. */
  densityAt100: Readonly<Record<StyleId, number>>;
  maxGapAt100: Readonly<Record<StyleId, number>>;
  /** When true, output is the source plus emojis: nothing is replaced, respaced, or wrapped. */
  insertOnly: boolean;
  analyzeLine: (line: string, index: number) => AnalyzedLine;
  /** Code-point offset where an aligned parallel target takes its emoji. */
  targetEnd: (word: string, dict: MemeDict) => number;
}

const NON_REPEAT_CHECK_EMOJIS: ReadonlySet<string> = new Set([
  '‼️', '❗', '❓', '❓‼️', '❓❗',
]);

export function extractCheckEmojis(text: string, persona: string): string[] {
  return splitGraphemes(text).filter(
    (g) => isEmojiGrapheme(g) && g !== persona && !NON_REPEAT_CHECK_EMOJIS.has(g)
  );
}

export function pickWeightedEmoji(candidates: readonly string[], rand: () => number): string {
  if (candidates.length === 1) {
    return candidates[0];
  }
  return rand() < 0.7 ? candidates[0] : pickOne(candidates, rand);
}
