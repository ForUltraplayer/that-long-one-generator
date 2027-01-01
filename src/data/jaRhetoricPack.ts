// @file src/data/jaRhetoricPack.ts
// @brief Japanese genre profiles, spec figures, workplace rant cues, typed-laughter rules, and the insert-only ojisan profile.
import type { RhetoricId, RhetoricProfile, ThemeProfile } from '../engine/types';
import { parseSemanticBlocks } from './memePack';
import { RHETORIC_PROFILES } from './rhetoricPack';

/** The five genres keep the Korean ids, personas, and beats; only cues and words differ. */
export const JA_RHETORIC_PROFILES: Readonly<Record<RhetoricId, RhetoricProfile>> = {
  patch: {
    ...RHETORIC_PROFILES.patch,
    cues: [
      [/パッチノート/, 2],
      [/(?:不具合|バグ)(?:の|を)?修正/, 2],
      [/上方修正/, 1.5],
      [/下方修正/, 1.5],
      [/弱体化|強化/, 1],
      [/アップデート|アプデ/, 1],
      [/調整/, 1],
      [/ナーフ/, 1],
      [/(?<!デ)バフ/, 1],
      [/変更|改善|追加/, 0.5],
      [/クールタイム|火力|攻撃力/, 0.5],
    ],
    lexicon: parseSemanticBlocks([
      '変更:🔄 改善:✨|✅ 追加:🆕 不具合:🐛|⚠️ 増加:📈|⬆️ 減少:📉|⬇️ 短縮:⚡|⏱️ 延長:⏳ 上昇:📈|⬆️ 低下:📉|⬇️ 報酬:🎁 削除:🗑️',
    ]),
  },
  spec: {
    ...RHETORIC_PROFILES.spec,
    lexicon: parseSemanticBlocks(['倍率:🧮|📐 耐久:🛡️ 移動速度:💨 攻撃速度:⚡ 会心率:🎯|💥 環境:👑|🌀']),
  },
  manifesto: {
    ...RHETORIC_PROFILES.manifesto,
    cues: [
      [/(?:本日|今日|今月末|今年度末)をもちまして|(?:本日|今日|今月末)をもって/, 2],
      [/応援活動を終了|活動を終了/, 1.5],
      [/離れることに|推し活から離れ/, 1.5],
      [/一区切り/, 1],
      [/卒業(?:します|いたします|することに)/, 1],
      [/撤回/, 1.5],
      [/引退/, 1],
      [/宣言/, 1.5],
      [/決別/, 1.5],
      [/(?<![同均])一切/, 1],
      [/とみなす|とみなし/, 1],
      [/二度と|永遠に|永久に/, 0.5],
    ],
    lexicon: parseSemanticBlocks([
      '本日をもって:📜|⚖️ 今日をもって:📜|⚖️ 本日をもちまして:📜|⚖️ 撤回:✋|⚖️ 引退:🥀|👋 宣言:📜|📣 決別:💔|✂️ 一切:⚖️|‼️ 今後一切:⚖️|‼️ 二度と:🚫|✋ 永遠:♾️|🕯️ 永久:♾️|🕯️ 論争:⚔️|💬 支持:✊|🏴 光:✨|🕯️ 闇:🌑|🖤 愛:❤️‍🔥|💔',
    ]),
  },
  apology: {
    ...RHETORIC_PROFILES.apology,
    cues: [
      [/お詫び/, 2],
      [/申し訳(?:ござい|あり)/, 2],
      [/謝罪/, 2],
      [/ご迷惑/, 2],
      [/ご不便|ご心配/, 1.5],
      [/再発防止/, 2],
      [/補填/, 1],
      [/メンテナンス|不具合|障害/, 1],
      [/お客様|ユーザー|皆様/, 0.5],
    ],
    lexicon: parseSemanticBlocks([
      'お詫び:🙇|🙏 お詫び申し上げ:🙇|🙏 申し訳:🙇|💦 謝罪:🙇 ご迷惑:😣|💦 ご不便:😣|💦 ご心配:😟|💧 再発防止:🛡️|⚠️ メンテナンス:🔧|🛠️ 補填:🎁 不具合:⚠️|🐛 障害:⚠️|🔌 石:💎 復旧:🔧|✅ お知らせ:📢 お客様:🙋 原因:🔍 確認:🔍|📋',
    ]),
  },
  news: {
    ...RHETORIC_PROFILES.news,
    cues: [
      [/【[^】]*(?:速報|悲報|朗報|緊急|衝撃|独占|訃報)[^】]*】/, 2],
      [/速報/, 1.5],
      [/悲報|朗報|独占/, 1],
      [/衝撃/, 1],
      [/緊急/, 1],
      [/判明|明らかに|と発表|報じ/, 1],
      [/関係者|取材/, 0.5],
    ],
    anchor: /【[^】]*(?:速報|悲報|朗報|緊急|衝撃|独占|訃報)[^】]*】|速報|判明|と発表|報じ/,
    lexicon: parseSemanticBlocks([
      '速報:🚨|📢 緊急:🚨 悲報:😢|😱 朗報:🎉|🥳 衝撃:😱|🤯 独占:🎯|🚨 発表:📢|🎤 判明:🔍|😱 関係者:🕴️|🗣️ 公式:📢',
    ]),
  },
};

/** Alert words that open a headline are always marked. */
export const JA_ALERT_KEYS: ReadonlySet<string> = new Set([
  '速報', '緊急', '悲報', '朗報', '衝撃', '独占',
]);

/** Laughing or celebrating over an apology reads as mockery. */
export const APOLOGY_BANNED_EMOJIS: ReadonlySet<string> = new Set([
  '🤣', '😂', '💀', '🔥', '🎉', '🥳', '🤡', '🤪', '💩', '🎊', '🏆',
]);

export const JA_SPEC_STAT_RE =
  /体力|攻撃力|防御力|火力|射程|クールタイム|確率|会心率|会心ダメージ|(?<!会心)ダメージ|攻撃速度|移動速度|耐久|倍率|防御(?!力)|HP|MP|ATK|DEF/g;

export const JA_NUMBER_SOURCE = '\\d+(?:,\\d{3}(?!\\d))*(?:\\.\\d+)?';

/** A number is a spec figure only next to a stat, a change mark, a sign, or a stat unit. */
export const JA_SPEC_FIGURE_RE = new RegExp(
  `(?:(${JA_SPEC_STAT_RE.source})[はがをも]?\\s*[:：]?\\s*|([→⇒>]|から)\\s*)?([+\\-−]?${JA_NUMBER_SOURCE})(\\s?(?:秒|ミリ秒|ms|倍|%|ターン))?`,
  'g'
);

/** Words that make `火力`, `確率`, `修正`, or `人権` a game term; those words never vouch for themselves. */
export const JA_GAME_CONTEXT_RE =
  /ガチャ|ナーフ|バフ|ゲーム|キャラ|スキル|クールタイム|攻撃力|防御力|ダメージ|環境トップ|環境最強|編成|ランクマ|アプデ|アップデート|上方修正|下方修正|詫び石|課金|SSR|星[45]|石を?配布|必殺技|サ終|ソシャゲ|処理落ち|(?<![A-Za-z0-9])VRAM(?![A-Za-z0-9])|パケロス|(?<![ァ-ヺー])ピング(?![ァ-ヺー])|(?<![A-Za-z0-9])PvP(?![A-Za-z0-9])|サーバー|フレーム|(?<![A-Za-z0-9])FPS(?![A-Za-z0-9])|起き攻め|完凸|すり抜け|(?<![A-Za-z0-9])DPS(?![A-Za-z0-9])|バランス崩壊|環境破壊|回線落ち|マッチング/;

// A neutral meeting notice must not be mocked, so a workplace cue and a complaint cue are both required.
export const JA_WORKPLACE_CUE_RE =
  /残業|定時|有給|上司|(?<!\p{Script=Han})会議(?!室)|月曜|出社|出勤|退勤|納期|社畜|職場|仕事/u;
export const JA_COMPLAINT_CUE_RE =
  /だる[いすく]|ダル[いすく]|しんど[いす]|帰りた[いす]|辞めた[いす]|つら[いす](?!ら)|ムカつ|イライラ|最悪|地獄|疲れた|限界|無理(?!やり|しな|せず|のない|はな)|やってられ|勘弁|ついていけない|やり直し|異動したい/;

export const JA_WORKPLACE_KEYWORDS: readonly string[] = [
  '残業', '定時', '有給', '上司', '課長', '部長', '定例会議', '議事録', '月曜', '出社', '出勤',
  '退勤', '納期', '社畜', '職場', '仕事', '転職', '年収', '福利厚生', '職務経歴書', '異動',
  '部下', '終電', '朝礼', 'ブラック企業',
];

export const JA_WORKPLACE_THEME: ThemeProfile = {
  id: 'worker',
  emoji: '👔',
  keywords: [],
  beats: ['🫠', '💀', '☕'],
};

export const JA_WORKPLACE_LEXICON = parseSemanticBlocks([
  '月曜:💀|😱 月曜日:💀|😱 会議:📊|🥱 残業:🌙|💀 定時:🕔|🏃 仕事:💼|💀 上司:👔|👹',
]);

export const JA_OJISAN_THEME: ThemeProfile = {
  id: 'ojisan',
  emoji: '👴',
  keywords: [],
  beats: ['😅', '💦', '❗'],
};

const KATAKANA = 'ァ-ヺー';

/**
 * Habits of ojisan-style messages. One of them is an ordinary typo or joke; two different ones in the
 * same paragraph are the style, and only then do the endings get emojis. The wording is never touched.
 */
export const JA_OJISAN_CUES: readonly RegExp[] = [
  new RegExp(`(?<![${KATAKANA}])カナ(?=[?!⁉‼❗❓…。\\s]|$)`, 'gu'),
  /ナンチャッテ/gu,
  new RegExp(`(?:[だよすた]|ダ|デス|マス)(?:ヨネ|[ネヨ])(?![${KATAKANA}])`, 'gu'),
  /オジサン/gu,
  new RegExp(`(?<=[\\p{Script=Han}ぁ-ゖ${KATAKANA}])チャン(?![${KATAKANA}])`, 'gu'),
];

export interface LaughterRule {
  pattern: RegExp;
  emojis: readonly string[];
}

// `www_test`, `www-dev`, and `www.test` are names, not laughs.
const NAME_BEFORE = '(?<![A-Za-z0-9_]|[A-Za-z0-9][-.])';
const NAME_AFTER = '(?![A-Za-z0-9_]|[-.][A-Za-z0-9])';
const TAIL_END = '(?=$|[\\s。、,.!?…」』）)】])';

/**
 * Reactions the writer already typed, tried in order at each position of width-normalized text.
 * `草` laughs only when it ends a clause or grows (`草生える`), never in `草原`, `雑草`, or `草を刈る`.
 */
export const JA_LAUGHTER_RULES: readonly LaughterRule[] = [
  {
    pattern: new RegExp(`(?:くそ|クソ)?ワロ(?:タ|ス|エナイ|チ)(?![ァ-ヺー])(?:w+${NAME_AFTER})?`, 'uy'),
    emojis: ['🤣', '😂'],
  },
  {
    pattern: new RegExp(
      '(?<!\\p{Script=Han})(?<!(?<!それ)な|[のをとや]|(?<!普通|マジ|ガチ|逆|純粋)に|[青長高深短細若]い|枯れ|ほうれん|つゆ)' +
        `(?:大草原|草+)(?:不可避|[ \u3000]?生え[ぁ-ゖ]*|w+${NAME_AFTER}|(?=すぎ|過ぎ|でしか|なんだ|だわ|だろ|じゃん)|${TAIL_END})(?:w+${NAME_AFTER})?`,
      'uy'
    ),
    emojis: ['🤣', '😂', '💀'],
  },
  { pattern: new RegExp(`${NAME_BEFORE}w{2,}${NAME_AFTER}`, 'uy'), emojis: ['🤣', '😂', '💀'] },
  { pattern: new RegExp(`(?<=[\\p{Script=Han}ぁ-ゖ${KATAKANA})!?。])w${TAIL_END}`, 'uy'), emojis: ['😂', '🤣'] },
  { pattern: /\((?:爆?笑|大爆笑)\)/uy, emojis: ['😂', '🤣'] },
  { pattern: /\((?:号?泣|大泣き|涙)\)/uy, emojis: ['😭', '🥹'] },
  { pattern: /\((?:大?汗|焦)\)/uy, emojis: ['💦', '😅'] },
  { pattern: new RegExp(`(?<=[ぁ-ゖ${KATAKANA}])笑+${TAIL_END}`, 'uy'), emojis: ['😂', '😄'] },
  { pattern: new RegExp(`(?<=[ぁ-ゖ${KATAKANA}])泣+${TAIL_END}`, 'uy'), emojis: ['😭', '🥹'] },
  { pattern: /(?<![A-Za-z0-9.,+-])8{3,}(?![A-Za-z0-9.,%\p{Script=Han}])/uy, emojis: ['👏'] },
];
