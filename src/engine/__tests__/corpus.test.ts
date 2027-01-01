// @file src/engine/__tests__/corpus.test.ts
// @brief 20-case synthetic Korean corpus covering genres, pacing, callbacks, rhetoric, rhythm cues, and text preservation.
import { describe, expect, it } from 'vitest';
import { isEmojiGrapheme, isHangulSyllable, splitGraphemes, tokenize } from '../koreanMorph';
import { planDocument } from '../rhetoric';
import { analyzeInput, transformText } from '../transformer';

const SPEC =
  '신규 영웅 스펙 정리: 체력 5,200, 방어력 120, 공격력 +15%, 쿨타임 10초→8초, 치명타 확률 35%, 계수 1.5배 / 2.3배. 이 정도면 사기 아니냐?';
const BALANCE_RANT =
  '이번 시즌 밸런스 진짜 어이없다. 내 캐릭은 너프만 세 번 먹고 체급부터 밀리는데, 저 캐릭은 수저부터 사기라서 대충 눌러도 이긴다. 진짜 미치겠다!';
const PATCH_NOTES =
  '2.4 패치노트\n- 화염구: 피해량 120 → 150 상향\n- 얼음벽: 지속 시간 6초 → 4초 하향\n- 전사 체력 +200, 마나 -50 조정\n- 로그인 오류 수정\n- 상점 보상 20% 증가';
const MANIFESTO =
  '오늘부로 나는 이 팀에 대한 지지를 전부 철회한다. 나의 사랑, 나의 빛, 나의 어둠, 나의 모든 주말을 바쳤지만 돌아온 것은 패배뿐이었다. 오늘부로 지지철회를 선언하며, 이후의 응원 요청은 일체 나에 대한 공격으로 간주한다.';
const SNACK_FAREWELL =
  '사랑해 마지않던 떡볶이집에 고한다. 오늘부로 우리는 결별이다! 떡은 줄고 가격은 올랐다. 최애 메뉴도 사라졌다. 나는 영원히 이 배신을 기억할 것을 선언한다!';
const PROMO =
  '단 하루 특가! 온열 담요 19900원, 선착순 100명 사은품 증정! 지금 주문하면 배송 무료, 놓치면 품절입니다.';
const NEWS =
  '[속보] 사내 커피머신 결국 고장. 단독 취재 결과 충격적인 사실이 밝혀졌다. 관계자는 어제 오후 누군가 물 대신 식혜를 부었다고 전했다. 직원들은 큰 충격에 빠졌다.';
const STAN =
  '언니 오늘 무대 진짜 레전드예요! 비주얼 미쳤고 목소리는 천사고, 진짜 너무 예뻐서 심장이 멈추는 줄 알았어요! 최애 평생 사랑해!';
const DAILY =
  '버스를 세 번 연속으로 놓쳤더니 진짜 환장하겠다. 내 인생은 왜 이러냐. 우산도 없는데 비까지 온다. 실화냐 이거, 어이없어서 웃음만 나온다ㅋㅋㅋㅋ';
const WORKPLACE =
  '칼퇴하려고 했는데 상사가 또 회의를 잡았다. 보고서 마감은 내일인데 회의만 세 번이다. 월급은 그대로고 야근만 늘어난다. 이 회사 진짜 답답하다!';
const APOLOGY =
  '고객 여러분께 불편을 드려 죄송합니다. 어제 저녁 서버 점검이 예정보다 길어졌습니다. 이용에 차질을 겪으신 분들께 보상을 지급하고, 재발 방지 대책을 마련하겠습니다. 다시 한번 죄송합니다.';
const SHORT_ONE = '오늘 점심 진짜 맛있었다!';
const SHORT_TWO = '비가 온다. 우산이 없다!';
const SHORT_LAUGH = '커피 쏟았다ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ';
const QUESTIONS =
  '왜 나한테만 이러는 건데? 내가 뭘 잘못했는데? 이게 말이 돼? 누가 설명 좀 해 줄래?';
const ABSOLUTES =
  '70억 인구 전부가 반대해도 나는 절대 민트초코를 포기하지 않는다. 이 맛은 100% 완벽하고 내 사랑은 영원하다. 무조건 두 통 산다. 평생 먹는다.';
const CALLBACK =
  '친구는 아침마다 강변을 뛴다. 비가 쏟아져도 친구는 운동화를 신는다. 나는 창문으로 구경만 하다가 국을 끓인다. 땀에 젖은 친구는 국을 두 그릇 비운다. 내일도 친구는 강변을 뛴다.';
const PARALLEL = '너는 비를 좋아하고, 너는 눈을 좋아하고, 너는 바람을 좋아한다.';
const RHYTHM =
  '시험 범위를 잘못 알았다ㅠㅠ 어제 밤새 외운 게 전부 아니래... 으악 이제 어떡해;; 친구는 옆에서 웃고 있다ㅋㅋㅋ 그래서 나도 바닥에 누워서 그냥 웃기로 했다ㅋㅋㅋㅋ';
const SYMBOLS =
  '"진짜?" (정말!) 그는 말했다… "왜...?" ★별 ※ 참고 ~ <b> A&B 3.14 2024.1.5. ㄹㅇ ㅋ ㅠ;; — 끝.\n\n  들여쓰기 😂이미 있음';

const CORPUS = [
  SPEC, BALANCE_RANT, PATCH_NOTES, MANIFESTO, SNACK_FAREWELL, PROMO, NEWS, STAN, DAILY, WORKPLACE,
  APOLOGY, SHORT_ONE, SHORT_TWO, SHORT_LAUGH, QUESTIONS, ABSOLUTES, CALLBACK, PARALLEL, RHYTHM, SYMBOLS,
];
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const MANY_SEEDS = Array.from({ length: 1000 }, (_, i) => i + 1);
const STACK_RE = /(\p{Extended_Pictographic}\uFE0F?)\1/u;

const render = (text: string, seed: number): string => transformText(text, { seed }).text;
const stripEmojis = (text: string): string =>
  splitGraphemes(text).filter((g) => !isEmojiGrapheme(g)).join('');
const toPlainDigit = (g: string): string =>
  g
    .replace(/[\uFE0F\u20E3]/g, '')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

/**
 * True when removing inserted emojis yields the source. Two engine contracts are allowed for:
 * a run of `.`, `!`, `?` may be swapped for an emoji (never dropped without one), and promo style adds spaces.
 * A plain source digit may come back as a keycap or fullwidth digit; every other source grapheme,
 * including emojis and keycaps the writer typed, must come back unchanged.
 */
function recoversSource(source: string, output: string, allowSpaces: boolean): boolean {
  const src = splitGraphemes(source);
  const swappedStops = (from: number): number[] => {
    const length = src.slice(from).findIndex((g) => !/^[.!?]$/.test(g));
    const run = length < 0 ? src.length - from : length;
    return Array.from({ length: run + 1 }, (_, n) => from + n);
  };
  const end = splitGraphemes(output).reduce(
    (positions, g) =>
      new Set(
        [...positions].flatMap((i) => [
          ...(g === src[i] || (/^[0-9]$/.test(src[i] ?? '') && toPlainDigit(g) === src[i]) ? [i + 1] : []),
          ...(isEmojiGrapheme(g) ? swappedStops(i) : []),
          ...(allowSpaces && g === ' ' ? [i] : []),
        ])
      ),
    new Set([0])
  );
  return end.has(src.length);
}

/** Average emojis per Hangul syllable in the opening 30%, middle 50%, and final 20%. */
function zoneDensity(text: string): readonly number[] {
  const total = [...text].filter(isHangulSyllable).length;
  const counts = [0, 0, 0];
  for (const seed of SEEDS) {
    let seen = 0;
    for (const g of splitGraphemes(render(text, seed))) {
      if (isEmojiGrapheme(g)) {
        const ratio = seen / total;
        counts[ratio <= 0.3 ? 0 : ratio <= 0.8 ? 1 : 2] += 1;
      } else if (isHangulSyllable(g)) {
        seen += 1;
      }
    }
  }
  return counts.map((count, i) => count / SEEDS.length / (total * [0.3, 0.5, 0.2][i]));
}

describe('corpus 1-3: game spec, balance rant, patch notes', () => {
  it('01 boosts stats, units, and change direction in a spec listing', () => {
    expect(analyzeInput(SPEC)).toMatchObject({ rhetoric: 'spec', style: 'madness' });
    for (const seed of SEEDS) {
      const out = render(SPEC, seed);
      expect(out).toMatch(/체력(?:❤️|🩸)/u);
      expect(out).toMatch(/\+15%(?:⬆️|📈)/u);
      expect(out).toMatch(/→8초(?:⬇️|📉)/u);
      expect(out).toContain('5,200');
      expect(out).not.toMatch(/(?:[０-９]|\u20E3)/u);
    }
  });

  it('02 reads community game slang in a balance rant', () => {
    expect(analyzeInput(BALANCE_RANT)).toMatchObject({ rhetoric: null, theme: { id: 'gamer' } });
    for (const seed of SEEDS) {
      const out = render(BALANCE_RANT, seed);
      expect(out).toMatch(/사기(?:👑|🐐)/u);
      expect(out).toMatch(/너프(?:⬇️|📉)/u);
      expect(out).toMatch(/미치겠(?:🤯|🫠|💀)/u);
    }
    expect(render('신발을 사기 위해 돈을 모았다. 게임은 접었다.', 1)).toContain('사기 위해');
  });

  it('03 points patch-note changes the right way without promo brackets', () => {
    expect(analyzeInput(PATCH_NOTES)).toMatchObject({ rhetoric: 'patch', style: 'madness' });
    for (const seed of SEEDS) {
      const [title, fire, ice, warrior] = render(PATCH_NOTES, seed).split('\n');
      expect(title.startsWith('2.4 패치')).toBe(true);
      expect(fire).toMatch(/⬆️|📈/u);
      expect(fire).not.toMatch(/⬇️|📉/u);
      expect(ice).toMatch(/⬇️|📉/u);
      expect(ice).not.toMatch(/⬆️|📈/u);
      expect(warrior).toMatch(/\+200(?:⬆️|📈).*-50(?:⬇️|📉)/u);
    }
  });
});

describe('corpus 4-5: manifesto', () => {
  it('04 gives a declaration solemn cues and aligned parallel heads', () => {
    expect(analyzeInput(MANIFESTO)).toMatchObject({ rhetoric: 'manifesto', style: 'madness', persona: '🖤' });
    for (const seed of SEEDS) {
      const out = render(MANIFESTO, seed);
      expect(out.match(/나🖤의/gu)).toHaveLength(4);
      expect(out).toMatch(/사랑\p{Extended_Pictographic}/u);
      expect(out).toMatch(/빛(?:✨|🕯️)/u);
      expect(out).toMatch(/어둠(?:🌑|🖤)/u);
      expect(out).toMatch(/지지철회(?:✋|💔)/u);
      expect(out).not.toContain('지지🙌');
    }
  });

  it('05 keeps fan vocabulary inside a declaration from turning it into hype', () => {
    expect(analyzeInput(SNACK_FAREWELL)).toMatchObject({ rhetoric: 'manifesto', style: 'madness' });
    expect(analyzeInput('계약을 철회하려면 매장에 방문하세요.').rhetoric).toBeNull();
  });
});

describe('corpus 6-7: promo and breaking news', () => {
  it('06 keeps the home-shopping contract and leaves ordinary prices and percentages alone', () => {
    expect(analyzeInput(PROMO)).toMatchObject({ rhetoric: null, style: 'promo' });
    expect(render(PROMO, 42026)).toContain('⚠️ １９９００원 ⚠️');
    const prose = '물가가 3% 오르고 월급은 1.5% 올랐다. 점심은 9000원이고 커피는 4500원이다.';
    expect(analyzeInput(prose).style).toBe('madness');
    expect(render(prose, 42026)).not.toMatch(/[０-９]/u);
  });

  it('07 wraps news alerts in sirens without adding spaces', () => {
    expect(analyzeInput(NEWS)).toMatchObject({ rhetoric: 'news', style: 'madness' });
    for (const seed of SEEDS) {
      expect(render(NEWS, seed)).toContain('[🚨속보🚨]');
      expect(render(NEWS, seed)).toContain('🚨단독🚨');
    }
    expect(analyzeInput('결국 긴급 회의가 잡혔다. 진짜 충격이다.').rhetoric).toBeNull();
  });
});

describe('corpus 8-9: stan praise and daily hyperbole', () => {
  it('08 keeps stan praise in hype style', () => {
    expect(analyzeInput(STAN)).toMatchObject({ rhetoric: null, style: 'hype' });
    expect(render(STAN, 42026)).toMatch(/평생(?:♾️|🕯️)/u);
  });

  it('09 uses community subtext for daily exaggeration', () => {
    for (const seed of SEEDS) {
      const out = render(DAILY, seed);
      expect(out).toMatch(/환장(?:🤯|🫠)/u);
      expect(out).toMatch(/실화냐(?:🤨|😱)/u);
      expect(out).toMatch(/어이없(?:🗿|🫥|🙂)/u);
    }
  });
});

describe('corpus 10-11: workplace and apology, with scoped contrast', () => {
  const contrastRate = (text: string, slot: RegExp): number =>
    MANY_SEEDS.reduce((sum, seed) => sum + (render(text, seed).match(slot) ?? []).length, 0) /
    MANY_SEEDS.length;

  it('10 rarely adds ironic contrast to a workplace rant', () => {
    expect(analyzeInput(WORKPLACE)).toMatchObject({ rhetoric: null, theme: { id: 'worker' } });
    const rate = contrastRate(WORKPLACE, /(?:회의|보고서|마감|야근|답답)(?:⚖️|👑|🔥)/gu);
    expect(rate).toBeGreaterThan(0.02);
    expect(rate).toBeLessThan(0.08);
  });

  it('11 detects a formal apology and never applies contrast outside its scope', () => {
    expect(analyzeInput(APOLOGY)).toMatchObject({ rhetoric: 'apology', style: 'madness' });
    const rate = contrastRate(APOLOGY, /(?:불편|죄송|점검|재발)(?:✨|🌸|🥺)/gu);
    expect(rate).toBeGreaterThan(0.02);
    expect(rate).toBeLessThan(0.08);

    expect(contrastRate('늦어서 죄송합니다. 회의가 길었어요.', /(?:죄송|회의)(?:✨|🌸|🥺|⚖️|👑|🔥)/gu)).toBe(0);
    expect(contrastRate(NEWS, /[🌸🥺]/gu)).toBe(0);
  });
});

describe('corpus 12-14: short inputs never blow up', () => {
  it.each([
    ['12 one sentence', SHORT_ONE, 5],
    ['13 two sentences', SHORT_TWO, 5],
    ['14 one-liner with a long laugh', SHORT_LAUGH, 3],
  ])('%s', (_name, text, maxEmojis) => {
    for (const seed of SEEDS) {
      const result = transformText(text, { seed });
      expect(result.stats.emojiCount).toBeLessThanOrEqual(maxEmojis);
      expect(result.text).not.toMatch(STACK_RE);
      expect(recoversSource(text, result.text, false)).toBe(true);
    }
  });
});

describe('corpus 15-16: question runs, absolutes, and the pacing curve', () => {
  it('15 intensifies consecutive questions but not isolated ones', () => {
    for (const seed of SEEDS) {
      const bursts = render(QUESTIONS, seed).match(/[❓❗]+(?=\s|$)/gu) ?? [];
      const sizes = bursts.map((burst) => splitGraphemes(burst).length);
      // The leading `왜❓` is the question-word marker, not sentence punctuation.
      expect(sizes.slice(-4)).toEqual([1, 2, 3, 3]);
      expect(render('뭐 먹지? 나는 국수로 정했다. 너는?', seed)).not.toContain('❓❓');
    }
  });

  it('16 always marks hyperbolic numbers and absolutes', () => {
    for (const seed of SEEDS) {
      const out = render(ABSOLUTES, seed);
      for (const word of ['70억', '100%', '전부', '절대', '영원', '무조건', '평생']) {
        expect(out).toMatch(new RegExp(`${word}\\p{Extended_Pictographic}`, 'u'));
      }
    }
    expect(render('며칠 전부터 일체형 책상을 3억원에 판다.', 1)).toMatch(/전부터.*일체형.*3억원/u);
  });

  it('16b thins the opening, lifts an emphatic climax, and stacks only in the final sentence', () => {
    const body = '친구와 시장에서 과일을 사고 저녁에는 영화를 보며 커피를 마셨다. '.repeat(11);
    const text = `${body}친구와 시장에서 과일을 사고 저녁에는 영화를 보며 커피를 마셨다!`;
    const [opening, middle, climax] = zoneDensity(text);
    expect(opening / middle).toBeGreaterThan(0.7);
    expect(opening / middle).toBeLessThan(0.9);
    expect(climax / middle).toBeGreaterThan(1.1);
    expect(climax / middle).toBeLessThan(1.4);
    for (const seed of SEEDS) {
      const out = render(text, seed);
      const finalStart = out.lastIndexOf('친');
      expect(out.slice(0, finalStart)).not.toMatch(STACK_RE);
      expect(out.slice(finalStart)).toMatch(STACK_RE);
      expect(out).not.toMatch(/(\p{Extended_Pictographic}\uFE0F?)\1{3}/u);
    }
  });
});

describe('corpus 17-18: keyword callback and parallel clauses', () => {
  it('17 calls a recurring keyword back to its first emoji about 70% of the time', () => {
    const later = MANY_SEEDS.flatMap((seed) => {
      const [first, ...rest] = [...render(CALLBACK, seed).matchAll(/친구(🤝|🫂)/gu)].map((m) => m[1]);
      return rest.map((emoji) => emoji === first);
    });
    const rate = later.filter(Boolean).length / later.length;
    expect(later.length).toBeGreaterThan(MANY_SEEDS.length * 2);
    expect(rate).toBeGreaterThan(0.64);
    expect(rate).toBeLessThan(0.76);
  });

  it('18 places emojis in the same slots of parallel clauses', () => {
    for (const seed of SEEDS) {
      const out = render(PARALLEL, seed);
      expect(out.match(/너🫵는/gu)).toHaveLength(3);
      expect(out).toMatch(/비\p{Extended_Pictographic}\uFE0F?를.*눈\p{Extended_Pictographic}\uFE0F?을.*바람\p{Extended_Pictographic}\uFE0F?을/u);
      // Sentences that merely share a subject are not parallel and get no filler emoji.
      expect(render('나는 커피를 마셨다. 나는 딱히 할 말이 없다.', seed)).toContain('딱히 ');
    }
  });
});

describe('corpus 19-20: rhythm cues, determinism, and source preservation', () => {
  it('19 answers typed interjections with emojis and never invents or drops them', () => {
    const cues = /[ㄱ-ㅎㅏ-ㅣ]+|으악|;;|\.\.\./gu;
    for (const seed of SEEDS) {
      const out = render(RHYTHM, seed);
      expect(stripEmojis(out).match(cues)).toEqual(RHYTHM.match(cues));
      expect(out).toMatch(/알았다ㅠㅠ\p{Extended_Pictographic}/u);
      expect(out).toMatch(/으악\p{Extended_Pictographic}/u);
      expect(out).toMatch(/어떡해;;\p{Extended_Pictographic}/u);
      expect(out).toMatch(/했.*다ㅋㅋㅋㅋ(\p{Extended_Pictographic})\1\1$/u);
      expect(out.slice(0, out.indexOf('그래서'))).not.toMatch(STACK_RE);
      expect(render(WORKPLACE, seed)).not.toMatch(/[ㄱ-ㅎㅏ-ㅣ]/u);
    }
  });

  it('20 is deterministic per seed and recovers the source text in every style', () => {
    for (const text of CORPUS) {
      expect(tokenize(text).map((token) => token.value).join('')).toBe(text);
      // Every word and step of QUESTIONS has a single reading, so a reroll has nothing to vary there.
      const variants = new Set(SEEDS.map((seed) => render(text, seed))).size;
      if (text === QUESTIONS) {
        expect(variants).toBe(1);
      } else {
        expect(variants).toBeGreaterThan(1);
      }
      for (const seed of SEEDS.slice(0, 10)) {
        expect(render(text, seed)).toBe(render(text, seed));
        for (const style of ['auto', 'madness', 'promo', 'hype', 'mild'] as const) {
          const result = transformText(text, { seed, style });
          expect(
            recoversSource(text, result.text, result.stats.detectedStyle === 'promo'),
            `${style}/${seed}: ${result.text}`
          ).toBe(true);
        }
      }
    }
    const unpunctuated = '우산을 두고 나와서 그냥 비를 맞으며 집까지 걸었다ㅠㅠ';
    for (const seed of SEEDS) {
      expect(stripEmojis(render(unpunctuated, seed))).toBe(unpunctuated);
    }
  });
});

describe('review regressions', () => {
  // At a 5% rate, 250 seeds miss an eligible text about 3 times in a million.
  const contrastHits = (text: string, slot: RegExp): number =>
    MANY_SEEDS.slice(0, 250).filter((seed) => slot.test(render(text, seed))).length;
  const IRONY_RE = /(?:회의|보고서|야근|마감|출근|업무|월요일|짜증|답답|억울)(?:⚖️|👑|🔥)/u;

  it('B1 applies custom rules before built-in interjections', () => {
    const withRule = (text: string, keyword: string): string =>
      transformText(text, { seed: 42026, customRules: [{ id: '1', keyword, emoji: '🦊' }] }).text;
    expect(withRule('으악', '으악')).toBe('으악🦊');
    expect(withRule('으악 늦었다', '으악')).toMatch(/^으악🦊 /u);
    expect(withRule('웃기다ㅋㅋㅋ', 'ㅋㅋㅋ')).toMatch(/ㅋㅋㅋ🦊$/u);
    expect(withRule('번호 1️⃣ 선택', '1')).toContain('1️⃣🦊');
    expect(withRule('으악', '다른말')).toMatch(/^으악(?:😱|🤯|🫨)$/u);
  });

  it('B2 never splits keycap emojis the writer typed', () => {
    for (const keycaps of ['1️⃣', '1\u20E3', '1️⃣2️⃣3️⃣', '1\u20E32\u20E3', '#️⃣*️⃣', '12️⃣', 'A1️⃣번', '체력 1️⃣ → 2️⃣']) {
      const text = `패치노트 오류 수정\n${keycaps}`;
      expect(tokenize(text).map((token) => token.value).join('')).toBe(text);
      for (const seed of SEEDS) {
        for (const style of ['auto', 'madness', 'promo', 'hype', 'mild'] as const) {
          const result = transformText(text, { seed, style });
          expect(recoversSource(text, result.text, style === 'promo'), result.text).toBe(true);
        }
      }
    }
    expect(render('패치노트 오류 수정\n1️⃣', 42026).split('\n')[1]).toBe('1️⃣');
    expect(tokenize('1️⃣2️⃣').map((token) => token.type)).toEqual(['other']);
  });

  it('B3 keeps irony out of calm office text and rants outside work', () => {
    const calm =
      '평범한 회사원으로 매일 아침 8시에 출근해서 업무와 회의를 마치고 밤 11시에는 잠자리에 든다. 나이 33세에도 매일 8시간씩 수면을 챙기고 조용하게 건강진단을 받으며 평온하게 산다. 덕분에 피로도 적고 이상이 없다고 하더군.';
    const notAtWork =
      '억울하고 답답하다. 비가 오는 날에 버스를 세 번이나 놓쳤어. 우산까지 두고 와서 온몸이 젖었는데 친구는 연락도 없이 늦었다. 정말 미치겠다.';
    const denied =
      '우리 회사는 회의가 짧고 업무도 적당해서 전혀 답답하지 않다. 전화나 메일도 거의 없고 퇴근 시간도 일정해서 저녁마다 천천히 산책을 하고 책을 읽는다.';
    expect(contrastHits(calm, IRONY_RE)).toBe(0);
    expect(contrastHits(notAtWork, IRONY_RE)).toBe(0);
    expect(contrastHits(denied, IRONY_RE)).toBe(0);
  });

  it('B3 never puts irony on names, compounds, or words mixed with digits', () => {
    const company =
      '회사에서 야근 때문에 짜증난다. 회의테크에서 준비한 자료만 들여다보고 있는데 퇴근도 못하고 이게 도대체 무슨 일인지 알 수가 없다. 너무 답답하다.';
    const mixed =
      '회사에서 야근 때문에 짜증난다. 회의123과 회의테크에서 준비한 자료만 들여다보고 있는데 퇴근도 못하고 이게 도대체 무슨 일인지 알 수가 없다.';
    const joined =
      '회사에서 야근 때문에 짜증난다. 회의-테크와 (주)회의, 업무.com에서 준비한 자료만 들여다보고 있는데 퇴근도 못하고 이게 도대체 무슨 일인지 알 수가 없다.';
    const onName = /(?:회의|업무)(?:⚖️|👑|🔥)/u;
    for (const text of [company, mixed, joined]) {
      expect(contrastHits(text, onName)).toBe(0);
      // The same rant still gets irony on its ordinary words.
      expect(contrastHits(text, IRONY_RE)).toBeGreaterThan(0);
    }
  });

  it('B3 measures length in graphemes with repeats collapsed', () => {
    const family = `회사 업무가 정말 답답하다. ${'👨‍👩‍👧‍👦'.repeat(5)}`;
    expect(contrastHits(family, IRONY_RE)).toBe(0);
    const sized = (length: number): string => {
      const body = '회사 야근 때문에 정말 답답하다 ';
      const filler = '가나다라마바사아자차카타파하'.repeat(5);
      return body + filler.slice(0, length - body.replace(/\s/g, '').length);
    };
    expect(contrastHits(sized(59), IRONY_RE)).toBe(0);
    expect(contrastHits(sized(60), IRONY_RE)).toBeGreaterThan(0);
  });

  it('B4 counts each number once and ignores thousands separators', () => {
    expect(analyzeInput('체력 +100, 방어력 20, 끝').rhetoric).toBeNull();
    expect(analyzeInput('체력 10, 마나 5, 방어력 7').rhetoric).toBe('spec');
    expect(analyzeInput('체력 5,200 방어력 1,000 마나 3,000').rhetoric).toBeNull();
    expect(analyzeInput('체력 5,200, 방어력 1.5, 마나 3').rhetoric).toBe('spec');
    expect(analyzeInput('체력 1️⃣, 마나 2️⃣, 방어력 3️⃣').rhetoric).toBeNull();
    for (const prose of [
      '체력이 떨어져서 3일 쉬었고, 확률적으로 2번은 더 아플 것 같고, 5kg 빠졌다.',
      '오늘 체력 검사에서 3등을 했다.\n확률 수업은 2교시였다.\n저녁 7시에 집에 왔다.',
    ]) {
      expect(analyzeInput(prose).rhetoric).toBeNull();
    }
  });

  it.each([
    ['-10 → -5', 'up'],
    ['+10 → +5', 'down'],
    ['-10 → 5', 'up'],
    ['-10→-5', 'up'],
    ['+10→+5', 'down'],
    ['10 → -5', 'down'],
    ['−10 → −5', 'up'],
    ['10 -> 5', 'down'],
    ['-10에서 -5로', 'up'],
    ['10 → 8초', 'down'],
    ['+5', 'up'],
    ['-5', 'down'],
  ])('B4 points %s %s', (change, direction) => {
    const [good, bad] = direction === 'up' ? [/⬆️|📈/u, /⬇️|📉/u] : [/⬇️|📉/u, /⬆️|📈/u];
    for (const seed of SEEDS) {
      const line = render(`패치노트 오류 수정\n${change}`, seed).split('\n')[1];
      expect(line).toMatch(good);
      expect(line).not.toMatch(bad);
      // Only the side a change arrives at points anywhere.
      const [left, right] = line.split(/→|->|에서/u);
      if (right !== undefined) {
        expect(left).not.toMatch(good);
      }
    }
  });

  it('B4 shows no direction when nothing changed or the units differ', () => {
    for (const seed of SEEDS) {
      expect(render('패치노트 오류 수정\n+5 → +5', seed).split('\n')[1]).not.toMatch(/⬆️|📈|⬇️|📉/u);
      expect(render('패치노트 오류 수정\n1분 → 50초', seed).split('\n')[1]).not.toMatch(/⬆️|📈|⬇️|📉/u);
      expect(render('패치노트 오류 수정\n1만 → 9000', seed).split('\n')[1]).not.toMatch(/⬆️|📈|⬇️|📉/u);
    }
  });

  it('B5 keeps the promo warning on 100% and the emphasis in prose', () => {
    for (const seed of SEEDS) {
      expect(render('특가 100% 할인', seed)).toContain('⚠️ １００% ⚠️');
      expect(render('특가 99% 할인', seed)).toContain('⚠️ ９９% ⚠️');
      expect(render('나는 100% 확신한다.', seed)).toMatch(/100%💯/u);
    }
  });

  it('B6 treats 평생교육 compounds as ordinary nouns', () => {
    const calmEnding = `${'친구가 좋아요. '.repeat(10)}평생교육원에서 공부한다.`;
    for (const seed of SEEDS) {
      for (const word of ['평생교육', '평생교육원', '평생교육사']) {
        expect(render(`할머니는 ${word}을 좋아하신다.`, seed)).not.toMatch(/평생(?:♾️|🕯️)/u);
      }
      expect(render(calmEnding, seed)).not.toMatch(STACK_RE);
      expect(render('나는 평생 너를 기억한다.', seed)).toMatch(/평생(?:♾️|🕯️)/u);
    }
  });

  it('B7 scales a question run as a whole and never skips a question', () => {
    const sizesOf = (text: string, seed: number): number[] =>
      (render(text, seed).match(/[^\s]+/gu) ?? []).map(
        (word) => splitGraphemes(word).filter((g) => g === '❓').length
      );
    for (const seed of SEEDS) {
      // `왜` and `뭐` also carry their own question-word marker when the budget allows it.
      expect(render('왜? 뭐? 누가?', seed)).not.toContain('?');
      expect(render('왜? 뭐? 누가?', seed)).not.toMatch(/누가❓[❓❗]/u);
      expect(sizesOf('밥은? 물은? 국은?', seed)).toEqual([1, 1, 1]);
      expect(render('밥은?\n물은?\n국은?', seed)).not.toContain('?');
      expect(sizesOf('어제 산 사과는? 그제 산 포도는? 오늘 산 참외는? 내일 살 수박은?', seed).filter(Boolean)).toEqual([1, 2, 3, 3]);
      for (const density of [50, 60, 75, 90]) {
        expect(transformText(QUESTIONS, { seed, density }).text).not.toContain('?');
      }
      const long =
        '어제 시장에서 산 사과는 어디에 두었니? 그제 마트에서 산 포도는 누가 먹었니? 오늘 가게에서 산 참외는 맛이 있었니?';
      for (const density of [10, 25, 40, 49]) {
        expect(transformText(long, { seed, density }).text).not.toMatch(/❓[❓❗]/u);
      }
    }
  });

  it('B8 remembers a sentence stop across newlines but keeps list lines parallel', () => {
    for (const seed of SEEDS) {
      for (const stop of ['.', '!', '...', '."', 'ㅋㅋㅋ', '.\n']) {
        expect(render(`나는 커피를 마셨다${stop}\n나는 딱히 할 말이 없다.`, seed)).toContain('딱히 ');
      }
      const list = render('나의 사랑\n나의 빛\n\n나의 어둠', seed);
      const heads = list.match(/나\P{Script=Hangul}+의/gu) ?? [];
      expect(heads).toHaveLength(3);
      expect(new Set(heads).size).toBe(1);
      expect(list).toMatch(/사랑\p{Extended_Pictographic}.*\n.*빛\p{Extended_Pictographic}.*\n\n.*어둠\p{Extended_Pictographic}/u);
    }
  });

  it('counts overlapping promo cues once', () => {
    expect(analyzeInput('한정판 패치노트 오류 수정')).toMatchObject({ rhetoric: 'patch', style: 'madness' });
    expect(analyzeInput('한정판 특가')).toMatchObject({ rhetoric: null, style: 'promo' });
  });

  it('drops no punctuation when a token holds two separate stop runs', () => {
    const text = '그가 "정말?"! 하고 외쳤다.';
    for (const seed of SEEDS) {
      expect(recoversSource(text, render(text, seed), false)).toBe(true);
    }
  });

  it.each([
    '1초 → 500ms',
    '1분 → 50 초',
    '1 분 → 50 초',
    '1 분에서 50 초로',
    '500 ms → 1 초',
    '3 스택 → 50 초',
    '1초 → 500 밀리초',
    '1초 → 500밀리초',
    '1 초 → +500 밀리초',
    '3 초 → 5 스택',
    '3 스택 → 5 초',
    '3 초에서 5 스택으로',
    '3회 → 5 회복',
    '+5 초 → +5 초',
    '+5초 → +5 초',
    '+5 % → +5 %',
  ])('B4 shows no direction on either side of %s', (change) => {
    for (const seed of SEEDS) {
      const line = render(`패치노트 오류 수정\n${change}`, seed).split('\n')[1];
      expect(line).not.toMatch(/⬆️|📈|⬇️|📉/u);
    }
  });

  it.each([
    ['+5 초 → +8 초', 'up'],
    ['-10 초 → -20 초', 'down'],
    ['+5 스택 → +3 스택', 'down'],
    ['500ms → 300ms', 'down'],
    ['10 → 8 초', 'down'],
    ['10 → 8 밀리초', 'down'],
    ['5 스택 → 3 스택', 'down'],
    ['5 스택에서 3 스택으로', 'down'],
    ['500 밀리초 → 800 밀리초', 'up'],
    ['10초 → 8 하향', 'down'],
    ['10초 → 8 마나 5', 'down'],
    ['3단계 → 5단계', 'up'],
    ['10 분에서 8 분으로', 'down'],
    ['10초 ➡️ 8초', 'down'],
    ['10초 ⇒ 12초', 'up'],
  ])('B4 points only the right side of %s %s', (change, direction) => {
    const [good, bad] = direction === 'up' ? [/⬆️|📈/u, /⬇️|📉/u] : [/⬇️|📉/u, /⬆️|📈/u];
    for (const seed of SEEDS) {
      const [left, right] = render(`패치노트 오류 수정\n${change}`, seed).split('\n')[1].split(/→|➡️|⇒|에서/u);
      expect(left).not.toMatch(/⬆️|📈|⬇️|📉/u);
      expect(right).toMatch(good);
      expect(right).not.toMatch(bad);
    }
  });

  it('B4 counts figures after every arrow symbol alike', () => {
    for (const arrow of ['→', '⇒', '➡', '➡️']) {
      expect(analyzeInput(`체력 10 ${arrow} 9, 마나 3, 끝`).rhetoric).toBe('spec');
    }
  });

  it('B3 reads 회의 at word start and skips complaints negated by 안', () => {
    const tournament =
      '이번 대회의 판정이 너무 억울하고 답답하다. 나는 열심히 연습했는데 심판은 제대로 보지도 않고 나만 실격이라고 했다. 다시 생각해도 정말 짜증난다.';
    const office =
      '우리 회사는 회의가 짧고 업무도 적당해서 전혀 안 답답하다. 전화나 메일도 거의 없고 퇴근 시간도 일정해서 저녁마다 천천히 산책을 하고 책을 읽는다.';
    const device =
      '내부장치가 또 고장나서 너무 답답하다. 이상사태라고 해서 급히 달려갔는데 아무도 없었고 비까지 맞으면서 한참을 기다렸다. 다시 생각해도 정말 짜증난다.';
    expect(contrastHits(tournament, IRONY_RE)).toBe(0);
    expect(contrastHits(office, IRONY_RE)).toBe(0);
    expect(contrastHits(device, IRONY_RE)).toBe(0);
    for (const word of ['상사병', '회의론', '회의주의']) {
      expect(contrastHits(tournament.replace('이번 대회의', word), IRONY_RE)).toBe(0);
    }
    for (const denial of ['답답하진 않다', '답답하지는 않다', '짜증 안 난다', '짜증이 안 난다']) {
      expect(contrastHits(office.replace('안 답답하다', denial), IRONY_RE)).toBe(0);
    }
    expect(contrastHits(tournament.replace('대회의 판정이', '회의 시간이'), IRONY_RE)).toBeGreaterThan(0);
    expect(contrastHits(office.replace('전혀 안', '정말'), IRONY_RE)).toBeGreaterThan(0);
  });

  it('B6 keeps 평생교육 out of manifesto cues and emphatic endings', () => {
    const notice = '평생교육원은 지각을 결석으로 간주한다. 등록금 일체를 환불한다.';
    expect(analyzeInput(notice)).toMatchObject({ rhetoric: null, style: 'madness' });
    expect(planDocument(notice, [tokenize(notice)], null).finalEmphatic).toBe(false);
    const long = `수강생은 정해진 시간에 강의실로 와서 이름을 적고 자리에 앉는다. ${notice}`;
    expect(analyzeInput(long).rhetoric).toBeNull();
    for (const seed of SEEDS) {
      expect(render(long, seed)).not.toMatch(STACK_RE);
    }
    expect(analyzeInput('나는 평생 이 팀을 떠난 것으로 간주한다. 응원은 일체 없다.').rhetoric).toBe('manifesto');
  });

  it('B7 never doubles a question word marker with the question mark after it', () => {
    const text = '종일 아무런 대꾸도 하지 않다가 왜? 다 지난 이야기를 이제 와서 왜?';
    const how = '종일 아무런 대꾸도 하지 않다가 어떻게? 다 지난 이야기를 이제 와서 어떻게?';
    const alone = '종일 아무런 대꾸도 하지 않고 창밖만 보다가 이제 와서 왜?';
    for (const seed of SEEDS) {
      for (const density of [10, 25, 40, 49]) {
        for (const input of [text, how, alone]) {
          expect(transformText(input, { seed, density }).text).not.toMatch(/❓[❓❗]/u);
        }
      }
      // At full density only the run itself escalates: one mark, then two.
      expect(render(text, seed)).toMatch(/왜❓ .*왜❓❓$/u);
    }
  });
});
