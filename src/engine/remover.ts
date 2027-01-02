/**
 * @file src/engine/remover.ts
 * @brief Pure, synchronous, offline emojipasta remover with keycap/promo-digit/punctuation restoration and localized whitespace cleanup.
 */

import { detectLanguage } from './language';

export interface RemoveOptions {
  language?: 'ko' | 'ja';
}

export interface RemoveResult {
  text: string;
  removedCount: number;
  restoredKeycaps: number;
  charCount: number;
}

type PunctEmojiKind = 'e' | 'ee' | 'q' | 'eq';

type Piece =
  | { kind: 'text'; value: string }
  | { kind: 'space'; value: string }
  | { kind: 'removed' }
  | { kind: 'keycap'; value: string }
  | { kind: 'punct-emoji'; tag: PunctEmojiKind }
  | { kind: 'punct-restored'; value: string };

const GRAPHEME_SEGMENTER =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

const PROMO_WARN_RE =
  /⚠\uFE0F?[ \t\u3000]*([+\-−]?[０-９][０-９,.]*(?:[ \t\u3000]*(?:만|억)?(?:원|달러|엔|%|％|円)|[가-힣A-Za-z%％円万億]{0,6})?)[ \t\u3000]*⚠\uFE0F?/gu;
const KEYCAP_RE = /^([0-9#*])\uFE0F*\u20E3(?:\uFE0F|\u200D)*$/u;
const RI_RE = /\p{RI}/u;
const EMOD_RE = /\p{EMod}/u;
const EMOD_GLOBAL_RE = /\p{EMod}/gu;
const EBASE_RE = /\p{EBase}/u;
const EXT_PICT_RE = /\p{Extended_Pictographic}/u;
const EMOJI_PRES_RE = /\p{Emoji_Presentation}/u;
const ORPHAN_MARKS_RE = /^(?:\uFE0F|\u200D|\u20E3)+$/;
const TRAILING_VOICING_RE = /((?:\uFF9E|\uFF9F|\u3099|\u309A)+)$/;
const TRAILING_JOINER_VS_RE = /(?:\uFE0F|\u200D)+$/;
const TRAILING_ZWJ_RE = /\u200D+$/;
const FULLWIDTH_SPACE_RUN_RE = /^\u3000+$/;
const FULLWIDTH_DIGIT_RE = /[０-９]/g;

const OPENING_BRACKET_END_RE = /[([{「『（【《〈‘“]$/;
const CLOSING_PUNCT_START_RE = /^[.,!?;:)\]}’”」』）】》〉、。！？…·｡､]/;
const ENDING_ASCII_OR_FW_STOP_RE = /[!?！？]$/;
const LEADING_ASCII_OR_FW_STOP_RE = /^[!?！？]/;
const STANDALONE_STOP_PREFIX_RE = /^[!?！？]+(?:$|[.,;:)\]}。」』）】])/;
const DIGIT_END_OR_SEP_RE = /[0-9０-９][.,]?$/;
const DIGIT_START_OR_SEP_RE = /^(?:[0-9０-９]|[.,][0-9０-９])/;
const TRAILING_HANGUL_RE = /[가-힣]+$/;
const LEADING_HANGUL_RE = /^[가-힣]+/;
const LEADING_UNIT_TOKEN_RE = /^[가-힣A-Za-z0-9%]+/;
const NON_KO_UNIT_RE =
  /^(?:%|(?:km|cm|mm|ms|min|m|kg|mg|ml|gb|mb|tb|hz|fps|px)(?![A-Za-z0-9]))/i;
const CLOCK_MINUTES_RE = /^[0-9０-９]{1,2}분(?:[0-9０-９]{1,2}초)?/;
const CLAUSE_START_LETTER_RE = /^[가-힣A-Za-z]/;
const MORU_ATTACHED_ENDING_RE = /^(?:는데|지만|더라도|게|고|는|면|겠|지|다|며|니|나|던)/;
const MORU_SPACED_ENDING_RE =
  /^(?:게(?:요)?|고(?:요)?|는(?:데(?:요)?|지|구나)?|면(?:서)?|겠(?:어(?:요)?|네(?:요)?|다|지(?:만)?|는데)?|지(?:만(?:요)?|요)?|다(?:고|니|며)?|며|니(?:까(?:요)?)?|나(?:요)?|던(?:데|가)?|더라도)$/;
const MOLLA_ENDING_RE = /^(?:서(?:요|는|도|야)?|도요?|요)$/;

const KO_COUNTER_SYLLABLES: ReadonlySet<string> = new Set([
  '원', '명', '개', '번', '회', '시', '분', '초', '월', '년',
  '층', '호', '열', '등', '위', '점', '배', '살', '세', '장',
]);
const KO_COUNTER_SUFFIX_RE =
  /^(?:(?:은|는|이|가|을|를|의|에|에서|에게|로|으로|도|만|과|와|부터|까지|마다|씩|쯤|째|짜리|이상|이하|미만|초과|이내|어치|정도|가량|이나|나|이라도|라도|밖에|조차|마저|뿐)(?:은|는|이|가|을|를|도|만|에|으로|로|이나|입니다|이에요|예요|이죠)?|입니다|입니까|이에요|예요|이죠|죠|이다|이고|이며|이면|인데|인데도|인데요|이지만|이라|이라고|이라서|라서|이라면|이란|이네요|네요|이군요|군요|이었다|였어요|였습니다|였다|였는데|였지만)?$/;

const HOMOPHONE_SYLLABLES: Readonly<Record<string, ReadonlySet<string>>> = {
  '0': new Set(['영', '공', '빵']),
  '1': new Set(['일', '한', '단', '원', '첫']),
  '2': new Set(['이', '두', '둘', '투']),
  '3': new Set(['삼', '세', '셋']),
  '4': new Set(['사', '네', '넷']),
  '5': new Set(['오']),
  '6': new Set(['육', '륙']),
  '7': new Set(['칠']),
  '8': new Set(['팔']),
  '9': new Set(['구']),
};

const NATIVE_NUMBER_HOMOPHONES: Readonly<Record<string, ReadonlySet<string>>> = {
  '0': new Set(['빵']),
  '1': new Set(['한', '첫']),
  '2': new Set(['두', '둘']),
  '3': new Set(['세', '셋']),
  '4': new Set(['네', '넷']),
};

const KNOWN_HOMOPHONE_COUNTER_WORDS: ReadonlySet<string> = new Set([
  '0:영원', '0:공원', '0:공개', '0:공장', '1:일시', '4:사회', '6:육회', '9:구분', '9:구원',
]);

const PUNCT_EMOJI_TAGS: Readonly<Record<string, PunctEmojiKind>> = {
  '\u2757': 'e',
  '\u2757\uFE0F': 'e',
  '\u2755': 'e',
  '\u2755\uFE0F': 'e',
  '\u203C\uFE0F': 'ee',
  '\u2753': 'q',
  '\u2753\uFE0F': 'q',
  '\u2754': 'q',
  '\u2754\uFE0F': 'q',
  '\u2049\uFE0F': 'eq',
};

function segmentGraphemes(text: string): string[] {
  if (GRAPHEME_SEGMENTER) {
    return Array.from(GRAPHEME_SEGMENTER.segment(text), (seg) => seg.segment);
  }
  return Array.from(text);
}

/**
 * Classifies graphemes (without relying on bare skin-tone modifiers) that represent emojis.
 * Bare text-presentation symbols such as `©`, `®`, `™`, `♥`, `→`, `★`, `※` return false.
 */
function isRemovableEmojiCore(core: string): boolean {
  if (KEYCAP_RE.test(core) || RI_RE.test(core)) {
    return true;
  }
  if (!EXT_PICT_RE.test(core)) {
    return false;
  }
  return (
    EMOJI_PRES_RE.test(core) ||
    core.includes('\uFE0F') ||
    core.includes('\u200D') ||
    (core.codePointAt(0) ?? 0) >= 0x10000 ||
    core === '\u26A0' ||
    core === '\u2764'
  );
}

function pushText(pieces: Piece[], value: string): void {
  if (!value) {
    return;
  }
  const prev = pieces[pieces.length - 1];
  if (prev?.kind === 'text') {
    prev.value += value;
  } else {
    pieces.push({ kind: 'text', value });
  }
}

function pushSpace(pieces: Piece[], value: string): void {
  const prev = pieces[pieces.length - 1];
  if (prev?.kind === 'space') {
    prev.value += value;
  } else {
    pieces.push({ kind: 'space', value });
  }
}

function stripTrailingJoiners(pieces: Piece[]): void {
  const prev = pieces[pieces.length - 1];
  if (prev?.kind !== 'text' || !prev.value.endsWith('\u200D')) {
    return;
  }
  const trimmed = prev.value.replace(/\u200D+$/, '');
  if (trimmed.length === 0) {
    pieces.pop();
  } else {
    prev.value = trimmed;
  }
}

function collectPrevHangul(pieces: readonly Piece[], fromIndex: number): string {
  let acc = '';
  for (let k = fromIndex; k >= 0; k -= 1) {
    const piece = pieces[k];
    if (piece.kind === 'removed') {
      continue;
    }
    if (piece.kind !== 'text') {
      break;
    }
    const match = piece.value.match(TRAILING_HANGUL_RE);
    if (!match) {
      break;
    }
    acc = `${match[0]}${acc}`;
    if (match[0].length < piece.value.length) {
      break;
    }
  }
  return acc;
}

function collectRightMatching(
  pieces: readonly Piece[],
  fromIndex: number,
  pattern: RegExp
): string {
  let acc = '';
  for (let k = fromIndex; k < pieces.length; k += 1) {
    const piece = pieces[k];
    if (piece.kind === 'removed') {
      continue;
    }
    if (piece.kind !== 'text') {
      break;
    }
    const match = piece.value.match(pattern);
    if (!match) {
      break;
    }
    acc += match[0];
    if (match[0].length < piece.value.length) {
      break;
    }
  }
  return acc;
}

function findNeighborSkippingRemoved(
  pieces: readonly Piece[],
  fromIndex: number,
  step: -1 | 1
): Piece | undefined {
  for (let k = fromIndex; k >= 0 && k < pieces.length; k += step) {
    if (pieces[k].kind !== 'removed') {
      return pieces[k];
    }
  }
  return undefined;
}

function isBareKoCounter(rightToken: string): boolean {
  if (rightToken.length === 0) {
    return false;
  }
  const first = rightToken[0];
  if (!KO_COUNTER_SYLLABLES.has(first)) {
    return false;
  }
  const rest = rightToken.slice(1);
  if (first === '시') {
    if (rest.startsWith('간') && KO_COUNTER_SUFFIX_RE.test(rest.slice(1))) {
      return true;
    }
    if (rest.startsWith('반') && KO_COUNTER_SUFFIX_RE.test(rest.slice(1))) {
      return true;
    }
    const minMatch = rest.match(CLOCK_MINUTES_RE);
    if (minMatch && KO_COUNTER_SUFFIX_RE.test(rest.slice(minMatch[0].length))) {
      return true;
    }
  }
  if (first === '개' && rest.startsWith('월') && KO_COUNTER_SUFFIX_RE.test(rest.slice(1))) {
    return true;
  }
  return KO_COUNTER_SUFFIX_RE.test(rest);
}

function isHomophonePunKeycap(pieces: readonly Piece[], index: number, value: string): boolean {
  if (!/^[0-9]$/.test(value)) {
    return false;
  }
  const prevNeighbor = findNeighborSkippingRemoved(pieces, index - 1, -1);
  const nextNeighbor = findNeighborSkippingRemoved(pieces, index + 1, 1);
  if (prevNeighbor?.kind === 'keycap' || nextNeighbor?.kind === 'keycap') {
    return false;
  }
  if (prevNeighbor?.kind === 'text' && DIGIT_END_OR_SEP_RE.test(prevNeighbor.value)) {
    return false;
  }
  if (nextNeighbor?.kind === 'text' && DIGIT_START_OR_SEP_RE.test(nextNeighbor.value)) {
    return false;
  }

  const prevHangul = collectPrevHangul(pieces, index - 1);
  if (!prevHangul) {
    return false;
  }
  const lastSyl = prevHangul[prevHangul.length - 1];
  const matchesHomophone =
    (HOMOPHONE_SYLLABLES[value]?.has(lastSyl) ?? false) ||
    (value === '0' && prevHangul.endsWith('제로'));
  if (!matchesHomophone) {
    return false;
  }

  const rightToken = collectRightMatching(pieces, index + 1, LEADING_UNIT_TOKEN_RE);
  if (NON_KO_UNIT_RE.test(rightToken)) {
    return false;
  }
  if (isBareKoCounter(rightToken)) {
    const isStandaloneNative =
      (prevHangul.length === 1 && (NATIVE_NUMBER_HOMOPHONES[value]?.has(prevHangul) ?? false)) ||
      (value === '0' && prevHangul === '제로');
    const isKnownWord =
      prevHangul.length === 1 &&
      KO_COUNTER_SUFFIX_RE.test(rightToken.slice(1)) &&
      KNOWN_HOMOPHONE_COUNTER_WORDS.has(`${value}:${prevHangul}${rightToken[0]}`);
    if (!isStandaloneNative && !isKnownWord) {
      return false;
    }
  }
  return true;
}

function resolveKeycaps(pieces: readonly Piece[]): { pieces: Piece[]; restoredKeycaps: number } {
  const out: Piece[] = [];
  let restoredKeycaps = 0;
  for (let i = 0; i < pieces.length; i += 1) {
    const p = pieces[i];
    if (p.kind === 'keycap') {
      if (isHomophonePunKeycap(pieces, i, p.value)) {
        out.push({ kind: 'removed' });
      } else {
        pushText(out, p.value);
        restoredKeycaps += 1;
      }
    } else if (p.kind === 'text') {
      pushText(out, p.value);
    } else {
      out.push(p);
    }
  }
  return { pieces: out, restoredKeycaps };
}

function restorePunctRun(tags: readonly PunctEmojiKind[]): string {
  const hasQ = tags.some((tag) => tag === 'q' || tag === 'eq');
  const hasE = tags.some((tag) => tag === 'e' || tag === 'ee' || tag === 'eq');
  const hasDoubleE = tags.some((tag) => tag === 'ee');
  if (hasQ && hasE) {
    return tags[0] === 'q' ? '?!' : '!?';
  }
  if (hasQ) {
    return '?';
  }
  return hasDoubleE ? '!!' : '!';
}

function resolvePunctRuns(pieces: readonly Piece[]): Piece[] {
  const out: Piece[] = [];
  let i = 0;

  while (i < pieces.length) {
    const current = pieces[i];
    if (current.kind !== 'removed' && current.kind !== 'punct-emoji') {
      out.push(current);
      i += 1;
      continue;
    }

    const start = i;
    const tags: PunctEmojiKind[] = [];
    while (
      i < pieces.length &&
      (pieces[i].kind === 'removed' || pieces[i].kind === 'punct-emoji')
    ) {
      const item = pieces[i];
      if (item.kind === 'punct-emoji') {
        tags.push(item.tag);
      }
      i += 1;
    }
    const end = i - 1;

    if (tags.length === 0) {
      out.push({ kind: 'removed' });
      continue;
    }

    let back = start - 1;
    let crossedBackSpace = false;
    while (back >= 0 && (pieces[back].kind === 'space' || pieces[back].kind === 'removed')) {
      if (pieces[back].kind === 'space') {
        crossedBackSpace = true;
      }
      back -= 1;
    }
    const leftPiece = pieces[back];

    let fwd = end + 1;
    let crossedFwdSpace = false;
    while (fwd < pieces.length && (pieces[fwd].kind === 'space' || pieces[fwd].kind === 'removed')) {
      if (pieces[fwd].kind === 'space') {
        crossedFwdSpace = true;
      }
      fwd += 1;
    }
    const rightPiece = pieces[fwd];
    const nextImmediate = pieces[end + 1];

    const precededDirectly =
      !crossedBackSpace &&
      leftPiece?.kind === 'text' &&
      ENDING_ASCII_OR_FW_STOP_RE.test(leftPiece.value);
    const precededAcrossSpace =
      crossedBackSpace &&
      leftPiece?.kind === 'text' &&
      ENDING_ASCII_OR_FW_STOP_RE.test(leftPiece.value) &&
      (nextImmediate === undefined ||
        nextImmediate.kind === 'space' ||
        (nextImmediate.kind === 'text' && CLOSING_PUNCT_START_RE.test(nextImmediate.value)));
    const followedDirectly =
      !crossedFwdSpace &&
      rightPiece?.kind === 'text' &&
      LEADING_ASCII_OR_FW_STOP_RE.test(rightPiece.value);
    const followedAcrossSpace =
      crossedFwdSpace &&
      rightPiece?.kind === 'text' &&
      STANDALONE_STOP_PREFIX_RE.test(rightPiece.value);

    if (precededDirectly || precededAcrossSpace || followedDirectly || followedAcrossSpace) {
      out.push({ kind: 'removed' });
    } else if (
      tags.every((tag) => tag === 'q') &&
      leftPiece?.kind === 'text' &&
      rightPiece?.kind === 'text'
    ) {
      const leftWord = collectPrevHangul(pieces, back);
      const rightWord = collectRightMatching(pieces, fwd, LEADING_HANGUL_RE);
      const moruRe = crossedFwdSpace ? MORU_SPACED_ENDING_RE : MORU_ATTACHED_ENDING_RE;
      if (
        (leftWord.endsWith('모르') && moruRe.test(rightWord)) ||
        (leftWord.endsWith('몰라') && MOLLA_ENDING_RE.test(rightWord))
      ) {
        while (
          out.length > 0 &&
          (out[out.length - 1].kind === 'space' || out[out.length - 1].kind === 'removed')
        ) {
          out.pop();
        }
        out.push({ kind: 'removed' });
        i = fwd;
      } else {
        out.push({ kind: 'punct-restored', value: restorePunctRun(tags) });
      }
    } else {
      out.push({ kind: 'punct-restored', value: restorePunctRun(tags) });
    }
  }

  return out;
}

interface ProcessedLine {
  text: string;
  removedCount: number;
  restoredKeycaps: number;
  dropped: boolean;
}

function processLine(line: string, isJapanese: boolean): ProcessedLine {
  const pieces: Piece[] = [];
  let removedCount = 0;

  const tokenizeRaw = (chunk: string): void => {
    for (const g of segmentGraphemes(chunk)) {
      const voicingMatch = g.match(TRAILING_VOICING_RE);
      const core = voicingMatch ? g.slice(0, g.length - voicingMatch[1].length) : g;
      const trailingVoicing = voicingMatch ? voicingMatch[1] : '';

      const keycapMatch = core.match(KEYCAP_RE);
      if (keycapMatch) {
        stripTrailingJoiners(pieces);
        pieces.push({ kind: 'keycap', value: keycapMatch[1] });
        if (trailingVoicing) {
          pushText(pieces, trailingVoicing);
        }
        removedCount += 1;
        continue;
      }

      const punctTag = PUNCT_EMOJI_TAGS[core.replace(TRAILING_ZWJ_RE, '')];
      if (punctTag !== undefined) {
        stripTrailingJoiners(pieces);
        pieces.push({ kind: 'punct-emoji', tag: punctTag });
        if (trailingVoicing) {
          pushText(pieces, trailingVoicing);
        }
        removedCount += 1;
        continue;
      }

      if (EMOD_RE.test(core)) {
        const firstModIdx = core.search(EMOD_RE);
        if (firstModIdx === 0) {
          stripTrailingJoiners(pieces);
          pieces.push({ kind: 'removed' });
          if (trailingVoicing) {
            pushText(pieces, trailingVoicing);
          }
          removedCount += 1;
          continue;
        }
        const baseRaw = core.slice(0, firstModIdx);
        const baseClean = baseRaw.replace(TRAILING_JOINER_VS_RE, '');
        const baseKeycap = baseRaw.match(KEYCAP_RE);
        if (baseKeycap) {
          stripTrailingJoiners(pieces);
          pieces.push({ kind: 'keycap', value: baseKeycap[1] });
          pieces.push({ kind: 'removed' });
          if (trailingVoicing) {
            pushText(pieces, trailingVoicing);
          }
          removedCount += 2;
          continue;
        }
        if (isRemovableEmojiCore(baseRaw) || EBASE_RE.test(baseClean)) {
          stripTrailingJoiners(pieces);
          pieces.push({ kind: 'removed' });
          if (trailingVoicing) {
            pushText(pieces, trailingVoicing);
          }
          removedCount += 1;
          continue;
        }
        pushText(pieces, baseClean);
        pieces.push({ kind: 'removed' });
        if (trailingVoicing) {
          pushText(pieces, trailingVoicing);
        }
        removedCount += core.slice(firstModIdx).match(EMOD_GLOBAL_RE)?.length ?? 1;
        continue;
      }

      if (isRemovableEmojiCore(core)) {
        stripTrailingJoiners(pieces);
        pieces.push({ kind: 'removed' });
        if (trailingVoicing) {
          pushText(pieces, trailingVoicing);
        }
        removedCount += 1;
        continue;
      }

      const prev = pieces[pieces.length - 1];
      if (
        ORPHAN_MARKS_RE.test(g) &&
        (prev?.kind === 'removed' || prev?.kind === 'punct-emoji' || prev?.kind === 'keycap')
      ) {
        continue;
      }

      if (g === ' ' || g === '\t' || g === '\u3000') {
        pushSpace(pieces, g);
        continue;
      }

      pushText(pieces, g);
    }
  };

  let cursor = 0;
  PROMO_WARN_RE.lastIndex = 0;
  for (const match of line.matchAll(PROMO_WARN_RE)) {
    const start = match.index;
    if (start > cursor) {
      tokenizeRaw(line.slice(cursor, start));
    }
    const restoredInner = match[1].replace(FULLWIDTH_DIGIT_RE, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    );
    stripTrailingJoiners(pieces);
    pieces.push({ kind: 'removed' });
    pushText(pieces, restoredInner);
    pieces.push({ kind: 'removed' });
    removedCount += 2;
    cursor = start + match[0].length;
  }
  if (cursor < line.length) {
    tokenizeRaw(line.slice(cursor));
  }

  if (removedCount === 0) {
    return { text: line, removedCount: 0, restoredKeycaps: 0, dropped: false };
  }

  const { pieces: afterKeycaps, restoredKeycaps } = resolveKeycaps(pieces);
  const afterPunct = resolvePunctRuns(afterKeycaps);
  const collapsed: Piece[] = [];
  for (const p of afterPunct) {
    const len = collapsed.length;
    if (p.kind === 'removed') {
      if (len > 0 && collapsed[len - 1].kind === 'removed') {
        continue;
      }
      if (len >= 2 && collapsed[len - 1].kind === 'space' && collapsed[len - 2].kind === 'removed') {
        collapsed.pop();
        continue;
      }
    }
    collapsed.push(p);
  }

  const hasContent = collapsed.some(
    (p) => p.kind === 'text' || p.kind === 'punct-restored'
  );
  if (!hasContent) {
    return { text: '', removedCount, restoredKeycaps, dropped: true };
  }

  const resolved: Piece[] = [];
  let i = 0;
  while (i < collapsed.length) {
    const p = collapsed[i];
    if (p.kind !== 'removed') {
      resolved.push(p);
      i += 1;
      continue;
    }

    const leftSpacePiece = resolved[resolved.length - 1];
    const leftSpace = leftSpacePiece?.kind === 'space';
    const leftNeighbor = leftSpace ? resolved[resolved.length - 2] : leftSpacePiece;
    const rightSpacePiece = collapsed[i + 1];
    const rightSpace = rightSpacePiece?.kind === 'space';
    const rightNeighbor = rightSpace ? collapsed[i + 2] : rightSpacePiece;

    const dropAll =
      leftNeighbor === undefined ||
      rightNeighbor === undefined ||
      (leftNeighbor.kind === 'text' && OPENING_BRACKET_END_RE.test(leftNeighbor.value)) ||
      rightNeighbor.kind === 'punct-restored' ||
      (rightNeighbor.kind === 'text' && CLOSING_PUNCT_START_RE.test(rightNeighbor.value));

    if (leftSpace) {
      resolved.pop();
    }
    if (!dropAll && (leftSpace || rightSpace)) {
      const adjacentSpaces =
        (leftSpace ? leftSpacePiece.value : '') + (rightSpace ? rightSpacePiece.value : '');
      resolved.push({
        kind: 'space',
        value: FULLWIDTH_SPACE_RUN_RE.test(adjacentSpaces) ? '\u3000' : ' ',
      });
    }
    i += rightSpace ? 2 : 1;
  }

  const cleaned: Piece[] = [];
  for (let j = 0; j < resolved.length; j += 1) {
    const p = resolved[j];
    const prev = cleaned[cleaned.length - 1];
    const next = resolved[j + 1];
    if (p.kind === 'space') {
      if (prev?.kind === 'text' && next?.kind === 'punct-restored') {
        continue;
      }
      if (prev?.kind === 'punct-restored') {
        if (
          next === undefined ||
          (next.kind === 'text' && CLOSING_PUNCT_START_RE.test(next.value))
        ) {
          continue;
        }
        cleaned.push({
          kind: 'space',
          value: FULLWIDTH_SPACE_RUN_RE.test(p.value) ? '\u3000' : ' ',
        });
        continue;
      }
    }
    if (
      !isJapanese &&
      prev?.kind === 'punct-restored' &&
      p.kind === 'text' &&
      CLAUSE_START_LETTER_RE.test(p.value)
    ) {
      cleaned.push({ kind: 'space', value: ' ' });
    }
    cleaned.push(p);
  }

  const text = cleaned
    .map((p) => (p.kind === 'text' || p.kind === 'space' || p.kind === 'punct-restored' ? p.value : ''))
    .join('');

  return { text, removedCount, restoredKeycaps, dropped: false };
}

/**
 * Removes emojis and restores keycaps, `⚠️`-wrapped promo fullwidth digits, and standalone punctuation emojis.
 * Plain text without removable emojis is returned verbatim.
 */
export function removeEmojipasta(input: string, options?: RemoveOptions): RemoveResult {
  if (input.length === 0) {
    return { text: '', removedCount: 0, restoredKeycaps: 0, charCount: 0 };
  }
  const isJapanese = (options?.language ?? detectLanguage(input)) === 'ja';

  const rawParts = input.split(/(\r\n|\n)/);
  const processedLines: ProcessedLine[] = [];
  const separators: string[] = [];
  let totalRemoved = 0;
  let totalKeycaps = 0;

  for (let i = 0; i < rawParts.length; i += 2) {
    const lineResult = processLine(rawParts[i], isJapanese);
    processedLines.push(lineResult);
    totalRemoved += lineResult.removedCount;
    totalKeycaps += lineResult.restoredKeycaps;
    if (i + 1 < rawParts.length) {
      separators.push(rawParts[i + 1]);
    }
  }

  if (totalRemoved === 0) {
    return {
      text: input,
      removedCount: 0,
      restoredKeycaps: 0,
      charCount: segmentGraphemes(input).length,
    };
  }

  // Group blank and dropped emoji-only lines between surviving content lines so only gaps
  // affected by a dropped line collapse consecutive blank lines to at most one.
  const entries: { text: string; sepAfter: string }[] = [];
  let idx = 0;
  while (idx < processedLines.length) {
    const line = processedLines[idx];
    if (!line.dropped && line.text.length > 0) {
      entries.push({ text: line.text, sepAfter: separators[idx] ?? '\n' });
      idx += 1;
      continue;
    }

    let hadDropped = false;
    const blanks: { text: string; sepAfter: string }[] = [];
    while (idx < processedLines.length && (processedLines[idx].dropped || processedLines[idx].text.length === 0)) {
      if (processedLines[idx].dropped) {
        hadDropped = true;
      } else {
        blanks.push({ text: '', sepAfter: separators[idx] ?? '\n' });
      }
      idx += 1;
    }
    const keptBlanks = hadDropped ? blanks.slice(0, 1) : blanks;
    for (const blank of keptBlanks) {
      entries.push(blank);
    }
  }

  const finalText = entries
    .map((entry, entryIdx) => (entryIdx < entries.length - 1 ? `${entry.text}${entry.sepAfter}` : entry.text))
    .join('');

  return {
    text: finalText,
    removedCount: totalRemoved,
    restoredKeycaps: totalKeycaps,
    charCount: segmentGraphemes(finalText).length,
  };
}
