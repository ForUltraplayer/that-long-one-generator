/**
 * @file src/engine/remover.ts
 * @brief Pure, synchronous, offline emojipasta remover with keycap/promo-digit/punctuation restoration and localized whitespace cleanup.
 */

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
const CLOSING_BRACKET_START_RE = /^[\])}」』）】》〉’”]/;
const ENDING_ASCII_OR_FW_STOP_RE = /[!?！？]$/;
const LEADING_ASCII_OR_FW_STOP_RE = /^[!?！？]/;
const STANDALONE_STOP_PREFIX_RE = /^[!?！？]+(?:$|[.,;:)\]}。」』）】])/;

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

function processLine(line: string): ProcessedLine {
  const pieces: Piece[] = [];
  let removedCount = 0;
  let restoredKeycaps = 0;

  const tokenizeRaw = (chunk: string): void => {
    for (const g of segmentGraphemes(chunk)) {
      const voicingMatch = g.match(TRAILING_VOICING_RE);
      const core = voicingMatch ? g.slice(0, g.length - voicingMatch[1].length) : g;
      const trailingVoicing = voicingMatch ? voicingMatch[1] : '';

      const keycapMatch = core.match(KEYCAP_RE);
      if (keycapMatch) {
        stripTrailingJoiners(pieces);
        pushText(pieces, keycapMatch[1]);
        if (trailingVoicing) {
          pushText(pieces, trailingVoicing);
        }
        restoredKeycaps += 1;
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
          pushText(pieces, baseKeycap[1]);
          pieces.push({ kind: 'removed' });
          if (trailingVoicing) {
            pushText(pieces, trailingVoicing);
          }
          restoredKeycaps += 1;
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
        (prev?.kind === 'removed' || prev?.kind === 'punct-emoji')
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

  const afterPunct = resolvePunctRuns(pieces);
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
      if (
        prev?.kind === 'punct-restored' &&
        (next === undefined ||
          (next.kind === 'text' && CLOSING_BRACKET_START_RE.test(next.value)))
      ) {
        continue;
      }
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
  void options;
  if (input.length === 0) {
    return { text: '', removedCount: 0, restoredKeycaps: 0, charCount: 0 };
  }

  const rawParts = input.split(/(\r\n|\n)/);
  const processedLines: ProcessedLine[] = [];
  const separators: string[] = [];
  let totalRemoved = 0;
  let totalKeycaps = 0;

  for (let i = 0; i < rawParts.length; i += 2) {
    const lineResult = processLine(rawParts[i]);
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
