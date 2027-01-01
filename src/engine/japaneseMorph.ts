// @file src/engine/japaneseMorph.ts
// @brief Deterministic Japanese tokenizer: protected spans, guarded longest match, then script runs with hiragana tails.
import {
  JA_COMPOUND_TAIL_KEYS,
  JA_INDEX_GUARDS,
  JA_INFLECTED_KEYS,
  JA_KEY_GUARDS,
  LONE_KANJI_AFTER,
  NOUN_SUFFIX_RE,
} from '../data/jaMemePack';
import { JA_LAUGHTER_RULES, JA_NUMBER_SOURCE } from '../data/jaRhetoricPack';
import { findAddresses } from './addresses';
import { cutsWord, isEmojiGrapheme, splitGraphemes, type TextToken, type TokenType } from './koreanMorph';
import type { MemeDict } from './slots';
import type { CustomRule } from './types';

export interface JaNumber {
  value: number;
  /** Empty when no unit was written. */
  unit: string;
  /** No unit was recognized, but the next word might be one: `500 ミリ秒後`, `500 フレーム`. */
  isUnitUnclear: boolean;
  isSigned: boolean;
  /** Particles glued after the unit, such as `から` in `120%から`. */
  tail: string;
}

export interface JaToken extends TextToken {
  kind: 'space' | 'url' | 'emoji' | 'laughter' | 'number' | 'stop' | 'punct' | 'word' | 'other';
  /** Lookup text with width variants folded; the token value itself is never normalized. */
  norm: string;
  weight: number;
  /** Code-point offset where this token takes its emoji. */
  slot: number;
  custom?: CustomRule;
  /** `key` is the dictionary form, so `尊く` and `尊い` call back to the same emoji. */
  hit?: { key: string; emojis: readonly string[]; isCurated: boolean; repeats: number };
  laughter?: readonly string[];
  number?: JaNumber;
  isArrow?: boolean;
}

export interface JaLexicon {
  curated: MemeDict;
  index: MemeDict;
  isGame: boolean;
  customRules: readonly CustomRule[];
}

interface Match {
  key: string;
  end: number;
  emojis: readonly string[];
  isCurated: boolean;
}

type Script = 'han' | 'kata' | 'hira' | 'latin' | 'hangul' | 'digit' | 'none';

const MAX_KEY_LENGTH = 11;
/** Longest text a `notBefore` guard looks back at. */
const GUARD_CONTEXT = 12;
const SMALL_KANA_RE = /^[ゃゅょャュョぁぃぅぇぉァィゥェォ\uFF67-\uFF6E]/;
const WEIGHTED_RE = /^[\p{Script=Han}ぁ-ゖァ-ヺー\uFF66-\uFF9F가-힣]/u;

// Faces drawn with symbols. Nothing inside one is a word, a laugh, or a sentence stop.
const KAOMOJI_RE =
  /\((?=[^()\n]{0,20}[ω∀▽´｀・_˘≧≦ε´∇Дд^;><°￣ᴗ])[^()\n\p{Script=Han}ぁ-ゖ]{2,20}\)[ﾉノo゛シ]?/uy;
const SPACE_RE = /\s+/y;
const ARROW_RE = /[→⇒➔⟶]|[-=]+>|➡\uFE0F?/y;
const STOP_CHARS = '。.!?…‼⁉❗❓❕❔';
// Closing quotes stay with the stop they follow, so `「えっ！？」` is never cut open.
const STOP_RE = new RegExp(`(?:・{2,}|[${STOP_CHARS}]\\uFE0F?)(?:[${STOP_CHARS}]\\uFE0F?)*[」』)】》〉"”’\\]]*`, 'y');
const WAVE_RE = /[〜~]+[」』)】》〉"”’\]]*/y;
const PUNCT_RE = /[、,。.「」『』()【】《》〈〉［］[\]{}"“”'‘’:;：；・/／|｜—–-]/y;
const IDENTIFIER_RE = /(?:(?:HP|MP|SP|ATK|DEF|EXP|LV|Lv)(?=\d)|[A-Za-z][A-Za-z0-9]*(?:[-_.'&][A-Za-z0-9]+)*)/y;
// A name joined by `_`, `-`, `.`, `'`, or `&` is one word, so it is read before any typed laughter.
const JOINED_NAME_RE = /(?<![A-Za-z0-9])[A-Za-z][A-Za-z0-9]*(?:[-_.'&][A-Za-z0-9]+)+/y;
const NUMBER_RE = new RegExp(`([+\\-−]?)(${JA_NUMBER_SOURCE})`, 'y');
const ATTACHED_UNIT_RE =
  /ミリ秒|パーセント|時間|分間|秒間|日間|週間|年間|[かヶカヵ]月|ポイント|レベル|ターン|段階|[万億千]?円|[万億]人|[万億兆秒分時日月年倍回個人名体枚本匹台件点位歳才階度連割話章戦勝敗%℃]|[A-Za-z][A-Za-z0-9]*/uy;
const SPACED_UNIT_RE =
  /[^\S\r\n]+(ミリ秒|パーセント|時間|分間|秒間|日間|週間|年間|[かヶカヵ]月|ポイント|レベル|ターン|段階|[万億千]?円|[万億]人|[万億兆秒分時日月年倍回個人名体枚本匹台件点位歳階度連割話章戦勝敗%℃]|(?:ms|px|fps|[KMG]B|[km]?m|[km]?g|s)(?![A-Za-z]))(?![\p{Script=Han}ァ-ヺー])/uy;
// Names and amounts that a custom rule may follow but never split: `RTX4090`, `AI-2026`, `5000円`, `¥5000`.
const WHOLE_NAME_RE = new RegExp(
  "(?<![A-Za-z0-9])[A-Za-z][A-Za-z0-9]*(?:[-_.'&][A-Za-z0-9]+)*" +
    `|(?:[¥￥][ \u3000]?)?${JA_NUMBER_SOURCE}(?:${ATTACHED_UNIT_RE.source}|${SPACED_UNIT_RE.source})?`,
  'gu'
);
const NEXT_WORD_RE = /[^\S\r\n]*(?=[\p{Script=Han}ァ-ヺーA-Za-z])/uy;
// Words after a changed number that describe the change or open the next stat: `12 → 9 短縮`, `9 HP 200`.
const NOT_UNIT_RE =
  /(?:上方|下方|上昇|低下|増加|減少|短縮|延長|変更|改善|調整|修正|強化|弱体|アップ|ダウン|プラス|マイナス|HP|MP|ATK|DEF|UP|DOWN|up|down)/y;
const HONORIFIC_RE = /^(?:さん|ちゃん|くん|さま|様|たち|チャン|サン)/;
// Endings that can follow a hiragana word. Anything else means the key is only part of a longer word.
const HIRAGANA_KEY_TAIL_RE =
  /^(?:$|[^ぁ-ゖ]|[はがをにへともやのねよなわかだてで]|した|して|しか|から|まで|より|けど|って|です|ます|ん|みたい|すぎ|そう|っ)/;
// A word inside a hiragana run starts only after one of these.
const HIRAGANA_BREAK_RE = /(?:[はがをにへともやのねよなわかさだしてでんっばどくらい]|めちゃ|くちゃ)$/;
// `だネ`, `食べるヨ`, `どうカナ`: katakana endings are still the ending of the word before them.
const KATAKANA_ENDING_RE = /(?:ヨネ|カナ|カモ|[ネヨナワゾ])(?![ァ-ヺー])/y;
// Very long endings are cut after one of these, so the emoji stays near its word.
const LONG_TAIL_BREAK_RE =
  /^(?:のは|(?:な|だ|って)?(?:んだけど|んだが|んだよね|のに|ので)|だったけど|だけど|だから|なので|けど|から|すぎて|すぎる|くて|だった|でした|です(?:が|けど|し)?|ます(?:が|けど|し)?|だし|って|(?:に|で|と)は|[がを]|は(?![いや])|に(?![げぎく])|も(?![うのっ]))/;
const MAX_TAIL = 4;

const NEG_HIRA = '(?:ない|なかっ|なく)';
const MASU_HIRA = '(?:ます|ませ|まし)';
// Common 1-kanji verbs that can follow an omitted-particle kanji noun (`明日台風来るって`, `明日大雨降るって`).
const TRAILING_HAN_VERB_RE = new RegExp(
  `^(?:来(?:る|た|て|${NEG_HIRA}|${MASU_HIRA}|そう|れる|られ|よう)` +
    `|降(?:る|った|って|り|ら${NEG_HIRA}|れ)` +
    `|行(?:く|った|って|き|か${NEG_HIRA}|け|こう)` +
    `|出(?:る|た|て|${NEG_HIRA}|${MASU_HIRA}|そう|れる|られ|よう)` +
    `|入(?:る|った|って|り|ら${NEG_HIRA}|れ)` +
    `|着(?:く|いた|いて|き|か${NEG_HIRA}|け)` +
    `|立(?:つ|った|って|ち|た${NEG_HIRA}|て)` +
    `|取(?:る|った|って|り|ら${NEG_HIRA}|れ)` +
    `|持(?:つ|った|って|ち|た${NEG_HIRA}|て)` +
    `|飲(?:む|んだ|んで|み|ま${NEG_HIRA}|め)` +
    `|増え|減(?:る|った|って|り|ら${NEG_HIRA}|れ)` +
    `|続(?:く|いた|いて|き|か${NEG_HIRA}|け)` +
    `|[直治](?:る|った|って|り|ら${NEG_HIRA}|れ|す|した|して|さ${NEG_HIRA}|せ)` +
    `|開(?:く|いた|いて|き|か${NEG_HIRA}|け)` +
    `|(?:閉|止)ま(?:る|った|って|り|ら${NEG_HIRA}|れ)` +
    `|落と(?:す|した|して|さ${NEG_HIRA}|せ)` +
    `|切れ)`
);

function scriptOf(char: string | undefined): Script {
  if (char === undefined) {
    return 'none';
  }
  return /\p{Script=Han}/u.test(char)
    ? 'han'
    : /[ァ-ヺー\uFF66-\uFF9F]/.test(char)
      ? 'kata'
      : /[ぁ-ゖゝゞ]/.test(char)
        ? 'hira'
        : /[A-Za-z]/.test(char)
          ? 'latin'
          : /[0-9]/.test(char)
            ? 'digit'
            : /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(char)
              ? 'hangul'
              : 'none';
}

/** Folds half-width kana, full-width ASCII, and split voicing marks without touching anything else. */
function foldWidth(grapheme: string): string {
  return /[\uFF01-\uFF9F]|\u3099|\u309A/.test(grapheme) ? grapheme.normalize('NFKC') : grapheme;
}

export function normalizeWidth(text: string): string {
  return splitGraphemes(text).map(foldWidth).join('');
}

/** Visible kana and kanji; a small `ゃ` adds no beat. Words in other scripts count as one. */
function weigh(type: TokenType, graphemes: readonly string[]): number {
  const beats = graphemes.filter((g) => WEIGHTED_RE.test(g) && !SMALL_KANA_RE.test(g)).length;
  return type === 'word' ? Math.max(1, beats) : 0;
}

/**
 * One line with a width-folded shadow for lookups. Positions are UTF-16 indices into the shadow and are
 * mapped back to source graphemes, so a match never starts or ends inside a character.
 */
class ShadowLine {
  readonly shadow: string;
  private readonly graphemes: readonly string[];
  private readonly graphemeAt = new Map<number, number>();
  /** Start to end of each URL or email, found in the source so that `（` and `！` still end an address. */
  private readonly addresses = new Map<number, number>();

  constructor(line: string) {
    this.graphemes = splitGraphemes(line);
    const spans = findAddresses(line);
    let shadow = '';
    let source = 0;
    let open: number | null = null;
    this.graphemes.forEach((grapheme, i) => {
      if (open === null && spans[0] && source >= spans[0].start) {
        open = shadow.length;
      }
      this.graphemeAt.set(shadow.length, i);
      shadow += foldWidth(grapheme);
      source += grapheme.length;
      if (open !== null && source >= spans[0].end) {
        this.addresses.set(open, shadow.length);
        open = null;
        spans.shift();
      }
    });
    this.graphemeAt.set(shadow.length, this.graphemes.length);
    this.shadow = shadow;
  }

  addressEnd(at: number): number | undefined {
    return this.addresses.get(at);
  }

  /** Stops `end` at an address that starts after `start`, as in `？!tag@example.jp`. */
  clampToAddress(start: number, end: number): number {
    return [...this.addresses.keys()].find((address) => start < address && address < end) ?? end;
  }

  isBoundary(at: number): boolean {
    return this.graphemeAt.has(at);
  }

  next(at: number): number {
    let end = at + 1;
    while (end < this.shadow.length && !this.isBoundary(end)) {
      end += 1;
    }
    return end;
  }

  /** Moves a position inside a grapheme to its end, as in `0` followed by a combining mark. */
  snap(at: number): number {
    return this.isBoundary(at) ? at : this.next(at);
  }

  slice(start: number, end: number): readonly string[] {
    return this.graphemes.slice(this.graphemeAt.get(start), this.graphemeAt.get(end));
  }

  /** The code point right before `at`. */
  before(at: number): string | undefined {
    return Array.from(this.shadow.slice(Math.max(0, at - 2), at)).at(-1);
  }

  charAt(at: number): string | undefined {
    const code = this.shadow.codePointAt(at);
    return code === undefined ? undefined : String.fromCodePoint(code);
  }

  scriptAt(at: number): Script {
    return scriptOf(this.charAt(at));
  }

  /** End of a sticky match at `at`, or -1. Ends inside a grapheme are pushed to its edge. */
  match(pattern: RegExp, at: number): number {
    pattern.lastIndex = at;
    const found = pattern.exec(this.shadow);
    if (!found || found[0].length === 0) {
      return -1;
    }
    return this.snap(at + found[0].length);
  }

  /** End of the unbroken run of one script that starts at `at`. */
  runEnd(at: number, script: Script): number {
    let end = at;
    while (
      end < this.shadow.length &&
      (this.scriptAt(end) === script || (script === 'hira' && end > at && this.charAt(end) === 'ー'))
    ) {
      end = this.next(end);
    }
    return end;
  }
}

/**
 * Splits one line into tokens whose values join back to the exact source.
 * Order: addresses and emojis, joined names, custom rules, typed laughter, numbers, punctuation, then words.
 * A custom rule also outranks every built-in word that contains it, but never cuts a number or a name.
 */
export function tokenizeJapanese(line: string, lexicon: JaLexicon): JaToken[] {
  const text = new ShadowLine(line);
  const { shadow } = text;
  const tokens: JaToken[] = [];
  const rules = lexicon.customRules.map((rule) => ({ rule, norm: normalizeWidth(rule.keyword) }));

  const push = (
    type: TokenType,
    kind: JaToken['kind'],
    start: number,
    limit: number,
    extra: Partial<JaToken> & { slotAt?: number } = {}
  ): number => {
    const end = text.clampToAddress(start, text.snap(limit));
    const { slotAt = end, ...rest } = extra;
    const graphemes = text.slice(start, end);
    tokens.push({
      type,
      kind,
      value: graphemes.join(''),
      norm: shadow.slice(start, end),
      weight: weigh(type, graphemes),
      slot: Array.from(text.slice(start, Math.min(end, text.snap(slotAt))).join('')).length,
      ...rest,
    });
    return end;
  };

  // For every position inside a name or amount, where that name or amount ends.
  const nameEnd = new Map<number, number>();
  if (rules.length > 0) {
    for (const { index, 0: name } of shadow.matchAll(WHOLE_NAME_RE)) {
      for (let at = index + 1; at < index + name.length; at += 1) {
        nameEnd.set(at, index + name.length);
      }
    }
  }

  /** `end` is where the rule answers: its own end, or the end of the name it stops inside. */
  const customAt = (at: number): { rule: CustomRule; end: number } | null => {
    const found = rules.find(({ norm }) => {
      const end = at + norm.length;
      // `1` must not cut `10` or `1.5`, nor `AI` cut `AIR`.
      return (
        shadow.startsWith(norm, at) &&
        text.isBoundary(end) &&
        !cutsWord(shadow, at) &&
        !cutsWord(shadow, end)
      );
    });
    if (!found) {
      return null;
    }
    const end = at + found.norm.length;
    return { rule: found.rule, end: text.snap(nameEnd.get(end) ?? end) };
  };

  // For every position, where the next custom rule starts.
  const nextCustom = Array.from({ length: shadow.length + 1 }, () => Infinity);
  for (let at = rules.length > 0 ? shadow.length - 1 : -1; at >= 0; at -= 1) {
    nextCustom[at] = text.isBoundary(at) && customAt(at) ? at : nextCustom[at + 1];
  }
  const hasCustomIn = (start: number, end: number): boolean => nextCustom[start] < end;
  const customIn = (start: number, end: number): CustomRule | undefined =>
    hasCustomIn(start, end) ? customAt(nextCustom[start])?.rule : undefined;

  const isParenthesizedWeekday = (key: string, before: string, after: string): boolean =>
    key.length === 1 &&
    /^[月火水木金土日]$/.test(key) &&
    /[（(]$/.test(before) &&
    /^[）)]/.test(after);

  const passesGuards = (key: string, start: number, end: number): boolean => {
    const guard = JA_KEY_GUARDS[key];
    const before = shadow.slice(Math.max(0, start - GUARD_CONTEXT), start);
    const after = shadow.slice(end);
    if (isParenthesizedWeekday(key, before, after)) {
      return false;
    }
    if (key.length === 1 && scriptOf(key) === 'han') {
      const honorificAllowed = guard?.allowHonorific === true && HONORIFIC_RE.test(after);
      if (
        !honorificAllowed &&
        (!(guard?.onlyAfter ?? LONE_KANJI_AFTER).test(after) || HONORIFIC_RE.test(after))
      ) {
        return false;
      }
    }
    return (
      !(guard?.game && !lexicon.isGame) &&
      !guard?.notBefore?.test(before) &&
      !guard?.notAfter?.test(after) &&
      (guard?.onlyAfter?.test(after) ?? true)
    );
  };

  /** A key never stops in the middle of a kanji or katakana run, except before one noun suffix or segmentable continuation. */
  const endsCleanly = (end: number, canContinue: (at: number) => boolean): boolean => {
    const last = scriptOf(text.before(end));
    if ((last !== 'han' && last !== 'kata') || text.scriptAt(end) !== last) {
      return true;
    }
    if (last === 'han' && NOUN_SUFFIX_RE.test(shadow.slice(end)) && text.scriptAt(text.next(end)) !== 'han') {
      return true;
    }
    return canContinue(end);
  };

  /** Bottom-up memoized check whether the remainder of a Han run can be tiled by known 2+ kanji keys or a trailing suffix. */
  const hanSegmentCache = new Map<number, boolean>();
  const canSegmentHanFrom = (at: number, runEnd: number): boolean => {
    if (at >= runEnd) {
      return true;
    }
    if (hanSegmentCache.has(at)) {
      return hanSegmentCache.get(at) === true;
    }
    for (let p = runEnd - 1; p >= at; p -= 1) {
      if (!text.isBoundary(p) || hanSegmentCache.has(p)) {
        continue;
      }
      if (
        text.next(p) === runEnd &&
        (NOUN_SUFFIX_RE.test(shadow.slice(p)) || TRAILING_HAN_VERB_RE.test(shadow.slice(p)))
      ) {
        hanSegmentCache.set(p, true);
        continue;
      }
      let matched = false;
      for (
        let length = Math.min(MAX_KEY_LENGTH, shadow.length - p);
        length >= runEnd - p + 1;
        length -= 1
      ) {
        const end = p + length;
        const key = shadow.slice(p, end);
        if (
          Object.hasOwn(lexicon.curated, key) &&
          text.isBoundary(end) &&
          !hasCustomIn(p, end) &&
          !JA_KEY_GUARDS[key]?.solo &&
          passesGuards(key, p, end) &&
          scriptOf(text.before(end)) !== 'han'
        ) {
          matched = true;
          break;
        }
      }
      if (matched) {
        hanSegmentCache.set(p, true);
        continue;
      }
      for (let length = Math.min(MAX_KEY_LENGTH, runEnd - p); length >= 2; length -= 1) {
        const end = p + length;
        if (!text.isBoundary(end) || hasCustomIn(p, end)) {
          continue;
        }
        const key = shadow.slice(p, end);
        if (Array.from(key).length < 2) {
          continue;
        }
        const before = shadow.slice(Math.max(0, p - GUARD_CONTEXT), p);
        const after = shadow.slice(end);
        const validCurated =
          Object.hasOwn(lexicon.curated, key) &&
          !JA_KEY_GUARDS[key]?.solo &&
          passesGuards(key, p, end);
        const validIndex =
          !validCurated &&
          Object.hasOwn(lexicon.index, key) &&
          !HONORIFIC_RE.test(after) &&
          !JA_INDEX_GUARDS[key]?.notAfter?.test(after) &&
          !isParenthesizedWeekday(key, before, after);
        if (!validCurated && !validIndex) {
          continue;
        }
        const nextAt = validCurated ? Math.min(runEnd, repeatEnd(key, end)) : end;
        if (nextAt >= runEnd || hanSegmentCache.get(nextAt) === true) {
          matched = true;
          break;
        }
      }
      hanSegmentCache.set(p, matched);
    }
    return hanSegmentCache.get(at) === true;
  };

  const startsCleanly = (start: number): boolean => {
    const first = text.scriptAt(start);
    return (
      (first !== 'han' && first !== 'kata') ||
      scriptOf(text.before(start)) !== first ||
      tokens.at(-1)?.hit !== undefined ||
      tokens.at(-1)?.custom !== undefined
    );
  };

  /** Longest key that `accept` allows at a position. */
  const longest = (dict: MemeDict, start: number, accept: (key: string, end: number) => boolean): string | null => {
    for (let length = Math.min(MAX_KEY_LENGTH, shadow.length - start); length > 0; length -= 1) {
      const key = shadow.slice(start, start + length);
      if (
        Object.hasOwn(dict, key) &&
        text.isBoundary(start + length) &&
        !hasCustomIn(start, start + length) &&
        accept(key, start + length)
      ) {
        return key;
      }
    }
    return null;
  };

  /** End of a key written several times in a row: `無理無理無理`. */
  const repeatEnd = (key: string, start: number): number => {
    let end = start;
    while (
      shadow.startsWith(key, end) &&
      text.isBoundary(end + key.length) &&
      !hasCustomIn(end, end + key.length)
    ) {
      end += key.length;
    }
    return end;
  };

  /** End of a run, cut short where a custom rule starts. */
  const openRunEnd = (at: number, script: Script): number =>
    Math.min(text.runEnd(at, script), nextCustom[at]);

  const curatedAt = (start: number, isNested = false): Match | null => {
    const key = longest(
      lexicon.curated,
      start,
      (candidate, end) =>
        !(
          isNested &&
          (JA_KEY_GUARDS[candidate]?.solo ||
            (Array.from(candidate).length === 1 && scriptOf(candidate) === 'han'))
        ) &&
        passesGuards(candidate, start, end) &&
        (JA_KEY_GUARDS[candidate]?.adverb ||
          endsCleanly(repeatEnd(candidate, end), (at) => {
            // Both halves of a compound must be known words, and neither may be one that changes meaning inside it.
            if (JA_KEY_GUARDS[candidate]?.solo) {
              return false;
            }
            if (scriptOf(text.before(at)) === 'han') {
              return canSegmentHanFrom(at, text.runEnd(at, 'han'));
            }
            return isNested ? false : (curatedAt(at, true) ?? restOfRunAt(at)) !== null;
          }))
    );
    return key === null
      ? null
      : { key, end: start + key.length, emojis: lexicon.curated[key], isCurated: true };
  };

  /** An index key that covers everything left of the current kanji or katakana run. */
  const restOfRunAt = (start: number): Match | null => {
    const end = text.runEnd(start, text.scriptAt(start));
    const key = shadow.slice(start, end);
    const isLongEnough = key.length >= (text.scriptAt(start) === 'kata' ? 3 : 2);
    return isLongEnough && Object.hasOwn(lexicon.index, key)
      ? { key, end, emojis: lexicon.index[key], isCurated: false }
      : null;
  };

  const indexAt = (start: number, isNested = false): Match | null => {
    const key = longest(lexicon.index, start, (candidate, end) => {
      const before = shadow.slice(Math.max(0, start - GUARD_CONTEXT), start);
      const after = shadow.slice(end);
      if (
        (isNested && Array.from(candidate).length < 2) ||
        HONORIFIC_RE.test(after) ||
        JA_INDEX_GUARDS[candidate]?.notAfter?.test(after) ||
        isParenthesizedWeekday(candidate, before, after)
      ) {
        return false;
      }
      if (candidate.length === 1) {
        return LONE_KANJI_AFTER.test(after) && endsCleanly(end, () => false);
      }
      const last = scriptOf(text.before(end));
      if (last === 'hira') {
        return HIRAGANA_KEY_TAIL_RE.test(after);
      }
      return endsCleanly(end, (at) => {
        if (last === 'han' && Array.from(candidate).length >= 2) {
          return canSegmentHanFrom(at, text.runEnd(at, 'han'));
        }
        return candidate.length >= (last === 'kata' ? 3 : 2) ? restOfRunAt(at) !== null : false;
      });
    });
    return key === null
      ? null
      : { key, end: start + key.length, emojis: lexicon.index[key], isCurated: false };
  };

  const isInHanCompound = (at: number): boolean =>
    scriptOf(text.before(at)) === 'han' &&
    !(tokens.at(-1)?.hit && JA_KEY_GUARDS[tokens.at(-1)!.hit!.key]?.adverb);

  const wordAt = (start: number): Match | null => {
    if (!startsCleanly(start)) {
      return null;
    }
    const inCompound = isInHanCompound(start);
    // `超最高` and `鬼かわいい` read as the word itself, only louder.
    const isPrefixed = !inCompound && /[超激鬼]/.test(text.charAt(start) ?? '');
    return (
      curatedAt(start, inCompound) ??
      (isPrefixed ? curatedAt(start + 1) : null) ??
      indexAt(start, inCompound)
    );
  };

  /** A known word that begins inside hiragana, such as `えぐい` in `まじでえぐい`. */
  const wordInHiraganaAt = (at: number, coreEnd: number, isKnownCore: boolean): boolean => {
    if (at === coreEnd ? !isKnownCore : !HIRAGANA_BREAK_RE.test(shadow.slice(Math.max(coreEnd, at - 2), at))) {
      return false;
    }
    const match = wordAt(at);
    return match !== null && (match.end - at >= 3 || match.key === 'むり');
  };

  /** Hiragana that belongs to the word before it: particles, inflections, and sentence endings. */
  const tailEnd = (coreEnd: number, isKnownCore: boolean): number => {
    const limit = text.runEnd(coreEnd, 'hira');
    let end = coreEnd;
    while (end < limit && !customAt(end) && !wordInHiraganaAt(end, coreEnd, isKnownCore)) {
      if (
        isKnownCore &&
        ((shadow[end] === 'お' && shadow[end - 1] !== 'お' && text.scriptAt(end + 1) === 'han') ||
          (shadow[end] === 'ご' && text.scriptAt(end + 1) === 'han') ||
          (shadow.startsWith('ぶち', end) && text.scriptAt(end + 2) === 'han'))
      ) {
        break;
      }
      end = text.next(end);
    }
    if (end === limit && end > coreEnd) {
      end = Math.max(end, text.match(KATAKANA_ENDING_RE, end));
    }
    if (isKnownCore && end - coreEnd > MAX_TAIL) {
      const cut = shadow.slice(coreEnd, end).match(LONG_TAIL_BREAK_RE);
      return cut ? coreEnd + cut[0].length : end;
    }
    return end;
  };

  const readNumberAt = (at: number): { coreEnd: number; number: Omit<JaNumber, 'tail'> } | null => {
    NUMBER_RE.lastIndex = at;
    const found = NUMBER_RE.exec(shadow);
    if (!found) {
      return null;
    }
    const [whole, sign, digits] = found;
    const previous = tokens.at(-1);
    // `10-20秒` is a range and `A-1` is a name, so the hyphen there is not a sign.
    if (sign && (previous?.kind === 'number' || (previous?.kind === 'word' && sign !== '+'))) {
      return null;
    }
    const digitsEnd = at + whole.length;
    SPACED_UNIT_RE.lastIndex = digitsEnd;
    const spaced = SPACED_UNIT_RE.exec(shadow);
    const attachedEnd = Math.max(digitsEnd, text.match(ATTACHED_UNIT_RE, digitsEnd));
    let coreEnd = spaced ? digitsEnd + spaced[0].length : attachedEnd;
    // A rule such as `円玉` reaches past the unit, so the unit is part of that word instead.
    const overlap = customAt(nextCustom[digitsEnd]);
    if (overlap && nextCustom[digitsEnd] < coreEnd && overlap.end > coreEnd) {
      coreEnd = digitsEnd;
    }
    let unit = coreEnd === digitsEnd ? '' : spaced ? spaced[1] : shadow.slice(digitsEnd, coreEnd);
    const script = text.scriptAt(coreEnd);
    // `3年生` and `2社` are whole words; an unknown unit is kept as it is written.
    if (
      !spaced &&
      (script === 'han' || script === 'kata') &&
      !customAt(coreEnd) &&
      !curatedAt(coreEnd) &&
      !indexAt(coreEnd)
    ) {
      coreEnd = openRunEnd(coreEnd, script);
      unit = shadow.slice(digitsEnd, coreEnd);
    }
    NEXT_WORD_RE.lastIndex = coreEnd;
    const nextWord = coreEnd + (NEXT_WORD_RE.exec(shadow)?.[0].length ?? NaN);
    return {
      coreEnd,
      number: {
        value: Number(digits.replace(/,/g, '')) * (/[-−]/.test(sign) ? -1 : 1),
        unit,
        isUnitUnclear:
          unit === '' &&
          !Number.isNaN(nextWord) &&
          text.match(NOT_UNIT_RE, nextWord) < 0 &&
          (!curatedAt(nextWord) || shadow.startsWith('フレーム', nextWord)),
        isSigned: sign !== '',
      },
    };
  };

  const pushWord = (at: number): number => {
    const match = wordAt(at);
    if (match) {
      const surface = shadow.slice(at, match.end);
      let coreEnd = match.isCurated ? repeatEnd(surface, match.end) : match.end;
      const repeats = (coreEnd - at) / surface.length;
      // `ゲーム中`, `食べ歩き`, and `推し俳優` are single words; `新しい` before a noun is not.
      // Adverbs such as `結局` never swallow a following kanji compound (`結局天井交換`).
      const isTrailingHanVerb =
        scriptOf(text.before(coreEnd)) === 'han' &&
        text.next(coreEnd) === text.runEnd(coreEnd, 'han') &&
        TRAILING_HAN_VERB_RE.test(shadow.slice(coreEnd));
      if (
        text.scriptAt(coreEnd) === 'han' &&
        !/[いうくぐすつぬむるなたてで]$/.test(surface) &&
        !(JA_KEY_GUARDS[match.key]?.adverb && !(match.key === '一生' && shadow.startsWith('忘れ', coreEnd))) &&
        !customAt(coreEnd) &&
        !isTrailingHanVerb &&
        !wordAtAfterKnown(
          coreEnd,
          scriptOf(text.before(coreEnd)) === 'han' && !JA_KEY_GUARDS[match.key]?.adverb
        )
      ) {
        coreEnd = openRunEnd(coreEnd, 'han');
      }
      const { emojis, isCurated } = match;
      const key = JA_INFLECTED_KEYS[match.key] ?? match.key;
      return push('word', 'word', at, tailEnd(coreEnd, true), { hit: { key, emojis, isCurated, repeats } });
    }
    const script = text.scriptAt(at);
    let coreEnd = at;
    if (script !== 'hira') {
      const limit = text.runEnd(at, script);
      do {
        coreEnd = text.next(coreEnd);
      } while (coreEnd < limit && !customAt(coreEnd));
    }
    if (script === 'han' && !hasCustomIn(at, coreEnd)) {
      const compound = shadow.slice(at, coreEnd);
      const tailKey = [...JA_COMPOUND_TAIL_KEYS].find(
        (key) =>
          compound.length > key.length &&
          compound.endsWith(key) &&
          !(key === '会議' && compound === '大会議') &&
          Object.hasOwn(lexicon.curated, key)
      );
      if (tailKey) {
        return push('word', 'word', at, tailEnd(coreEnd, true), {
          hit: { key: tailKey, emojis: lexicon.curated[tailKey], isCurated: true, repeats: 1 },
        });
      }
    }
    return push('word', 'word', at, tailEnd(coreEnd, false));
  };

  const wordAtAfterKnown = (at: number, isNested: boolean): boolean =>
    (curatedAt(at, isNested) ?? indexAt(at, isNested)) !== null;

  const pushOne = (at: number): number => {
    const space = text.match(SPACE_RE, at);
    if (space > 0) {
      return push('space', 'space', at, space);
    }
    const address = text.addressEnd(at);
    if (address !== undefined) {
      return push('other', 'url', at, address, { isAddress: true });
    }
    const arrow = text.match(ARROW_RE, at);
    if (arrow > 0) {
      return push('other', 'other', at, arrow, { isArrow: true });
    }
    const kaomoji = text.match(KAOMOJI_RE, at);
    if (kaomoji > 0) {
      return push('other', 'other', at, kaomoji);
    }
    const isEmojiAt = (from: number): boolean =>
      from < shadow.length &&
      isEmojiGrapheme(text.slice(from, text.next(from))[0]) &&
      text.match(STOP_RE, from) < 0 &&
      text.match(ARROW_RE, from) < 0;
    if (isEmojiAt(at)) {
      let end = at;
      while (isEmojiAt(end)) {
        end = text.next(end);
      }
      // A rule whose keyword is inside the emoji answers after it: `1` must not cut the keycap `1️⃣`.
      const custom = rules.find(({ norm }) => shadow.slice(at, end).includes(norm))?.rule;
      return push('other', 'emoji', at, end, { custom });
    }
    const custom = customAt(at);
    const name = text.match(JOINED_NAME_RE, at);
    if (name > 0 && !(custom && custom.end > name)) {
      const inside = customIn(at, name);
      return push('word', 'word', at, tailEnd(name, inside !== undefined), {
        slotAt: name,
        custom: inside,
      });
    }
    const amount = readNumberAt(at);
    if (custom && (!amount || custom.end >= amount.coreEnd)) {
      return push('word', 'word', at, tailEnd(custom.end, true), {
        slotAt: custom.end,
        custom: custom.rule,
      });
    }
    for (const { pattern, emojis } of JA_LAUGHTER_RULES) {
      const end = text.match(pattern, at);
      if (end > 0) {
        const inside = rules.find(({ norm }) => shadow.slice(at, end).includes(norm))?.rule;
        return push('other', 'laughter', at, end, { laughter: emojis, custom: inside });
      }
    }
    if (amount) {
      const { coreEnd, number } = amount;
      const end = tailEnd(coreEnd, true);
      return push('word', 'number', at, end, {
        slotAt: coreEnd,
        number: { ...number, tail: shadow.slice(coreEnd, end) },
        custom: customIn(at, coreEnd),
      });
    }
    const stop = text.match(STOP_RE, at);
    if (stop > 0) {
      const isInsideName = shadow.slice(at, stop) === '.' && /[A-Za-z0-9]/.test(text.charAt(stop) ?? '');
      return push('punct', isInsideName ? 'punct' : 'stop', at, stop);
    }
    const wave = text.match(WAVE_RE, at);
    if (wave > 0) {
      return push('punct', 'punct', at, wave);
    }
    const punct = text.match(PUNCT_RE, at);
    if (punct > 0) {
      return push('punct', 'punct', at, punct);
    }
    const identifier = text.match(IDENTIFIER_RE, at);
    if (identifier > 0) {
      const key = shadow.slice(at, identifier);
      const hit = Object.hasOwn(lexicon.curated, key)
        ? { key, emojis: lexicon.curated[key], isCurated: true, repeats: 1 }
        : undefined;
      const inside = customIn(at, identifier);
      return push('word', 'word', at, tailEnd(identifier, (hit ?? inside) !== undefined), {
        slotAt: identifier,
        hit,
        custom: inside,
      });
    }
    if (text.scriptAt(at) === 'none') {
      return push('other', 'other', at, text.next(at));
    }
    return pushWord(at);
  };

  let at = 0;
  while (at < shadow.length) {
    at = pushOne(at);
  }
  return mergeObjects(tokens);
}

/**
 * Joins `コーヒーを` with a directly following one-kanji verb, so the emoji lands after the whole phrase
 * (`コーヒーを飲む☕`) and never between an object and its verb.
 */
function mergeObjects(tokens: readonly JaToken[]): JaToken[] {
  return tokens.reduce<JaToken[]>((merged, token, i) => {
    const object = merged.at(-1);
    const next = tokens[i + 1];
    const startsCompoundVerb = next?.kind === 'word' && /^\p{Script=Han}/u.test(next.norm);
    if (
      object?.hit &&
      object.kind === 'word' &&
      !object.custom &&
      object.norm.endsWith('を') &&
      token.kind === 'word' &&
      !token.custom &&
      (!token.hit || token.hit.key === '食べ') &&
      !startsCompoundVerb &&
      /^\p{Script=Han}[ぁ-ゖー]+$/u.test(token.norm)
    ) {
      merged[merged.length - 1] = {
        ...object,
        value: object.value + token.value,
        norm: object.norm + token.norm,
        weight: object.weight + token.weight,
        slot: Array.from(object.value + token.value).length,
      };
      return merged;
    }
    merged.push(token);
    return merged;
  }, []);
}

/** Counters that name a point or a rank; `10時→12時` and `3位→1位` are not amounts going up or down. */
const SCHEDULE_UNIT_RE = /^(?:[時日年](?!間)|[月位話章階度℃])/;
/** `1万→9000` and `1千円→900`: a multiplier on one side only leaves the other side's scale open. */
const MULTIPLIER_RE = /[百千万億兆]|^[KMGkmg]$/;
const CLOSER_RE = /^[)\]」』】]$/;
const BRACKET_RE = /^[()[\]「」『』【】]$/;

/** The number this one changed from, `unclear` when something else stands there, or null without a change mark. */
function findOrigin(tokens: readonly JaToken[], ti: number): JaNumber | 'unclear' | null {
  const skip = (from: number): number => {
    let at = from;
    while (tokens[at]?.kind === 'space' || BRACKET_RE.test(tokens[at]?.norm ?? '')) {
      at -= 1;
    }
    return at;
  };
  const before = skip(ti - 1);
  if (tokens[before]?.isArrow) {
    let at = skip(before - 1);
    const origin = tokens[at]?.number;
    if (origin) {
      return origin;
    }
    // `500 ミリ秒後→1秒`: the words before the arrow belong to a number whose unit is not understood.
    while (tokens[at]?.kind === 'word' && !/[ぁ-ゖ]$/.test(tokens[at].norm)) {
      at = skip(at - 1);
    }
    return tokens[at]?.number ? 'unclear' : null;
  }
  const previous = tokens[ti - 1]?.number;
  return previous?.tail.startsWith('から') && /^(?:に|へ|まで)/.test(tokens[ti].number?.tail ?? '')
    ? previous
    : null;
}

function isComparable(a: JaNumber, b: JaNumber): boolean {
  if (a.unit === b.unit) {
    return true;
  }
  const omitted = a.unit === '' ? a : b.unit === '' ? b : null;
  return omitted !== null && !omitted.isUnitUnclear && !MULTIPLIER_RE.test(a.unit + b.unit);
}

/**
 * Direction of a change that ends at this number: `10→8秒` is down, `+5%` is up.
 * Returns null when units differ or are unclear, nothing changed, or the number is the starting side.
 */
export function readDirection(tokens: readonly JaToken[], ti: number): 'up' | 'down' | null {
  const target = tokens[ti].number;
  if (!target || SCHEDULE_UNIT_RE.test(target.unit)) {
    return null;
  }
  let afterIdx = ti + 1;
  while (tokens[afterIdx]?.kind === 'space') {
    afterIdx += 1;
  }
  if (tokens[afterIdx]?.kind === 'punct' && /^[〜~-]$/.test(tokens[afterIdx].norm)) {
    let rangeEndIdx = afterIdx + 1;
    while (tokens[rangeEndIdx]?.kind === 'space') {
      rangeEndIdx += 1;
    }
    if (tokens[rangeEndIdx]?.kind === 'number') {
      return null;
    }
  }
  const origin = findOrigin(tokens, ti);
  if (origin === 'unclear') {
    return null;
  }
  if (origin) {
    // An arrow after `8` in `10→8 フレーム` would stand between the number and what may be its unit.
    return target.isUnitUnclear ||
      SCHEDULE_UNIT_RE.test(origin.unit) ||
      !isComparable(origin, target) ||
      origin.value === target.value
      ? null
      : target.value > origin.value ? 'up' : 'down';
  }
  const next = tokens
    .slice(ti + 1)
    .find(({ kind, norm }) => kind !== 'space' && !CLOSER_RE.test(norm));
  if (!target.isSigned || target.value === 0 || next?.isArrow || target.tail.startsWith('から')) {
    return null;
  }
  return target.value < 0 ? 'down' : 'up';
}
