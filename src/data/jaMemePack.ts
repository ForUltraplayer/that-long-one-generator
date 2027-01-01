// @file src/data/jaMemePack.ts
// @brief Curated Japanese narrative, emotional, fandom, game, workplace, and daily lexicon with verb/adjective conjugations, collision guards, and 12 themes.
import type { ThemeProfile } from '../engine/types';
import { parseSemanticBlocks } from './memePack';

/** First emoji is the preferred reading. Keys are matched on width-normalized text. */
const JA_BASE_LEXICON: Readonly<Record<string, readonly string[]>> = parseSemanticBlocks([
  // 推し活・限界オタク
  '推し:💖|🥹 推し活:💖|📿 最推し:💖|👑 推しカプ:💞|💘 尊い:🙏|🥹|✨ 尊すぎ:🙏|🥹 尊死:🪦|💀 てぇてぇ:🙏|🥹 無理:🫠|😭 むり:🫠|😭 しんどい:🫠|😭 供給:🎁|🚨 供給過多:🚨|🤯 履修:📚|👀 解釈一致:🤝|💯 解釈違い:🙅|💔 布教:📢|📿 沼:🕳️|🫠 沼落ち:🕳️|💘 限界:🫠|🤯 限界オタク:🫠|🤯 語彙力:🧠|💨 情緒:🎢|😭 情緒不安定:🎢|😭 しか勝たん:👑|🏆 メロい:🫠|😍 ぴえん:🥺 ぽえん:🥺 ぱおん:🐘|😭 エモい:🥹|🌇 えもい:🥹|🌇 ガチ恋:💘|🫠 ガチ勢:💪|🔥 オタク:🤓|💖 オタ活:💖|🎒 同担拒否:🙅|🔪 現場:🎫|🎤 遠征:🚅|🧳 当選:🎉|🎫 落選:😭|💔 ファンサ:🫶|😇 アイドル:🎤|✨ ライブ:🎤|🎸 コンサート:🎤|🎫 配信:📡|🎥 ビジュ:😍|✨ 顔がいい:😍|✨ 顔面:😳|✨ 顔面国宝:👑|😍 可愛い:🥰|💕 かわいい:🥰|💕 かわいそう:🥺|😢 カワイイ:🥰|💕 かっこいい:😎|✨ かっこよ:😎|✨ カッコいい:😎|✨ カッコよ:😎|✨ 好き:😍|💕 大好き:💕|😍 愛してる:💘|😍 胸キュン:💘 胸熱:🔥|🥹',
  // 強調・評価
  'えぐい:🤯|😬 エグい:🤯|😬 エグ:🤯|😬 ヤバい:🤯|🔥 やばい:🤯|🔥 ヤバ:🤯|🔥 マジ:💯|‼️ まじで:💯|‼️ ガチ:💯|‼️ 天才:🧠|👏 最高:👑|🙌 最強:💪|👑 神:🙏|✨ 神回:🙏|🔥 神対応:🙏|👏 神曲:🙏|🎧 神ゲー:🙏|🎮 神アプデ:🙏|🎉 優勝:🏆|🎉 大勝利:🏆|✌️ 勝ち確:🏆|😏 オワコン:🪦|📉 ぶっ壊れ:💥|👑 詰んだ:🪦|💀 詰み:🪦|💀 最悪:😱|👎 最低:👎|😤 地獄:👹|🔥 絶望:🕳️|😱 炎上:🔥|🚒 大炎上:🔥|🚒 爆死:💀|💥 爆誕:🐣|💥 爆速:🚀|💨 爆上げ:📈|🚀 爆笑:🤣|😂 爆睡:😴|💤 爆買い:🛍️|💸 脳汁:🧠|🤤 鬼リピ:🔁|🎧 秒で:⚡|💨 意味不明:🤯|🌀 流石:👏|👑 さすが:👏|👑 すごい:👏|✨ 本当:💯|‼️ ほんと:💯|‼️ 絶対:‼️|💯 一生:♾️|🕯️ 結局:💥|🤷 突然:⚡|💥 ついに:🎉|⚡ まさか:😱|🤯 なんで:🤔 頼む:🙏 待って:✋|🫷 助けて:🆘|😭 やめて:✋|🙅 めっちゃ:🔥|💥 orz:🧎 SSR:🌟|🎉',
  // 感情・反応
  '号泣:😭|💧 嬉しい:😊|🎉 うれしい:😊|🎉 楽しい:😆|🎉 楽しみ:😆|🎉 悲しい:😢|💧 怖い:😱|🥶 ムカつく:💢|😡 イライラ:💢|😤 うざい:🙄|💢 ウザい:🙄|💢 キモい:🤢|🙅 つらい:😢|🥀 だるい:🫠|😮‍💨 ダルい:🫠|😮‍💨 眠い:😪|💤 寝る:😴|🛌 寝たい:😴|🛌 帰りたい:🏃|🏠 疲れた:😮‍💨|🫠 疲れ:😮‍💨|🫠 後悔:🤦|🥀 幸せ:🥰|🍀 感謝:🙏|🙇 ありがとう:🙏|💐 おめでとう:🎉|🎊 お疲れ様:🍵|👏 おつかれ:🍵|👏 ごめん:🙏|💦 悔しい:😤|😭 バカ:🤪|🤡 馬鹿:🤪|🤡 クソ:💩|😤 虚無:🫥|🕳️ 人生:🎢|🕯️',
  // ゲーム・ガチャ
  'ガチャ:🎰|💸 神引き:🎯|🎉 天井:💸|🫠 課金:💸|💳 無課金:🪙|🧘 重課金:💸|🤑 廃課金:💸|💀 人権:👑|🪪 ナーフ:📉|😭 バフ:📈|💪 デバフ:📉|🩹 上方修正:📈|⬆️ 下方修正:📉|⬇️ 修正:🛠️|✅ 弱体化:📉|🥀 強化:🔨|💪 調整:🔧|⚖️ 火力:⚔️|💥 確率:🎲 攻撃力:⚔️|💥 防御力:🛡️ 体力:❤️|🩸 射程:🎯|🏹 クールタイム:⏱️|🧊 ダメージ:💥|🩸 スキル:🪄|💥 必殺技:💥|⚡ ボス:👹|👑 周回:🔁|🫠 キャラ:🧝|🎮 新キャラ:🆕|🧝 ゲーム:🎮|🕹️ ランクマ:🏆|📉 アプデ:🆕|🔄 アップデート:🆕|🔄 実装:🆕|🎉 復刻:🔁|🎉 石:💎 詫び石:💎|🙇 鯖:🖥️|🐟 鯖落ち:🖥️|💥 勝利:🏆|✌️ 敗北:🏳️|💀 連敗:📉|💀 連勝:🏆|🔥 味方:🤝|🤡',
  // 仕事・学校・お金
  '残業:🌙|💀 定時:🕔|🏃 有給:🏖️|🌴 上司:👔|👹 会議:📊|💬 出勤:🚃|💼 退勤:🏃|🎉 出社:🏢|🚃 休日出勤:💀|😱 月曜:📅|😪 月曜日:📅|😪 金曜:🍻|🎉 金曜日:🍻|🎉 締切:⏰|💀 締め切り:⏰|💀 納期:⏰|💀 給料:💴|💸 給料日:💴|🎉 ボーナス:💰|🎉 仕事:💼|💻 社畜:⛓️|💀 休み:🏖️|🛌 休日:🛌|🏖️ 連休:🏖️|🎉 週末:🎉|🛌 徹夜:🌃|🥱 寝坊:⏰|😱 遅刻:⏰|🏃 転職:🚪|👔 退職:🚪|🎉 ブラック企業:⛓️|💀 テスト:📝|😰 宿題:📝 課題:📝|💀 受験:📝|🌸 合格:🎉|🌸 残高:💸|📉 貯金:🐷|💰 金欠:💸|🪙 散財:💸|🛍️ 限定:💎|⏰',
  // 人物・身体・役割
  '男:👨|🕺 女:👩|💃 人:👤|🧍 みんな:👥|🙌 一人:🧍|🌙 二人:👥|💕 子供:🧒|👶 大人:🧑|👔 友達:🤝|🧑‍🤝‍🧑 仲間:🤝|🔥 家族:👪|🏠 親:👪|🙏 母:👩|💐 父:👨|👔 兄:👨|🤜 姉:👩|✨ 弟:👦|✨ 妹:👧|🎀 先生:🧑‍🏫|📚 先輩:🫡|✨ 後輩:🙋|🌱 探偵:🕵️|🔍 犯人:🦹|🚨 警察:👮|🚨 刑事:🕵️|🚔 医者:🧑‍⚕️|🩺 看護師:🧑‍⚕️|💉 王:👑|🦁 王様:👑|🏰 女王:👸|👑 王子:🤴|✨ 姫:👸|👑 姫様:👸|👑 シンデレラ:👠|👑 悪魔:😈|👿 天使:👼|🪽 幽霊:👻|🕯️ 怪物:👹|👾 モンスター:👾|👹 ヒーロー:🦸|⚡ 勇者:🗡️|🛡️ 魔王:👿|👑 騎士:🛡️|⚔️ 魔女:🧙|🔮 泥棒:🥷|💰 スパイ:🕶️|🕵️ 目:👀|👁️ 瞳:👁️|✨ 手:🖐️|✋ 指:👆|🤞 口:👄|🗣️ 声:🗣️|📢 涙:💧|😭 血:🩸 頭:🧠|🤯 脳:🧠|⚡ 体:🧍|💪 骨:🦴|💀 命:🫀|🕯️ 魂:👻|🔥 心臓:🫀|💓 記憶:🧠|💭 翼:🪽|✨',
  // ドラマ・闇・衝突・心理
  '力:💪|⚡ 金:💰|💴 お金:💰|💸 代償:💸|⚖️ 結論:⚖️|📌 証拠:🔍|🧾 証言:🗣️|⚖️ 動機:🔍|💭 アリバイ:🕵️|⏰ 銃:🔫 銃口:🔫|💥 弾丸:🔫|💨 剣:⚔️|🗡️ 刀:🗡️|⚔️ 刃:🔪|🗡️ ナイフ:🔪|🗡️ 爆弾:💣|💥 爆発:💥|💣 炎:🔥 火:🔥 火災:🔥|🚒 闇:🌑|🖤 深淵:🕳️|🌑 影:👤|🌑 光:🔆|🕯️ 毒:☠️|🧪 毒薬:🧪|☠️ 罠:🪤|🕳️ 罪:⛓️|⚖️ 罪人:⛓️|🦹 罰:⚖️|⚡ 天罰:⚡|⚖️ 復讐:🔥|🗡️ 裏切り:🗡️|💔 裏切り者:🗡️|🐍 嘘:🤥|🎭 嘘つき:🤥|💢 真実:🔍|⚖️ 真相:🔍|💡 事実:📌|💯 秘密:🤫|🔐 謎:🔍|❓ 事件:🚨|🔍 事故:🚨|💥 殺人:🔪|🩸 犯罪:🚨|⛓️ 戦争:⚔️|💣 戦い:⚔️|🔥 戦闘:⚔️|💥 決闘:⚔️|🔥 勝負:⚔️|🏆 奇跡:🌟|🙏 運命:🔮|⛓️ 宿命:⛓️|🔮 呪い:🧿|💀 契約:📜|🤝 約束:🤙|🤝 誓い:✊|🕯️ 希望:🌅|🕯️ 孤独:🌙|🥀 恐怖:😱|🥶 戦慄:🥶|😱 怒り:😡|💢 激怒:🤬|🌋 憎しみ:😡|🖤 憎悪:😡|🖤 悲しみ:😢|🥀 悲劇:🎭|🥀 喜劇:🎭|🤡 皮肉:😏|🎭 痛み:🩸|😖 苦しみ:😣|🩸 犠牲:🕯️|🩸 救い:🕊️|🙏 破壊:💥|🔨 崩壊:🏚️|💥 滅亡:☄️|💀 終焉:🔚|🥀 破滅:💥|☠️ 悪夢:😱|🌑 悪意:😈|🖤 狂気:🤪|🔥 正気:🧠|🤨 覚醒:⚡|👁️ 封印:🔒|📜 解放:🔓|🕊️ 脱出:🏃|🚪 逃亡:🏃|💨 追跡:🏃|🔍 監視:👁️|📹 尋問:🔍|🗣️ 判決:⚖️|🔨 処刑:⚔️|💀 監獄:⛓️|🔒 牢屋:⛓️|🔒 手錠:⛓️|🚔 鎖:⛓️|🔒 仮面:🎭|🤫 正体:🎭|🕵️ 本性:😈|🎭 計画:📋|🧠 陰謀:🕸️|🤫 黒幕:🕵️|😈 卑劣:😒|🐍 残酷:🩸|😈 冷酷:🧊|😈 無情:🧊|🥀 無力:🥀|🫠 無能:🤡|📉 傲慢:👑|😒 完璧:💯|✨ 異常:🚨|🌀 不気味:🥶|👻 危険:⚠️|🚨 安全:🛡️|✅ 平和:🕊️|🍀 自由:🕊️|🪽 正義:⚖️|🛡️ 悪:😈|🖤 責任:🫡|⚖️ 覚悟:🔥|✊ 決意:✊|🔥 執着:⛓️|👁️ 嫉妬:😒|💚 欲望:🤑|😈 野望:👑|🔥 誇り:👑|💪 プライド:👑|😤 勇気:🦁|🔥 情熱:🔥|❤️‍🔥 感動:🥹|👏 安心:😮‍💨|🍀 不安:😰|🌀 緊張:😰|💓 焦り:💦|😰 迷い:🤔|🌀 疑問:❓|🤔 違和感:🤨|🔍 パニック:😱|🌀 地獄絵図:👹|🔥',
  // 数量・時間・自然・場所・日常物
  'すべて:💯|🌍 全て:💯|🌍 全部:💯|💥 何も:🫥|🚫 誰も:🚷|🫥 一緒:🤝|🫂 二度と:🚫|✋ 永遠:♾️|🕯️ 過去:⏪|📜 未来:🔮|🚀 現在:⏰|📍 今:⏰|⚡ 昔:⏪|📜 今日:📅|☀️ 明日:🌅|📅 昨日:⏪|📅 毎日:📆|🔁 深夜:🌃|🌙 真夜中:🌃|👻 夕方:🌇|🌆 昼:☀️|🍱 時間:⏰|⏳ 瞬間:⚡|📸 歴史:📜|🏛️ 時代:🏛️|⏳ 世界:🌍|🌏 地球:🌍|🌐 宇宙:🌌|🚀 天国:😇|☁️ 空:🌌|☁️ 星:⭐|🌠 星空:🌌|⭐ 月:🌙|🌕 太陽:☀️|🌞 雲:☁️ 雨:🌧️|☔ 大雨:⛈️|☔ 嵐:🌪️|⛈️ 台風:🌀|⛈️ 風:🌬️|💨 雷:⚡|⛈️ 稲妻:⚡ 虹:🌈 霧:🌫️ 氷:🧊|❄️ 森:🌲|🌳 山:⛰️|🗻 川:🏞️|💧 滝:💧|🏞️ 湖:🏞️|💧 島:🏝️ 砂漠:🏜️|🌵 街:🏙️|🌃 都会:🏙️ 村:🏡 国:🗺️|🏛️ 家:🏠|🏡 部屋:🚪|🛋️ 窓:🪟 扉:🚪|🔓 ドア:🚪 壁:🧱 床:🪵 階段:🪜 屋上:🏙️|🌬️ 地下:🚇|🕳️ 学校:🏫|📚 教室:🏫|📝 病院:🏥|🩺 駅:🚉|🚃 空港:✈️|🛫 店:🏪|🛍️ カフェ:☕|🍰 レストラン:🍽️ コンビニ:🏪 公園:🌳|⛲ 教会:⛪|🕯️ 城:🏰|👑 遺跡:🏛️|🗺️ 電車:🚃|🚆 新幹線:🚅|💨 バス:🚌 自転車:🚲 飛行機:✈️ 船:🚢|⚓ 鍵:🔑|🗝️ 鏡:🪞 時計:⏰|⌚ 写真:📸|📷 カメラ:📷|📸 手紙:✉️|💌 メール:📧|📩 電話:📞|☎️ スマホ:📱 携帯:📱 パソコン:💻 テレビ:📺 日記:📓|✍️ 新聞:📰 地図:🗺️ 財布:👛|💸 カード:💳 切符:🎫 荷物:🧳 傘:☂️|☔ 眼鏡:👓 指輪:💍 服:👕 靴:👟 帽子:🧢 布団:🛏️|😴 ベッド:🛏️|😴 音楽:🎵|🎧 映画:🎬|🍿 アニメ:📺|✨ ドラマ:🎬|🎭 小説:📖|✍️ 絵:🎨|🖼️ 舞台:🎭|🎤 ステージ:🎤|✨ 夢:💭|🌙 魔法:🪄|🔮 薬:💊|💉 酒:🍶|🍺 ビール:🍺|🍻 ワイン:🍷 コーヒー:☕ 紅茶:🫖|🍵 ミルク:🥛 ジュース:🧃 ラーメン:🍜 カレー:🍛 寿司:🍣 焼肉:🥩|🔥 スイーツ:🍰|🧁 ケーキ:🍰|🎂 チョコ:🍫 アイス:🍦|🍨 弁当:🍱 おにぎり:🍙 朝食:🌅|🍳 夕食:🌆|🍽️ 料理:🍳|🍽️ 運動:🏃|💪 散歩:🚶|🌳 旅行:✈️|🧳 温泉:♨️|🧖 キャンプ:🏕️|🔥 誕生日:🎂|🎉 クリスマス:🎄|🎁 ハロウィン:🎃|👻 祭り:🏮|🎆 卒業:🎓|🌸 入学:🌸|🏫 結婚:💍|💒 離婚:💔|📜 別れ:👋|🥀 出会い:🤝|🌸 再会:🤝|🥹 お願い:🙏|🥺 最初:▶️|🌱 最後:🔚|🥀 理由:🤔|📌 意味:💭|❓ 答え:💡|✅ 質問:❓|🙋',
  // 日常（既存）
  'ご飯:🍚|😋 美味しい:😋|🤤 おいしい:😋|🤤 美味い:😋|🤤 うまい:😋|🤤 食べ:🍽️|😋 飲み会:🍻|🍺 ランチ:🍽️|😋 遅延:⏳|😤 渋滞:🚗|😤 犬:🐶|🐕 猫:🐱|🐈 鳥:🐦 朝:🌅|☀️ 夜:🌙|🌃 春:🌸 夏:🏖️|🌻 秋:🍁 冬:⛄|❄️ 病気:🤒|💊 マスク:😷 漫画:📖 バンド:🎸|🎤 彼氏:💑|💕 彼女:💑|💕 告白:💌|💓 本:📚|📖 車:🚗 花:🌸|💐 海:🌊 水:💧 雪:❄️|⛄ 心:❤️|🫀 恋:💘|💕 愛:❤️|💘 肉:🥩|🍖 歌:🎤|🎵 パン:🍞|🥐 お茶:🍵 お祝い:🎉|🎊 努力:💦|💪 面接:👔|😰',
  // 形容詞（拡張）
  '恥ずかしい:😳|🫣 幼い:👶|🧒 苦しい:😣|🩸 痛い:🤕|💥 寂しい:🥺|🌙 懐かしい:🌇|💭 優しい:🫶|🌸 甘い:🍯|🍬 辛い:😢|🥀 冷たい:🧊|🥶 暗い:🌑|😶 重い:🪨|😮‍💨 強い:💪|🔥 弱い:🥀|🐣 高い:⛰️|💸 安い:🏷️|🪙 早い:⚡|💨 遅い:🐢|⏳ 遠い:🔭|🌌 近い:📍|👀 深い:🌊|🕳️ おかしい:🤨|🤪 ひどい:😱|💢 ずるい:😒|💢 うらやましい:😩|💚 危ない:⚠️|😱 正しい:✅|⚖️ 美しい:🌹|✨ 汚い:🤢|💩 怪しい:🤨|🕵️ 珍しい:🌟|👀 眩しい:🔆|✨ 熱い:🔥|🥵 寒い:🥶|❄️ 暑い:🥵|☀️',
  // 否定動詞・否定慣用（極性反転）
  '認められない:🙅|🚫 認めない:🙅|🚫 分からない:🤷|❓ わからない:🤷|❓ わからん:🤷|❓ 許せない:💢|🙅 許さない:💢|🙅 信じられない:🤯|😱 信じない:🙅|🤨 届かない:🥀|💔 届かなかった:🥀|💔 勝てない:🏳️|💀 負けない:🔥|💪 負けるな:🔥|💪 笑えない:😐|🥶 会えない:🥀|😢 眠れない:😵|🌙 寝れない:😵|🌙 耐えられない:😫|💥 止められない:🔥|🏃 気づかない:🫥|🙈 気づかなかった:🫥|🙈 変わらない:🔒|♾️ 諦めない:🔥|💪 逃がさない:🔒|😈',
]);

// `い` adjectives and the stem endings that still mean the same thing. `うまく` and `すごく` are plain
// adverbs, and `かわいそう` is pity, so those forms are left out.
const ADJECTIVE_ENDINGS = ['か', 'く', 'す', 'そ', 'さ'] as const;
const ADJECTIVES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    (
      '尊い しんどい メロい エモい えもい 可愛い カワイイ えぐい エグい ヤバい やばい 嬉しい うれしい 楽しい 悲しい 怖い うざい ウザい キモい つらい だるい ダルい 眠い 悔しい 美味しい おいしい ' +
      '恥ずかしい 幼い 苦しい 痛い 寂しい 懐かしい 優しい 甘い 辛い 冷たい 暗い 重い 強い 弱い 高い 安い 早い 遅い 遠い 近い 深い おかしい ひどい ずるい うらやましい 危ない 正しい 美しい 汚い 怪しい 珍しい 眩しい 熱い 寒い 暑い'
    )
      .split(' ')
      .map((key) => [key, ''])
  ),
  かわいい: 'そ',
  うまい: 'く',
  美味い: 'く',
  すごい: 'く',
};

const ADJECTIVE_INFLECTED: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ADJECTIVES).flatMap(([key, excluded]) =>
    ADJECTIVE_ENDINGS.filter((ending) => ending !== excluded).map((ending) => [
      `${key.slice(0, -1)}${ending}`,
      key,
    ])
  )
);

type VerbClass =
  | 'ichidan'
  | 'ichidan-1'
  | 'godan-u'
  | 'godan-k'
  | 'godan-g'
  | 'godan-s'
  | 'godan-t'
  | 'godan-n'
  | 'godan-b'
  | 'godan-m'
  | 'godan-r'
  | 'suru-1';

const VERB_ENDINGS: Readonly<Record<VerbClass, readonly string[]>> = {
  ichidan: [''],
  'ichidan-1': ['な', 'て', 'た', 'る', 'え', 'よ', 'れ'],
  'godan-u': ['わ', 'い', 'っ', 'う', 'え', 'お'],
  'godan-k': ['か', 'き', 'い', 'く', 'け', 'こ'],
  'godan-g': ['が', 'ぎ', 'い', 'ぐ', 'げ', 'ご'],
  'godan-s': ['さ', 'し', 'す', 'せ', 'そ'],
  'godan-t': ['た', 'ち', 'っ', 'つ', 'て', 'と'],
  'godan-n': ['な', 'に', 'ん', 'ぬ', 'ね', 'の'],
  'godan-b': ['ば', 'び', 'ん', 'ぶ', 'べ', 'ぼ'],
  'godan-m': ['ま', 'み', 'ん', 'む', 'め', 'も'],
  'godan-r': ['ら', 'り', 'っ', 'る', 'れ', 'ろ'],
  'suru-1': ['さ', 'し', 'す', 'せ', 'そ'],
};

interface VerbSpec {
  stem: string;
  kind: VerbClass;
  lemma: string;
  emojis: readonly string[];
  exclude?: string;
}

const v = (stem: string, kind: VerbClass, lemma: string, emojis: string, exclude = ''): VerbSpec => ({
  stem,
  kind,
  lemma,
  emojis: emojis.split('|'),
  exclude,
});

const JA_VERBS: readonly VerbSpec[] = [
  v('死', 'godan-n', '死ぬ', '💀|🥀'),
  v('生き', 'ichidan', '生きる', '🌱|🫀'),
  v('生き残', 'godan-r', '生き残る', '🫀|🌱|🩸'),
  v('信じ', 'ichidan', '信じる', '🤝|🙏'),
  v('裏切', 'godan-r', '裏切る', '🗡️|💔'),
  v('殺', 'godan-s', '殺す', '🔪|💀'),
  v('奪', 'godan-u', '奪う', '💔|🏴‍☠️'),
  v('奪い去', 'godan-r', '奪う', '💔|🏴‍☠️'),
  v('壊', 'godan-s', '壊す', '💥|🔨'),
  v('壊れ', 'ichidan', '壊す', '💥|🔨'),
  v('ぶち壊', 'godan-s', 'ぶち壊す', '💥|🔨'),
  v('ぶち壊れ', 'ichidan', 'ぶち壊す', '💥|🔨'),
  v('払', 'godan-u', '払う', '💸|💳'),
  v('捧げ', 'ichidan', '捧げる', '🙏|🤲'),
  v('認め', 'ichidan', '認める', '🙆|⚖️'),
  v('気づ', 'godan-k', '気づく', '💡|👀'),
  v('気付', 'godan-k', '気づく', '💡|👀'),
  v('受け止め', 'ichidan', '受け止める', '🤲|🫂'),
  v('分か', 'godan-r', '分かる', '💡|👌', 'れ'),
  v('会', 'godan-u', '会う', '🤝|👋'),
  v('見', 'ichidan-1', '見る', '👀'),
  v('聞', 'godan-k', '聞く', '👂'),
  v('言', 'godan-u', '言う', '🗣️|💬'),
  v('叫', 'godan-b', '叫ぶ', '📢|🗣️'),
  v('走', 'godan-r', '走る', '🏃|💨'),
  v('逃げ', 'ichidan', '逃げる', '🏃|💨'),
  v('戦', 'godan-u', '戦う', '⚔️|🔥'),
  v('守', 'godan-r', '守る', '🛡️|✊'),
  v('忘れ', 'ichidan', '忘れる', '💭|🫥'),
  v('思い出', 'godan-s', '思い出す', '💡|💭'),
  v('選', 'godan-b', '選ぶ', '👉|⚖️'),
  v('捨て', 'ichidan', '捨てる', '🗑️|💔'),
  v('探', 'godan-s', '探す', '🔍|👀'),
  v('待', 'godan-t', '待つ', '⏳|✋'),
  v('勝', 'godan-t', '勝つ', '🏆|✌️'),
  v('負け', 'ichidan', '負ける', '🏳️|💀'),
  v('終わ', 'godan-r', '終わる', '🔚|🥀'),
  v('始ま', 'godan-r', '始まる', '🎬|🔥'),
  v('燃え', 'ichidan', '燃える', '🔥'),
  v('燃や', 'godan-s', '燃える', '🔥'),
  v('落ち', 'ichidan', '落ちる', '📉|🕳️'),
  v('飛', 'godan-b', '飛ぶ', '🪽|🚀'),
  v('買', 'godan-u', '買う', '🛍️|💰'),
  v('売', 'godan-r', '売る', '🏷️|💰'),
  v('作', 'godan-r', '作る', '🛠️|✨'),
  v('書', 'godan-k', '書く', '✍️|📝'),
  v('読', 'godan-m', '読む', '📖|👀'),
  v('歌', 'godan-u', '歌う', '🎤|🎵'),
  v('踊', 'godan-r', '踊る', '💃|🎶'),
  v('笑', 'godan-u', '笑う', '😂|😄'),
  v('怒', 'godan-r', '怒る', '😡|💢'),
  v('泣', 'godan-k', '泣く', '😭|🥹'),
  v('驚', 'godan-k', '驚く', '😲|⚡'),
  v('焦', 'godan-r', '焦る', '💦|😰'),
  v('迷', 'godan-u', '迷う', '🤔|🌀'),
  v('祈', 'godan-r', '祈る', '🙏|✨'),
  v('願', 'godan-u', '願う', '🙏|🌠'),
  v('誓', 'godan-u', '誓う', '✊|🕯️'),
  v('許', 'godan-s', '許す', '🙏|🕊️'),
  v('憎', 'godan-m', '憎む', '😡|🖤'),
  v('愛', 'suru-1', '愛する', '❤️|💘'),
  v('恋', 'suru-1', '恋する', '💘|💕'),
  v('輝', 'godan-k', '輝く', '✨|🌟'),
  v('震え', 'ichidan', '震える', '🥶|😱'),
  v('倒れ', 'ichidan', '倒れる', '💥|😵'),
  v('倒', 'godan-s', '倒れる', '💥|🥊'),
  v('起き', 'ichidan', '起きる', '🌅|⚡'),
  v('届', 'godan-k', '届く', '📬|✨'),
  v('消え', 'ichidan', '消える', '💨|🫥'),
  v('消', 'godan-s', '消える', '💨|🗑️'),
  v('残', 'godan-r', '残る', '⏳|🕯️'),
  v('変え', 'ichidan', '変える', '🔄|✨'),
  v('変わ', 'godan-r', '変える', '🔄|✨'),
  v('騙', 'godan-s', '騙す', '🤥|🎭'),
  v('隠', 'godan-s', '隠す', '🤫|🫣'),
  v('暴', 'godan-k', '暴く', '🔍|💥'),
  v('狙', 'godan-u', '狙う', '🎯|👀'),
  v('撃', 'godan-t', '撃つ', '🔫|💥'),
  v('斬', 'godan-r', '斬る', '⚔️|🩸'),
  v('殴', 'godan-r', '殴る', '👊|💥'),
  v('蹴', 'godan-r', '蹴る', '🦵|💥'),
  v('刺', 'godan-s', '刺す', '🔪|🩸'),
  v('縛', 'godan-r', '縛る', '⛓️|🔒'),
  v('救', 'godan-u', '救う', '🕊️|🙏'),
  v('助け', 'ichidan', '助ける', '🆘|🤝'),
  v('諦め', 'ichidan', '諦める', '🏳️|🥀'),
  v('耐え', 'ichidan', '耐える', '🧱|😤'),
  v('苦し', 'godan-m', '苦しむ', '😣|🩸'),
  v('悩', 'godan-m', '悩む', '🤔|🌀'),
  v('疑', 'godan-u', '疑う', '🤨|🔍'),
  v('恐れ', 'ichidan', '恐れる', '😨|😱'),
  v('怯え', 'ichidan', '怯える', '😨|🥶'),
  v('喜', 'godan-b', '喜ぶ', '🎉|😆'),
  v('楽し', 'godan-m', '楽しむ', '😆|🎉'),
  v('働', 'godan-k', '働く', '💼|💦'),
  v('稼', 'godan-g', '稼ぐ', '💰|🤑'),
  v('学', 'godan-b', '学ぶ', '📚|🧠'),
  v('教え', 'ichidan', '教える', '🧑‍🏫|💡'),
  v('歩', 'godan-k', '歩く', '🚶|👟'),
  v('遊', 'godan-b', '遊ぶ', '🎮|🎉'),
  v('眠', 'godan-r', '眠る', '😴|💤'),
  v('開け', 'ichidan', '開ける', '🔓|🚪'),
  v('閉じ', 'ichidan', '閉じる', '🔒|🚪'),
  v('止め', 'ichidan', '止める', '🛑|✋'),
  v('動', 'godan-k', '動く', '🏃|⚡'),
  v('崩れ', 'ichidan', '崩れる', '🏚️|💥'),
  v('沈', 'godan-m', '沈む', '🌊|🕳️'),
  v('浮', 'godan-b', '浮かぶ', '🫧|💡'),
  v('光', 'godan-r', '光る', '✨|💡'),
  v('凍', 'godan-r', '凍る', '🧊|🥶'),
  v('溶け', 'ichidan', '溶ける', '🫠|💧'),
  v('響', 'godan-k', '響く', '🔊|🎵'),
  v('抱きしめ', 'ichidan', '抱きしめる', '🫂|💕'),
  v('触れ', 'ichidan', '触れる', '👆|✨'),
  v('掴', 'godan-m', '掴む', '✊|💪'),
  v('離れ', 'ichidan', '離れる', '👋|💔'),
  v('追', 'godan-u', '追う', '🏃|🔍'),
  v('呼', 'godan-b', '呼ぶ', '📣|🗣️'),
  v('答え', 'ichidan', '答える', '💬|💡'),
  v('調べ', 'ichidan', '調べる', '🔍|📋'),
  v('決め', 'ichidan', '決める', '✅|⚖️'),
  v('送', 'godan-r', '送る', '📩|📮'),
  v('受け取', 'godan-r', '受け取る', '📦|🤲'),
  v('失', 'godan-u', '失う', '💔|🥀'),
];

const VERB_ENTRIES = JA_VERBS.flatMap(({ stem, kind, lemma, emojis, exclude }) =>
  VERB_ENDINGS[kind]
    .filter((ending) => !exclude || !exclude.includes(ending))
    .map((ending) => ({ surface: `${stem}${ending}`, lemma, emojis }))
);

const VERB_INFLECTED: Readonly<Record<string, string>> = Object.fromEntries(
  VERB_ENTRIES.map(({ surface, lemma }) => [surface, lemma])
);

const VERB_LEXICON: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  VERB_ENTRIES.map(({ surface, emojis }) => [surface, emojis])
);

/** Polarity-tagged lemmas so `applyCallbacks` never copies a positive emoji onto a negated verb. */
const JA_NEGATIVE_LEMMAS: Readonly<Record<string, string>> = {
  認められない: '認める:neg',
  認めない: '認める:neg',
  分からない: '分かる:neg',
  わからない: '分かる:neg',
  わからん: '分かる:neg',
  許せない: '許す:neg',
  許さない: '許す:neg',
  信じられない: '信じる:neg',
  信じない: '信じる:neg',
  届かない: '届く:neg',
  届かなかった: '届く:neg',
  勝てない: '勝つ:neg',
  負けない: '負ける:neg',
  負けるな: '負ける:neg',
  笑えない: '笑う:neg',
  会えない: '会う:neg',
  眠れない: '眠る:neg',
  寝れない: '眠る:neg',
  耐えられない: '耐える:neg',
  止められない: '止める:neg',
  気づかない: '気づく:neg',
  気づかなかった: '気づく:neg',
  変わらない: '変える:neg',
  諦めない: '諦める:neg',
  逃がさない: '逃げる:neg',
};

/** Inflected surface to dictionary lemma (with `:neg` suffix for negated overrides). */
export const JA_INFLECTED_KEYS: Readonly<Record<string, string>> = {
  ...ADJECTIVE_INFLECTED,
  ...VERB_INFLECTED,
  ...JA_NEGATIVE_LEMMAS,
};

export const JA_LEXICON: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    Object.entries(ADJECTIVE_INFLECTED).map(([surface, key]) => [surface, JA_BASE_LEXICON[key]])
  ),
  ...VERB_LEXICON,
  ...JA_BASE_LEXICON,
};

export const JA_CURATED_COUNT =
  Object.keys(JA_BASE_LEXICON).length + new Set(JA_VERBS.map((verb) => verb.lemma)).size;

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
  /** Allows a curated 1-kanji noun before honorifics such as `猫ちゃん` or `姫様`. */
  allowHonorific?: boolean;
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
  忘れ: { notBefore: /一生$/ },
  見た: { notAfter: /^目/ },
  見な: { notAfter: /^[すしさ]/ },
  落ち: { notAfter: /^着/ },
  飛ん: { notAfter: /^でも/ },
  目: { notBefore: /(?:[つ度回番]|見た)$/ },
  猫: { allowHonorific: true },
  犬: { allowHonorific: true },
  姫: { allowHonorific: true },
  王: { allowHonorific: true },
  母: { allowHonorific: true },
  父: { allowHonorific: true },
  兄: { allowHonorific: true },
  姉: { allowHonorific: true },
  弟: { allowHonorific: true },
  妹: { allowHonorific: true },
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
export const LAUGHING_KEYS: ReadonlySet<string> = new Set(['笑う', '爆笑']);

/** Everyday intensifiers and generic nouns/verbs give way to vivid content words when slots are scarce. */
export const JA_WEAK_KEYS: ReadonlySet<string> = new Set([
  '本当', 'ほんと', '絶対', '結局', '突然', 'マジ', 'まじで', 'ガチ', 'めっちゃ', 'すごい', 'なんで',
  'さすが', '流石', 'ついに', 'まさか', '待って', '秒で', '朝', '夜',
  '人', '今', '手', '目', '口', '体', '男', '女', '昔', '今日', '明日', '昨日',
  'みんな', 'すべて', '全て', '全部', '言う', '見る', '聞く',
  '高い', '安い', '早い', '遅い', '遠い', '近い', '重い', '残る', '起きる', '変える', '作る', '終わる', '溶ける',
]);

export const JA_HYPE_STACK_KEYS: ReadonlySet<string> = new Set([
  '無理', 'むり', 'しんどい', '尊い', '尊すぎ', '最高', '好き', '大好き', 'かわいい', '可愛い',
]);

/** Themes whose tone suppresses cheerful sparkle beats. */
export const JA_DARK_THEMES: ReadonlySet<string> = new Set([
  'dark', 'tragedy', 'horror', 'detective', 'rant',
]);

export const JA_FALLBACK_THEME: ThemeProfile = {
  id: 'fallback',
  emoji: '🗿',
  keywords: [],
  beats: ['❗', '💭'],
};

/** Theme ids match the Korean ones where the topic is the same. Cues stay >= 2 chars to avoid compound misfires. */
export const JA_THEMES: readonly ThemeProfile[] = [
  {
    id: 'fan',
    emoji: '💖',
    keywords: ['推し', '尊い', '尊死', '尊すぎ', '供給', '履修', '解釈一致', '布教', 'しか勝たん', 'ビジュ', 'ファンサ', '沼', '語彙力', 'メロい', 'アイドル', 'ライブ', '同担', 'オタク', 'ガチ恋'],
    beats: ['💖', '🥹', '✨'],
  },
  {
    id: 'gamer',
    emoji: '🎮',
    keywords: ['ガチャ', '課金', 'ナーフ', 'バフ', 'キャラ', 'ランクマ', 'ゲーム', '環境', '周回', '連敗', '詫び石', 'アプデ', '味方', 'ボス', '天井', 'スキル', '必殺技'],
    beats: ['🎮', '💥', '🔥'],
  },
  {
    id: 'food',
    emoji: '🍽️',
    keywords: ['美味し', 'おいし', 'うまい', '美味い', '食べ', '飲み', 'ラーメン', 'カレー', '寿司', '焼肉', 'ランチ', 'ご飯', 'ケーキ', 'スイーツ', 'コーヒー'],
    beats: ['😋', '🤤', '✨'],
  },
  {
    id: 'rant',
    emoji: '😤',
    keywords: ['ムカつく', 'イライラ', 'うざい', 'ウザい', '最悪', '最低', 'クソ', '腹立つ', '許せない', '意味不明', 'ふざけるな', 'ブチギレ'],
    beats: ['💢', '😤', '‼️'],
  },
  {
    id: 'dark',
    emoji: '😈',
    keywords: [
      '地獄', '殺し', '殺さ', '殺す', '殺せ', '殺人', '復讐', '裏切', '卑劣', '暗闇',
      '闇の', '闇に', '闇が', '闇を', '血の', '血が', '血を', '鮮血', '銃口', '銃声',
      '拳銃', '銃を', '銃が', '炎の', '炎は', '炎が', '炎を', '奪い', '奪わ', '奪っ',
      '奪う', 'ぶち壊', '壊し', '壊さ', '壊す', '壊せ', '壊れ', '絶望', '悪魔', '罪人',
      '罪を', '罪が', '天罰', '罰を', '代償', '破壊', '狂気', '残酷', '憎し', '憎悪',
      '犠牲', '処刑', '破滅',
    ],
    beats: ['🩸', '🔥', '🥀'],
  },
  {
    id: 'detective',
    emoji: '🕵️',
    keywords: [
      '探偵', '事件', '犯人', '謎が', '謎を', '謎の', '謎め', '真実', '真相', '証拠',
      '証言', '結論', '嘘を', '嘘だ', '嘘つ', '秘密', '銃口', 'アリバイ', '動機', '黒幕',
      '刑事', '推理',
    ],
    beats: ['🔍', '🕵️', '❗'],
  },
  {
    id: 'tragedy',
    emoji: '🥀',
    keywords: [
      '死な', '死に', '死ん', '死ぬ', '生き残', '涙が', '涙を', '涙の', '孤独', '別れ',
      'ごめん', '後悔', '寂し', '悲し', '幼い', '泣い', '泣き', '泣く', '失っ', '失う', '苦し',
    ],
    beats: ['🥀', '💧', '😢'],
  },
  {
    id: 'romance',
    emoji: '💘',
    keywords: ['恋愛', '恋し', '愛してる', '大好き', '告白', '彼氏', '彼女', 'キス', '胸キュン', 'デート', '結婚', '初恋', '片思い'],
    beats: ['💘', '💕', '✨'],
  },
  {
    id: 'student',
    emoji: '📝',
    keywords: ['テスト', '宿題', '課題', '受験', '学校', '授業', '単位', '卒業', '合格', '勉強', '試験', '赤点', 'レポート', '教室'],
    beats: ['📝', '📚', '🔥'],
  },
  {
    id: 'horror',
    emoji: '👻',
    keywords: ['幽霊', '怪物', '怖い', '怖か', '怖く', '呪い', '深夜', '叫び', '叫ん', '叫ぶ', '震え', '悪夢', '不気味', '化け物', '暗闇'],
    beats: ['👻', '😱', '🕯️'],
  },
  {
    id: 'fantasy',
    emoji: '🧙',
    keywords: ['勇者', '魔王', '魔法', '騎士', 'ドラゴン', '王国', '封印', '覚醒', 'ダンジョン', '異世界', '伝説', '冒険', '聖剣'],
    beats: ['⚔️', '🪄', '🔥'],
  },
  {
    id: 'cute',
    emoji: '🐱',
    keywords: ['子猫', '子犬', '猫が', '猫を', '猫の', '猫ちゃん', '犬が', '犬を', '犬の', '犬ちゃん', 'うさぎ', 'もふもふ', '癒し', '癒され', 'かわいい', '可愛い', '動物', 'ペット'],
    beats: ['🐾', '💕', '✨'],
  },
];
