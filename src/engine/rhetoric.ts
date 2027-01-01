// @file src/engine/rhetoric.ts
// @brief Document-level analysis: genre detection, pacing zones, final sentence, question runs, and parallel phrases.
import {
  ABSOLUTE_KEYS,
  INTERJECTION_RULES,
  RHETORIC_PROFILES,
  SPEC_FIGURE_RE,
  SPEC_NUMBER_RE,
  SPEC_STAT_RE,
  UNRELATED_TAILS,
  type InterjectionRule,
} from '../data/rhetoricPack';
import { isEmojiGrapheme, splitGraphemes, tokenSyllables, type TextToken } from './koreanMorph';
import type { RhetoricId, RhetoricProfile } from './types';

const PACING_MIN_CHARS = 60;
const FINAL_SENTENCE_MAX_SYLLABLES = 40;
const RHETORIC_PRIORITY: readonly RhetoricId[] = ['patch', 'manifesto', 'apology', 'news'];
const EMPHATIC_RE = /^(?:제발|드디어|진짜|너무|결국|당장)/;

export const PACING_ZONES = {
  opening: 0.8,
  middle: 1,
  climax: 1.3,
} as const;

export type PacingZone = keyof typeof PACING_ZONES;

export interface TokenRef {
  line: number;
  token: number;
}

export interface ParallelGroup {
  heads: readonly TokenRef[];
  targets: readonly TokenRef[];
}

export interface DocumentPlan {
  paced: boolean;
  lineStarts: readonly number[];
  totalSyllables: number;
  finalStart: TokenRef;
  finalEmphatic: boolean;
  questionRuns: readonly QuestionRun[];
  parallels: readonly ParallelGroup[];
}

/** Language-specific marks that the document analysis looks for. */
export interface DocumentRules {
  isSentenceEnd: (token: TextToken, next: TextToken | undefined) => boolean;
  isInterjection: (token: TextToken) => boolean;
  isEmphaticWord: (word: string) => boolean;
  question: RegExp;
  emphaticStop: RegExp;
  comma: RegExp;
  clauseBreak: RegExp;
  sentenceBreak: RegExp;
  parallelHead: RegExp;
}

/** Two or more questions in a row, with the syllables they span. */
export interface QuestionRun {
  keys: readonly string[];
  syllables: number;
}

interface FlatToken extends TokenRef {
  value: TextToken;
}

interface Clause {
  words: FlatToken[];
  /** True right after a sentence stop, even across a newline: separate sentences that merely share a subject are not parallel. */
  afterStop: boolean;
}

export function refKey(line: number, token: number): string {
  return `${line}:${token}`;
}

/**
 * Rejects words that only share letters with a key, such as `평생교육원` for `평생`.
 */
export function hasUnrelatedTail(word: string, key: string, end = key.length): boolean {
  return UNRELATED_TAILS[key]?.test(word.slice(end)) ?? false;
}

/**
 * Absolutes that make a sentence emphatic. `등록금 일체를` is the plain noun "the whole of",
 * so `일체` counts only as a bare adverb.
 */
function isEmphaticAbsolute(word: string): boolean {
  return [...ABSOLUTE_KEYS].some((key) =>
    key === '일체' ? word === key : word.startsWith(key) && !hasUnrelatedTail(word, key)
  );
}

function scoreSpec(input: string): number {
  const text = input.replace(/[0-9#*]\uFE0F?\u20E3/g, '');
  const stats = new Set(text.match(SPEC_STAT_RE) ?? []).size;
  const numbers = [...text.matchAll(SPEC_FIGURE_RE)].filter(
    ([, stat, arrow, number, unit]) => stat || arrow || unit || !/^\d/.test(number)
  ).length;
  const separators = (text.replace(SPEC_NUMBER_RE, '0').match(/[,/|·\n]/g) ?? []).length;
  return Math.min(stats / 2, numbers / 3, separators / 2);
}

/**
 * Picks the genre whose cues exceed its threshold by the widest ratio, or null for ordinary prose.
 */
export function rankRhetoric(
  input: string,
  profiles: Readonly<Record<RhetoricId, RhetoricProfile>>,
  specScore: number
): RhetoricProfile | null {
  const ranked = RHETORIC_PRIORITY.map((id) => {
    const profile = profiles[id];
    const hits = profile.cues.filter(([pattern]) => pattern.test(input));
    const score = hits.reduce((sum, [, weight]) => sum + weight, 0);
    const anchored = profile.anchor?.test(input) ?? true;
    return { profile, ratio: anchored && hits.length >= 2 ? score / profile.threshold : 0 };
  })
    .concat({ profile: profiles.spec, ratio: Math.min(1, specScore) })
    .filter((entry) => entry.ratio >= 1)
    .sort((a, b) => b.ratio - a.ratio);
  return ranked[0]?.profile ?? null;
}

export function detectRhetoric(input: string): RhetoricProfile | null {
  return rankRhetoric(input, RHETORIC_PROFILES, scoreSpec(input));
}

/**
 * Matches a laughter, crying, screaming, or sweating cue the writer already typed.
 */
export function findInterjection(token: TextToken): InterjectionRule | undefined {
  if (token.type === 'space' || token.isAddress || splitGraphemes(token.value).some(isEmojiGrapheme)) {
    return undefined;
  }
  return INTERJECTION_RULES.find((rule) => rule.pattern.test(token.value));
}

export function zoneAt(plan: DocumentPlan, position: number): PacingZone {
  const ratio = position / Math.max(1, plan.totalSyllables);
  return ratio < 0.3 ? 'opening' : ratio < 0.8 ? 'middle' : 'climax';
}

export function isAtOrAfter(ref: TokenRef, start: TokenRef): boolean {
  return ref.line > start.line || (ref.line === start.line && ref.token >= start.token);
}

function isSentenceEnd(token: TextToken, next: TextToken | undefined): boolean {
  return (
    token.type === 'punct' &&
    /[.!?…]/.test(token.value) &&
    (next === undefined || next.type !== 'word')
  );
}

export const KOREAN_RULES: DocumentRules = {
  isSentenceEnd,
  isInterjection: (token) => findInterjection(token) !== undefined,
  isEmphaticWord: (word) => EMPHATIC_RE.test(word) || isEmphaticAbsolute(word),
  question: /\?/,
  emphaticStop: /[!?]/,
  comma: /,/,
  clauseBreak: /[,.!?;:…/]/,
  sentenceBreak: /[.!?;:…]/,
  parallelHead: /[가-힣]/,
};

function findFinalStart(
  lines: readonly (readonly TextToken[])[],
  flat: readonly FlatToken[],
  rules: DocumentRules
): number {
  const lastWord = flat.map((t) => t.value.type).lastIndexOf('word');
  const startAfter = (isBoundary: (i: number) => boolean): number => {
    for (let i = lastWord; i > 0; i -= 1) {
      if (isBoundary(i)) {
        return i;
      }
    }
    return 0;
  };
  const sentence = startAfter(
    (i) =>
      flat[i].line !== flat[i - 1].line ||
      // Casual Korean often ends a sentence with `ㅋㅋㅋ`, `ㅠㅠ`, or `;;` instead of a period.
      (flat[i - 1].value.type !== 'word' && rules.isInterjection(flat[i - 1].value)) ||
      rules.isSentenceEnd(flat[i - 1].value, lines[flat[i].line][flat[i].token])
  );
  const syllables = flat.slice(sentence).reduce((sum, t) => sum + tokenSyllables(t.value), 0);
  if (syllables <= FINAL_SENTENCE_MAX_SYLLABLES) {
    return sentence;
  }
  return Math.max(sentence, startAfter((i) => rules.comma.test(flat[i - 1].value.value)));
}

function findQuestionRuns(
  lines: readonly (readonly TextToken[])[],
  rules: DocumentRules
): readonly QuestionRun[] {
  const runs: QuestionRun[] = [];
  let keys: string[] = [];
  let syllables = 0;
  let pending = 0;
  const flush = (): void => {
    if (keys.length >= 2) {
      runs.push({ keys, syllables });
    }
    keys = [];
    syllables = 0;
    pending = 0;
  };
  lines.forEach((tokens, line) => {
    let openWords = false;
    tokens.forEach((token, ti) => {
      if (token.type === 'word') {
        openWords = true;
        pending += tokenSyllables(token);
      } else if (token.type === 'punct' && rules.question.test(token.value)) {
        keys.push(refKey(line, ti));
        syllables += pending;
        pending = 0;
        openWords = false;
      } else if (rules.isSentenceEnd(token, tokens[ti + 1])) {
        flush();
        openWords = false;
      }
    });
    if (openWords) {
      flush();
    }
  });
  flush();
  return runs;
}

/**
 * Number of `❓` for each question in a run: 1, 2, then 3. The whole run shares one cap, lowered
 * until it fits the emoji budget of its own syllables, so no later question outgrows a skipped one.
 */
export function scaleQuestionRuns(
  runs: readonly QuestionRun[],
  emojisPerSyllable: number
): ReadonlyMap<string, number> {
  return new Map(
    runs.flatMap(({ keys, syllables }) => {
      const stepsFor = (cap: number): number[] => keys.map((_, rank) => Math.min(rank + 1, cap));
      const steps =
        [3, 2]
          .map(stepsFor)
          .find((sizes) => sizes.reduce((a, b) => a + b, 0) <= syllables * emojisPerSyllable) ??
        stepsFor(1);
      return keys.map((key, rank) => [key, steps[rank]] as const);
    })
  );
}

function findParallels(
  lines: readonly (readonly TextToken[])[],
  rules: DocumentRules
): readonly ParallelGroup[] {
  let stopped = false;
  const clauses = lines
    .flatMap((tokens, line) => {
      const parts: Clause[] = [{ words: [], afterStop: stopped }];
      tokens.forEach((value, token) => {
        if (value.type === 'word') {
          parts[parts.length - 1].words.push({ line, token, value });
        } else if (value.type !== 'space' && !value.isAddress && rules.clauseBreak.test(value.value)) {
          parts.push({ words: [], afterStop: rules.sentenceBreak.test(value.value) });
        }
      });
      // A newline does not erase the stop before it, and `ㅋㅋㅋ` closes a casual sentence too.
      const last = tokens.filter((token) => token.type !== 'space').at(-1);
      const open = parts[parts.length - 1];
      stopped =
        (open.words.length === 0 && open.afterStop) ||
        (last !== undefined && last.type !== 'word' && rules.isInterjection(last));
      return parts;
    })
    .filter((clause) => clause.words.length > 0);

  const groups: ParallelGroup[] = [];
  let i = 0;
  while (i < clauses.length - 1) {
    const head = clauses[i + 1].words[0].value.value;
    // The first member may open mid-clause: `오늘부로 나의 X, 나의 Y`.
    const at = clauses[i].words.map((word) => word.value.value).lastIndexOf(head);
    if (at < 0 || clauses[i + 1].afterStop || !rules.parallelHead.test(head)) {
      i += 1;
      continue;
    }
    let end = i + 2;
    while (
      end < clauses.length &&
      !clauses[end].afterStop &&
      clauses[end].words[0].value.value === head
    ) {
      end += 1;
    }
    const members = [
      clauses[i].words.slice(at),
      ...clauses.slice(i + 1, end).map((clause) => clause.words),
    ];
    if (members.every((member) => member.length >= 2)) {
      groups.push({ heads: members.map((m) => m[0]), targets: members.map((m) => m[1]) });
    }
    i = end - 1;
  }
  return groups;
}

/**
 * Measures the whole document once so that per-line passes can share pacing and rhythm decisions.
 */
export function planDocument(
  input: string,
  lines: readonly (readonly TextToken[])[],
  rhetoric: RhetoricId | null,
  rules: DocumentRules = KOREAN_RULES
): DocumentPlan {
  // Long runs such as `ㅋㅋㅋㅋㅋㅋ` or repeated emojis must not turn a one-liner into a long text.
  const visibleChars = splitGraphemes(input.replace(/\s+/g, '')).filter(
    (g, i, all) => g !== all[i - 1] || g !== all[i - 2]
  ).length;
  const flat = lines.flatMap((tokens, line) =>
    tokens.map((value, token) => ({ line, token, value }))
  );
  const lineSyllables = lines.map((tokens) =>
    tokens.reduce((sum, token) => sum + tokenSyllables(token), 0)
  );
  let totalSyllables = 0;
  const lineStarts = lineSyllables.map((syllables) => {
    const start = totalSyllables;
    totalSyllables += syllables;
    return start;
  });
  const finalIndex = findFinalStart(lines, flat, rules);
  return {
    paced: visibleChars >= PACING_MIN_CHARS,
    lineStarts,
    totalSyllables,
    finalStart: flat[finalIndex] ?? { line: 0, token: 0 },
    finalEmphatic:
      rhetoric === 'manifesto' ||
      rhetoric === 'news' ||
      flat
        .slice(finalIndex)
        .some(
          ({ value }) =>
            (value.type === 'punct' && rules.emphaticStop.test(value.value)) ||
            rules.isInterjection(value) ||
            (value.type === 'word' && rules.isEmphaticWord(value.value))
        ),
    questionRuns: findQuestionRuns(lines, rules),
    parallels: findParallels(lines, rules),
  };
}
