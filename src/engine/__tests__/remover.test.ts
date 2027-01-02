/**
 * @file src/engine/__tests__/remover.test.ts
 * @brief Unit and full round-trip tests for the offline emojipasta remover engine.
 */
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isEmojiGrapheme, splitGraphemes } from '../koreanMorph';
import { removeEmojipasta } from '../remover';
import { transformText } from '../transformer';

interface GoldenCase {
  input: string;
  style: string;
  seed: number;
  output: string;
}

const GOLDEN_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '__goldens__/ko-output.json'
);
const KO_GOLDENS: GoldenCase[] = JSON.parse(readFileSync(GOLDEN_PATH, 'utf8'));

const HANGUL_RE = /[가-힣]/g;
const KANA_RE = /[\u3041-\u309F\u30A1-\u30FA\u30FC-\u30FF\uFF66-\uFF9F]/g;
const KANJI_RE = /\p{Script=Han}/gu;
const LATIN_RE = /[A-Za-z]/g;

const charsMatching = (text: string, re: RegExp): string => (text.match(re) ?? []).join('');

const isRemovableEmoji = (g: string): boolean => {
  if (/^[0-9#*]\uFE0F*\u20E3\uFE0F*$/u.test(g) || /\p{RI}/u.test(g) || /\p{EMod}/u.test(g)) {
    return true;
  }
  if (!/\p{Extended_Pictographic}/u.test(g)) {
    return false;
  }
  return (
    /\p{Emoji_Presentation}/u.test(g) ||
    g.includes('\uFE0F') ||
    g.includes('\u200D') ||
    (g.codePointAt(0) ?? 0) >= 0x10000 ||
    g === '\u26A0' ||
    g === '\u2764'
  );
};

function assertCleanRoundTrip(
  source: string,
  generated: string,
  label: string,
  options?: { language?: 'ko' | 'ja' }
): void {
  const cleaned = removeEmojipasta(generated, options);
  const remainingRemovable = splitGraphemes(cleaned.text).filter(isRemovableEmoji);
  expect(remainingRemovable, `${label} remaining removable emojis in: ${cleaned.text}`).toEqual([]);

  const sourceHasBareTextPict = splitGraphemes(source).some(
    (g) => isEmojiGrapheme(g) && !isRemovableEmoji(g)
  );
  if (!sourceHasBareTextPict) {
    const remainingAny = splitGraphemes(cleaned.text).filter(isEmojiGrapheme);
    expect(remainingAny, `${label} remaining emoji graphemes in: ${cleaned.text}`).toEqual([]);
  }

  expect(charsMatching(cleaned.text, HANGUL_RE), `${label} hangul loss`).toBe(
    charsMatching(source, HANGUL_RE)
  );
  expect(charsMatching(cleaned.text, KANA_RE), `${label} kana loss`).toBe(
    charsMatching(source, KANA_RE)
  );
  expect(charsMatching(cleaned.text, KANJI_RE), `${label} kanji loss`).toBe(
    charsMatching(source, KANJI_RE)
  );
  expect(charsMatching(cleaned.text, LATIN_RE), `${label} latin loss`).toBe(
    charsMatching(source, LATIN_RE)
  );

  const pass2 = removeEmojipasta(cleaned.text, options);
  expect(pass2.text, `${label} pass-2 text drift`).toBe(cleaned.text);
  expect(pass2.removedCount, `${label} pass-2 removedCount`).toBe(0);
  expect(pass2.restoredKeycaps, `${label} pass-2 restoredKeycaps`).toBe(0);
}

const JA_CORPUS: readonly string[] = [
  '会議です', '大会です', '大会議室', '一生忘れない', '一生懸', '一生懸命',
  '草', '笑ったwww', '最高ｗｗｗ', '草原', '雑草', '草を刈る', 'https://www.example.jp/草',
  'コーヒーを飲む', '食べる', 'ゲーム中', 'ｶﾞｯﾂ', 'か\u3099んばる',
  '雨。晴れ！', '誰？何？', '「えっ！？」', '待って…まだ、だよ〜',
  '1秒→500ミリ秒', '+5秒→+5秒', '1万→9000', '1️⃣→2️⃣', '+5%', '10→8秒', '500 ミリ秒 ⇒ 800 ミリ秒', '-10秒➡️-20秒',
  '회의ㅋㅋ 会議です', 'GPU性能が最高', '👩🏽‍💻🇯🇵1️⃣最高', '朝\r\n\r\n夜　です',
  '上方修正！炎の剣の火力が120%から150%に、クールタイムは12秒から9秒に。ナーフじゃなくてバフだった。',
  '本日をもって、推しカプ論争から引退します。発言は撤回しません。今後一切、レスバには参加しないと宣言します。',
  'この度は長時間のメンテナンスでご迷惑をおかけし、お詫び申し上げます。再発防止に努め、補填として石を配布いたします。',
  '【悲報】推し、また限定ガチャ。財布の残高、衝撃の三桁。推しよ、ガチで無理www',
  '月曜の朝から会議。定時って何？有給を申請したら上司の顔がえぐい。もう一回聞く、定時って何？帰りたい。草',
  '新キャラの性能：HP4700、防御力329、攻撃力1200、射程5、クールタイム10秒→8秒、会心率35%。',
  '推しの新ビジュが尊すぎて無理。語彙力が溶けた。供給過多で情緒が終わってる。推ししか勝たん！！',
  'ユミチャン、今日はお仕事お疲れ様だネ！オジサンは今からラーメン食べるヨ！今度一緒にどうカナ？ナンチャッテ',
  '昨日の夜、友達とラーメンを食べに行ったんだけど、店の前に猫がいてめちゃくちゃかわいかった。結局30分くらい遊んでしまった。',
  '最高裁判所は本日、一審判決を支持する判断を示した。電力供給と人権侵害の問題も議論された。',
  'ﾔﾊﾞｲ！１０％ＯＦＦ、残り５００円…（泣）\n\n　全角スペースと\tタブ。𠮷野家で牛丼を食べた👍🏽',
  '(´・ω・`) 例: foo.ts、v2.3.1、mail@example.com、https://example.com/a?b=草。',
  '会議資料確認完了、明日提出予定。',
  '緊急事態発生、至急対応願います。',
  'ｶﾞﾁでﾔﾊﾞｲ、ﾗｰﾒﾝ食べたい',
  '誰？。',
  'やった！。',
  'えっ！？。',
  '誰？。」',
  '誠心誠意努めます。',
  'お詫び申し上げます……。',
];

const KO_INLINE_SAMPLES_40: readonly string[] = [
  '오늘 점심 진짜 맛있었다! 칼퇴하고 집에서 쉬자.',
  '월요일 아침부터 회의만 세 번째인데 보고서 마감은 내일이다. 야근 확정인가 ㅠㅠ',
  '[속보] 사내 커피머신 결국 고장. 단독 취재 결과 충격적인 사실이 밝혀졌다.',
  '단 하루 초특가! 온열 담요 19900원, 선착순 100명 사은품 증정! 배송 무료!',
  '2.4 패치노트\n- 화염구: 피해량 120 → 150 상향\n- 얼음벽: 지속 시간 6초 → 4초 하향',
  '고객 여러분께 불편을 드려 죄송합니다. 재발 방지 대책을 마련하겠습니다.',
  '오늘부로 나는 이 팀에 대한 지지를 전부 철회한다. 이후의 응원 요청은 일체 거절한다.',
  '언니 오늘 무대 진짜 레전드예요! 최애 비주얼 미쳤고 목소리는 천사예요!',
  '신규 영웅 스펙: 체력 5,200, 방어력 120, 공격력 +15%, 쿨타임 10초→8초, 치명타 35%.',
  '왜 나한테만 이러는 건데? 내가 뭘 잘못했는데? 이게 말이 돼? 누가 설명 좀 해 줄래?',
  '70억 인구 전부가 반대해도 나는 절대 민트초코를 포기하지 않는다. 100% 완벽하다.',
  '버스를 세 번 연속 놓쳤더니 진짜 환장하겠다. 우산도 없는데 비까지 온다ㅋㅋㅋㅋ',
  '이번 시즌 밸런스 진짜 어이없다. 내 캐릭은 너프만 먹고 저 캐릭은 사기라서 미치겠다!',
  '게이트웨이 설정 완료. GPU 드라이버 오류와 메모리 누수 확인 후 배포 파이프라인 실행.',
  '할인 쿠폰으로 5000원에 주문했는데 배달팁 4500원에 국물 누락, 최악이다. 다시는 안 시켜.',
  '한정 특가 5000원! 배달팁 무료! 080-555-0192 로 지금 주문하세요!',
  '이번 가챠 10연차에 나는 실패했다. 천장까지 달린 내 지갑이 불쌍하다.',
  '깊이 사과드립니다. 공식 사과문 확인 바라며 불편을 드려 다시 한번 죄송합니다.',
  '사과 한 개 먹었다. 사과 하나만 먹었다. 근데 진심으로 사과를 드립니다.',
  '시험 범위를 잘못 알았다ㅠㅠ 어제 밤새 외운 게 전부 아니래... 으악 이제 어떡해;;',
  '친구는 아침마다 강변을 뛴다. 비가 쏟아져도 친구는 운동화를 신는다.',
  '너는 비를 좋아하고, 너는 눈을 좋아하고, 너는 바람을 좋아한다.',
  '전공 필수 조별과제 발표가 내일 오전 9시인데 팀원이 단톡방 읽씹하고 잠수 탄 거 실화냐.',
  '비 오는 주말 오후에 카페 창가에 앉아서 따뜻한 라떼를 마시며 소설책을 읽었다.',
  '점심에 김치찌개를 먹었는데 너무 짜서 물만 계속 마셨어. 다음엔 돈가스 맛집 가자.',
  '형님, 이 구역 조직의 의리를 이렇게 무너뜨리면 안 되지 않습니까? 끝까지 찾아간다.',
  '어리석은 너희를 심판할 시간이 왔다. 이 세계를 파멸로 이끌고 복수를 끝내겠다.',
  '이번 사건의 진실과 증거를 추리해 보니, 범인이 배신을 꾸민 이유가 분명해졌어요!',
  '어둠 속 박쥐와 송곳니 테마 전시가 열립니다! 39800원 한정 판매가 체험 키트!',
  '긴급 마감임박 39800원 특가 한정 판매가 50% 할인! 초1회 특전 증정!',
  '회의ㅋㅋ 会議です. 오늘 ラーメン 먹고 推しが最高라고 외쳤다.',
  '美 대통령, 中 반도체. RTX4090 과 v2.4.1 업데이트 확인.',
  'https://example.kr/a(b)?x=1&id=3번 그리고 foo2@example.com 입니다.',
  '번호 1️⃣ 2️⃣ 3️⃣ 선택 후 #️⃣ 눌러 주세요.',
  '오래 기다렸습니다. 사랑 안 해! 합격하지 못했다!',
  '방 안 온도가 내려갔다. 금고 안에 있던 현금. 오늘 안 간다. 버스 안 탔다.',
  'ㄹㅇ ㄷㄷㄷ ㅇㄱㄹㅇ ㅂㅂㅂㄱ ㄴㅇㄱ ㅎㄷㄷ ㄱㅅ ㅇㅅㅇ',
  '체력 100\n마나 50\n방어력 30',
  '집착은 이제 그만! 오늘만 한정 판매 5000원에 구매하면 선물 하나 더 드립니다.',
  '오늘 비',
];

const JA_INLINE_SAMPLES_40: readonly string[] = [
  '今日は本当に最高だった！明日も友達とカフェに行きたい。',
  '月曜の朝から会議。定時って何？有給申請したら上司の顔がえぐい。帰りたい。草',
  '【悲報】推し、また限定ガチャ。財布の残高、衝撃の三桁。ガチで無理www',
  '推しの新ビジュが尊すぎて無理。語彙力が溶けた。供給過多で情緒が終わってる！！',
  '上方修正！炎の剣の火力が120%から150%に、クールタイムは12秒から9秒に。',
  '新キャラの性能：HP4700、防御力329、攻撃力1200、射程5、会心率35%。',
  'この度は長時間のメンテナンスでご迷惑をおかけし、お詫び申し上げます。再発防止に努めます。',
  '本日をもって、推しカプ論争から引退します。今後一切、レスバには参加しないと宣言します。',
  'ミサキチャン、お仕事おつかれサマ〜！今日も寒かったネ〜、風邪ひいてないカナ？？ ナンチャッテ！',
  '昨日の夜、友達とラーメンを食べに行ったんだけど、店の前に猫がいてかわいかった。',
  '地獄の復讐で裏切り者をぶち壊す。もう二度と信じない。',
  '探偵が事件の犯人と証拠を暴いた。現場はマンションの14階で捜査中。',
  '孤独な別れの涙が止まらない……。ごめん。',
  '大好きだから告白してデートしたい。今度の日曜日が楽しみ！',
  'テストの宿題と課題が終わらず卒業が危ない。眠いしだるい。',
  '深夜に幽霊と怪物が怖い悪夢で叫んだ。真っ暗な廊下で足音が聞こえた。',
  '勇者が魔王の封印を魔法で解いた。剣と光で世界を守る。',
  '子猫と子犬がもふもふで可愛い癒しだ。幸せすぎる。',
  '週末に2泊3日で旅行して温泉旅館と露天風呂を満喫し、北陸新幹線で帰った。',
  '会議資料確認完了、明日提出予定。予算承認済、来週契約締結予定。',
  '緊急事態発生、至急対応願います。',
  'ｶﾞﾁでﾔﾊﾞｲ、ﾗｰﾒﾝ食べたい。ﾜﾛﾀｗｺｰﾋｰ飲んでｶﾞﾝﾊﾞﾙ。',
  '明日は大雨らしい。台風も来て締切もある。今日は会議が長くて疲れた。',
  '明日台風来るって。明日大雨降るって。明日会議始まるって。',
  '推しが尊すぎて無理無理無理。最高すぎて涙腺崩壊。',
  'なんで私だけこんな目に遭うの？どこで何を間違えたの？誰か説明してくれない？',
  '誠心誠意努めます。申し訳ございません。再発防止に努めます。',
  '誰？何？ 誰？。 やった！。 えっ！？。 誰？。」',
  '開催日：2026/05/12（火） 東京都渋谷区確認完了 RTX4090',
  '【v3.8.2 パッチノート】スキル1のダメージ倍率：120%→150%、不具合を修正。',
  'HP：16840 / ATK：2940 / DEF：920 / 会心率：78.5% / クールタイム：10秒→8秒',
  '【重要】緊急メンテナンス実施のお知らせ（v2.4.1不具合対応）\n\n大変申し訳ございません。',
  '加賀温泉の温泉旅館に北陸新幹線で行った。定例会議で残業削減の話。',
  '今夜は家族でショッピング！タイピング練習中！ピング300msでパケロスひどい。',
  '突然のお知らせになりますが、今月末をもってこのアカウントでの応援活動を終了します。',
  '彼氏に既読無視されて4日目。追いLINEするか悩んでる。',
  '一部のお客様において二重請求が発生しました。詳細ログを確認しています。',
  'ﾔﾊﾞｲ！１０％ＯＦＦ、残り５００円…（泣）\n\n　全角スペースと\tタブ。',
  '最高裁判所は本日、一審判決を支持する判断を示した。電力供給と人権侵害の問題。',
  'GPU性能が最高。TypeScriptで仕事、진짜 最高。친구랑 ラーメンを食べた。',
];

describe('plain-text invariance', () => {
  it.each([
    '',
    'hello world',
    'RTX4090',
    '1234',
    'ㅋㅋ',
    'ㅠㅠ',
    '→',
    '←',
    '★',
    '※',
    '©',
    '®',
    '™',
    'https://example.com',
    'mail@example.com',
    '2026/05/12（火）',
    'ｶﾞﾁでﾔﾊﾞｲ',
    '〜・…「」（）',
    'v2.4.1 · A → B ★ ※ © 2026',
    '의도적인   공백과\n\n빈 줄\r\n유지',
    '１０％ＯＦＦ、残り５００円',
    '♥ ➡ ‼ ⁉',
  ])('returns %j verbatim with removedCount 0', (text) => {
    const result = removeEmojipasta(text);
    expect(result.text).toBe(text);
    expect(result.removedCount).toBe(0);
    expect(result.restoredKeycaps).toBe(0);
    expect(result.charCount).toBe(splitGraphemes(text).length);
  });
});

describe('keycap and promo fullwidth digit restoration', () => {
  it('restores keycap sequences back to base characters', () => {
    expect(removeEmojipasta('1️⃣2️⃣3️⃣')).toEqual({
      text: '123',
      removedCount: 3,
      restoredKeycaps: 3,
      charCount: 3,
    });
    expect(removeEmojipasta('#️⃣*️⃣')).toEqual({
      text: '#*',
      removedCount: 2,
      restoredKeycaps: 2,
      charCount: 2,
    });
    expect(removeEmojipasta('1\u20E3')).toEqual({
      text: '1',
      removedCount: 1,
      restoredKeycaps: 1,
      charCount: 1,
    });
    expect(removeEmojipasta('초1️⃣회')).toMatchObject({
      text: '초1회',
      removedCount: 1,
      restoredKeycaps: 1,
    });
    expect(removeEmojipasta('번호 1️⃣ 선택')).toMatchObject({
      text: '번호 1 선택',
      removedCount: 1,
      restoredKeycaps: 1,
    });
  });

  it('restores fullwidth digits only inside ⚠️ ... ⚠️ promo wrappers', () => {
    expect(removeEmojipasta('⚠️ ３９８００원 ⚠️')).toMatchObject({
      text: '39800원',
      removedCount: 2,
    });
    expect(removeEmojipasta('⚠️ ５０００원 ⚠️')).toMatchObject({
      text: '5000원',
      removedCount: 2,
    });
    expect(removeEmojipasta('온열 담요 ⚠️ １９９００원 ⚠️,')).toMatchObject({
      text: '온열 담요 19900원,',
      removedCount: 2,
    });
    expect(removeEmojipasta('+⚠️ １５% ⚠️,')).toMatchObject({
      text: '+15%,',
      removedCount: 2,
    });
    expect(removeEmojipasta('⚠️ １００００ ⚠️mAh')).toMatchObject({
      text: '10000mAh',
      removedCount: 2,
    });
    expect(removeEmojipasta('체력 ⚠️ ５,２００ ⚠️')).toMatchObject({
      text: '체력 5,200',
      removedCount: 2,
    });
    expect(removeEmojipasta('[ ⚠️ ５０００원 ⚠️ ]')).toMatchObject({
      text: '[5000원]',
      removedCount: 2,
    });
    expect(removeEmojipasta('⚠️ ５０００원 ⚠️에')).toMatchObject({
      text: '5000원에',
      removedCount: 2,
    });
    // Intentional fullwidth digits outside ⚠️ ... ⚠️ stay fullwidth.
    expect(removeEmojipasta('１０％ＯＦＦ、残り５００円🔥')).toMatchObject({
      text: '１０％ＯＦＦ、残り５００円',
      removedCount: 1,
    });
    expect(removeEmojipasta('⚠️ ３９８００원')).toMatchObject({
      text: '３９８００원',
      removedCount: 1,
    });
  });
});

describe('punctuation emojis and alert wrappers', () => {
  it('strips punctuation emojis adjacent to existing ASCII/fullwidth ! or ?', () => {
    expect(removeEmojipasta('왜그래?❓❓')).toMatchObject({ text: '왜그래?', removedCount: 2 });
    expect(removeEmojipasta('진짜!❗')).toMatchObject({ text: '진짜!', removedCount: 1 });
    expect(removeEmojipasta('なぜだ？❓❓')).toMatchObject({ text: 'なぜだ？', removedCount: 2 });
    expect(removeEmojipasta('本当！‼️')).toMatchObject({ text: '本当！', removedCount: 1 });
    expect(removeEmojipasta('誰？❓。')).toMatchObject({ text: '誰？。', removedCount: 1 });
    expect(removeEmojipasta('진짜! ❗')).toMatchObject({ text: '진짜!', removedCount: 1 });
    expect(removeEmojipasta('진짜!🔥❗')).toMatchObject({ text: '진짜!', removedCount: 2 });
  });

  it('restores standalone punctuation emojis cleanly without spam duplication', () => {
    expect(removeEmojipasta('진짜❗')).toMatchObject({ text: '진짜!', removedCount: 1 });
    expect(removeEmojipasta('진짜❕')).toMatchObject({ text: '진짜!', removedCount: 1 });
    expect(removeEmojipasta('뭐야❓')).toMatchObject({ text: '뭐야?', removedCount: 1 });
    expect(removeEmojipasta('뭐야❔')).toMatchObject({ text: '뭐야?', removedCount: 1 });
    expect(removeEmojipasta('대박‼️')).toMatchObject({ text: '대박!!', removedCount: 1 });
    expect(removeEmojipasta('설마⁉️')).toMatchObject({ text: '설마!?', removedCount: 1 });
    expect(removeEmojipasta('진짜❗❗❗')).toMatchObject({ text: '진짜!', removedCount: 3 });
    expect(removeEmojipasta('뭐야❓❓❓')).toMatchObject({ text: '뭐야?', removedCount: 3 });
    expect(removeEmojipasta('대박‼️‼️')).toMatchObject({ text: '대박!!', removedCount: 2 });
    expect(removeEmojipasta('정말❓‼️')).toMatchObject({ text: '정말?!', removedCount: 2 });
  });

  it('strips alert emojis instead of turning them into punctuation', () => {
    expect(removeEmojipasta('🚨 속보 🚨')).toMatchObject({ text: '속보', removedCount: 2 });
    expect(removeEmojipasta('🚨 긴급 🚨')).toMatchObject({ text: '긴급', removedCount: 2 });
    expect(removeEmojipasta('⚠️ 경고 ⚠️')).toMatchObject({ text: '경고', removedCount: 2 });
    expect(removeEmojipasta('[ 🚨 속보 🚨 ]')).toMatchObject({ text: '[속보]', removedCount: 2 });
    expect(removeEmojipasta('[🚨속보🚨]')).toMatchObject({ text: '[속보]', removedCount: 2 });
  });
});

describe('whitespace cleanup and complex Unicode clusters', () => {
  it('rejoins word-internal emojis without adding spaces', () => {
    expect(removeEmojipasta('게이🌈트웨이').text).toBe('게이트웨이');
    expect(removeEmojipasta('안녕👋하세요').text).toBe('안녕하세요');
    expect(removeEmojipasta('사과🙇드립니다').text).toBe('사과드립니다');
  });

  it('collapses spaces only around removed emojis and trims punctuation gaps', () => {
    expect(removeEmojipasta('오늘 📅 회의가 📊 길어서').text).toBe('오늘 회의가 길어서');
    expect(removeEmojipasta('오늘 📅 비 ☔').text).toBe('오늘 비');
    expect(removeEmojipasta('끝났어 🔥!').text).toBe('끝났어!');
    expect(removeEmojipasta('終わりました 🙇。').text).toBe('終わりました。');
    expect(removeEmojipasta('努めます🙇。').text).toBe('努めます。');
    expect(removeEmojipasta('  들여쓰기 😂이미 있음').text).toBe('  들여쓰기 이미 있음');
    expect(removeEmojipasta('특가 💰❗').text).toBe('특가!');
  });

  it('strips ZWJ, flags, skin tones, tag flags, FE0F pictographs, and orphan joiners', () => {
    const complex =
      '가족👨‍👩‍👧‍👦 불꽃❤️‍🔥 코딩👩🏽‍💻 국기🇰🇷🇯🇵 피부👍🏽 깃발🏴🏴󠁧󠁢󠁥󠁮󠁧󠁿 기호❤️✨☀️☠️☑️✔️✖️➡️⬇️⬆️↗️↘️⭐⭕❌♨️♻️⚠️⚔️⚖️⚙️⏰❄️☔☕✈️✉️✂️✏️❣️Ⓜ️ℹ️🅰️🅱️🅾️🅿️끝';
    expect(removeEmojipasta(complex).text).toBe('가족 불꽃 코딩 국기 피부 깃발 기호끝');

    const withOrphans = '안녕\u200D🔥\uFE0F\u200D\u20E3하세요';
    expect(removeEmojipasta(withOrphans).text).toBe('안녕하세요');
    expect(removeEmojipasta('©️®️™️').text).toBe('');
    expect(removeEmojipasta('©®™').text).toBe('©®™');
    expect(removeEmojipasta('ｶﾞﾁでﾔﾊﾞｲ🔥').text).toBe('ｶﾞﾁでﾔﾊﾞｲ');
  });

  it('preserves intentional newlines and drops emoji-only lines cleanly', () => {
    expect(removeEmojipasta('line1\n🔥🔥🔥\nline2').text).toBe('line1\nline2');
    expect(removeEmojipasta('line1\n\n🔥🔥🔥\n\nline2').text).toBe('line1\n\nline2');
    expect(removeEmojipasta('🔥🔥🔥\nline1').text).toBe('line1');
    expect(removeEmojipasta('line1\n🔥🔥🔥').text).toBe('line1');
    expect(removeEmojipasta('line1 🔥\n\nline2 🎉').text).toBe('line1\n\nline2');
    expect(removeEmojipasta('line1 🔥\r\nline2 🎉').text).toBe('line1\r\nline2');
    expect(removeEmojipasta('🔥🔥🔥').text).toBe('');
    expect(removeEmojipasta('line1 🔥\n\n\nline2').text).toBe('line1\n\n\nline2');
  });
});

describe('full round-trip sweep', () => {
  it('cleans all 480 Korean golden outputs with zero loss and strict pass-2 idempotency', () => {
    expect(KO_GOLDENS).toHaveLength(480);
    for (const entry of KO_GOLDENS) {
      assertCleanRoundTrip(
        entry.input,
        entry.output,
        `ko-golden ${entry.style}/${entry.seed}: ${entry.input.slice(0, 20)}`,
        { language: 'ko' }
      );
    }
  });

  it('cleans generated Japanese corpus outputs across styles and seeds', () => {
    const styles = ['auto', 'madness', 'hype', 'mild'] as const;
    const seeds = [1, 7, 42026] as const;
    for (const text of JA_CORPUS) {
      for (const style of styles) {
        for (const seed of seeds) {
          const generated = transformText(text, { language: 'ja', style, seed }).text;
          assertCleanRoundTrip(
            text,
            generated,
            `ja-corpus ${style}/${seed}: ${text.slice(0, 20)}`,
            { language: 'ja' }
          );
        }
      }
    }
  });

  it('cleans all 80 inline synthetic KO/JA samples (40 KO + 40 JA) across seeds', () => {
    expect(KO_INLINE_SAMPLES_40).toHaveLength(40);
    expect(JA_INLINE_SAMPLES_40).toHaveLength(40);
    for (const text of KO_INLINE_SAMPLES_40) {
      for (const seed of [1, 42026]) {
        const generated = transformText(text, { language: 'ko', seed }).text;
        assertCleanRoundTrip(text, generated, `ko-inline/${seed}: ${text.slice(0, 20)}`, {
          language: 'ko',
        });
      }
    }
    for (const text of JA_INLINE_SAMPLES_40) {
      for (const seed of [1, 42026]) {
        const generated = transformText(text, { language: 'ja', seed }).text;
        assertCleanRoundTrip(text, generated, `ja-inline/${seed}: ${text.slice(0, 20)}`, {
          language: 'ja',
        });
      }
    }
  });
});

describe('Astra review regressions', () => {
  const expectIdempotent = (input: string, expected: Partial<ReturnType<typeof removeEmojipasta>>) => {
    const pass1 = removeEmojipasta(input);
    expect(pass1, `pass1 for ${JSON.stringify(input)}`).toMatchObject(expected);
    const pass2 = removeEmojipasta(pass1.text);
    expect(pass2, `pass2 for ${JSON.stringify(input)}`).toEqual({
      text: pass1.text,
      removedCount: 0,
      restoredKeycaps: 0,
      charCount: pass1.charCount,
    });
  };

  it('preserves half-width and combining voicing marks glued onto stripped emojis', () => {
    expectIdempotent('ｶ🔥ﾞﾁ', { text: 'ｶﾞﾁ', removedCount: 1 });
    expectIdempotent('ﾊ🔥ﾟ', { text: 'ﾊﾟ', removedCount: 1 });
    expectIdempotent('か🔥\u3099', { text: 'か\u3099', removedCount: 1 });
    expectIdempotent('🏴󠁧󠁢󠁥󠁮󠁧󠁿ﾞ', { text: 'ﾞ', removedCount: 1 });
    expectIdempotent('1️⃣ﾞ', { text: '1ﾞ', removedCount: 1, restoredKeycaps: 1 });
  });

  it('preserves non-emoji base characters before stray skin-tone modifiers while stripping emoji clusters', () => {
    expectIdempotent('한🏿글', { text: '한글', removedCount: 1 });
    expectIdempotent('a🏽', { text: 'a', removedCount: 1 });
    expectIdempotent('한\uFE0F🏿글', { text: '한글', removedCount: 1 });
    expectIdempotent('a\u200D🏽', { text: 'a', removedCount: 1 });
    expectIdempotent('©🏽', { text: '©', removedCount: 1 });
    expectIdempotent('👍🏽', { text: '', removedCount: 1 });
    expectIdempotent('☝🏽', { text: '', removedCount: 1 });
    expectIdempotent('👩🏽‍💻', { text: '', removedCount: 1 });
    expectIdempotent('1️⃣🏽', { text: '1', removedCount: 2, restoredKeycaps: 1 });
  });

  it('restores keycaps joined with ZWJ and emojis in pass 1 with strict pass-2 idempotency', () => {
    expectIdempotent('1️⃣\u200D🔥', { text: '1', removedCount: 2, restoredKeycaps: 1 });
    expectIdempotent('1\u20E3\u200D🔥', { text: '1', removedCount: 2, restoredKeycaps: 1 });
    expectIdempotent('1️⃣\u200D❗', { text: '1!', removedCount: 2, restoredKeycaps: 1 });
    expectIdempotent('1️⃣\u200D2️⃣', { text: '12', removedCount: 2, restoredKeycaps: 2 });
    expectIdempotent('🔥\u200D1️⃣', { text: '1', removedCount: 2, restoredKeycaps: 1 });
    expectIdempotent('a\u200D1️⃣', { text: 'a1', removedCount: 1, restoredKeycaps: 1 });
  });

  it('cleans fullwidth U+3000 spaces at removal boundaries while preserving untouched U+3000', () => {
    expectIdempotent('終わり　🔥。', { text: '終わり。', removedCount: 1 });
    expectIdempotent('line1\n　🔥　\nline2', { text: 'line1\nline2', removedCount: 1 });
    expectIdempotent('　🔥　', { text: '', removedCount: 1 });
    expectIdempotent('今日　🔥　会議', { text: '今日　会議', removedCount: 1 });
    expectIdempotent('朝\r\n\r\n夜　です', { text: '朝\r\n\r\n夜　です', removedCount: 0 });
    expectIdempotent('　全角スペースと\tタブ。牛丼👍🏽', {
      text: '　全角スペースと\tタブ。牛丼',
      removedCount: 1,
    });
  });

  it('detects existing punctuation across intervening spaces and removed emojis', () => {
    expectIdempotent('진짜! 🔥 ❗', { text: '진짜!', removedCount: 2 });
    expectIdempotent('진짜! 🔥 ❗ 대박', { text: '진짜! 대박', removedCount: 2 });
    expectIdempotent('왜그래? 🔥 ❓❓', { text: '왜그래?', removedCount: 3 });
    expectIdempotent('진짜 ❗ 🔥 !', { text: '진짜!', removedCount: 2 });
    expectIdempotent('진짜? 대박 🔥 ❗', { text: '진짜? 대박!', removedCount: 2 });
  });
});

describe('real-world meme hardening (homophone keycaps, punctuation spacing, semantic question)', () => {
  const expectIdempotent = (
    input: string,
    expected: Partial<ReturnType<typeof removeEmojipasta>>,
    options?: { language?: 'ko' | 'ja' }
  ) => {
    const pass1 = removeEmojipasta(input, options);
    expect(pass1, `pass1 for ${JSON.stringify(input)}`).toMatchObject(expected);
    const pass2 = removeEmojipasta(pass1.text, options);
    expect(pass2, `pass2 for ${JSON.stringify(input)}`).toEqual({
      text: pass1.text,
      removedCount: 0,
      restoredKeycaps: 0,
      charCount: pass1.charCount,
    });
  };

  it('strips standalone homophone pun keycaps without incrementing restoredKeycaps', () => {
    const cases: readonly [string, string, number][] = [
      ['원1️⃣집행', '원집행', 1],
      ['한1️⃣참', '한참', 1],
      ['한1️⃣차례', '한차례', 1],
      ['단1️⃣하나', '단하나', 1],
      ['일1️⃣찍', '일찍', 1],
      ['사4️⃣이2️⃣에', '사이에', 2],
      ['이2️⃣세계', '이세계', 1],
      ['이2️⃣세🌍계', '이세계', 2],
      ['이2️⃣세상', '이세상', 1],
      ['이2️⃣세포', '이세포', 1],
      ['이2️⃣세트', '이세트', 1],
      ['이2️⃣세력', '이세력', 1],
      ['이2️⃣꿈', '이꿈', 1],
      ['네4️⃣앞에', '네앞에', 1],
      ['네4️⃣게', '네게', 1],
      ['사4️⃣실', '사실', 1],
      ['사4️⃣람', '사람', 1],
      ['사4️⃣용', '사용', 1],
      ['각오5️⃣하고', '각오하고', 1],
      ['구9️⃣속', '구속', 1],
      ['제일1️⃣', '제일', 1],
      ['종🔔일1️⃣', '종일', 2],
      ['종🔔일1️⃣반', '종일반', 2],
      ['별⭐일1️⃣', '별일', 2],
      ['오5️⃣해🌞', '오해', 2],
      ['사4️⃣용🐲불가', '사용불가', 2],
      ['이2️⃣해', '이해', 1],
      ['이2️⃣유', '이유', 1],
      ['삼3️⃣겹살', '삼겹살', 1],
      ['육6️⃣회', '육회', 1],
      ['칠7️⃣전팔8️⃣기', '칠전팔기', 2],
      ['팔8️⃣자', '팔자', 1],
      ['구9️⃣경', '구경', 1],
      ['영0️⃣원', '영원', 1],
      ['공0️⃣감', '공감', 1],
      ['제로0️⃣콜라', '제로콜라', 1],
      ['제🔥로0️⃣콜라', '제로콜라', 2],
      ['일📅1️⃣찍', '일찍', 2],
      ['일1️⃣단', '일단', 1],
      ['일1️⃣부', '일부', 1],
      ['일1️⃣반', '일반', 1],
      ['일1️⃣상', '일상', 1],
      ['일1️⃣생', '일생', 1],
      ['일1️⃣정', '일정', 1],
      ['일1️⃣시', '일시', 1],
      ['사4️⃣랑', '사랑', 1],
      ['사4️⃣건', '사건', 1],
      ['사4️⃣고', '사고', 1],
      ['사4️⃣회', '사회', 1],
      ['오5️⃣하', '오하', 1],
      ['오5️⃣늘', '오늘', 1],
      ['오5️⃣랜', '오랜', 1],
      ['오5️⃣직', '오직', 1],
      ['오5️⃣류', '오류', 1],
      ['구9️⃣분', '구분', 1],
      ['구9️⃣조', '구조', 1],
      ['구9️⃣역', '구역', 1],
      ['구9️⃣매', '구매', 1],
      ['이2️⃣야', '이야', 1],
      ['이2️⃣름', '이름', 1],
      ['한1️⃣명', '한명', 1],
      ['두2️⃣개', '두개', 1],
      ['사4️⃣장님', '사장님', 1],
      ['한1️⃣장', '한장', 1],
      ['일🔥1️⃣🔥찍', '일찍', 3],
      ['일1️⃣\u200D🔥찍', '일찍', 2],
    ];
    for (const [input, text, removedCount] of cases) {
      expectIdempotent(input, { text, removedCount, restoredKeycaps: 0 });
    }
  });

  it('keeps genuine numeric, adjacent, and counter-required keycap restorations intact', () => {
    const cases: readonly [string, string, number][] = [
      ['1️⃣2️⃣3️⃣', '123', 3],
      ['3️⃣0️⃣분', '30분', 2],
      ['5️⃣0️⃣0️⃣0️⃣원', '5000원', 4],
      ['2️⃣0️⃣2️⃣6️⃣년', '2026년', 4],
      ['2026️⃣', '2026', 1],
      ['1️⃣00', '100', 1],
      ['제1️⃣장', '제1장', 1],
      ['중블 1️⃣열', '중블 1열', 1],
      ['레벨 5️⃣', '레벨 5', 1],
      ['TOP 3️⃣', 'TOP 3', 1],
      ['총 4️⃣명', '총 4명', 1],
      ['1️⃣위', '1위', 1],
      ['#️⃣', '#', 1],
      ['*️⃣', '*', 1],
      ['도로0️⃣', '도로0', 1],
      ['단1️⃣명', '단1명', 1],
      ['사4️⃣원', '사4원', 1],
      ['할인이2️⃣%', '할인이2%', 1],
      ['매일1️⃣회', '매일1회', 1],
      ['나이2️⃣세', '나이2세', 1],
      ['만두2️⃣개', '만두2개', 1],
      ['제한1️⃣명', '제한1명', 1],
      ['내일1️⃣시', '내일1시', 1],
      ['매일1️⃣회입니다', '매일1회입니다', 1],
      ['단1️⃣명과', '단1명과', 1],
      ['단1️⃣명이에요', '단1명이에요', 1],
      ['매일1️⃣회예요', '매일1회예요', 1],
      ['단1️⃣명이죠', '단1명이죠', 1],
      ['매일1️⃣회씩만', '매일1회씩만', 1],
      ['내일1️⃣시부터는', '내일1시부터는', 1],
      ['내일1️⃣시까지는', '내일1시까지는', 1],
      ['단1️⃣명만은', '단1명만은', 1],
      ['단1️⃣명이라도', '단1명이라도', 1],
      ['매일1️⃣회라서', '매일1회라서', 1],
      ['내일1️⃣시30분', '내일1시30분', 1],
      ['내일1️⃣시30분부터', '내일1시30분부터', 1],
      ['내일1️⃣시반', '내일1시반', 1],
      ['길이2️⃣m', '길이2m', 1],
      ['길이2️⃣m입니다', '길이2m입니다', 1],
      ['단1️⃣장', '단1장', 1],
    ];
    for (const [input, text, count] of cases) {
      expectIdempotent(input, { text, removedCount: count, restoredKeycaps: count });
    }
    expectIdempotent('길이2️⃣🔥0️⃣cm', { text: '길이20cm', removedCount: 3, restoredKeycaps: 2 });
    expectIdempotent('길이2️⃣🔥00cm', { text: '길이200cm', removedCount: 2, restoredKeycaps: 1 });
    expectIdempotent('제일1️⃣ 2️⃣번', { text: '제일 2번', removedCount: 2, restoredKeycaps: 1 });
  });

  it('preserves or inserts single spaces after restored sentence-ending punctuation emojis', () => {
    expectIdempotent('소🐂탕🍲시🕐작 ‼️ 액션🎬원1️⃣집🏠행🚶 ‼️', {
      text: '소탕시작!! 액션원집행!!',
      removedCount: 9,
      restoredKeycaps: 0,
    });
    expectIdempotent('시🕐작 ‼️ 액션', { text: '시작!! 액션', removedCount: 2 });
    expectIdempotent('시🕐작‼️액션', { text: '시작!! 액션', removedCount: 2 });
    expectIdempotent('시🕐작‼️🔥액션', { text: '시작!! 액션', removedCount: 3 });
    expectIdempotent('있지 ❓ 난 🥚', { text: '있지? 난', removedCount: 2 });
    expectIdempotent('있지❓난', { text: '있지? 난', removedCount: 1 });
    expectIdempotent('됐다 ‼️ 엘리오', { text: '됐다!! 엘리오', removedCount: 1 });
    expectIdempotent('됐다‼️엘리오', { text: '됐다!! 엘리오', removedCount: 1 });
    expectIdempotent('진짜❗Hello', { text: '진짜! Hello', removedCount: 1 });
    expectIdempotent('끝‼️', { text: '끝!!', removedCount: 1 });
    expectIdempotent('끝‼️\n다음', { text: '끝!!\n다음', removedCount: 1 });
    expectIdempotent('"됐다‼️"', { text: '"됐다!!"', removedCount: 1 });
    expectIdempotent('(됐다‼️)', { text: '(됐다!!)', removedCount: 1 });
    expectIdempotent('[됐다‼️]', { text: '[됐다!!]', removedCount: 1 });
    expectIdempotent('{됐다‼️}', { text: '{됐다!!}', removedCount: 1 });
    expectIdempotent('됐다‼️.', { text: '됐다!!.', removedCount: 1 });
    expectIdempotent('됐다‼️,', { text: '됐다!!,', removedCount: 1 });
    expectIdempotent('됐다 ‼️.', { text: '됐다!!.', removedCount: 1 });
    expectIdempotent('했다 ‼️ "인용문"', { text: '했다!! "인용문"', removedCount: 1 });
    expectIdempotent(
      '推しが最高‼️今日も頑張る',
      { text: '推しが最高!!今日も頑張る', removedCount: 1 },
      { language: 'ja' }
    );
    expectIdempotent(
      '最高‼️AI最高',
      { text: '最高!!AI最高', removedCount: 1 },
      { language: 'ja' }
    );
  });

  it('strips mid-word semantic question emojis while preserving genuine questions', () => {
    expectIdempotent('나🤖도모르 ❓ 게🦀', { text: '나도모르게', removedCount: 3 });
    expectIdempotent('나도모르❓게', { text: '나도모르게', removedCount: 1 });
    expectIdempotent('나도 모르 ❓ 고 있었어', { text: '나도 모르고 있었어', removedCount: 1 });
    expectIdempotent('모르❔겠어', { text: '모르겠어', removedCount: 1 });
    expectIdempotent('모르❓는', { text: '모르는', removedCount: 1 });
    expectIdempotent('모르❓면', { text: '모르면', removedCount: 1 });
    expectIdempotent('모르❓지', { text: '모르지', removedCount: 1 });
    expectIdempotent('모르❓다', { text: '모르다', removedCount: 1 });
    expectIdempotent('모르❓는데', { text: '모르는데', removedCount: 1 });
    expectIdempotent('모르❓지만', { text: '모르지만', removedCount: 1 });
    expectIdempotent('모르❓더라도', { text: '모르더라도', removedCount: 1 });
    expectIdempotent('몰라 ❓ 서', { text: '몰라서', removedCount: 1 });
    expectIdempotent('몰라❓도', { text: '몰라도', removedCount: 1 });
    expectIdempotent('몰라❓요', { text: '몰라요', removedCount: 1 });

    expectIdempotent('있지❓ 난', { text: '있지? 난', removedCount: 1 });
    expectIdempotent('왜그래❓', { text: '왜그래?', removedCount: 1 });
    expectIdempotent('뭐야❓', { text: '뭐야?', removedCount: 1 });
    expectIdempotent('정말❓', { text: '정말?', removedCount: 1 });
    expectIdempotent('진짜 몰라❓', { text: '진짜 몰라?', removedCount: 1 });
    expectIdempotent('너 진짜 몰라 ❓ 요새 다 알아', {
      text: '너 진짜 몰라? 요새 다 알아',
      removedCount: 1,
    });
    expectIdempotent('너 진짜 몰라 ❓ 도대체 왜', {
      text: '너 진짜 몰라? 도대체 왜',
      removedCount: 1,
    });
    expectIdempotent('왜 모르❓ 나도 몰라', { text: '왜 모르? 나도 몰라', removedCount: 1 });
    expectIdempotent('모르❔ 지금 뭐 해', { text: '모르? 지금 뭐 해', removedCount: 1 });
    expectIdempotent('왜 모르❓ 다시 말해봐', { text: '왜 모르? 다시 말해봐', removedCount: 1 });
    expectIdempotent('모르❓는구나', { text: '모르는구나', removedCount: 1 });
    expectIdempotent('모르❓겠어', { text: '모르겠어', removedCount: 1 });
    expectIdempotent('나도 모르 ❓ 겠어', { text: '나도 모르겠어', removedCount: 1 });
  });

  it('cleans a combined synthetic meme message across all three rules idempotently', () => {
    const input =
      '단1️⃣하나의 사4️⃣이2️⃣에 각오5️⃣하고 원1️⃣집행 시🕐작 ‼️ 나🤖도모르 ❓ 게🦀 이2️⃣세계로 갔다‼️엘리오 총 4️⃣명과 3️⃣0️⃣분 대기';
    expectIdempotent(input, {
      text: '단하나의 사이에 각오하고 원집행 시작!! 나도모르게 이세계로 갔다!! 엘리오 총 4명과 30분 대기',
      removedCount: 15,
      restoredKeycaps: 3,
    });
  });
});
