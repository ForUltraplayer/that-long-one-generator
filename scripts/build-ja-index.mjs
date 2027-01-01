// @file scripts/build-ja-index.mjs
// @brief Builds the pruned offline Japanese keyword-to-emoji inverted index from emojibase-data.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = resolve(rootDir, 'node_modules/emojibase-data/ja/data.json');
const outputPath = resolve(rootDir, 'src/data/jaEmojiIndex.json');

const MAX_EMOJIS_PER_KEYWORD = 4;
const MAX_GZIP_BYTES = 35 * 1024;

// A bare kanji tag is usually a shape or a category (`中` is only the mahjong tile, `顔` is on 186 faces),
// so only kanji that read as one concrete noun are kept.
const ONE_KANJI_ALLOWLIST = new Set([
  ...'涙汗星骨鬼猫狼狐虎鹿牛豚猪象熊鳩亀魚貝蝶蜂蚊花桜桃苺栗豆卵塩酒氷水雪雨雷虹傘雲火炎海山島森',
  ...'橋駅車船寺塔薬鍵鏡箱靴鞄銃剣盾弓斧矢鐘鈴棺脳肺歯月夢恋愛嘘',
]);

// Two-letter hiragana words collide with particles and fillers (`はい`, `あめ`, `ここ`), so the safe ones are listed.
const TWO_HIRAGANA_ALLOWLIST = new Set(['くま', 'すし', 'うさ', 'ねぎ', 'ひげ']);

const STOPWORDS = new Set([
  // Structure, shape, color, and category words shared by many unrelated emojis
  ...`顔文字 記号 矢印 左矢印 右矢印 上矢印 下矢印 方向 方角 標識 看板 図形 四角 三角 正方形 長方形 丸印 黒丸 白丸 数字 文字 漢字 英字
  アルファベット マーク ボタン アイコン シンボル サイン カーブ 曲線 上向き 下向き 左向き 右向き 上下 左右 左上 右上 左下 右下 絵文字 絵記号
  黒い 白い 赤い 青い 黄色 緑色 茶色 紫色 赤色 青色 白色 黒色 灰色 水色 カラー 大きい 小さい 大きな 小さな 細い 太い 長い 短い 高い 低い
  男性 女性 男の人 女の人 男の子 女の子 人間 人物 性別 大人 成人 中性的 性別なし 両手 片手 手のひら 手の甲 人差し指 ジェスチャー ポーズ 髪型
  道具 器具 用具 建物 場所 施設 食品 料理 動物 生き物 生物 植物 天気 天候 自然 乗り物 乗物 交通 衣類 衣服 服装 物品 品物 製品`.split(/\s+/),
  // Everyday words whose only emoji is about something else
  ...`使用中 有料 有り 無し 空き 得る 可能 不可 申込 合格点 指定 予約 営業 営業中 月極 割り当て 一部 全部 全て 普通 中立 無視 開始 終了 終わり 始まり
  最初 最後 次へ 前へ 進む 戻る 今すぐ もうすぐ 近く 遠く 場合 問題 情報 内容 説明 案内 案内所 サービス データ チャート グラフ メーター レベル
  タイプ スタイル セット ケース カット ライン ポイント コーナー ページ リスト ファイル フォルダ ブロック バランス スペース 世界 地域 国内
  以外 未満 以上 以下 禁止 注意 危険 確認 完了 正解 間違い 正しい 良い 悪い よい わるい ダメ 駄目 いいえ 了解です 場 点 時間 時刻 時計の針 半 分
  見る 見える 聞く 聞こえる 話す 言う 書く 読む 持つ 置く 押す 引く 出す 入れる 入る 出る 行く 来る 立つ 座る 歩く 走る 食べる 飲む 切る 開く 閉じる
  開ける 閉める 上がる 下がる 回る 回す 動く 止まる 止める 降りる 乗る 降る 落ちる 当たる 当てる 掛ける かける つける 付ける つなぐ 結ぶ 送る 受け取る
  考える 思う 感じる 知る 知らない 分かる わからない わかりません 分からない できる しない する ある ない いる 生きる 育つ 伸びる 増える 減る`.split(/\s+/),
  // Two-kanji and inflected words whose tag is an accident of one drawing (`病気` on the mosquito, `なると` on the fish cake)
  ...`病気 神話 絶滅 巨大 回転 再生 補助 視覚 衛生 二重 活発 興奮 知的 試合 競技 容器 有限 生理 相方 長音 正負 清浄 吸収 市場 工作 異性 同性 優勢 使用 空色 銀色
  申請 合格 更新 開花 上目 右側 左側 月額 輝度 中毒 停止 倍速 入力 全曲 交差 振動 音無し 秘密 気持ち 受ける 割る 刺す 振る 足す 放る 拾う 隠す 香り 飛ぶ
  好き 幸せ 驚き 悔しい 悲しい 暗い 明るい 軽い 硬い 鋭い 持ち物 一つ目 入れ子 情け 群れ 待った 分かった 少しだけ 多分ね 障がい 静かに 輪っか 重たい
  なると うまい ひどい うけるね すごいね しゃべる くさり はかり ねじり ねじれ あおぐ すぼめる ものさし しおれた ふんわり どうでもいい つまらない`.split(/\s+/),
  ...`ココ アリ ナシ オン オフ アップ トップ バック エンド スター タイム タグ ネット シート ストーン セリフ フリー プラス マイナス ロック ブロンド ベスト
  ペア ホール ボード ループ ドライバー トレイ ノット バイス フレーム プレイ ストック カール コブ パー グー キー バー ピン ピース マニア メッカ リング
  スティック スペシャル スポーク ビート クラブ ガラス ショット オール オーバー オーム カモ カキ クリア クール グリーン シルバー ゴールド バンド カンダ ジジ ババ
  コントロール パック ベール フラグ ラム サロン スライダー スコア バット ユリ マンガ マスク フライ サイ ヤシ カバ チッ グッド ジョーイ ダイス ゲイ`.split(/\s+/),
  // Reactions and mimetics that are far more often ordinary grammar or filler
  ...`からだ まさか またか またね さあね おっと おいで ちょっと いいね しずく べろべろ つまむ つまみ はしご いかり かもめ こぼす ふせん しおり もやもや
  はさみ おまえだ おかしい さわやか のんびり ぼんやり そっくり にやり にっこり あいさつ あせあせ
  におい お腹 カジュアル ログ 保存 高速 小麦`.split(/\s+/),
]);

const KEY_EMOJI_EXCLUSIONS = {
  封筒: new Set(['📧', '📨']),
  計算: new Set(['➖']),
  笑顔: new Set(['🙃']),
  緊急: new Set(['🦺']),
};

const GROUP_PENALTY = {
  4: 0, // Food & Drink
  3: 1, // Animals & Nature
  5: 2, // Travel & Places
  7: 3, // Objects
  6: 4, // Activities
  1: 5, // People & Body
  0: 6, // Smileys & Emotion
  8: 7, // Symbols
};

const KATAKANA_RE = /^[ァ-ヺー]{2,8}$/;
const HIRAGANA_RE = /^[ぁ-ゖー]{2,6}$/;
const MIXED_RE = /^[\p{Script=Han}ぁ-ゖァ-ヺー]{2,6}$/u;
const ONE_KANJI_RE = /^\p{Script=Han}$/u;
const SKIPPED_LABEL_RE = /旗:|国旗|肌色|肌|地域指標/;
// Phrase-like tags (`ピノキオの顔`, `ランプをこする`) never equal a written word, so they only cost bytes.
const PHRASE_RE = /[をの]|(?:した|している|ました|ない|です|ます)$/;
// In the source, `↩️` is labelled as a right curve and `↪️` as a left one.
const REVERSED_ARROWS = new Set(['↩️', '↪️']);

/**
 * Checks whether an emojibase data entry should be excluded.
 * @param {object} entry Raw emojibase ja/data.json entry.
 * @returns {boolean} True when entry should be skipped.
 */
function shouldSkipEntry(entry) {
  return (
    typeof entry.emoji !== 'string' ||
    typeof entry.label !== 'string' ||
    typeof entry.group !== 'number' ||
    entry.group === 2 ||
    entry.group === 9 ||
    entry.version >= 16 ||
    SKIPPED_LABEL_RE.test(entry.label) ||
    /1F3F[B-F]/.test(entry.hexcode) ||
    REVERSED_ARROWS.has(entry.emoji)
  );
}

/**
 * Checks whether a label or tag is a word that can be matched in running text.
 * @param {string} key Trimmed label or tag.
 * @returns {boolean} True when the keyword belongs in the index.
 */
function isIndexable(key) {
  if (ONE_KANJI_RE.test(key)) {
    return ONE_KANJI_ALLOWLIST.has(key);
  }
  if (STOPWORDS.has(key)) {
    return false;
  }
  if (HIRAGANA_RE.test(key)) {
    return key.length > 2 || TWO_HIRAGANA_ALLOWLIST.has(key);
  }
  return KATAKANA_RE.test(key) || (MIXED_RE.test(key) && !PHRASE_RE.test(key));
}

/** @type {Map<string, Map<string, { score: number; order: number }>>} */
const indexMap = new Map();

for (const entry of JSON.parse(readFileSync(sourcePath, 'utf8'))) {
  if (shouldSkipEntry(entry)) {
    continue;
  }
  const tags = entry.tags ?? [];
  const penalty = tags.length + (GROUP_PENALTY[entry.group] ?? 8) * 2;
  for (const [text, base] of [[entry.label, 300], ...tags.map((tag) => [tag, 200])]) {
    const key = text.trim();
    if (!isIndexable(key) || KEY_EMOJI_EXCLUSIONS[key]?.has(entry.emoji)) {
      continue;
    }
    const bucket = indexMap.get(key) ?? new Map();
    indexMap.set(key, bucket);
    if ((bucket.get(entry.emoji)?.score ?? -Infinity) < base - penalty) {
      bucket.set(entry.emoji, { score: base - penalty, order: entry.order ?? 99999 });
    }
  }
}

// Code-unit order, so the file is identical whatever locale data the build machine has.
const output = Object.fromEntries(
  [...indexMap.keys()].sort().map((key) => [
    key,
    [...indexMap.get(key)]
      .sort(([, a], [, b]) => b.score - a.score || a.order - b.order)
      .slice(0, MAX_EMOJIS_PER_KEYWORD)
      .map(([emoji]) => emoji),
  ])
);

const serialized = JSON.stringify(output);
const gzipBytes = gzipSync(serialized, { level: 9 }).length;
if (gzipBytes > MAX_GZIP_BYTES) {
  throw new Error(`jaEmojiIndex.json is ${gzipBytes} bytes gzipped; the limit is ${MAX_GZIP_BYTES}.`);
}

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, serialized, 'utf8');

const toKb = (bytes) => (bytes / 1024).toFixed(1);
console.log(
  `Built jaEmojiIndex.json: ${Object.keys(output).length} keywords, ${toKb(Buffer.byteLength(serialized, 'utf8'))} KB (${toKb(gzipBytes)} KB gzip)`
);
