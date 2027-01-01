// @file src/engine/jaCollector.ts
// @brief Japanese input analysis and slot candidates that only ever insert emojis, plugged into the shared slot selector.
import jaEmojiIndexRaw from '../data/jaEmojiIndex.json';
import {
  JA_DARK_THEMES,
  JA_FALLBACK_THEME,
  JA_GENERIC_TIME_KEYS,
  JA_HYPE_STACK_KEYS,
  JA_LEXICON,
  JA_POSITIVE_KEYS,
  JA_SCOPED_POSITIVE_KEYS,
  JA_THEMES,
  JA_WEAK_KEYS,
  LAUGHING_KEYS,
} from '../data/jaMemePack';
import {
  APOLOGY_BANNED_EMOJIS,
  JA_ALERT_KEYS,
  JA_COMPLAINT_CUE_RE,
  JA_GAME_CONTEXT_RE,
  JA_OJISAN_CUES,
  JA_OJISAN_THEME,
  JA_RHETORIC_PROFILES,
  JA_SPEC_FIGURE_RE,
  JA_SPEC_STAT_RE,
  JA_WORKPLACE_CUE_RE,
  JA_WORKPLACE_KEYWORDS,
  JA_WORKPLACE_LEXICON,
  JA_WORKPLACE_THEME,
} from '../data/jaRhetoricPack';
import { maskAddresses } from './addresses';
import { normalizeWidth, readDirection, tokenizeJapanese, type JaToken } from './japaneseMorph';
import { countTextStats, isEmojiGrapheme, isEmojiOnly, splitGraphemes } from './koreanMorph';
import { pickOne } from './prng';
import { isAtOrAfter, PACING_ZONES, rankRhetoric, refKey, zoneAt, type DocumentRules } from './rhetoric';
import {
  extractCheckEmojis,
  pickWeightedEmoji,
  type LanguagePack,
  type LineCandidates,
  type LineOptions,
  type MemeDict,
  type SlotCandidate,
} from './slots';
import type { CustomRule, InputAnalysis, RhetoricProfile, StyleId, ThemeProfile } from './types';

const JA_EMOJI_INDEX: MemeDict = jaEmojiIndexRaw;

/** Per 10 visible kana or kanji. Kanji carry about two beats each, so the same gap reads denser than in Korean. */
const DENSITY_AT_100: Readonly<Record<StyleId, number>> = {
  madness: 2.6,
  promo: 2,
  hype: 2.3,
  mild: 2.8,
};

const MAX_GAP_AT_100: Readonly<Record<StyleId, number>> = {
  madness: 9,
  promo: 13,
  hype: 11,
  mild: 999,
};

const PINNED_MIN_DENSITY = 50;
const OJISAN_MIN_CUES = 2;
const HYPE_MIN_CUES = 2;
const EMPHATIC_RE = /^(?:頼む|お願い|ついに|マジ|まじ|ガチ|絶対|本当に|結局|今すぐ|二度と|一生|一切)/;
const JA_DARK_VETO_RE =
  /地獄|殺[しさすせ]|殺人|復讐|裏切|卑劣|絶望|残酷|狂気|処刑|破滅|死[なにんぬ]|生き残|呪い|悪夢|終了|離れる|卒業|引退|苦し|辛[いく]|一区切り|今月末をもって|活動を終了|お別れ|嫌いになりたくない/;

const JA_NEGATING_AFTER_RE =
  /(?:ない(?:です|でした|から|けど|し|んだ|よ|ね|の|で|って|と|なら|もん|わ)?|ません(?:でした)?|なかった|なくて|なく(?:なる|なっ|て)|できず|できない|できなかっ|つもりはない|気はない|わけじゃない|わけではな|ひとつも?ない|なんてな[いく]|来ない|こない|台無し|（皮肉）|\(皮肉\)|と誤解|なんて誤解)/;

const JA_IMMEDIATE_NEG_AFTER_RE =
  /^(?:(?:は|も|が|なんて|には|では)?(?:ならず|ゼロ)|(?:は|が|も|なんて|には|では)無理|じゃなくなっ|ではなくなっ|しなかった|されていない|されなかった|していない|してません|していません|がない|もない|はない)/;

const JA_SCOPED_SELF_NEG_RE =
  /(?:く(?:ない|なかった|なくて|なく(?:なる|なっ|て)|ありません)|[めま](?:ない|なかった|なくて|ません|ず)|みません(?:でした)?)/;

const JA_SCOPED_POST_NEG_RE =
  /^(?:(?:は|が|も|なんて|には|では)?(?:ならず|ゼロ)|(?:は|が|も|なんて|には|では)無理|(?:は|が|も|なんて|には|では)?(?:ない(?:です|でした|よ|ね|から|けど|し|んだ|の|で|って|と|なら|もん|わ)?|なかった|なくて|なく(?:なる|なっ|て)|ありません)|(?:は|も)?(?:し|でき|され|して(?:い)?|されて(?:い)?|できて(?:い)?)(?:ない|なかった|なくて|ません|ず)|じゃな[いく]|ではな[いく]|じゃなくなっ|ではなくなっ|わけじゃな[いく]|わけではな[いく])/;

const RULES: DocumentRules = {
  // Japanese puts no space after a stop, so the next word never cancels it.
  isSentenceEnd: (token, next) =>
    token.type === 'punct' &&
    (/[。！？!?…‼⁉❗❓｡]|・{2}/.test(token.value) || (/\./.test(token.value) && next?.type !== 'word')),
  isInterjection: (token) => (token as JaToken).kind === 'laughter',
  isEmphaticWord: (word) => EMPHATIC_RE.test(word),
  question: /^(?!.*[❓⁉❔‼❗❕]).*[?？]/u,
  emphaticStop: /[!?！？‼⁉❗❓]/,
  comma: /[、,，]/,
  clauseBreak: /[、，,。｡！？!?…‼⁉❗❓.;:；：/／]/,
  sentenceBreak: /[。｡！？!?…‼⁉❗❓.;:；：]/,
  // A head needs a particle, as in `俺の推し、俺の嫁`; a bare repeated noun is just a list.
  parallelHead: /[^ぁ-ゖ][のはがをにもと]$/,
};

function scoreSpec(text: string): number {
  const stats = new Set(text.match(JA_SPEC_STAT_RE) ?? []).size;
  const figures = [...text.matchAll(JA_SPEC_FIGURE_RE)].filter(
    ([, stat, mark, number, unit]) => stat || mark || unit || !/^\d/.test(number)
  ).length;
  const separators = (text.match(/[、,/|・\n]/g) ?? []).length;
  return Math.min(stats / 2, figures / 3, separators / 2);
}

const JA_BOUNDED_KATAKANA_CUES: ReadonlySet<string> = new Set(['ピング']);

function matchesCue(text: string, keyword: string): boolean {
  if (/^[A-Za-z0-9]+$/.test(keyword)) {
    return new RegExp(`(?<![A-Za-z0-9])${keyword}(?![A-Za-z0-9])`).test(text);
  }
  if (JA_BOUNDED_KATAKANA_CUES.has(keyword)) {
    return new RegExp(`(?<![ァ-ヺー])${keyword}(?![ァ-ヺー])`).test(text);
  }
  return text.includes(keyword);
}

function countCues(text: string, theme: ThemeProfile): number {
  return theme.keywords.filter((keyword) => matchesCue(text, keyword)).length;
}

/** Text as the cue patterns see it: widths folded and addresses blanked. */
const toCueText = (text: string): string => normalizeWidth(maskAddresses(text));

/** Lines of one paragraph share their ojisan cues; a blank line ends the paragraph. */
function findOjisanLines(lines: readonly string[]): ReadonlySet<number> {
  const found = new Set<number>();
  let paragraph: number[] = [];
  const close = (): void => {
    const text = toCueText(paragraph.map((i) => lines[i]).join('\n'));
    if (JA_OJISAN_CUES.filter((cue) => text.search(cue) >= 0).length >= OJISAN_MIN_CUES) {
      paragraph.forEach((i) => found.add(i));
    }
    paragraph = [];
  };
  lines.forEach((line, i) => {
    if (line.trim() === '') {
      close();
    } else {
      paragraph.push(i);
    }
  });
  close();
  return found;
}

function detectJapaneseTheme(input: string, text: string): ThemeProfile {
  if (findOjisanLines(input.split('\n')).size > 0) {
    return JA_OJISAN_THEME;
  }
  const hasWorkplace = JA_WORKPLACE_CUE_RE.test(text) && JA_COMPLAINT_CUE_RE.test(text);
  const workerCues = hasWorkplace
    ? JA_WORKPLACE_KEYWORDS.filter((kw) => text.includes(kw)).length +
      ((/(?<!\p{Script=Han})会議(?!室)/u.test(text) && !text.includes('定例会議')) ? 1 : 0) +
      1
    : 0;
  const scored = JA_THEMES.map((theme) => ({ theme, cues: countCues(text, theme) }));
  if (workerCues > 0) {
    scored.push({ theme: JA_WORKPLACE_THEME, cues: workerCues });
  }
  const [best] = scored.sort((a, b) => b.cues - a.cues);
  return best.cues >= 2 || (best.cues === 1 && text.length < 60) ? best.theme : JA_FALLBACK_THEME;
}

/** Genre, theme, and style of a text converted as Japanese. Wording is never changed, so no promo or persona is inferred. */
export function analyzeJapanese(input: string): InputAnalysis {
  const text = toCueText(input);
  const rhetoric: RhetoricProfile | null = rankRhetoric(text, JA_RHETORIC_PROFILES, scoreSpec(text));
  const theme = rhetoric?.theme ?? detectJapaneseTheme(input, text);
  return {
    theme,
    rhetoric: rhetoric?.id ?? null,
    style:
      theme.id === 'fan' && !JA_DARK_VETO_RE.test(text) && countCues(text, theme) >= HYPE_MIN_CUES
        ? 'hype'
        : 'madness',
    persona: '',
    detectedLanguage: 'ja',
  };
}

const QUESTION_RE = /[?？❓⁉]/;
const EXCLAMATION_RE = /[!！‼⁉❗]/;
const ELLIPSIS_RE = /^(?:\.{2,}|…|・{2,}|。{2,})/;

function periodOffset(value: string): number {
  return Array.from(value).findIndex((ch) => ch === '。' || ch === '｡');
}

function periodExtra(value: string): Partial<SlotCandidate> {
  const idx = periodOffset(value);
  return idx >= 0 ? { offset: idx, beforePeriod: idx === 0 } : {};
}

/** Tokens that end an ojisan cue, moved to the punctuation right after it (`カナ？`). */
function findCueTokens(tokens: readonly JaToken[]): ReadonlySet<number> {
  const line = tokens
    .map(({ kind, norm }) => (kind === 'url' ? ' '.repeat(norm.length) : norm))
    .join('');
  const ends = JA_OJISAN_CUES.flatMap((cue) =>
    [...line.matchAll(cue)].map((match) => match.index + match[0].length)
  );
  let start = 0;
  const spans = tokens.map(({ norm }) => {
    const span = { start, end: start + norm.length };
    start = span.end;
    return span;
  });
  return new Set(
    ends.map((end) => {
      const ti = spans.findIndex((span) => span.start < end && end <= span.end);
      return tokens[ti + 1]?.kind === 'stop' ? ti + 1 : ti;
    })
  );
}

function collectJapanese(
  tokens: readonly JaToken[],
  isOjisan: boolean,
  opts: LineOptions,
  rand: () => number
): LineCandidates {
  const { style, theme, plan, rhythm, rhetoric } = opts;
  const isMild = style === 'mild';
  const isApology = rhetoric === 'apology';
  const isDarkTheme = JA_DARK_THEMES.has(theme.id);
  const isSpecLike = rhetoric === 'spec' || rhetoric === 'patch';
  const isPinnable = opts.density >= PINNED_MIN_DENSITY;
  const isFinalLine = isAtOrAfter({ line: opts.line, token: tokens.length - 1 }, plan.finalStart);
  const lastStopIndex = tokens.map((token) => token.kind).lastIndexOf('stop');
  const cueTokens = isOjisan ? findCueTokens(tokens) : new Set<number>();
  // The theme covers the whole document, but 😅💦 belong to cue endings only.
  const { beats } = theme === JA_OJISAN_THEME ? JA_FALLBACK_THEME : theme;
  const candidates: SlotCandidate[] = [];
  const existingEmojiPositions: { pos: number; emoji: string }[] = [];
  let existingAttachedEmojis = 0;
  let existingEmojiSlots = 0;
  let sentenceWordHits = 0;
  let plainPeriodsSinceBeat = 0;
  let position = 0;

  const restrain = (emojis: readonly string[]): readonly string[] => {
    const calm = emojis.filter(
      (emoji) => !(isApology && APOLOGY_BANNED_EMOJIS.has(emoji)) && !(isDarkTheme && emoji === '✨')
    );
    return calm.length > 0 ? calm : beats.filter((emoji) => !(isDarkTheme && emoji === '✨'));
  };

  tokens.forEach((token, ti) => {
    const start = position;
    position += token.weight;
    if (token.kind === 'url') {
      return;
    }
    const push = (
      emoji: string,
      score: number,
      kind: SlotCandidate['kind'],
      extra: Partial<SlotCandidate> = {}
    ): void => {
      candidates.push({
        tokenIndex: ti,
        syllablePos: start + token.weight,
        offset: token.slot,
        spanStart: 0,
        spanEnd: token.slot,
        emoji,
        emojiCount: countTextStats(emoji).emojiCount,
        score,
        jitteredScore: 0,
        kind,
        isPunct: kind === 'punct',
        repeatCheckEmojis: extractCheckEmojis(emoji, ''),
        ...extra,
      });
    };

    if (token.custom) {
      sentenceWordHits += 1;
      push(token.custom.emoji, 100, 'custom', { repeatCheckEmojis: [] });
      return;
    }

    if (token.kind === 'emoji') {
      sentenceWordHits += 1;
      if ((ti > 0 && tokens[ti - 1]?.kind !== 'space') || tokens[ti + 1]?.kind === 'stop') {
        existingEmojiSlots += 1;
        splitGraphemes(token.value)
          .filter(isEmojiGrapheme)
          .forEach((emoji) => {
            existingAttachedEmojis += 1;
            existingEmojiPositions.push({ pos: start, emoji });
          });
      }
      return;
    }

    if (token.kind === 'stop') {
      const insertedEmojis = splitGraphemes(token.value).filter(
        (g) => isEmojiGrapheme(g) && !g.startsWith('⁉')
      );
      if (insertedEmojis.length > 0) {
        sentenceWordHits = 0;
        plainPeriodsSinceBeat = 0;
        existingEmojiSlots += 1;
        existingAttachedEmojis += insertedEmojis.length;
        insertedEmojis.forEach((emoji) => existingEmojiPositions.push({ pos: start, emoji }));
        return;
      }
    }

    const hasPrecedingEmojiOnStop =
      token.kind === 'stop' &&
      tokens[ti - 1]?.kind === 'emoji' &&
      ((!QUESTION_RE.test(token.norm) && !EXCLAMATION_RE.test(token.norm)) ||
        /^[。｡]/.test(token.value));
    const followedByMarkedPeriod =
      tokens[ti + 1]?.kind === 'stop' &&
      /^[。｡]+$/.test(tokens[ti + 1].value) &&
      tokens[ti + 2]?.kind === 'emoji' &&
      token.slot === Array.from(token.value).length;
    if (
      tokens[ti + 1]?.kind === 'emoji' ||
      (tokens[ti + 1]?.kind === 'stop' &&
        splitGraphemes(tokens[ti + 1].value).some((g) => isEmojiGrapheme(g) && !g.startsWith('⁉'))) ||
      hasPrecedingEmojiOnStop ||
      followedByMarkedPeriod
    ) {
      if (token.kind === 'stop') {
        sentenceWordHits = 0;
        plainPeriodsSinceBeat = 0;
      }
      return;
    }

    if (cueTokens.has(ti)) {
      const cuePool =
        token.kind === 'stop' && EXCLAMATION_RE.test(token.norm)
          ? (['😅', '💦'] as const)
          : JA_OJISAN_THEME.beats;
      const beforeStopExtra = token.kind === 'stop' ? periodExtra(token.value) : {};
      push(cuePool[rhythm.interjections % cuePool.length], 96, 'punct', {
        priority: 'pinned',
        repeatCheckEmojis: [],
        ...beforeStopExtra,
      });
      rhythm.interjections += 1;
      return;
    }

    if (token.laughter) {
      // One reaction however long the run is; the writer already did the laughing.
      push(pickWeightedEmoji(restrain(token.laughter), rand), 94, 'punct', {
        priority: 'pinned',
        repeatCheckEmojis: [],
      });
      return;
    }

    if (token.number) {
      const direction = isMild ? null : readDirection(tokens, ti);
      if (direction) {
        sentenceWordHits += 1;
        push(pickOne(direction === 'up' ? ['📈', '⬆️'] : ['📉', '⬇️'], rand), 93, 'number', {
          priority: 'pinned',
        });
      } else if (isSpecLike && !isMild && token.number.unit !== '') {
        const { unit, value } = token.number;
        const isChance = /確率|会心率/.test(tokens.slice(Math.max(0, ti - 2), ti).map(({ norm }) => norm).join(''));
        const emoji = /秒|分|ターン|^m?s$/.test(unit)
          ? '⏱️'
          : unit === '倍' ? '💥' : unit === '%' ? (isChance ? '🎲' : value >= 100 ? '💥' : '📊') : null;
        if (emoji) {
          sentenceWordHits += 1;
          push(emoji, 66, 'number');
        }
      }
      return;
    }

    if (token.kind === 'stop') {
      const hadWords = sentenceWordHits > 0;
      sentenceWordHits = 0;
      const embeddedEmojis = splitGraphemes(token.value).filter(isEmojiGrapheme);
      if (embeddedEmojis.length > 0) {
        plainPeriodsSinceBeat = 0;
        existingAttachedEmojis += embeddedEmojis.length;
        embeddedEmojis.forEach((emoji) => existingEmojiPositions.push({ pos: start, emoji }));
        return;
      }
      const questionSize = opts.questionSizes.get(refKey(opts.line, ti));
      if (QUESTION_RE.test(token.norm)) {
        const isShout = EXCLAMATION_RE.test(token.norm);
        push(
          isMild
            ? '❓'
            : questionSize !== undefined
              ? '❓'.repeat(questionSize)
              : pickOne(isShout ? ['⁉️', '😳'] : ['❓', '🤔'], rand),
          80,
          'punct',
          {
            priority: questionSize === undefined ? undefined : 'pinned',
            repeatCheckEmojis: [],
            ...periodExtra(token.value),
          }
        );
      } else if (EXCLAMATION_RE.test(token.norm)) {
        const calm = restrain(beats);
        const noDuplicateBang = calm.filter((emoji) => emoji !== '❗');
        const emoji = pickOne(noDuplicateBang.length > 0 ? noDuplicateBang : calm, rand);
        push(emoji, 40, 'punct', {
          repeatCheckEmojis: splitGraphemes(emoji),
          ...periodExtra(token.value),
        });
      } else if (isMild) {
        return;
      } else if (ELLIPSIS_RE.test(token.norm)) {
        push(pickOne(isApology ? ['💧', '🙏'] : ['💧', '🥀', '😶'], rand), 56, 'punct', {
          isOrnament: true,
          ornamentKey: 'ellipsis',
          ...periodExtra(token.value),
        });
      } else if (isFinalLine && rhetoric !== null && ti === lastStopIndex) {
        const prevWordHasEndHit =
          ti > 0 &&
          candidates.some(
            (c) =>
              c.tokenIndex === ti - 1 &&
              (c.kind === 'word' || c.kind === 'custom') &&
              c.offset === Array.from(tokens[ti - 1].value).length
          );
        if (!prevWordHasEndHit) {
          const emoji = pickOne(restrain(beats), rand);
          push(emoji, 52, 'punct', {
            repeatCheckEmojis: splitGraphemes(emoji),
            ...periodExtra(token.value),
          });
        }
      } else if (!hadWords) {
        plainPeriodsSinceBeat += 1;
        if (plainPeriodsSinceBeat >= 3) {
          plainPeriodsSinceBeat = 0;
          const emoji = pickOne(restrain(beats), rand);
          push(emoji, 22, 'punct', {
            isOrnament: true,
            repeatCheckEmojis: splitGraphemes(emoji),
            ...periodExtra(token.value),
          });
        }
      } else {
        plainPeriodsSinceBeat = 0;
      }
      return;
    }

    if (token.kind === 'punct' && /^[〜~]/.test(token.norm) && !isMild) {
      // `10〜20` is a range, not a drawn-out ending.
      const nextNonSpace = tokens.slice(ti + 1).find((t) => t.kind !== 'space');
      if (nextNonSpace?.kind !== 'number') {
        const pool = theme.beats.includes('✨') && !isDarkTheme ? ['✨', '🎶'] : restrain(beats);
        push(pickOne(pool, rand), 46, 'punct');
      }
      return;
    }

    if (token.hit) {
      const { key, isCurated, repeats } = token.hit;
      const prevToken = tokens[ti - 1];
      if (
        prevToken?.kind === 'word' &&
        (prevToken.norm.endsWith('未') ||
          /(?<!是)非$/.test(prevToken.norm) ||
          prevToken.norm === 'ノー')
      ) {
        return;
      }
      if (JA_SCOPED_POSITIVE_KEYS.has(key)) {
        if (JA_SCOPED_SELF_NEG_RE.test(token.norm)) {
          return;
        }
        const nextToken = tokens[ti + 1]?.kind === 'space' ? tokens[ti + 2] : tokens[ti + 1];
        const nextPart =
          nextToken &&
          nextToken.kind !== 'stop' &&
          !(nextToken.kind === 'punct' && /[、,，]/.test(nextToken.norm))
            ? nextToken.norm
            : '';
        const immediate = `${token.norm}${nextPart}`;
        const immediateAfter = immediate.startsWith(key) ? immediate.slice(key.length) : '';
        if (immediateAfter.length > 0 && JA_SCOPED_POST_NEG_RE.test(immediateAfter)) {
          return;
        }
      } else if (JA_POSITIVE_KEYS.has(key)) {
        const aheadParts = [token.norm];
        let seen = 0;
        for (let k = ti + 1; k < tokens.length && seen < 3; k += 1) {
          const next = tokens[k];
          if (next.kind === 'space') {
            continue;
          }
          if (next.kind === 'stop' || (next.kind === 'punct' && /[、,，]/.test(next.norm))) {
            break;
          }
          aheadParts.push(next.norm);
          seen += 1;
        }
        const immediate = aheadParts.slice(0, 2).join('');
        const immediateAfter = immediate.startsWith(key) ? immediate.slice(key.length) : '';
        if (
          JA_NEGATING_AFTER_RE.test(aheadParts.join('')) ||
          (immediateAfter.length > 0 && JA_IMMEDIATE_NEG_AFTER_RE.test(immediateAfter))
        ) {
          return;
        }
      }
      const rawPool = isDarkTheme && key === '笑う' ? (['😏', '😶'] as const) : token.hit.emojis;
      const pool = restrain(isCurated ? rawPool : rawPool.slice(0, 2));
      if (LAUGHING_KEYS.has(key) && tokens[ti + 1]?.laughter) {
        return;
      }
      const emoji = isCurated ? pickWeightedEmoji(pool, rand) : pickOne(pool, rand);
      // `無理無理無理` swells with its own repetition.
      const burst = style === 'mild' || repeats < 2 ? emoji : emoji.repeat(Math.min(3, repeats));
      sentenceWordHits += 1;
      const score = !isCurated
        ? 64
        : JA_GENERIC_TIME_KEYS.has(key)
          ? 52
          : JA_WEAK_KEYS.has(key)
            ? 74
            : 88;
      push(burst, score, 'word', {
        coreKey: repeats > 1 ? undefined : key,
        emojiPool: pool,
        stackable: JA_HYPE_STACK_KEYS.has(key),
        noClimaxStack:
          JA_WEAK_KEYS.has(key) ||
          key.endsWith(':neg') ||
          /(?:ない|なかった|なくて|ません|ず|ぬ)(?:です|でした|よ|ね|わ|か|ぞ|な|さ|けど|から|し|んだ|のに|って)?$/.test(
            token.norm
          ) ||
          /^(?:ない|なかっ|なく|できな|ません|ありませ)/.test(tokens[ti + 1]?.norm ?? ''),
        priority: rhetoric === 'news' && JA_ALERT_KEYS.has(key) && isPinnable ? 'pinned' : undefined,
      });
    }
  });

  let finalCandidates = candidates;
  let effectiveSyllables = position;
  if (existingAttachedEmojis > 0) {
    const customs = candidates.filter((c) => c.kind === 'custom');
    const nonCustoms = candidates.filter(
      (c) =>
        c.kind !== 'custom' &&
        !existingEmojiPositions.some(
          (existing) =>
            Math.abs(c.syllablePos - existing.pos) < 9 &&
            c.repeatCheckEmojis.includes(existing.emoji)
        )
    );
    const densityFactor = (DENSITY_AT_100[style] * Math.min(100, Math.max(0, opts.density))) / 1000;
    const zoneMult =
      plan.paced &&
      !isMild &&
      zoneAt(plan, plan.lineStarts[opts.line] + Math.floor(position / 2)) === 'opening'
        ? PACING_ZONES.opening
        : 1;
    const lineTarget = Math.round(densityFactor * position * zoneMult);
    const remainingBudget = Math.max(0, lineTarget - existingAttachedEmojis);
    if (
      remainingBudget === 0 ||
      (existingAttachedEmojis >= 3 && nonCustoms.length <= Math.ceil(existingAttachedEmojis * 0.25))
    ) {
      finalCandidates = customs;
      effectiveSyllables = position;
    } else {
      finalCandidates = [...customs, ...nonCustoms];
      effectiveSyllables = Math.max(1, Math.round(remainingBudget / Math.max(0.01, densityFactor)));
    }
  }
  return {
    // The closing stop of a genre text repeats its motif, as in `🙇` or `📜` at the very end.
    candidates: isFinalLine && rhetoric !== null && !isMild ? raiseClosing(finalCandidates) : finalCandidates,
    totalSyllables: effectiveSyllables,
    hasAlert: false,
    existingSlots: existingEmojiSlots,
  };
}

function raiseClosing(candidates: readonly SlotCandidate[]): SlotCandidate[] {
  const last = candidates.filter((c) => c.kind === 'punct').at(-1);
  return candidates.map((c) => (c === last ? { ...c, score: Math.max(c.score, 84) } : c));
}

/**
 * Builds the Japanese side of the shared selector for one document.
 */
export function createJapanesePack(
  lines: readonly string[],
  { theme, rhetoric }: InputAnalysis,
  customRules: readonly CustomRule[]
): LanguagePack {
  const docCueText = toCueText(lines.join('\n'));
  const isGame =
    rhetoric === 'spec' || rhetoric === 'patch' || JA_GAME_CONTEXT_RE.test(docCueText);
  const isCrimeOrIncident =
    ['detective', 'dark', 'horror'].includes(theme.id) ||
    rhetoric === 'news' ||
    /事件|捜査|警察|犯人|被害者|事故|マンション|通報|遺体|火災/.test(docCueText);
  const lexicon = {
    curated: {
      ...JA_LEXICON,
      ...(rhetoric ? JA_RHETORIC_PROFILES[rhetoric].lexicon : {}),
      ...(theme === JA_WORKPLACE_THEME ? JA_WORKPLACE_LEXICON : {}),
      ...(isCrimeOrIncident ? { 現場: ['🔍', '🚨'] as const } : {}),
    },
    index: JA_EMOJI_INDEX,
    isGame,
    // Japanese output is the source plus emojis, so a rule that would add letters is skipped, not deleted.
    customRules: customRules
      .map((rule) => ({ ...rule, emoji: rule.emoji.trim() }))
      .filter(({ emoji }) => isEmojiOnly(emoji)),
  };
  const ojisanLines = theme === JA_OJISAN_THEME ? findOjisanLines(lines) : new Set<number>();
  return {
    rules: RULES,
    densityAt100: DENSITY_AT_100,
    maxGapAt100: MAX_GAP_AT_100,
    insertOnly: true,
    analyzeLine: (line, index) => {
      const tokens = tokenizeJapanese(line, lexicon);
      return {
        tokens,
        collect: (opts, rand) => collectJapanese(tokens, ojisanLines.has(index), opts, rand),
      };
    },
    targetEnd: (word) => Array.from(word).length,
  };
}
