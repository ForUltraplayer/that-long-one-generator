/**
 * @file src/engine/__tests__/transformer.test.ts
 * @brief Unit tests covering auto style/theme detection, Section 7.1 checks, Section 7.2 false-positive regressions, morphology, and custom rules.
 */
import { describe, expect, it } from 'vitest';
import {
  countTextStats,
  hangulOnly,
  hasPastTenseBatchim,
  measureMemeMetrics,
  stripKoreanSuffix,
} from '../koreanMorph';
import { analyzeInput, transformText } from '../transformer';

const MYSTERY_MONOLOGUE =
  '이번 사건의 진실과 증거를 추리해 보니, 범인이 배신을 꾸민 이유가 분명해졌어요! 저 인간이 대체 뭘 노린 걸까요? 돈? 권력? 아니면 개미처럼 작은 단서라도 숨기려 했던 걸까요? 제가 또 사람을 잘못 믿었네요! 나는 포기하지 않아요! 잘못된 선택을 벌해 줄 차례에요! 이제야 이해해 깨달았어야 했어요! 빠져나갈 어림도 없어요! 지옥 끝에서라도 다시 만나죠!';
const NIGHT_PROMO =
  '어둠 속 박쥐와 송곳니 테마 전시가 유폐된 방에서 열립니다! 39800원 한정 판매가 체험 키트를 추천하오. 굳게 닫힌 방문을 열고 초1회 특전 모조피와 흡혈 이벤트를 즐겨 보시오.';
const WORKER_ROUTINE =
  '평범한 회사원으로 매일 아침 8시에 출근해서 업무와 회의를 마치고 밤 11시에는 잠자리에 든다. 나이 33세에도 매일 8시간씩 수면을 챙기고 조용하게 건강진단을 받으며 평온하게 산다. 덕분에 피로도 적고 이상이 없다고 하더군.';
const VILLAIN_MONOLOGUE =
  '어리석은 너희를 심판할 시간이 왔다. 이 세계를 파멸로 이끌고 복수를 끝내겠다. 그러니 무릎을 꿇어라. 하지만 기억해라. 우리 계획은 절대 흔들리지 않는다.';
const GANGSTER_MONOLOGUE =
  '형님, 이 구역 조직의 의리를 이렇게 무너뜨리면 안 되지 않습니까? 약속을 깨고 도망치면 그때는 나도 진짜 깡패처럼 끝까지 찾아간다. 젊은 친구, 선 넘지 말고 신사답게 똑바로 행동해.';
const FAN_PRAISE = '언니 오늘 무대 진짜 미쳤어요! 최애 비주얼 레전드고 심장이 너무 빨리 뛰어요.';
const FRESH_EVERYDAY =
  '엘리베이터가 고장나서 8층까지 계단으로 걸어 올라왔더니 다리가 떨리고 숨이 턱까지 차오르더라. 정말 어이가 없네.';
const POLITICAL_SPEECH =
  '뉴욕주 몬시의 유대인 커뮤니티와 그 주변 이웃들은, 우리 역사적인 2024년 대선 캠페인에서 매우 많은 수로 나를 지지했습니다. 엄청난 지지! 오늘, 전국의 시선이 다시 뉴욕에 쏠려 있습니다! 마이크 로들러 하원의원은 유대인 커뮤니티에게 훌륭한 친구이자 반유대주의에 맞선 강력한 지도자였습니다. 그는 가장 중요한 순간에 커뮤니티와 함께 서서 증오에 맞서 목소리를 높였고, 종교적 자유와 학교 선택권을 지키기 위해 나섰습니다! 마이크는 자신의 유권자들, 우리 국가, 그리고 유대인들을 위해 끊임없이 일해왔습니다. 그는 강력한 지도력의 중요성을 이해하며, 우리 커뮤니티를 보호하고 그가 대표하는 사람들을 위해 진짜 결과를 가져오는 데 힘써왔습니다. 공공 서비스에 대한 그의 헌신과 자신이 믿는 가치를 지키기 위해 나서는 그의 태도는 엄청난 변화를 만들어냈습니다. 그런 헌신은 결코 당연하게 여겨져서는 안 됩니다! 여러분의 주 상원의원 빌 웨버와 함께 일하며, 마이크는 여러분의 목소리가 되어 여러분과 여러분의 가족을 위해 계속 싸울 것입니다! 모든 투표가 중요합니다. 오늘 여러분의 목소리를 내세요. 의회를 위해 마이크 로들러에게 투표하세요 — 그는 절대 여러분을 실망시키지 않을 것입니다! 도널드 J. 트럼프 대통령';
const LUNCH_TEXT =
  '점심에 김치찌개를 먹었는데 생각보다 너무 짜서 물만 계속 마셨어. 다음에는 그냥 돈까스를 먹어야겠다.';
const OFFICE_SLEEP_TEXT =
  '오늘도 회사에서 회의만 세 시간 하다가 퇴근했는데 너무 졸려서 바로 침대에 누웠다. 내일 아침 일찍 출근해야 하는데 큰일이다.';
const RAINY_READ_TEXT =
  '비 오는 주말 오후에 카페 창가에 앉아서 따뜻한 라떼를 마시며 소설책을 읽었다. 조용하고 평온한 시간이었다.';
const LOST_GAME_TEXT =
  '랭크 게임 세 판 연속으로 져서 멘탈이 완전히 나갔다. 팀원들이 계속 트롤해서 진짜 억울하고 열받는다.';

function countGrapheme(text: string, target: string): number {
  const seg = new Intl.Segmenter('ko', { granularity: 'grapheme' });
  let count = 0;
  for (const part of seg.segment(text)) {
    if (part.segment === target) {
      count += 1;
    }
  }
  return count;
}

function normalizeDigits(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 0xff10))
    .replace(/([0-9])\uFE0F?\u20E3/g, '$1')
    .replace(/[^0-9]/g, '');
}

describe('auto style and theme detection', () => {
  it('classifies diverse inputs automatically without user presets', () => {
    expect(analyzeInput(MYSTERY_MONOLOGUE)).toMatchObject({ style: 'madness', theme: { id: 'detective' }, persona: '🕵️' });
    expect(analyzeInput(NIGHT_PROMO)).toMatchObject({ style: 'promo', theme: { id: 'vampire' }, persona: '🧛‍♂️' });
    expect(analyzeInput(WORKER_ROUTINE)).toMatchObject({ style: 'madness', theme: { id: 'worker' }, persona: '👔' });
    expect(analyzeInput(VILLAIN_MONOLOGUE)).toMatchObject({ style: 'madness', theme: { id: 'villain' }, persona: '😈' });
    expect(analyzeInput(GANGSTER_MONOLOGUE)).toMatchObject({ style: 'madness', theme: { id: 'gangster' }, persona: '🕶️' });
    expect(analyzeInput(FAN_PRAISE)).toMatchObject({ style: 'hype', theme: { id: 'fan' }, persona: '💖' });
    expect(analyzeInput(FRESH_EVERYDAY)).toMatchObject({ style: 'madness', theme: { id: 'fallback' }, persona: '🗿' });
  });
});

describe('Section 7.1 acceptance checks', () => {
  const allTexts = [
    MYSTERY_MONOLOGUE,
    NIGHT_PROMO,
    WORKER_ROUTINE,
    VILLAIN_MONOLOGUE,
    GANGSTER_MONOLOGUE,
    FAN_PRAISE,
    FRESH_EVERYDAY,
    `${NIGHT_PROMO}\n긴급 마감임박 50% 할인 특가!`,
  ];

  it('preserves Hangul syllables verbatim across styles and multiple seeds', () => {
    const seeds = [1, 42, 42026, 99999];
    for (const text of allTexts) {
      const expected = hangulOnly(text);
      for (const seed of seeds) {
        expect(hangulOnly(transformText(text, { seed }).text)).toBe(expected);
        expect(hangulOnly(transformText(text, { style: 'madness', seed }).text)).toBe(expected);
        expect(hangulOnly(transformText(text, { style: 'promo', seed }).text)).toBe(expected);
        expect(hangulOnly(transformText(text, { style: 'hype', seed }).text)).toBe(expected);
        expect(hangulOnly(transformText(text, { style: 'mild', seed }).text)).toBe(expected);
      }
    }
  });

  it('preserves digits when puns are off and fullwidth digits are normalized', () => {
    const digitTexts = [WORKER_ROUTINE, NIGHT_PROMO, '33세 8시 11시 39800원 50%'];
    for (const text of digitTexts) {
      const expected = normalizeDigits(text);
      const promoOut = transformText(text, { style: 'promo', enablePuns: false, seed: 42026 }).text;
      const madOut = transformText(text, { style: 'madness', enablePuns: false, seed: 42026 }).text;
      expect(normalizeDigits(promoOut)).toBe(expected);
      expect(normalizeDigits(madOut)).toBe(expected);
    }
  });

  it('is deterministic for identical seeds and varies across different seeds', () => {
    const a1 = transformText(MYSTERY_MONOLOGUE, { seed: 12345 });
    const a2 = transformText(MYSTERY_MONOLOGUE, { seed: 12345 });
    expect(a1.text).toBe(a2.text);

    const variants = new Set(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => transformText(MYSTERY_MONOLOGUE, { seed }).text)
    );
    expect(variants.size).toBeGreaterThan(1);
  });

  it('scales density monotonically at 25 < 50 < 75 < 100% with no jump at 70%', () => {
    for (const text of [WORKER_ROUTINE, VILLAIN_MONOLOGUE, GANGSTER_MONOLOGUE]) {
      for (const style of ['madness', 'promo'] as const) {
        const d25 = measureMemeMetrics(transformText(text, { style, density: 25, seed: 42026 }).text).emojiPer10Syllables;
        const d50 = measureMemeMetrics(transformText(text, { style, density: 50, seed: 42026 }).text).emojiPer10Syllables;
        const d75 = measureMemeMetrics(transformText(text, { style, density: 75, seed: 42026 }).text).emojiPer10Syllables;
        const d100 = measureMemeMetrics(transformText(text, { style, density: 100, seed: 42026 }).text).emojiPer10Syllables;

        expect(d25).toBeLessThan(d50);
        expect(d50).toBeLessThan(d75);
        expect(d75).toBeLessThan(d100);
      }

      const d69 = measureMemeMetrics(transformText(text, { style: 'madness', density: 69, seed: 42026 }).text).emojiPer10Syllables;
      const d70 = measureMemeMetrics(transformText(text, { style: 'madness', density: 70, seed: 42026 }).text).emojiPer10Syllables;
      expect(Math.abs(d70 - d69)).toBeLessThanOrEqual(0.5);
    }
  });

  it('keeps auto madness density within the upper limit without filler spam', () => {
    for (const text of [WORKER_ROUTINE, VILLAIN_MONOLOGUE, GANGSTER_MONOLOGUE, MYSTERY_MONOLOGUE, FRESH_EVERYDAY]) {
      const result = transformText(text, { seed: 42026 });
      const metrics = measureMemeMetrics(result.text);
      expect(result.stats.detectedStyle).toBe('madness');
      expect(metrics.emojiPer10Syllables).toBeLessThanOrEqual(5.5);
      expect(metrics.emojiPer10Syllables).toBeGreaterThanOrEqual(2.0);
    }
  });

  it('returns text unchanged at density 0%', () => {
    const zero = transformText(WORKER_ROUTINE, { density: 0, seed: 42026 });
    expect(zero.text).toBe(WORKER_ROUTINE);
    expect(zero.stats.emojiCount).toBe(countTextStats(WORKER_ROUTINE).emojiCount);
  });
});

describe('auto-mode styles: detective, vampire promo, and fan hype', () => {
  it('renders detective madness puns, persona anchors, and semantic hits', () => {
    const result = transformText(MYSTERY_MONOLOGUE, { seed: 42026 });
    expect(result.text).toContain('이2️⃣유');
    expect(result.text).toContain('벌🐝해');
    expect(result.text).toContain('차🚗례');
    expect(result.text).toContain('이해🌞🌞');
    expect(result.text).toContain('깨💔달🌕');
    expect(result.text).toContain('어림➕➖');
    expect(result.text).toContain('만👋나');
    expect(result.text).toContain('했🌞어요');
    expect(result.text).toContain('잘❌못');
    expect(result.text).toMatch(/배신(?:🔪|🔪💔)/u);
    expect(result.text).toMatch(/지옥(?:🔥🔥🔥🔥|🔥😈🔥)/u);
    expect(result.text).toContain('개미🐜');
    expect(result.text).toMatch(/돈(?:💰|💸)/u);
    expect(result.text).toMatch(/권력(?:✊|👑)/u);
    expect(result.text).toContain('진실🔍');
    expect(result.text).toContain('제🕵️가');
    expect(result.text).toContain('나🕵️는');
    expect(result.text).not.toContain('저🕵️ 인간');
    expect(result.text).not.toContain('인간이2️⃣');
    expect(result.text).toContain('없⛔');
  });

  it('renders vampire promo spacing, fullwidth price brackets, keycap, opener/closer, and alert sirens', () => {
    const result = transformText(NIGHT_PROMO, { seed: 42026 });
    expect(result.stats.detectedStyle).toBe('promo');
    expect(result.text.startsWith('👻 ')).toBe(true);
    expect(result.text).toContain('⚠️ ３９８００원 ⚠️');
    expect(result.text).toContain('초1️⃣회');
    expect(result.text).toContain('🧛‍♂️');
    expect(result.text).toMatch(/(?:⚰️|⛓️)/u);
    expect(result.text).toContain('🚪');
    expect(result.text).toContain('🩸');

    const alertOut = transformText('긴급 마감임박 39800원 특가 한정 판매가', { seed: 42026 });
    expect(alertOut.stats.detectedStyle).toBe('promo');
    expect(alertOut.text).toContain('🚨 긴급 🚨');
    expect(alertOut.text).toContain('🚨 마감임박 🚨');
  });

  it('renders hype style with stacked emojis at word ends', () => {
    const result = transformText(FAN_PRAISE, { seed: 42026 });
    expect(result.stats.detectedStyle).toBe('hype');
    expect(result.text).toContain('‼️‼️');
    expect(result.text).toMatch(/([\p{Extended_Pictographic}])\1/u);
    const metrics = measureMemeMetrics(result.text);
    expect(metrics.emojiPer10Syllables).toBeGreaterThanOrEqual(2.5);
  });
});

describe('P0-2/P0-3 coverage, morphology, and tokenizer fixes', () => {
  it('hits all 5 previously missed compound/everyday words', () => {
    const out = transformText(
      '회사원으로 살아가며 잠자리에 들고 별장지대에 가서 건강진단에서도 스트레칭으로 버틴다.',
      { seed: 42026 }
    ).text;
    expect(out).toMatch(/회사원(?:👔|💼)/u);
    expect(out).toMatch(/잠자리(?:🛏️|😴)/u);
    expect(out).toMatch(/별(?:⭐)?장(?:🏡|🏕️)/u);
    expect(out).toMatch(/건강(?:💪|🍎)진단(?:🩺|📋)/u);
    expect(out).toMatch(/스트레칭(?:🤸|🧘)/u);
  });

  it('fixes over-stripping of real nouns and false past tense/negation', () => {
    expect(stripKoreanSuffix('편지를').stem).toBe('편지');
    expect(stripKoreanSuffix('휴지를').stem).toBe('휴지');
    expect(stripKoreanSuffix('사고로').stem).toBe('사고');
    expect(stripKoreanSuffix('강아지를').stem).toBe('강아지');
    expect(stripKoreanSuffix('배신하지').stem).toBe('배신');
    expect(stripKoreanSuffix('방문이여').stem).toBe('방문');
    expect(stripKoreanSuffix('어둠속에').stem).toBe('어둠');
    expect(stripKoreanSuffix('판매가').stem).toBe('판매');
    expect(stripKoreanSuffix('우산을').stem).toBe('우산');
    expect(stripKoreanSuffix('결과를').stem).toBe('결과');
    expect(stripKoreanSuffix('변화를').stem).toBe('변화');

    expect(hasPastTenseBatchim('있')).toBe(false);
    expect(hasPastTenseBatchim('겠')).toBe(false);
    expect(hasPastTenseBatchim('었')).toBe(true);
    expect(hasPastTenseBatchim('았')).toBe(true);
    expect(hasPastTenseBatchim('줬')).toBe(true);

    const guardOut = transformText('안경잡이는 집에 있으며 있는 그대로 있었다. 나이 33세.', { seed: 42026 }).text;
    expect(guardOut).not.toContain('안❌경');
    expect(guardOut).not.toContain('있⏳으며');
    expect(guardOut).not.toContain('있⏳는');
    expect(guardOut).toContain('있었⏳');
    expect(guardOut).toContain('33세');
    expect(guardOut).not.toContain('⚠️ ３３ ⚠️');
  });

  it('uses rebuilt offline koEmojiIndex.json for non-curated nouns', () => {
    const result = transformText('우산 공룡 비행기 로봇', {
      style: 'mild',
      density: 100,
      enablePuns: false,
      splitWords: false,
      persona: null,
    });
    expect(result.text).toMatch(/우산(?:☂️|🌂|🏖️|⛱️)/u);
    expect(result.text).toMatch(/공룡[🦕🦖]/u);
    expect(result.text).toMatch(/비행기(?:✈️|🛩️|🛫|🛬)/u);
    expect(result.text).toContain('로봇🤖');
  });
});

describe('Section 7.2 false-positive regressions & human texture rules', () => {
  it('blocks mimetic -거리다 from matching street emoji while keeping 밤거리', () => {
    const mimetic = transformText('지직거리는 라디오 소리가 들린다.', { seed: 42026 }).text;
    expect(mimetic).not.toContain('거리🛣️');
    const street = transformText('밤거리를 걸어간다.', { seed: 42026 }).text;
    expect(street).toContain('거리🛣️');
  });

  it('limits final 건 dash rule to verbal -ㄴ건 endings, never 무조건', () => {
    for (const seed of [1, 7, 42026]) {
      const out = transformText('무조건 버텨야 한다. 내가 부순건 아니다.', { seed }).text;
      expect(out).not.toContain('무조건➖');
    }
  });

  it('never inserts filler inside an already-matched dictionary span (아무도)', () => {
    for (const seed of [1, 5, 19, 42026]) {
      const out = transformText('아무도 모르는 이야기다. 그래서 여기까지 왔다.', { seed }).text;
      expect(out).not.toMatch(/아무[^\s]+도🚷/u);
    }
  });

  it('prevents double reading on the same syllable (눈이 내린다)', () => {
    for (const seed of [1, 5, 42026]) {
      const out = transformText('눈이 내린다.', { seed }).text;
      expect(out).not.toContain('눈👀이❄️');
    }
  });

  it('handles two-token pronoun 이 몸이 with persona instead of muscle emoji', () => {
    const out = transformText('이 몸이 직접 나서서 전부 처리하겠다.', { seed: 42026 }).text;
    expect(out).not.toContain('몸💪이');
    expect(out).toMatch(/이 몸(?:🗿|😈|🕵️|👔|🕶️|🔥|⛓️)/u);
  });

  it('suppresses repeated identical emojis across punctuation boundaries (하더군💀💀)', () => {
    for (const seed of [1, 3, 7, 15, 42026]) {
      const out = transformText(WORKER_ROUTINE, { seed }).text;
      expect(out).not.toContain('💀💀');
      expect(out).not.toContain('☕☕');
      expect(out).not.toContain('🫠🫠');
    }
  });

  it('applies human texture rules: fire wrap, reduplication, plural, time groups, connectors', () => {
    const fire = transformText('모두 불태워 버리겠다.', { seed: 42026 }).text;
    expect(fire).toContain('🔥불🔥태🔥');

    const redup = transformText('뻔뻔하게 웃으며 말했다.', { seed: 42026 }).text;
    expect(redup).toContain('뻔😎뻔😎');

    const villain = transformText(VILLAIN_MONOLOGUE, { seed: 42026 }).text;
    expect(villain).toContain('우리👥');
    expect(villain).toContain('너희👥');
    expect(villain).toMatch(/그러니‼️|하지만‼️/u);

    const times = transformText('지금은 이미 늦었다.', { seed: 42026 }).text;
    expect(times).toContain('지금🕒');
    expect(times).toContain('이미⏳');
  });

  it('prioritizes custom user rules over built-in dictionary hits', () => {
    const result = transformText('회사에서 야근은 절대 용서 못 해', {
      seed: 42026,
      customRules: [{ id: '1', keyword: '회사', emoji: '🦊' }],
    });
    expect(result.text).toContain('회사🦊에서');
    expect(result.text).not.toContain('회사🏢');
  });

  it('prevents filler spam and false matches on the political speech fixture across 30 seeds', () => {
    const expectedHangul = hangulOnly(POLITICAL_SPEECH);
    const bannedSubstrings = [
      '이2️⃣웃',
      '일1️⃣하며',
      '쏠려🤮',
      '매🦅우',
      '지도🗺️자',
      '지도🗺️력',
      '커뮤니티에게🦀',
      '목소🐮리',
      '서비스🐕‍🦺',
      '변화🐦‍🔥',
      '결코👃',
      '만들🪜',
      '위해⬆️',
      '공🔥공',
      '지😶지',
      '서😶서',
      '반유대주의⚠️',
      '여겨져서🏳️',
      'J👀',
    ];

    for (let seed = 1; seed <= 30; seed += 1) {
      const out = transformText(POLITICAL_SPEECH, { seed }).text;
      expect(hangulOnly(out)).toBe(expectedHangul);
      expect(countGrapheme(out, '🔥')).toBe(0);
      expect(countGrapheme(out, '😶')).toBe(0);
      expect(countGrapheme(out, '👀')).toBeLessThanOrEqual(1);
      expect(countGrapheme(out, '⏳')).toBeLessThanOrEqual(1);
      expect(out).toContain('도널드 J. 트럼프');
      for (const banned of bannedSubstrings) {
        expect(out).not.toContain(banned);
      }
    }

    const sampleOut = transformText(POLITICAL_SPEECH, { seed: 42026 }).text;
    const semanticPatterns: readonly RegExp[] = [
      /대선(?:🗳️|🏛️)/u,
      /캠페인(?:📣|🚩)/u,
      /지지(?:🙌|👏)/u,
      /하원의원(?:🏛️|👔)/u,
      /상원의원(?:🏛️|👔)/u,
      /의회🏛️/u,
      /대통령(?:🏛️|🎖️)/u,
      /유권자(?:🗳️|🙋)/u,
      /친구(?:🤝|🫂)/u,
      /가족👨‍👩‍👧/u,
      /보호🛡️/u,
      /헌신(?:🫡|🙌)/u,
      /지도자(?:🧭|🎖️)/u,
      /지도력(?:🧭|💪)/u,
      /목소리(?:🗣️|📢)/u,
      /뉴욕🗽/u,
      /유대인(?:🕍|🕎|🔯|✡️)/u,
      /투표(?:🗳️|☑️)/u,
    ];
    for (const pattern of semanticPatterns) {
      expect(sampleOut).toMatch(pattern);
    }
  });

  it('prevents non-semantic filler repetition across existing samples and everyday texts (30 seeds)', () => {
    const everydayCases = [
      { name: 'lunch', text: LUNCH_TEXT },
      { name: 'office_sleep', text: OFFICE_SLEEP_TEXT },
      { name: 'rainy_read', text: RAINY_READ_TEXT },
      { name: 'lost_game', text: LOST_GAME_TEXT },
    ];
    const allSamples = [MYSTERY_MONOLOGUE, NIGHT_PROMO, WORKER_ROUTINE, VILLAIN_MONOLOGUE];

    for (const sample of allSamples) {
      const expectedHangul = hangulOnly(sample);
      for (let seed = 1; seed <= 30; seed += 1) {
        const out = transformText(sample, { seed }).text;
        expect(hangulOnly(out)).toBe(expectedHangul);
        if (sample === WORKER_ROUTINE) {
          expect(out).not.toContain('조용하게🦀');
          expect(out).not.toContain('평온하게🦀');
        }
      }
    }

    for (const item of everydayCases) {
      const expectedHangul = hangulOnly(item.text);
      for (let seed = 1; seed <= 30; seed += 1) {
        const out = transformText(item.text, { seed }).text;
        expect(hangulOnly(out)).toBe(expectedHangul);
        if (item.name !== 'lost_game') {
          expect(countGrapheme(out, '🔥')).toBe(0);
        }
        expect(countGrapheme(out, '😶')).toBe(0);
        expect(countGrapheme(out, '👀')).toBe(0);
        expect(countGrapheme(out, '⏳')).toBeLessThanOrEqual(1);
      }
    }
  });
});
