// @file src/data/jaMemePack.ts
// @brief Curated Japanese slang, fandom, game, workplace, and daily lexicon with collision guards, plus Japanese themes.
import type { ThemeProfile } from '../engine/types';
import { parseSemanticBlocks } from './memePack';

/** First emoji is the preferred reading. Keys are matched on width-normalized text. */
const JA_BASE_LEXICON: Readonly<Record<string, readonly string[]>> = parseSemanticBlocks([
  // 推し活・限界オタク
  '推し:💖|🥹 推し活:💖|📿 最推し:💖|👑 推しカプ:💞|💘 尊い:🙏|🥹|✨ 尊すぎ:🙏|🥹 尊死:🪦|💀 てぇてぇ:🙏|🥹 無理:🫠|😭 むり:🫠|😭 しんどい:🫠|😭 供給:🎁|🚨 供給過多:🚨|🤯 履修:📚|👀 解釈一致:🤝|💯 解釈違い:🙅|💔 布教:📢|📿 沼:🕳️|🫠 沼落ち:🕳️|💘 限界:🫠|🤯 限界オタク:🫠|🤯 語彙力:🧠|💨 情緒:🎢|😭 情緒不安定:🎢|😭 しか勝たん:👑|🏆 メロい:🫠|😍 ぴえん:🥺 ぽえん:🥺 ぱおん:🐘|😭 エモい:🥹|🌇 えもい:🥹|🌇 ガチ恋:💘|🫠 ガチ勢:💪|🔥 オタク:🤓|💖 オタ活:💖|🎒 同担拒否:🙅|🔪 現場:🎫|🎤 遠征:🚅|🧳 当選:🎉|🎫 落選:😭|💔 ファンサ:🫶|😇 アイドル:🎤|✨ ライブ:🎤|🎸 コンサート:🎤|🎫 配信:📡|🎥 ビジュ:😍|✨ 顔がいい:😍|✨ 顔面:😳|✨ 顔面国宝:👑|😍 可愛い:🥰|💕 かわいい:🥰|💕 かわいそう:🥺|😢 カワイイ:🥰|💕 かっこいい:😎|✨ かっこよ:😎|✨ カッコいい:😎|✨ カッコよ:😎|✨ 好き:😍|💕 大好き:💕|😍 愛してる:💘|😍 胸キュン:💘 胸熱:🔥|🥹',
  // 強調・評価
  'えぐい:🤯|😬 エグい:🤯|😬 エグ:🤯|😬 ヤバい:🤯|🔥 やばい:🤯|🔥 ヤバ:🤯|🔥 マジ:💯|‼️ まじで:💯|‼️ ガチ:💯|‼️ 天才:🧠|👏 最高:👑|🙌 最強:💪|👑 神:🙏|✨ 神回:🙏|🔥 神対応:🙏|👏 神曲:🙏|🎧 神ゲー:🙏|🎮 神アプデ:🙏|🎉 優勝:🏆|🎉 大勝利:🏆|✌️ 勝ち確:🏆|😏 オワコン:🪦|📉 ぶっ壊れ:💥|👑 詰んだ:🪦|💀 詰み:🪦|💀 最悪:😱|👎 最低:👎|😤 地獄:👹|🔥 絶望:🕳️|😱 炎上:🔥|🚒 大炎上:🔥|🚒 爆死:💀|💥 爆誕:🐣|💥 爆速:🚀|💨 爆上げ:📈|🚀 爆笑:🤣|😂 爆睡:😴|💤 爆買い:🛍️|💸 脳汁:🧠|🤤 鬼リピ:🔁|🎧 秒で:⚡|💨 意味不明:🤯|🌀 流石:👏|👑 さすが:👏|👑 すごい:👏|✨ 本当:💯|‼️ ほんと:💯|‼️ 絶対:‼️|💯 一生:♾️|🕯️ 結局:💥|🤷 突然:⚡|💥 ついに:🎉|⚡ まさか:😱|🤯 なんで:🤔 頼む:🙏 待って:✋|🫷 助けて:🆘|😭 やめて:✋|🙅 めっちゃ:🔥|💥 orz:🧎 SSR:🌟|🎉',
  // 感情・反応
  '泣いた:😭|🥹 泣いて:😭|🥹 泣ける:😭|🥹 泣いちゃ:😭|🥹 泣きそう:🥹|😭 号泣:😭|💧 笑った:😂|🤣 笑って:😂|😄 笑う:😂|😄 笑え:😂|🤣 嬉しい:😊|🎉 うれしい:😊|🎉 楽しい:😆|🎉 楽しみ:😆|🎉 悲しい:😢|💧 怖い:😱|🥶 ムカつく:💢|😡 イライラ:💢|😤 うざい:🙄|💢 ウザい:🙄|💢 キモい:🤢|🙅 つらい:😢|🥀 だるい:🫠|😮‍💨 ダルい:🫠|😮‍💨 眠い:😪|💤 寝る:😴|🛌 寝たい:😴|🛌 帰りたい:🏃|🏠 疲れた:😮‍💨|🫠 疲れ:😮‍💨|🫠 後悔:🤦|🥀 幸せ:🥰|🍀 感謝:🙏|🙇 ありがとう:🙏|💐 おめでとう:🎉|🎊 お疲れ様:🍵|👏 おつかれ:🍵|👏 ごめん:🙏|💦 悔しい:😤|😭 バカ:🤪|🤡 馬鹿:🤪|🤡 クソ:💩|😤 虚無:🫥|🕳️ 人生:🎢|🕯️',
  // ゲーム・ガチャ
  'ガチャ:🎰|💸 神引き:🎯|🎉 天井:💸|🫠 課金:💸|💳 無課金:🪙|🧘 重課金:💸|🤑 廃課金:💸|💀 人権:👑|🪪 ナーフ:📉|😭 バフ:📈|💪 デバフ:📉|🩹 上方修正:📈|⬆️ 下方修正:📉|⬇️ 修正:🛠️|✅ 弱体化:📉|🥀 強化:🔨|💪 調整:🔧|⚖️ 火力:⚔️|💥 確率:🎲 攻撃力:⚔️|💥 防御力:🛡️ 体力:❤️|🩸 射程:🎯|🏹 クールタイム:⏱️|🧊 ダメージ:💥|🩸 スキル:🪄|💥 必殺技:💥|⚡ ボス:👹|👑 周回:🔁|🫠 キャラ:🧝|🎮 新キャラ:🆕|🧝 ゲーム:🎮|🕹️ ランクマ:🏆|📉 アプデ:🆕|🔄 アップデート:🆕|🔄 実装:🆕|🎉 復刻:🔁|🎉 石:💎 詫び石:💎|🙇 鯖:🖥️|🐟 鯖落ち:🖥️|💥 勝利:🏆|✌️ 敗北:🏳️|💀 連敗:📉|💀 連勝:🏆|🔥 味方:🤝|🤡',
  // 仕事・学校・お金
  '残業:🌙|💀 定時:🕔|🏃 有給:🏖️|🌴 上司:👔|👹 会議:📊|💬 出勤:🚃|💼 退勤:🏃|🎉 出社:🏢|🚃 休日出勤:💀|😱 月曜:📅|😪 月曜日:📅|😪 金曜:🍻|🎉 金曜日:🍻|🎉 締切:⏰|💀 締め切り:⏰|💀 納期:⏰|💀 給料:💴|💸 給料日:💴|🎉 ボーナス:💰|🎉 仕事:💼|💻 社畜:⛓️|💀 休み:🏖️|🛌 休日:🛌|🏖️ 連休:🏖️|🎉 週末:🎉|🛌 徹夜:🌃|🥱 寝坊:⏰|😱 遅刻:⏰|🏃 転職:🚪|👔 退職:🚪|🎉 ブラック企業:⛓️|💀 テスト:📝|😰 宿題:📝 課題:📝|💀 受験:📝|🌸 合格:🎉|🌸 残高:💸|📉 貯金:🐷|💰 金欠:💸|🪙 散財:💸|🛍️ 限定:💎|⏰',
  // 日常
  'ご飯:🍚|😋 美味しい:😋|🤤 おいしい:😋|🤤 美味い:😋|🤤 うまい:😋|🤤 食べ:🍽️|😋 飲み会:🍻|🍺 ランチ:🍽️|😋 遅延:⏳|😤 渋滞:🚗|😤 犬:🐶|🐕 猫:🐱|🐈 鳥:🐦 朝:🌅|☀️ 夜:🌙|🌃 春:🌸 夏:🏖️|🌻 秋:🍁 冬:⛄|❄️ 病気:🤒|💊 マスク:😷 漫画:📖 バンド:🎸|🎤 彼氏:💑|💕 彼女:💑|💕 告白:💌|💓 本:📚|📖 車:🚗 花:🌸|💐 海:🌊 水:💧 雪:❄️|⛄ 心:❤️|🫀 恋:💘|💕 愛:❤️|💘 肉:🥩|🍖 歌:🎤|🎵 パン:🍞|🥐 お茶:🍵 お祝い:🎉|🎊 努力:💦|💪 面接:👔|😰',
]);

// `い` adjectives and the stem endings that still mean the same thing. `うまく` and `すごく` are plain
// adverbs, and `かわいそう` is pity, so those forms are left out.
const ADJECTIVE_ENDINGS = ['か', 'く', 'す', 'そ', 'さ'] as const;
const ADJECTIVES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    '尊い しんどい メロい エモい えもい 可愛い カワイイ えぐい エグい ヤバい やばい 嬉しい うれしい 楽しい 悲しい 怖い うざい ウザい キモい つらい だるい ダルい 眠い 悔しい 美味しい おいしい'
      .split(' ')
      .map((key) => [key, ''])
  ),
  かわいい: 'そ',
  うまい: 'く',
  美味い: 'く',
  すごい: 'く',
};

/** Inflected surface to dictionary form, such as `尊か` (`尊かった`) to `尊い`. */
export const JA_INFLECTED_KEYS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ADJECTIVES).flatMap(([key, excluded]) =>
    ADJECTIVE_ENDINGS.filter((ending) => ending !== excluded).map((ending) => [
      `${key.slice(0, -1)}${ending}`,
      key,
    ])
  )
);

export const JA_LEXICON: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    Object.entries(JA_INFLECTED_KEYS).map(([surface, key]) => [surface, JA_BASE_LEXICON[key]])
  ),
  ...JA_BASE_LEXICON,
};

export interface KeyGuard {
  /** Rejects the key when the text right before it matches; anchor with `$`. */
  notBefore?: RegExp;
  /** Rejects the key when the text right after it matches; anchor with `^`. */
  notAfter?: RegExp;
  /** Accepts the key only when the text right after it matches. */
  onlyAfter?: RegExp;
  /** Counts only while the document itself is about a game. */
  game?: boolean;
  /** Never read as half of a compound: `最高裁判所`, `限界集落`, `電力供給`. */
  solo?: boolean;
  /** An adverb, so the kanji right after it starts another word: `一生忘れない`. */
  adverb?: boolean;
}

const CLAUSE_END = '$|[\\s。、,.!?…〜~」』）)】♪]';

/** A lone kanji is also a name, a counter, or half of a compound, so only noun uses are accepted. */
export const LONE_KANJI_AFTER = new RegExp(
  `^(?:${CLAUSE_END}|[はがをにへともやの]|から|まで|より|だけ|って|で(?!き)|だ|です|なの|みたい|さえ|すら|しか|w)`
);

export const JA_KEY_GUARDS: Readonly<Record<string, KeyGuard>> = {
  推し: { notAfter: /^(?:量|進|並|測|付|つけ|切|出|寄|通|戻|上|黙|広)/ },
  無理: { notAfter: /^(?:やり|矢理|数|強い|難題|心中)/, solo: true },
  // `ねむり`, `けむり`, `かたつむり`, and `むりょう` only share the letters; `だよねむり` and `これだけむり` do not.
  むり: { notBefore: /(?:(?<!よ)ね|(?<!だ)け|かたつ)$/, notAfter: /^(?:やり|[ゃゅょ])/ },
  供給: { notBefore: /(?:需要(?:と|や)|電力の|水の|食料の)$/, solo: true },
  履修: { solo: true },
  布教: { solo: true },
  限界: { solo: true },
  情緒: { solo: true },
  天才: { solo: true },
  最高: { solo: true },
  最低: { notAfter: /^(?:限|でも)/, solo: true },
  一生: { notAfter: /^(?:懸|涯|物|に一度|を終え)/, adverb: true, solo: true },
  本当: { notAfter: /^の(?:名|と)/ },
  ほんと: { notAfter: /^(?:う(?!に|の)|も)/ },
  神: {
    onlyAfter: new RegExp(`^(?:${CLAUSE_END}|すぎ|過ぎ|だ(?!け)|です|でした|レベル|w)`),
    notBefore: /[のなや]$/,
  },
  沼: { onlyAfter: new RegExp(`^(?:${CLAUSE_END}|[にがは]|すぎ|る|った|って|だ|です)`), notBefore: /の$/ },
  好き: { notAfter: /^(?:勝手|嫌い|放題)/ },
  人権: { game: true, solo: true },
  火力: { game: true, solo: true },
  確率: { game: true },
  修正: { game: true },
  石: { game: true },
  鯖: { game: true },
  天井: { game: true },
  強化: { game: true },
  体力: { game: true },
  射程: { game: true },
  周回: { game: true },
  復刻: { game: true },
  味方: { game: true },
  ボス: { game: true },
  キャラ: { notAfter: /^メル/ },
  マジ: { notAfter: /^っす/ },
  現場: { notBefore: /(?:工事|事故|事件|建設)の?$/, solo: true },
  結局: { adverb: true, solo: true },
  突然: { notAfter: /^(?:変異|死)/, adverb: true, solo: true },
  絶対: { notAfter: /^(?:値|量|王|音感|零度)/, adverb: true },
  ガチャ: { notBefore: /ガチャ$/, notAfter: /^(?:ガチャ|ッ)/ },
  神曲: { notBefore: /ダンテの$/ },
  地獄: { solo: true },
  休み: { notBefore: /(?:お|一|ひと)$/ },
  疲れ: { notBefore: /お$/ },
  食べ: { notAfter: /^(?:物|放題|過ぎ|頃)/ },
  すごい: { notAfter: /^(?:こと)?(?:に|と)なる/ },
  やばい: { notBefore: /は$/ },
  なんで: { notAfter: /^(?:も|す|しょ)/ },
  ついに: { notBefore: /に$/ },
};

/** The same guards for words that come from the generated index. */
export const JA_INDEX_GUARDS: Readonly<Record<string, KeyGuard>> = {
  くま: { notAfter: /^なく/ },
};

/** One kanji after a finished noun that belongs to it: `ゲーム中`, `会議後`, `推し用`. */
export const NOUN_SUFFIX_RE = /^[中後前用的化系性者店版製型派時勢垢民運代費力界]/u;

/** Keys that already laugh; the typed `www` right after them gets the only reaction. */
export const LAUGHING_KEYS: ReadonlySet<string> = new Set([
  '笑った', '笑って', '笑う', '笑え', '爆笑',
]);

/** Everyday intensifiers give way to content words when slots are scarce. */
export const JA_WEAK_KEYS: ReadonlySet<string> = new Set([
  '本当', 'ほんと', '絶対', '結局', '突然', 'マジ', 'まじで', 'ガチ', 'めっちゃ', 'すごい', 'なんで',
  'さすが', '流石', 'ついに', 'まさか', '待って', '秒で', '朝', '夜',
]);

export const JA_HYPE_STACK_KEYS: ReadonlySet<string> = new Set([
  '無理', 'むり', 'しんどい', '尊い', '尊すぎ', '最高', '好き', '大好き', 'かわいい', '可愛い',
]);

export const JA_FALLBACK_THEME: ThemeProfile = {
  id: 'fallback',
  emoji: '🗿',
  keywords: [],
  beats: ['‼️', '❗', '✨'],
};

/** Theme ids match the Korean ones where the topic is the same. */
export const JA_THEMES: readonly ThemeProfile[] = [
  {
    id: 'fan',
    emoji: '💖',
    keywords: ['推し', '尊い', '尊死', '供給', '履修', '解釈一致', '布教', 'しか勝たん', 'ビジュ', 'ファンサ', '沼', '語彙力', 'メロい', 'アイドル', 'ライブ', '同担'],
    beats: ['💖', '🥹', '✨'],
  },
  {
    id: 'gamer',
    emoji: '🎮',
    keywords: ['ガチャ', '課金', 'ナーフ', 'バフ', 'キャラ', 'ランクマ', 'ゲーム', '環境', '周回', '連敗', '詫び石', 'アプデ', '味方', 'ボス', '天井'],
    beats: ['🎮', '💥', '🔥'],
  },
  {
    id: 'food',
    emoji: '🍽️',
    keywords: ['美味し', 'おいし', 'うまい', '食べ', '飲み', 'ラーメン', 'カレー', '寿司', '焼肉', 'ランチ', 'ご飯'],
    beats: ['😋', '🤤', '✨'],
  },
  {
    id: 'rant',
    emoji: '😤',
    keywords: ['ムカつく', 'イライラ', 'うざい', 'ウザい', '最悪', '最低', 'クソ', '腹立つ', '許せない', '意味不明'],
    beats: ['💢', '😤', '‼️'],
  },
];
