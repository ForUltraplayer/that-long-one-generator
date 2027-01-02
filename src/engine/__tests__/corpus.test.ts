// @file src/engine/__tests__/corpus.test.ts
// @brief 20-case synthetic Korean corpus covering genres, pacing, callbacks, rhetoric, rhythm cues, and text preservation.
import { describe, expect, it } from 'vitest';
import { isEmojiGrapheme, isHangulSyllable, splitGraphemes, tokenize } from '../koreanMorph';
import { planDocument } from '../rhetoric';
import { removeEmojipasta } from '../remover';
import { analyzeInput, transformText } from '../transformer';
import type { StyleId } from '../types';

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

describe('swarm QA P0/P1/P2 regressions (KO)', () => {
  it('stays strictly idempotent on pass 2 across all KO genres while keeping plain text with 1-2 user emojis alive', () => {
    const samples = [
      SPEC,
      BALANCE_RANT,
      PATCH_NOTES,
      MANIFESTO,
      PROMO,
      NEWS,
      STAN,
      WORKPLACE,
      APOLOGY,
      RHYTHM,
      '오늘 점심 진짜 맛있었다! 칼퇴하고 집에서 쉬자.',
      '[긴급 안내 및 사과문] 결제 장애로 이중 결제 및 주문 누락이 확인되어 사과드립니다. 중복 청구된 5000원 ~ 189000원은 3일 이내 환불됩니다. 피해 고객님께 죄송합니다.',
      '지금 놓치면 후회하십니다!! 오늘 단 하루 초특가 89000원 한정 판매! 080-555-0192 로 지금 주문하세요!',
    ];
    for (const text of samples) {
      for (const seed of [1, 7, 42026]) {
        const once = transformText(text, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(twice.stats.emojiCount - once.stats.emojiCount, text).toBe(0);
        expect(twice.text, text).toBe(once.text);
      }
    }
    const userMixedCases: readonly [string, readonly string[]][] = [
      ['드디어 합격했습니다😭 오늘 친구랑 맛있는 고기 먹으러 회사 근처 식당 갑니다!', ['합격했습니다😭']],
      ['드디어 합격했습니다😭 오늘 친구랑 맛있는 고기🥩 먹으러 회사 근처 식당 갑니다!', ['합격했습니다😭', '고기🥩']],
    ];
    for (const [text, kept] of userMixedCases) {
      const out = transformText(text, { language: 'ko', seed: 42026 });
      for (const piece of kept) {
        expect(out.text).toContain(piece);
      }
      expect(out.stats.emojiCount).toBeGreaterThan(kept.length);
      const twice = transformText(out.text, { language: 'ko', seed: 42026 });
      expect(twice.text).toBe(out.text);
    }
  });

  it('protects Korean phone numbers and dotted version tokens and vetoes complaint reviews from promo', () => {
    const promo =
      '오늘 단 하루 한정 초특가 89000원 세일! 문의는 080-555-0192, 010-1234-5678, 1588-1234, 02-123-4567 로 연락하세요!';
    const promoOut = render(promo, 42026);
    expect(analyzeInput(promo).style).toBe('promo');
    for (const phone of ['080-555-0192', '010-1234-5678', '1588-1234', '02-123-4567']) {
      expect(promoOut).toContain(phone);
      const phoneTokens = tokenize(phone).filter((t) => t.type === 'word');
      expect(phoneTokens.every((t) => t.isForeignNumber)).toBe(true);
    }

    const verTokens = tokenize('v2.4.1로 업데이트');
    expect(verTokens[0]).toEqual({ type: 'word', value: 'v2.4.1로', isForeignNumber: true });

    const deliveryRant =
      '배달팁 4500원 냈는데 국물은 미지근하고 주문한 소고기 3000원어치도 누락되고 최악 불만이다. 다시는 안 시켜. 리뷰 이벤트도 눅눅해서 별 1개 주고 싶다.';
    expect(analyzeInput(deliveryRant).style).not.toBe('promo');
    expect(render(deliveryRant, 42026)).not.toMatch(/[０-９]/u);

    const fakeAlert =
      '[속보] 오늘부로 내 통장 잔고 실종됨;; 12,000원 커피랑 5000원 배달비로 텅장 확정 ㅠㅠ 절약 실패!';
    expect(analyzeInput(fakeAlert).style).not.toBe('promo');
    expect(render(fakeAlert, 42026)).not.toContain('🚨 [🚨');
  });

  it('eliminates substring puns, homograph collisions, and bad boundaries', () => {
    const traps: readonly [string, string][] = [
      ['게이트웨이 설정 완료', '게이🌈'],
      ['게이밍 PC 성능 측정', '🌈'],
      ['깊이 사과드립니다', '드립🎤'],
      ['깊이 사과드립니다', '드립🥁'],
      ['말씀을 드립니다', '드립🎤'],
      ['말씀을 드립니다', '드립🥁'],
      ['공식 사과문 게시', '사4️⃣과🍎'],
      ['전직 연구원 조사', '구9️⃣원'],
      ['3페이즈 광폭화', '페이💳'],
      ['저지불가 돌진기', '지불💳'],
      ['데이터 내보내기', '내기💰'],
      ['돈가스 소스가 맛있다', '가스⛽'],
      ['아메리카노 한 잔', '아메리카🌎'],
      ['배포 파이프라인 실행', '파이프🪈'],
      ['아무리 노력해도', '무리🪿'],
      ['산산조각 났다', '조각🍕'],
      ['심장 정지하는 줄', '지하🚇'],
      ['최신화 유료분', '신화🪽'],
      ['너무 화가 나고', '화가👨‍🎨'],
      ['메신저 확인 중', '⛎'],
      ['쿨감 템 두 개만 올리면', '개🐕‍🦺'],
      ['상대하는 입장에선', '입장🎟️'],
      ['수직 낙하했다', '수직🚦'],
      ['레이드 파티원들', '파티🎉'],
      ['수정 사항 14개', '수정🔮'],
      ['메모리 누수 확인', '메모📝리'],
      ['핵심 기술 유출', '기술🥷'],
      ['벌써 끝났네', '벌🐝써'],
      ['더 이상 없습니다', '이2️⃣상'],
      ['사실대로 말했다', '사4️⃣실'],
      ['사소한 실수', '사4️⃣소'],
      ['일단 요약함', '일1️⃣단'],
      ['평범한 일상', '일1️⃣상'],
      ['해결법 아는 분', '해🌞결'],
      ['먼저 말해서', '해🌞'],
      ['강등 당했다', '했🌞다'],
      ['대충 요약했어요', '했🌞어요'],
      ['밤새워서 준비', '새🐦'],
      ['재방문 의사 100%', '의사🩺'],
      ['고기 양도 넉넉', '양🐑'],
      ['고기 양도 넉넉', '양♈'],
      ['갓 담근 겉절이', '갓🙏'],
      ['표 테두리 맞추기', '표🎫'],
      ['책임감이 강하다', '책📖임'],
      ['GPU 드라이버 오류', '드라이버🪛'],
      ['새로 산 RTX4090', '산⛰️'],
      ['방 안 온도가 내려감', '안❌'],
      ['금고 안에 있던 현금', '안❌'],
      ['오늘 안에 못 잡으면', '안❌'],
      ['집 안이 조용하다', '안❌'],
      ['관짝에 못 박혔음', '못❌'],
      ['못을 박았다', '못❌'],
      ['네 번째 판', '네🫵'],
      ['네 개만 주세요', '네🫵'],
      ['네 명이 모였다', '네🫵'],
      ['10연차 눌렀다', '연차🏖️'],
      ['자세한 수치', '자😴세'],
      ['아는 분은 연락', '분🕒'],
      ['총 3시간 걸림', '총🔫'],
      ['약 1조 규모', '약💊'],
      ['짐 가방 들고', '짐🗿'],
      ['조합으로 가면 터짐', '가면🎭'],
      ['속이 쓰리고 아프다', '속이🎭'],
      ['피해 추산 약 1조 2000억원', '1조🤯'],
      ['중복 금액 5000원 ~ 189000원', '~🎶'],
      ['지하 창고에서 기다렸다', '지하🚇'],
      ['행복하지 않다고 말했다', '행복🥰'],
      ['괜찮지 않다고 했다', '괜찮👌'],
      ['축하하기 위한 자리가 아닙니다', '축하🎉'],
    ];
    for (const [input, banned] of traps) {
      for (const seed of [1, 7, 42026]) {
        expect(render(input, seed), `${input} (seed ${seed})`).not.toContain(banned);
      }
    }
    expect(render('너무 화가 나고 억울하다', 42026)).toContain('화가😡');
    expect(render('돈가스 맛집', 42026)).toMatch(/돈가스(?:🍛|🍖)/u);
    expect(render('오늘 패치노트 칼질당함. 민심 나락감. 상향 하향 조정.', 42026)).not.toContain('✅');
    expect(
      render(
        '전공 필수 조별과제 발표가 내일 오전 9시인데 팀원이 일주일째 단톡방 읽씹하고 잠수 탄 거 실화냐. 괜히 나만 깐깐한 사람 될까 봐 걱정된다.',
        42026
      )
    ).not.toContain('⛓️');
    expect(
      analyzeInput('결제 누락 및 데이터 유실 사고에 대해 깊은 謝罪의 말씀을 드립니다. 공식 사과문 확인 바라며 실망을 드려 죄송합니다.')
        .rhetoric
    ).toBe('apology');
    const longEnd = `${'조별과제 때문에 정말 너무 피곤하다. '.repeat(4)}다음 학기엔 시간표 짜게 해 주세요!`;
    for (const seed of [1, 7, 42026]) {
      expect(render('십오 년 전 그날', seed)).toContain('십오 년 전 그날');
      expect(render(longEnd, seed)).not.toMatch(/시간⏰{2,}|주🎁{2,}/u);
    }
  });

  it('fixes Astra review blockers B1-B7 and excludes gacha pulls from worker cues', () => {
    // B1: short inputs and pre-emojied short inputs stay strictly idempotent on pass 2
    for (const text of ['오늘 비', '오늘 비 ☔']) {
      for (const seed of [1, 7, 19, 42026]) {
        const once = transformText(text, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(twice.text, `${text} (seed ${seed})`).toBe(once.text);
        if (text === '오늘 비 ☔') {
          expect(once.text, `${text} (seed ${seed})`).toBe(text);
        }
      }
    }

    // B2: [속보] promo opener and hype alert brackets never double sirens or prepend ✨ on pass 2
    for (const text of ['[속보] 한정 특가 5000원!', '[속보] 오늘 한정 특가 5000원!']) {
      for (const seed of [1, 7, 19, 42026]) {
        const once = transformText(text, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(once.text, `${text} (seed ${seed})`).not.toContain('🚨 [🚨');
        expect(twice.text, `${text} (seed ${seed})`).toBe(once.text);
      }
    }
    for (const seed of [42026, 1, 7, 19]) {
      const hypeNews = transformText(
        '[속보] 사내 커피머신 결국 고장. 단독 취재 결과 충격적인 사실이 밝혀졌다.',
        { language: 'ko', style: 'hype', seed }
      );
      expect(hypeNews.text, `hype news seed ${seed}`).not.toContain('🚨🚨🚨');
    }

    // B3: theme, style, persona, and text stay stable when promo adds spaces
    const b3 = '집착은 이제 그만! 오늘만 한정 판매 5000원에 구매하면 정말 특별한 선물을 하나 더 드립니다.';
    for (const seed of [1, 7, 19, 42026]) {
      const once = transformText(b3, { language: 'ko', seed });
      const twice = transformText(once.text, { language: 'ko', seed });
      expect(once.stats.detectedTheme).toBe('obsession');
      expect(once.stats.detectedStyle).toBe('promo');
      expect(once.stats.appliedPersona).toBe('⛓️');
      expect(twice.stats.detectedTheme).toBe('obsession');
      expect(twice.stats.detectedStyle).toBe('promo');
      expect(twice.stats.appliedPersona).toBe('⛓️');
      expect(twice.text).toBe(once.text);
    }

    // B4: clear complaints veto promo even with >= 2 exclusive cues; normal 4-pt promo stays promo
    const complaintPromo =
      '할인 쿠폰으로 5000원에 주문했는데 배달팁 4500원에 국물 누락, 최악이다. 다시는 안 시켜.';
    expect(analyzeInput(complaintPromo).style).not.toBe('promo');
    expect(render(complaintPromo, 42026)).not.toMatch(/[０-９]/u);
    expect(analyzeInput('단돈 5000원 판매 이벤트!').style).toBe('promo');

    // B5: negation 안 keeps ❌ before verbs while spatial 안 stays protected
    expect(render('오늘 안 간다', 42026)).toContain('안❌');
    expect(render('버스 안 탔다', 42026)).toContain('안❌');

    // B6: 사과 distinguishes fruit counters from apology phrases
    const apple = render('사과 한 개 먹었다', 42026);
    expect(apple).toMatch(/사과[🍎🍏]/u);
    expect(apple).not.toContain('🙇');
    const apology1 = render('진심으로 사과를 드립니다', 42026);
    expect(apology1).toContain('사과🙇');
    expect(apology1).not.toMatch(/[🍎🍏]/u);
    expect(render('사과 한 줄로 끝낼 일도', 42026)).toContain('사과🙇');

    // B7-KO: negated climax predicate never emits positive emoji or stacks it
    const negClimax = `${'오랜 시간 정말 많이 고민하고 생각하고 기다렸습니다. '.repeat(3)}합격하지 못했다!`;
    for (const seed of [1, 7, 19, 42026]) {
      const out = transformText(negClimax, { language: 'ko', stackEmojis: false, seed }).text;
      expect(out, `B7-KO seed ${seed}`).not.toMatch(/합격.*🎉/u);
      expect(out, `B7-KO seed ${seed}`).not.toMatch(/합격하지\s*못[^\s!]*(\p{Extended_Pictographic})\1/u);
    }

    // Minor 1: \d+연차 does not trigger worker theme
    const gachaPull = '이번 가챠 10연차에 나는 실패했다';
    expect(analyzeInput(gachaPull).theme.id).toBe('gamer');
    expect(render(gachaPull, 42026)).not.toContain('👔');
  });

  it('fixes Astra Round 2 surgical bugs (multiline spec, 배달팁 무료, 안 boundary, 사과 하나, 사랑 안 해)', () => {
    const seeds = [...Array.from({ length: 100 }, (_, i) => i), 42026];

    // 1. Preserve newlines during horizontal whitespace collapse so multiline spec stays spec
    const multiSpec = '체력 100\n마나 50\n방어력 30';
    expect(analyzeInput(multiSpec, 'ko')).toMatchObject({ rhetoric: 'spec', theme: { id: 'spec' } });
    for (const seed of seeds) {
      const once = transformText(multiSpec, { language: 'ko', seed });
      const twice = transformText(once.text, { language: 'ko', seed });
      expect(once.stats.detectedTheme, `spec seed ${seed}`).toBe('spec');
      expect(twice.text, `spec pass2 seed ${seed}`).toBe(once.text);
    }

    // 2. 배달팁 무료 stays promo while angry 배달팁 complaints (even mentioning 무료라더니) stay vetoed
    const freeTip = '한정 특가 5000원! 배달팁 무료!';
    const baitTip = '할인 쿠폰으로 5000원에 주문했는데 배달팁 무료라더니 4500원 받네.';
    expect(analyzeInput(freeTip, 'ko').style).toBe('promo');
    expect(analyzeInput(baitTip, 'ko').style).not.toBe('promo');
    for (const seed of seeds) {
      const freeOnce = transformText(freeTip, { language: 'ko', seed });
      const freeTwice = transformText(freeOnce.text, { language: 'ko', seed });
      expect(freeOnce.stats.detectedStyle, `freeTip seed ${seed}`).toBe('promo');
      expect(freeOnce.text, `freeTip seed ${seed}`).toContain('５０００원');
      expect(freeTwice.text, `freeTip pass2 seed ${seed}`).toBe(freeOnce.text);

      const baitOnce = transformText(baitTip, { language: 'ko', seed });
      const baitTwice = transformText(baitOnce.text, { language: 'ko', seed });
      expect(baitOnce.stats.detectedStyle, `baitTip seed ${seed}`).not.toBe('promo');
      expect(baitOnce.text, `baitTip seed ${seed}`).toContain('4500원');
      expect(baitOnce.text, `baitTip seed ${seed}`).not.toMatch(/[０-９]/u);
      expect(baitTwice.text, `baitTip pass2 seed ${seed}`).toBe(baitOnce.text);
    }
    expect(
      analyzeInput(
        '할인 쿠폰으로 5000원에 주문했는데 배달팁 4500원에 국물 누락, 최악이다. 다시는 안 시켜.',
        'ko'
      ).style
    ).not.toBe('promo');

    // 3. 안 distinguishes negation before predicates from bare/particle spatial nouns
    for (const text of ['전혀 안 불편해', '안 불러', '오늘 안 간다', '버스 안 탔다']) {
      expect(render(text, 42026), text).toContain('안❌');
    }
    for (const text of ['방 안 침대', '방 안', '금고 안에 있던 현금', '오늘 안에 못 잡으면']) {
      expect(render(text, 42026), text).not.toContain('안❌');
    }

    // 4. 사과 하나 (+ particles) is fruit, while 사과합니다 / 사과해 / 진심으로 사과를 드립니다 stay apology
    for (const seed of seeds) {
      const fruit = transformText('사과 하나 먹었다', { language: 'ko', seed }).text;
      expect(fruit, `사과 하나 seed ${seed}`).toMatch(/사과[🍎🍏]/u);
      expect(fruit, `사과 하나 seed ${seed}`).not.toMatch(/(?:🙇|🙏)/u);
    }
    const fruitParticle = render('사과 하나만 먹었다', 42026);
    expect(fruitParticle).toMatch(/사과[🍎🍏]/u);
    expect(fruitParticle).not.toMatch(/(?:🙇|🙏)/u);
    for (const text of ['진심으로 사과를 드립니다', '사과합니다', '사과해']) {
      const out = render(text, 42026);
      expect(out, text).toMatch(/(?:🙇|🙏)/u);
      expect(out, text).not.toMatch(/[🍎🍏]/u);
    }
    for (const seed of [1, 7, 42026]) {
      const notice = render('공식 사과문 게시', seed);
      expect(notice, `사과문 seed ${seed}`).toMatch(/사과문(?:🙇|🙏)/u);
      expect(notice, `사과문 split seed ${seed}`).not.toMatch(/사과(?:🙇|🙏)문/u);
    }

    // 5. 사랑 안 해! suppresses positive heart emojis and climax stacking across all 101 seeds
    const negLove = `${'오랜 시간 정말 많이 고민하고 생각하고 기다렸습니다. '.repeat(3)}사랑 안 해!`;
    for (const seed of seeds) {
      const once = transformText(negLove, { language: 'ko', stackEmojis: false, seed });
      const twice = transformText(once.text, { language: 'ko', stackEmojis: false, seed });
      const tail = once.text.slice(once.text.indexOf('사랑'));
      expect(tail, `사랑 안 해! heart seed ${seed}`).not.toMatch(
        /(?:❤️|💕|💘|💖|💗|💓|💞|💝|♥️|❤|♥)/u
      );
      expect(tail, `사랑 안 해! stack seed ${seed}`).not.toMatch(/(\p{Extended_Pictographic})\1/u);
      expect(twice.text, `사랑 안 해! pass2 seed ${seed}`).toBe(once.text);
    }
  });

  it('revives Korean internet jamo slang tokens including ㄹㅇ', () => {
    const cases: readonly [string, RegExp][] = [
      ['ㄹㅇ', /^ㄹㅇ💯$/u],
      ['ㄷㄷㄷ', /^ㄷㄷㄷ(?:😱|🥶)$/u],
      ['ㅇㄱㄹㅇ', /^ㅇㄱㄹㅇ(?:💯|🔥)$/u],
      ['ㅂㅂㅂㄱ', /^ㅂㅂㅂㄱ(?:💯|⚖️)$/u],
      ['ㄴㅇㄱ', /^ㄴㅇㄱ(?:🤯|⚡)$/u],
      ['ㅎㄷㄷ', /^ㅎㄷㄷ(?:😱|🥶)$/u],
      ['ㄱㅅ', /^ㄱㅅ(?:🙏|🙇)$/u],
      ['ㅇㅅㅇ', /^ㅇㅅㅇ(?:😶|😐)$/u],
    ];
    for (const [token, pattern] of cases) {
      expect(render(token, 42026), token).toMatch(pattern);
    }
  });
});

describe('theater (연뮤) and prayer (기도문) support', () => {
  const allSeeds = [...Array.from({ length: 100 }, (_, i) => i), 42026];
  const chantSeeds = [0, 1, 7, 19, 42026];
  const assertRemoverRoundTrip = (source: string, output: string, label: string): void => {
    const cleaned = removeEmojipasta(output, { language: 'ko' });
    expect(splitGraphemes(cleaned.text).filter(isEmojiGrapheme), `${label} leftover emoji`).toEqual([]);
    expect(cleaned.text.replace(/[^가-힣0-9]/g, ''), `${label} text loss`).toBe(
      source.replace(/[^가-힣0-9]/g, '')
    );
    const pass2 = removeEmojipasta(cleaned.text, { language: 'ko' });
    expect(pass2.text, `${label} remover pass2`).toBe(cleaned.text);
    expect(pass2.removedCount, `${label} remover pass2 count`).toBe(0);
  };

  it('transforms ticketing prayer chants vividly with strict pass-2 idempotency and remover round-trip', () => {
    const chant =
      '티켓팅의 신이시여 오늘 피켓팅에서 포도알을 내려주소서 이선좌는 물러가고 중블 1열을 허락하소서';
    expect(analyzeInput(chant, 'ko')).toMatchObject({
      theme: { id: 'theater' },
      persona: '🎭',
      style: 'madness',
    });
    const required = [
      '티켓팅🎫⚡',
      '신이시여👑🙏✨',
      '피켓팅🎫🔥',
      '포도알🍇🎫',
      '내려주소서🙏✨',
      '이선좌💀😭',
      '물러가고🚫💨',
      '중블🎯💺',
      '허락하소서🙏✨',
    ];
    for (const seed of allSeeds) {
      const once = transformText(chant, { language: 'ko', seed });
      const twice = transformText(once.text, { language: 'ko', seed });
      for (const piece of required) {
        expect(once.text, `chant seed ${seed} missing ${piece}: ${once.text}`).toContain(piece);
      }
      expect(twice.text, `chant pass2 seed ${seed}`).toBe(once.text);
      expect(twice.stats.detectedTheme).toBe(once.stats.detectedTheme);
      expect(twice.stats.detectedStyle).toBe(once.stats.detectedStyle);
      expect(twice.stats.appliedPersona).toBe(once.stats.appliedPersona);
      assertRemoverRoundTrip(chant, once.text, `chant seed ${seed}`);
    }
    for (const repeated of [`${chant}\n${chant}\n${chant}`, `${chant} ${chant} ${chant}`]) {
      for (const seed of chantSeeds) {
        const once = transformText(repeated, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(twice.text, `chant x3 pass2 seed ${seed}`).toBe(once.text);
        assertRemoverRoundTrip(repeated, once.text, `chant x3 seed ${seed}`);
      }
    }
  });

  it('transforms theater viewing posts vividly with strict pass-2 idempotency and remover round-trip', () => {
    const post =
      '연뮤덕 자첫하러 대학로 대극장 갔는데 커튼콜에서 오페라글라스 들고 울다가 텅장돼서 회전문 도는 중 관크만 제발 없기를';
    expect(analyzeInput(post, 'ko')).toMatchObject({
      theme: { id: 'theater' },
      persona: '🎭',
    });
    const required = [
      '연뮤덕🎭💖',
      '자첫🎭✨',
      '대학로🎭🏮',
      '대극장🏛️🎭',
      '커튼콜👏💐',
      '오페라글라스🔭✨',
      '텅장💸🕳️',
      '회전문🌀🚪',
      '관크🤬🔇',
    ];
    for (const seed of allSeeds) {
      const once = transformText(post, { language: 'ko', seed });
      const twice = transformText(once.text, { language: 'ko', seed });
      for (const piece of required) {
        expect(once.text, `theater post seed ${seed} missing ${piece}: ${once.text}`).toContain(piece);
      }
      expect(twice.text, `theater post pass2 seed ${seed}`).toBe(once.text);
      expect(twice.stats.detectedTheme).toBe(once.stats.detectedTheme);
      expect(twice.stats.detectedStyle).toBe(once.stats.detectedStyle);
      expect(twice.stats.appliedPersona).toBe(once.stats.appliedPersona);
      assertRemoverRoundTrip(post, once.text, `theater post seed ${seed}`);
    }
    for (const repeated of [`${post}\n${post}\n${post}`, `${post} ${post} ${post}`]) {
      for (const seed of chantSeeds) {
        const once = transformText(repeated, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(twice.text, `theater post x3 pass2 seed ${seed}`).toBe(once.text);
        assertRemoverRoundTrip(repeated, once.text, `theater post x3 seed ${seed}`);
      }
    }
  });

  it('transforms generic prayer chants with prayer theme and strict pass-2 idempotency', () => {
    const prayer = '낚시의 신이시여 나쁜 놈들 돈을 뺏어 불우한 우리를 도우소서';
    expect(analyzeInput(prayer, 'ko')).toMatchObject({
      theme: { id: 'prayer' },
      persona: '🙏',
    });
    for (const seed of allSeeds) {
      const once = transformText(prayer, { language: 'ko', seed });
      const twice = transformText(once.text, { language: 'ko', seed });
      expect(once.text, `prayer seed ${seed}`).toContain('낚시🎣🐟');
      expect(once.text, `prayer seed ${seed}`).not.toContain('🦦');
      expect(once.text, `prayer seed ${seed}`).toContain('신이시여👑🙏✨');
      expect(once.text, `prayer seed ${seed}`).toContain('불우한😢💦');
      expect(once.text, `prayer seed ${seed}`).toContain('도우소서🙏✨');
      expect(twice.text, `prayer pass2 seed ${seed}`).toBe(once.text);
      expect(twice.stats.detectedTheme).toBe(once.stats.detectedTheme);
      expect(twice.stats.detectedStyle).toBe(once.stats.detectedStyle);
      expect(twice.stats.appliedPersona).toBe(once.stats.appliedPersona);
      assertRemoverRoundTrip(prayer, once.text, `prayer seed ${seed}`);
    }
    for (const repeated of [`${prayer}\n${prayer}\n${prayer}`, `${prayer} ${prayer} ${prayer}`]) {
      for (const seed of chantSeeds) {
        const once = transformText(repeated, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(twice.text, `prayer x3 pass2 seed ${seed}`).toBe(once.text);
        assertRemoverRoundTrip(repeated, once.text, `prayer x3 seed ${seed}`);
      }
    }
  });

  it('maps full theater, prayer, and context-guarded positive vocabulary cleanly', () => {
    const vocabCases: readonly [string, RegExp, string?][] = [
      ['이결좌 당함', /이결좌💀💸/u],
      ['취켓팅 성공하자', /취켓팅🎫🙏/u],
      ['취소표 떴다', /취소표🎟️✨/u],
      ['시방석 걸렸다', /시방석👀🚧/u],
      ['시야방해 심하다', /시야방해👀🚧/u],
      ['뮤지컬 오늘 단차가 좋다', /단차📐👀/u],
      ['이번 가챠 단차로 폭사했다', /단차(?:🎲|🎰)/u],
      ['지연입장 했다', /지연입장🏃💨🚪/u],
      ['연뮤 최고다', /연뮤🎭🎟️/u],
      ['뮤지컬 보러 간다', /뮤지컬🎭🎶/u],
      ['연극 재미있다', /연극🎭🎬/u],
      ['회전러 되었다', /회전러🌀🎭/u],
      ['자둘 하러 간다', /자둘🎭✌️/u],
      ['자셋 하러 대학로 간다', /자셋🎭✨/u],
      ['자첫자막 예정', /자첫자막🎭✨/u],
      ['종일반 달린다', /종일반🎭🔥/u, '종🔔일1️⃣반'],
      ['커튼콜데이 최고', /커튼콜데이📸👏/u],
      ['소극장 공연이다', /소극장🎭✨/u],
      ['앙상블 멋지다', /앙상블🎭🎶/u],
      ['오케스트라 연주 좋다', /오케스트라🎻🎶/u, '🪈'],
      ['프레스콜 영상 봤다', /프레스콜📸🎭/u],
      ['프리뷰 할인이다', /프리뷰🎟️✨/u],
      ['총막 눈물 난다', /총막🎭😭💐/u],
      ['막공 보러 간다', /막공🎭💐/u],
      ['첫공 기대된다', /첫공🎭🎉/u],
      ['첫공에서 만났다', /첫공🎭🎉에서/u],
      ['캐스팅 떴다', /캐스팅🎭📋/u],
      ['캐슷 최고다', /캐슷🎭✨/u],
      ['복을 주소서', /주소서🙏✨/u],
      ['굽어살피소서', /굽어살피소서🙏👑/u],
      ['보우하소서', /보우하소서🙏✨/u],
      ['이루어주소서', /이루어주소서🙏🌟/u],
      ['은혜를 베푸소서', /베푸소서🙏✨/u],
      ['비나이다', /비나이다🙏💦/u],
      ['기도문 외운다', /기도문🙏📜/u],
      ['악귀는 물러가라', /물러가라🚫💨/u],
      ['지켜주소서', /주소서🙏✨/u],
      ['보호하소서', /하소서🙏✨/u],
      ['대학로 뮤지컬 오늘 자막 보러 간다', /자막🎭💐/u],
      ['오글 챙겨서 대극장 간다', /오글🔭✨/u],
      ['오글로 표정 다 봤어', /오글🔭✨로/u],
      ['대표 넘버가 너무 좋다', /넘버🎵🎭가/u],
      ['대극장 뮤지컬 오케 라이브 최고', /오케🎻🎶/u],
      ['뮤지컬 오늘 페어가 레전드', /페어🎭🤝가/u],
      ['취켓팅 실패해서 중블 양도 구해요', /양도🎟️🤝/u],
      ['오늘 본진 막공 보러 대학로 간다', /본진👑💖/u],
      ['대학로 뮤지컬 끝나고 퇴근길 기다렸다', /퇴근길🎭👋/u],
      ['좋아하는 배우 퇴근길 기다렸다', /퇴근길🎭👋/u],
      ['밥 먹고 피켓팅해서 포도알 잡았다', /포도알🍇🎫/u],
    ];
    for (const [text, pattern, banned] of vocabCases) {
      const out = render(text, 42026);
      expect(out, `${text} -> ${out}`).toMatch(pattern);
      if (banned) {
        expect(out, `${text} banned ${banned}`).not.toContain(banned);
      }
      const twice = transformText(out, { language: 'ko', seed: 42026 });
      expect(twice.text, `${text} pass2`).toBe(out);
    }
    const shortPrayer = render('신이시여 도우소서', 42026);
    expect(shortPrayer).toContain('신이시여👑🙏✨');
    expect(shortPrayer).toContain('도우소서🙏✨');
  });

  it('guards everyday Korean words against theater and prayer collisions across 101 seeds', () => {
    const guards: readonly [string, RegExp][] = [
      ['영어 자막 켜줘', /(?:🎭|💐|😭|😴)/u],
      ['자막 켜줘', /(?:🎭|💐|😭|😴)/u],
      ['뮤지컬 영어 자막 켜줘', /자막(?:🎭|💐|😭|😴)/u],
      ['뮤지컬 자막이 안 나와', /자막(?:🎭|💐|😭|😴)/u],
      ['뮤지컬 자막을 켰어', /자막(?:🎭|💐|😭|😴)/u],
      ['뮤지컬 자막이 잘 안 보여', /자막(?:🎭|💐|😭|😴)/u],
      ['뮤지컬 자막을 껐어', /자막(?:🎭|💐|😭|😴)/u],
      ['자막공유', /(?:🎭|💐|😭|😴)/u],
      ['진짜 오글거려', /(?:🔭|🛣️)/u],
      ['오글거리다', /(?:🔭|🛣️)/u],
      ['오글오글', /(?:🔭|🛣️)/u],
      ['오케이 알겠어', /(?:🎻|🎶)/u],
      ['오케 알겠어', /(?:🎻|🎶)/u],
      ['뮤지컬 오케이', /오케이(?:🎻|🎶)/u],
      ['넘버원', /(?:🎵|🎭)/u],
      ['넘버링 작업', /(?:🎵|🎭)/u],
      ['폰 넘버 알려줘', /(?:🎵|🎭)/u],
      ['카드 넘버 확인', /(?:🎵|🎭)/u],
      ['전화 넘버', /(?:🎵|🎭)/u],
      ['차량 넘버 확인', /(?:🎵|🎭)/u],
      ['직장 퇴근길 너무 막힌다', /🎭👋/u],
      ['회사 퇴근길에 뮤지컬 보러 간다', /퇴근길🎭👋/u],
      ['고기 양도 넉넉', /🎟️🤝/u],
      ['양도소득세 신고', /🎟️🤝/u],
      ['블루투스 페어링', /🎭🤝/u],
      ['페어플레이', /🎭🤝/u],
      ['커플 페어 룩 입고 뮤지컬 봤어', /페어🎭🤝/u],
      ['커플 페어 링 끼고 뮤지컬 봤어', /페어🎭🤝/u],
      ['페어 매치', /페어🎭🤝/u],
      ['아군 본진 수비하자', /👑💖/u],
      ['여자둘이 걷는다', /🎭/u],
      ['여자셋이 걷는다', /🎭/u],
      ['혈관크기 측정', /🎭|🤬🔇/u],
      ['혈관크기 측정 후 퇴근길', /🎭/u],
      ['배우자와 퇴근길에 통화했다', /🎭/u],
      ['피아노 배우러 퇴근길에 갔다', /🎭/u],
      ['영어 배우고 퇴근길에 집 갔다', /🎭/u],
      ['어린이집 종일반', /(?:🎭|🔥|🔔|1️⃣)/u],
      ['유치원 종일반 신청', /(?:🎭|🔥|🔔|1️⃣)/u],
      ['포도알을 씻어 먹었다', /(?:🎫|🎭)/u],
      ['샤인머스캣 포도알이 달콤하다', /(?:🎫|🎭)/u],
      ['첫공개 티저 봤다', /(?:첫공🎭🎉|🎭)/u],
      ['배송 주소서식 확인', /(?:🙏|✨|🎭)/u],
      ['단차로 뽑았다', /(?:📐|👀|🎭)/u],
    ];
    const nonTheaterInputs: readonly string[] = [
      '여자둘이 걷는다',
      '여자셋이 걷는다',
      '혈관크기 측정',
      '혈관크기 측정 후 퇴근길',
      '배우자와 퇴근길에 통화했다',
      '피아노 배우러 퇴근길에 갔다',
      '어린이집 종일반',
      '포도알을 씻어 먹었다',
      '첫공개 티저 봤다',
      '배송 주소서식 확인',
      '단차로 뽑았다',
      '영어 자막 켜줘',
      '자막공유',
      '폰 넘버 알려줘',
      '카드 넘버 확인',
      '전화 넘버',
    ];
    for (const text of nonTheaterInputs) {
      expect(analyzeInput(text, 'ko').theme.id, `${text} theme`).not.toBe('theater');
    }
    expect(analyzeInput('배송 주소서식 확인', 'ko').theme.id).not.toBe('prayer');
    for (const seed of allSeeds) {
      for (const [text, banned] of guards) {
        const once = transformText(text, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(once.text, `${text} pass1 (seed ${seed}) -> ${once.text}`).not.toMatch(banned);
        expect(twice.text, `${text} pass2 (seed ${seed}) -> ${twice.text}`).not.toMatch(banned);
        expect(twice.text, `${text} idempotent (seed ${seed})`).toBe(once.text);
        expect(twice.stats.detectedTheme, `${text} theme stable (seed ${seed})`).toBe(
          once.stats.detectedTheme
        );
        expect(twice.stats.detectedStyle, `${text} style stable (seed ${seed})`).toBe(
          once.stats.detectedStyle
        );
        expect(twice.stats.appliedPersona, `${text} persona stable (seed ${seed})`).toBe(
          once.stats.appliedPersona
        );
      }
      expect(render('오케이 알겠어', seed), `오케이 seed ${seed}`).toMatch(/오케이(?:🆗|🙆‍♀️)/u);
      expect(render('직장 퇴근길 너무 막힌다', seed), `직장 퇴근길 seed ${seed}`).toMatch(
        /퇴근(?:🏃✨|🎉)/u
      );
      expect(render('회사 퇴근길에 뮤지컬 보러 간다', seed), `회사 퇴근길 seed ${seed}`).toMatch(
        /퇴근(?:🏃✨|🎉)/u
      );
      expect(render('혈관크기 측정 후 퇴근길', seed), `혈관크기 퇴근길 seed ${seed}`).toMatch(
        /퇴근(?:🏃✨|🎉)/u
      );
      expect(render('포도알을 씻어 먹었다', seed), `포도알 fruit seed ${seed}`).toContain('포도알🍇');
      expect(render('샤인머스캣 포도알이 달콤하다', seed), `샤인머스캣 포도알 seed ${seed}`).toContain(
        '포도알🍇'
      );
      expect(render('단차로 뽑았다', seed), `단차 gacha seed ${seed}`).toMatch(/단차(?:🎲|🎰)/u);
    }
  });
});

describe('negative-prefix, attached-negation, and post-negation antonym collision protection (KO, 85 types)', () => {
  const allSeeds = [...Array.from({ length: 100 }, (_, i) => i), 42026];

  const assertRemoverRoundTrip = (source: string, output: string, label: string): void => {
    const cleaned = removeEmojipasta(output, { language: 'ko' });
    expect(splitGraphemes(cleaned.text).filter(isEmojiGrapheme), `${label} leftover emoji`).toEqual([]);
    expect(cleaned.text.replace(/[^가-힣0-9]/g, ''), `${label} text loss`).toBe(
      source.replace(/[^가-힣0-9]/g, '')
    );
    const pass2 = removeEmojipasta(cleaned.text, { language: 'ko' });
    expect(pass2.text, `${label} remover pass2`).toBe(cleaned.text);
    expect(pass2.removedCount, `${label} remover pass2 count`).toBe(0);
  };

  it('blocks all 37 P0 negative-prefix collisions across 101 seeds and keeps explicit failure emojis', () => {
    const p0Prefixes: readonly [string, RegExp][] = [
      ['불합격', /🎉|🈴/u],
      ['서류불합격', /🎉|🈴/u],
      ['최종불합격', /🎉|🈴/u],
      ['전원불합격', /🎉|🈴/u],
      ['불합격자', /🎉|🈴/u],
      ['불확실', /✅/u],
      ['불분명', /✅|💯/u],
      ['불건강', /💪|🍎|🫚/u],
      ['불이익', /🉐/u],
      ['불인정', /✅|👏/u],
      ['불평등', /🟰/u],
      ['비추천', /👍/u],
      ['비공개', /📢/u],
      ['비과금', /💳|💸/u],
      ['비동의', /💯|👊/u],
      ['비동의입니다', /💯|👊/u],
      ['미합격', /🎉|🈴/u],
      ['미당첨', /🎉|🎰/u],
      ['이벤트에 미당첨됐어', /미당첨[^\s]*(?:🎉|🎰)/u],
      ['나 이번에도 미당첨이야', /미당첨[^\s]*(?:🎉|🎰)/u],
      ['미완료', /☑️|✅/u],
      ['미확인', /🙆|✅/u],
      ['미동의', /💯|👊/u],
      ['미동의입니다', /💯|👊/u],
      ['미합의', /🤝/u],
      ['미합의입니다', /🤝/u],
      ['미졸업', /🎓|👨‍🎓/u],
      ['미연결', /🛜/u],
      ['미공개', /📢/u],
      ['미결제', /💳/u],
      ['미배송', /🚚|📦/u],
      ['미발송', /📩/u],
      ['미배달', /🚚/u],
      ['미수신', /📥|📲/u],
      ['미환불', /💸/u],
      ['미투표', /🗳️|☑️/u],
      ['무능력', /💪|⚡/u],
      ['무득점', /💯/u],
      ['무과금', /💳|💸/u],
      ['무보장', /💯|🛡️/u],
      ['무수익', /📈|💰/u],
      ['무이익', /🉐/u],
      ['무효과', /✨|📈/u],
      ['역성장', /📈|💹/u],
      ['역효과', /✨|📈/u],
      ['저득점', /💯/u],
    ];
    const explicitFailures: readonly [string, RegExp][] = [
      ['불합격', /불합격(?:😭|💀)/u],
      ['서류불합격', /서류불합격(?:😭|💀)/u],
      ['최종불합격', /최종불합격(?:😭|💀)/u],
      ['전원불합격', /전원불합격(?:😭|💀)/u],
      ['불합격자', /불합격자(?:😭|💀)/u],
      ['미합격', /미합격(?:😭|💀)/u],
      ['미당첨', /미당첨(?:😭|💔)/u],
    ];
    for (const seed of allSeeds) {
      for (const [input, banned] of p0Prefixes) {
        const once = transformText(input, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(once.text, `${input} seed ${seed} -> ${once.text}`).not.toMatch(banned);
        expect(twice.text, `${input} pass2 seed ${seed}`).toBe(once.text);
        assertRemoverRoundTrip(input, once.text, `${input} seed ${seed}`);
      }
      for (const [input, expected] of explicitFailures) {
        expect(transformText(input, { language: 'ko', seed }).text, `${input} explicit seed ${seed}`).toMatch(expected);
      }
    }
  });

  it('blocks all 12 P0 attached-negation and 15 P0 post-negation collisions across 101 seeds', () => {
    const attachedPosBanned = /😍|🥰|😋|❤️|👌|🏆|😎|😆|🤩|👍|✨|🙂|🤤|🎉|🎁/;
    const attachedItems = [
      '안좋아해',
      '난 안좋아해',
      '안예뻐',
      '전혀 안예뻐 진짜',
      '안행복해',
      '안맛있어',
      '안사랑해',
      '안괜찮아',
      '못이겼어',
      '결국 못이겼어',
      '안멋있어',
      '안기쁘네',
      '안기대돼',
      '안예쁘다',
      '안좋은',
    ];
    const postNegItems: readonly [string, RegExp][] = [
      ['우승실패', /🏆/u],
      ['당첨취소', /🎉|🎰/u],
      ['합격취소', /🎉|🈴/u],
      ['결제미완료', /💳|☑️/u],
      ['결제미확인', /💳|🙆/u],
      ['배송불가', /🚚|📦/u],
      ['배송불가능', /🚚|📦/u],
      ['환불불가', /💸/u],
      ['결제불가', /💳/u],
      ['카드가 결제불가야', /결제[^\s]*💳/u],
      ['거래불가', /🤝/u],
      ['공개불가', /📢/u],
      ['결제거절', /💳/u],
      ['결제취소', /💳/u],
      ['수익없어', /📈|💰/u],
      ['효과없어', /✨|📈/u],
    ];
    const explicitPostFailures: readonly [string, RegExp][] = [
      ['우승실패', /우승실패(?:📉|😭)/u],
      ['당첨취소', /당첨취소(?:❌|😭)/u],
      ['합격취소', /합격취소(?:❌|😭)/u],
      ['결제거절', /결제거절(?:🚫|❌)/u],
      ['결제불가', /결제불가(?:🚫|❌)/u],
      ['결제취소', /결제취소(?:🚫|❌)/u],
      ['배송불가', /배송불가(?:🚫|❌)/u],
      ['배송불가능', /배송불가능(?:🚫|❌)/u],
      ['환불불가', /환불불가(?:🚫|❌)/u],
      ['거래불가', /거래불가(?:🚫|❌)/u],
      ['공개불가', /공개불가(?:🚫|❌)/u],
    ];
    for (const seed of allSeeds) {
      for (const input of attachedItems) {
        const once = transformText(input, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(once.text, `${input} seed ${seed} -> ${once.text}`).not.toMatch(attachedPosBanned);
        if (input.includes('못이겼어')) {
          expect(once.text, `${input} hourglass seed ${seed} -> ${once.text}`).not.toContain('⏳');
          expect(once.text, `${input} mot seed ${seed} -> ${once.text}`).toContain('못❌이겼어');
        }
        expect(twice.text, `${input} pass2 seed ${seed}`).toBe(once.text);
        assertRemoverRoundTrip(input, once.text, `${input} seed ${seed}`);
      }
      for (const [input, banned] of postNegItems) {
        const once = transformText(input, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(once.text, `${input} seed ${seed} -> ${once.text}`).not.toMatch(banned);
        expect(twice.text, `${input} pass2 seed ${seed}`).toBe(once.text);
        assertRemoverRoundTrip(input, once.text, `${input} seed ${seed}`);
      }
      for (const [input, expected] of explicitPostFailures) {
        expect(transformText(input, { language: 'ko', seed }).text, `${input} explicit seed ${seed}`).toMatch(expected);
      }
    }
  });

  it('blocks all 21 P1 word-split and wrong-meaning negative compounds across 101 seeds', () => {
    const p1Items: readonly [string, RegExp][] = [
      ['인사불성', /🖐️|🫡/u],
      ['불만족', /🙎‍♂️|🙎‍♀️|😊|😆/u],
      ['불만족스럽다', /🙎‍♂️|🙎‍♀️|😊|😆/u],
      ['부정확', /🙂‍↔️/u],
      ['부적합', /🧿|🪬/u],
      ['불안전', /😰|🌀|🫦|🦺|🛟/u],
      ['불신임', /🤨|🤦/u],
      ['불안정', /😰|🌀|🫦/u],
      ['부자연', /🤑|💎|💶|🧐|🐞|🐌/u],
      ['부자연스러워', /🤑|💎|💶|🧐|🐞|🐌/u],
      ['부적절', /🧿|🪬/u],
      ['비상식', /🚨/u],
      ['미사용', /📿/u],
      ['무기력', /🔫|🔪|⚔️|🏺/u],
      ['무기한', /🔫|🔪|⚔️|🏺/u],
      ['무기한으로', /🔫|🔪|⚔️|🏺/u],
      ['반사회', /🪞/u],
      ['교환불가', /💸|💱/u],
      ['비흡연자', /🚬|🚭/u],
      ['미경험자', /📚/u],
      ['미계약', /🧛‍♀️|📜/u],
      ['무보수', /👷‍♂️|👷‍♀️/u],
      ['무근본', /🌳|👑/u],
      ['근본없네', /🌳|👑/u],
    ];
    for (const seed of allSeeds) {
      for (const [input, banned] of p1Items) {
        const once = transformText(input, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(once.text, `${input} seed ${seed} -> ${once.text}`).not.toMatch(banned);
        expect(twice.text, `${input} pass2 seed ${seed}`).toBe(once.text);
        assertRemoverRoundTrip(input, once.text, `${input} seed ${seed}`);
      }
      expect(transformText('교환불가', { language: 'ko', seed }).text, `교환불가 seed ${seed}`).toMatch(
        /교환불가(?:🚫|❌)/u
      );
    }
  });

  it('preserves positive controls, intentional puns, and user custom rules across 101 seeds', () => {
    const positiveControls: readonly [string, RegExp][] = [
      ['합격', /합격🎉/u],
      ['최종합격', /합격🎉/u],
      ['강력추천', /강력💪추천👍/u],
      ['준우승', /준우승🥈/u],
      ['한미합의입니다', /합의🤝/u],
      ['당첨', /당첨(?:🎉|🎰)/u],
      ['결제', /결제💳/u],
      ['배송', /배송🚚/u],
      ['우승', /우승🏆/u],
      ['추천', /추천👍/u],
      ['동의', /동의(?:💯|👊)/u],
      ['확인', /확인🙆/u],
      ['완료', /완료☑️/u],
      ['수익', /수익(?:📈|💰)/u],
      ['효과', /효과(?:✨|📈)/u],
      ['불고기', /불고기🥩/u],
      ['비바람', /비바람(?:🌬️|💨)/u],
      ['불행', /불행(?:🌧️|🥀)/u],
      ['불안', /불안(?:😰|🌀)/u],
      ['불편', /불편(?:😣|🙏)/u],
      ['무소과금', /무소과금(?:🪙|🧘)/u],
      ['취소표', /취소표🎟️✨/u],
      ['불가능', /불🔥가능/u],
      ['오해', /오5️⃣해🌞/u],
      ['사용불가', /사4️⃣용🐲불가/u],
      ['이해불가', /이해🌞🌞불가/u],
    ];
    for (const seed of allSeeds) {
      for (const [input, expected] of positiveControls) {
        const once = transformText(input, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(once.text, `${input} seed ${seed} -> ${once.text}`).toMatch(expected);
        expect(twice.text, `${input} pass2 seed ${seed}`).toBe(once.text);
      }
      const custom = transformText('불합격', {
        language: 'ko',
        seed,
        customRules: [{ id: 'c1', keyword: '합격', emoji: '🦊' }],
      });
      expect(custom.text, `custom rule seed ${seed}`).toContain('합격🦊');
    }
  });

  it('fixes Astra 6.3 review edge cases across 101 seeds', () => {
    const bannedCases: readonly [string, RegExp][] = [
      ['불건강한 생활', /💪|🍎|🫚/u],
      ['불건강하다', /💪|🍎|🫚/u],
      ['불건강해', /💪|🍎|🫚/u],
      ['미동의자', /🪑|💺|💯|👊/u],
      ['미동의자는', /🪑|💺|💯|👊/u],
      ['비동의자', /🪑|💺|💯|👊/u],
      ['미결제자', /🧎|💳/u],
      ['미결제자가', /🧎|💳/u],
      ['강력비추천', /👍/u],
      ['전면비공개', /📢/u],
      ['미당첨자', /🎉|🎰|미당첨[^\s]+자/u],
      ['미합격자', /🎉|🈴|미합격[^\s]+자/u],
      ['당첨취소표', /❌|😭|당첨취소[^\s]+표/u],
      ['당첨 안 됐다', /🎉|🎰/u],
      ['합격 못 했다', /🎉|🈴/u],
    ];
    const requiredCases: readonly [string, RegExp][] = [
      ['강력비추천', /강력💪비추천/u],
      ['미당첨자', /미당첨자(?:😭|💔)/u],
      ['미합격자', /미합격자(?:😭|💀)/u],
      ['당첨됐지만 못 가', /당첨(?:🎉|🎰)됐지만/u],
      ['한미합의입니다', /합의🤝/u],
      ['비나이다', /비나이다🙏💦/u],
      ['무관심', /무관심🤷/u],
      ['당첨취소', /당첨취소(?:❌|😭)/u],
    ];
    for (const seed of allSeeds) {
      for (const [input, banned] of bannedCases) {
        const once = transformText(input, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(once.text, `${input} seed ${seed} -> ${once.text}`).not.toMatch(banned);
        expect(twice.text, `${input} pass2 seed ${seed}`).toBe(once.text);
        assertRemoverRoundTrip(input, once.text, `${input} seed ${seed}`);
      }
      for (const [input, expected] of requiredCases) {
        const once = transformText(input, { language: 'ko', seed });
        const twice = transformText(once.text, { language: 'ko', seed });
        expect(once.text, `${input} seed ${seed} -> ${once.text}`).toMatch(expected);
        expect(twice.text, `${input} pass2 seed ${seed}`).toBe(once.text);
        if (input === '당첨됐지만 못 가') {
          expect(removeEmojipasta(once.text, { language: 'ko' }).text, `exact clean seed ${seed}`).toBe(
            '당첨됐지만 못 가'
          );
        } else {
          assertRemoverRoundTrip(input, once.text, `${input} seed ${seed}`);
        }
      }
      const hanmiBare = transformText('한미합의', { language: 'ko', seed });
      expect(transformText(hanmiBare.text, { language: 'ko', seed }).text).toBe(hanmiBare.text);
      assertRemoverRoundTrip('한미합의', hanmiBare.text, `한미합의 seed ${seed}`);
    }
  });
});

describe('Item 216: KO homonym/suffix fixes and combat/fantasy/body vocabulary (101 seeds)', () => {
  const seeds = Array.from({ length: 101 }, (_, i) => i);

  const assertIdempotentAndClean = (source: string, seed: number): string => {
    const once = transformText(source, { language: 'ko', seed });
    const twice = transformText(once.text, { language: 'ko', seed });
    expect(twice.text, `pass2 idempotency [${source}] seed ${seed}`).toBe(once.text);
    const cleaned = removeEmojipasta(once.text, { language: 'ko' });
    expect(
      splitGraphemes(cleaned.text).filter(isEmojiGrapheme),
      `leftover emoji [${source}] seed ${seed}: ${cleaned.text}`
    ).toEqual([]);
    expect(cleaned.text.replace(/[^가-힣0-9]/g, ''), `text loss [${source}] seed ${seed}`).toBe(
      source.replace(/[^가-힣0-9]/g, '')
    );
    const remPass2 = removeEmojipasta(cleaned.text, { language: 'ko' });
    expect(remPass2.text, `remover pass2 [${source}] seed ${seed}`).toBe(cleaned.text);
    expect(remPass2.removedCount, `remover pass2 count [${source}] seed ${seed}`).toBe(0);
    return once.text;
  };

  it('fixes homonym, suffix, split, flame, head, and multi-line past-tense regressions', () => {
    const jwiVerbs = ['쥐고', '쥐어', '쥐며', '쥐었다', '쥔', '쥐는', '쥐자', '쥐니', '쥐면', '쥐게'];
    const nunaEndings = [
      '휘통 치누나',
      '바람이 불어 가누나',
      '봄이 오누나',
      '꽃이 피누나',
      '강물이 흐르누나',
      '해가 지누나',
      '멀리 보누나',
      '이름을 부르누나',
      '높이 뛰누나',
    ];
    const gataForms = ['같은 생각이다', '같다', '같아 보인다', '같고 다르다'];
    const flameCases = ['불꽃 같은 눈을 번뜩였다', '불꽃이 타오른다', '불꽃 튀는 대결'];
    const combatHeadCases = [
      '괴수의 머리를 베어냈다',
      '머리를 들고 외쳤다',
      '머리가 아프다',
      '머리를 쓰다',
    ];
    const archaicPoem =
      '바람이 불었네\n구름이 있었도다\n어둠이 걷혔느냐\n별빛이 빛났다네';

    for (const seed of seeds) {
      const swordGrasp = assertIdempotentAndClean('그는 보팔검을 손에 쥐고 앞으로 나섰다', seed);
      expect(swordGrasp, `swordGrasp seed ${seed}`).toMatch(/보팔검(?:⚔️|🗡️)/u);
      expect(swordGrasp, `swordGrasp grasp seed ${seed}`).toContain('쥐✊고');
      expect(swordGrasp, `swordGrasp mouse seed ${seed}`).not.toMatch(/[🐭🐀🐁]/u);

      for (const verb of jwiVerbs) {
        const out = assertIdempotentAndClean(verb, seed);
        expect(out, `jwi verb ${verb} seed ${seed}`).not.toMatch(/[🐭🐀🐁]/u);
      }

      for (const line of nunaEndings) {
        const out = assertIdempotentAndClean(line, seed);
        expect(out, `nuna ending ${line} seed ${seed}`).not.toContain('💁');
      }

      for (const line of gataForms) {
        const out = assertIdempotentAndClean(line, seed);
        expect(out, `gata ${line} seed ${seed}`).not.toContain('➖');
      }

      for (const line of flameCases) {
        const out = assertIdempotentAndClean(line, seed);
        expect(out, `flame ${line} seed ${seed}`).toContain('불꽃🔥');
        expect(out, `flame minus ${line} seed ${seed}`).not.toContain('➖');
        expect(out, `flame fireworks ${line} seed ${seed}`).not.toContain('🎆');
      }

      const slayer = assertIdempotentAndClean('그는 괴수를 죽이고 머리를 가지고 돌아왔다', seed);
      expect(slayer, `slayer monster seed ${seed}`).toMatch(/괴수(?:👹|🐉)/u);
      expect(slayer, `slayer kill seed ${seed}`).toMatch(/죽이(?:🔪|💀)/u);
      expect(slayer, `slayer head seed ${seed}`).toMatch(/머리(?:🧠|🗣️)/u);
      expect(slayer, `slayer no salon seed ${seed}`).not.toMatch(/[💇💆]/u);

      for (const line of combatHeadCases) {
        const out = assertIdempotentAndClean(line, seed);
        expect(out, `head no salon ${line} seed ${seed}`).not.toMatch(/[💇💆]/u);
        if (line.includes('아프다')) {
          expect(out, `headache ${line} seed ${seed}`).toMatch(/머리(?:🤯|🤕)/u);
        } else {
          expect(out, `head safe ${line} seed ${seed}`).toMatch(/머리(?:🧠|🗣️)/u);
        }
      }

      const yokaiWarn = assertIdempotentAndClean('잡아요괴를 조심하라', seed);
      expect(yokaiWarn, `yokai split seed ${seed}`).not.toContain('잡✊아');
      expect(yokaiWarn, `yokai icon seed ${seed}`).toMatch(/요괴(?:👹|👾)/u);
      expect(yokaiWarn, `warn icon seed ${seed}`).toMatch(/조심(?:⚠️|👀)/u);

      const unknownName = assertIdempotentAndClean('잡아돌이가 나타났다', seed);
      expect(unknownName, `unknownName split seed ${seed}`).not.toContain('잡✊아');

      const poemOut = assertIdempotentAndClean(archaicPoem, seed);
      const hourglassCount = splitGraphemes(poemOut).filter((g) => g === '⏳').length;
      expect(hourglassCount, `poem hourglass cap seed ${seed}: ${poemOut}`).toBeLessThanOrEqual(1);
    }
  });

  it('maps combat, fantasy, weapon, body, and warning vocabulary across 101 seeds', () => {
    const positiveCases: readonly [string, RegExp, RegExp?][] = [
      ['칼날이 쓱싹 번뜩였다', /칼날(?:⚔️|🗡️)/u],
      ['장검을 뽑아 들었다', /장검(?:⚔️|🗡️)/u],
      ['성검이 빛났다', /성검(?:⚔️|✨)/u],
      ['마검이 울렸다', /마검(?:⚔️|😈)/u],
      ['단검을 품었다', /단검🗡️/u],
      ['대검을 휘둘렀다', /대검(?:⚔️|🗡️)/u],
      ['보검을 바쳤다', /보검(?:⚔️|🗡️)/u],
      ['명검을 얻었다', /명검(?:⚔️|🗡️)/u],
      ['쌍검을 들었다', /쌍검⚔️/u],
      ['검을 뽑았다', /검(?:⚔️)/u],
      ['검이 부러졌다', /검(?:⚔️)/u],
      ['검의 날이 섰다', /검(?:⚔️)/u],
      ['검으로 베었다', /검(?:⚔️)/u],
      ['턱으로 물고 발톱으로 할퀼 것이니', /턱(?:😬|🦴).*물고(?:🦷|💢).*발톱(?:🐾|🦅).*할퀼(?:🐾|💢)/u, /[🐟💧]/u],
      ['이로 물고 놓지 않았다', /물고🦷/u, /[🐟💧]/u],
      ['턱으로 물어뜯었다', /턱(?:😬|🦴).*물어뜯(?:🦷|💢)/u, /물💧어/u],
      ['내 품에 안기거라', /품(?:🫂|🤗).*안기(?:🫂|🤗)/u],
      ['품으로 돌아왔다', /품(?:🫂|🤗)/u],
      ['희망을 품다', /품다(?:🫂|🤗)/u],
      ['꿈을 품고', /품고(?:🫂|🤗)/u],
      ['뜻을 품어', /품어(?:🫂|🤗)/u],
      ['숲을 헤매다', /헤매(?:🧭|😵‍💫)/u],
      ['눈을 부라리며', /부라리(?:👁️|😠)/u],
      ['숨을 돌리며', /돌리(?:😮‍💨|💨)/u, /🫁/u],
      ['잠시 숨돌리다', /숨돌리(?:😮‍💨|💨)/u, /🫁/u],
    ];
    for (const seed of seeds) {
      for (const [text, expected, banned] of positiveCases) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `vocab [${text}] seed ${seed} -> ${out}`).toMatch(expected);
        if (banned) {
          expect(out, `vocab banned [${text}] seed ${seed} -> ${out}`).not.toMatch(banned);
        }
      }
    }
  });

  it('preserves everyday Korean counterexamples and blocks homonym leaks across 101 seeds', () => {
    const expectedCases: readonly [string, RegExp, RegExp?][] = [
      ['생쥐', /생쥐(?:🐁|🐀)/u],
      ['집쥐', /집쥐(?:🐭|🐁)/u],
      ['쥐가 나왔다', /쥐(?:🐀|🐭|🐁)/u],
      ['쥐를 잡았다', /쥐(?:🐀|🐭|🐁)/u],
      ['쥐새끼', /쥐새끼(?:🐭|🐁)/u],
      ['쥐처럼', /쥐(?:🐀|🐭|🐁)/u],
      ['친누나', /친누나💁/u],
      ['큰누나', /큰누나💁/u],
      ['작은누나', /작은누나💁/u, /작은🤏누나/u],
      ['사촌누나', /사촌누나💁/u],
      ['누나가 왔다', /누나💁/u],
      ['친언니', /친언니💁/u],
      ['큰오빠', /큰오빠🙋/u],
      ['미용실에서 머리 잘랐다', /머리💇/u],
      ['머리 감았다', /머리💇/u],
      ['머리 스타일이 좋다', /머리💇/u],
      ['긴 머리', /머리💇/u],
      ['머리숱이 많다', /머리숱💇/u],
      ['머리결이 좋다', /머리결💇/u],
      ['머리카락이 길다', /머리카락💇/u],
      ['불꽃놀이 보러 가자', /불꽃놀이🎆/u, /🔥불꽃🌹/u],
      ['물고기가 헤엄친다', /물고기(?:🐟|🐡|🐠|🦈)/u, /🦷/u],
      ['물을 마시다', /물💧을/u, /🦷/u],
      ['잡아라', /잡✊/u],
      ['잡고 있다', /잡✊/u],
      ['잡았다', /잡✊/u],
      ['잡아', /잡✊/u],
      ['잡혀갔다', /잡혀✊/u],
      ['잡아먹었다', /잡✊/u],
    ];
    const blockedCases: readonly [string, RegExp][] = [
      ['검색하다', /(?:⚔️|🗡️)/u],
      ['검사하다', /(?:⚔️|🗡️)/u],
      ['검증하다', /(?:⚔️|🗡️)/u],
      ['검토하다', /(?:⚔️|🗡️)/u],
      ['검정색', /(?:⚔️|🗡️)/u],
      ['검은 고양이', /(?:⚔️|🗡️)/u],
      ['검찰청', /(?:⚔️|🗡️)/u],
      ['검역소', /(?:⚔️|🗡️)/u],
      ['건강검진', /(?:⚔️|🗡️)/u],
      ['검문소', /(?:⚔️|🗡️)/u],
      ['검수하다', /(?:⚔️|🗡️)/u],
      ['검열하다', /(?:⚔️|🗡️)/u],
      ['정보검색', /(?:⚔️|🗡️)/u],
      ['적성검사', /(?:⚔️|🗡️)/u],
      ['대장검사', /(?:⚔️|🗡️)/u],
      ['실명검증', /(?:⚔️|🗡️)/u],
      ['대검찰청', /(?:⚔️|🗡️)/u],
      ['제품 품질이 좋다', /[🫂🤗]/u],
      ['품절이다', /[🫂🤗]/u],
      ['제품에 하자가 있다', /[🫂🤗]/u],
      ['상품으로 교환했다', /[🫂🤗]/u],
      ['물품을 받았다', /[🫂🤗]/u],
      ['작품이 훌륭하다', /[🫂🤗]/u],
      ['부품의 가격', /[🫂🤗]/u],
      ['품목 확인', /[🫂🤗]/u],
      ['명품 신품 중고품', /[🫂🤗]/u],
      ['기념품 생필품 소모품', /[🫂🤗]/u],
      ['화장품 식료품 의약품', /[🫂🤗]/u],
      ['교환품 반품', /[🫂🤗]/u],
      ['품위와 품격', /[🫂🤗]/u],
      ['턱없이 부족하다', /[😬🦴]/u],
      ['문턱을 넘었다', /[😬🦴]/u],
      ['턱걸이 연습', /[😬🦴]/u],
      ['한턱 쏘다', /[😬🦴]/u],
      ['한 턱 내다', /[😬🦴]/u],
      ['턱밑까지 왔다', /[😬🦴]/u],
      ['숨이 턱 막히다', /[😬🦴]/u],
    ];
    for (const seed of seeds) {
      for (const [text, expected, banned] of expectedCases) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `counterexample [${text}] seed ${seed} -> ${out}`).toMatch(expected);
        if (banned) {
          expect(out, `counterexample banned [${text}] seed ${seed} -> ${out}`).not.toMatch(banned);
        }
      }
      for (const [text, banned] of blockedCases) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `blocked [${text}] seed ${seed} -> ${out}`).not.toMatch(banned);
      }
    }
  });

  it('keeps all 32 Astra R1 appendix inputs strictly idempotent across 101 seeds', () => {
    const appendixInputs: readonly string[] = [
      '머리가 아프다 머리가 아프다',
      '죽였느냐 죽었다',
      '괴수의 머리 머리',
      '머리가 아프다 머리도 아프다',
      '머리가 아프고 머리가 아프다',
      '머리가 아프다 또 머리가 아프다',
      '머리가 아프다 머리가 아프다!',
      '머리가 아프다 머리가 아프다\n기뮳었네\n낄코쳤다네',
      '죽였느냐 죽었다\n있었도다\n기뮳었네\n낄코쳤다네',
      '죽였느냐 죽었다\n있었도다\n기뮳었네',
      '죽였느냐 죽었다\n있었도다\n기뮳었네\n낄코쳤다네⏳',
      '죽였느냐 죽었다\n⏳ 있었도다\n기뮳었네\n낄코쳤다네',
      '죽였다 죽었다',
      '죽이고 죽었다',
      '죽이고 나도 죽었다',
      '죽였다가 죽었다',
      '죽였는데 죽었다',
      '죽였느냐 이미 죽었다',
      '죽였느냐 모두 죽었다',
      '죽였느냐 그가 죽었다',
      '괴수의 머리와 머리',
      '괴수의 머리를 머리 위에',
      '머리가 아프다 너무 머리가 아프다',
      '죽였느냐 죽었느냐',
      '죽였느냐 죽었다고',
      '죽이는 자도 죽었다',
      '죽이고 죽는다',
      '죽이고 죽어라',
      '죽였느냐 아니면 죽었느냐',
      '죽이고 죽는 싸움',
      '머리 머리 머리',
      '⏳ 죽였느냐 죽었다',
    ];
    for (const seed of seeds) {
      for (const input of appendixInputs) {
        assertIdempotentAndClean(input, seed);
      }
    }
  });

  it('restores 1-syllable verb inflections and guards magazine 잡지 across 101 seeds', () => {
    const restoredVerbs: readonly [string, RegExp][] = [
      ['먹었으면', /먹(?:🍽️|😋)/u],
      ['죽었으면', /죽(?:🔪|💀)/u],
      ['잡았으니', /잡✊/u],
      ['먹더라고요', /먹(?:🍽️|😋)/u],
      ['보더라고요', /보👀/u],
      ['자더라고요', /자😴/u],
      ['쓰더라고요', /쓰✍️/u],
      ['타더라고요', /타🚗/u],
      ['잡아준다', /잡✊/u],
      ['먹어본다', /먹(?:🍽️|😋)/u],
      ['죽어간다', /죽(?:🔪|💀)/u],
      ['잡아낸다', /잡✊/u],
      ['잡아먹히다', /잡✊/u],
      ['잡아놨다', /잡✊/u],
    ];
    const magazineNouns = [
      '잡지',
      '월간 잡지를 읽었다',
      '잡지가 재미있다',
      '잡지는 여기 있다',
      '잡지에 실렸다',
    ];
    const negativeJapji = ['잡지 마', '잡지 못한다', '잡지 않는다'];
    for (const seed of seeds) {
      for (const [text, expected] of restoredVerbs) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `restored verb [${text}] seed ${seed} -> ${out}`).toMatch(expected);
      }
      for (const text of magazineNouns) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `magazine [${text}] seed ${seed} -> ${out}`).not.toContain('잡✊지');
      }
      for (const text of negativeJapji) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `neg verb [${text}] seed ${seed} -> ${out}`).toContain('잡✊지');
      }
    }
  });

  it('fixes Astra R1 homonym, polysemy, cross-line context, and theme regressions across 101 seeds', () => {
    const blockedCases: readonly [string, RegExp][] = [
      ['전복죽이 맛있다', /[🔪💀]/u],
      ['죽이 식었다', /[🔪💀]/u],
      ['단발성 행사', /💇/u],
      ['염색체', /💇/u],
      ['머리를 감싸다', /💇/u],
      ['머리말', /(?:🧠|🗣️|💇)/u],
      ['글머리', /(?:🧠|🗣️|💇)/u],
      ['머리맡', /(?:🧠|🗣️|💇)/u],
      ['패배를 안기다', /(?:🫂|🤗|안❌)/u],
      ['충격을 안겼다', /(?:🫂|🤗|안❌)/u],
      ['기쁨을 안겨주다', /(?:🫂|🤗|안❌)/u],
      ['안겨', /안❌/u],
      ['안겼다', /안❌/u],
      ['품에 안고', /안❌/u],
      ['품이 든다', /[🫂🤗]/u],
      ['품을 들였다', /[🫂🤗]/u],
      ['턱하고 놓았다', /[😬🦴]/u],
      ['쥐가 났다', /[🐭🐀🐁]/u],
      ['검은 고양이', /(?:⚔️|🗡️)/u],
    ];
    const expectedCases: readonly [string, RegExp, RegExp?][] = [
      ['헤어지고 머리가 아프다', /머리(?:🤯|🤕)/u, /💇/u],
      ['파마산 치즈를 먹고 머리가 아프다', /머리(?:🤯|🤕)/u, /💇/u],
      ['진단검사 후 머리를 잘랐다', /머리💇/u, /(?:⚔️|🗡️)/u],
      ['쥐는 동물이다', /쥐(?:🐀|🐭|🐁)는/u],
      ['쥐가 나왔다', /쥐(?:🐀|🐭|🐁)/u],
      ['검은 날카롭다', /검⚔️은/u],
      ['불꽃이 터졌다', /불꽃🎆이/u, /🌹/u],
    ];
    const fallbackThemeInputs = [
      '현장검증',
      '정보검색',
      '실명검증',
      '진단검사',
      '신체검사',
      '완성검사',
    ];
    for (const input of fallbackThemeInputs) {
      expect(analyzeInput(input, 'ko').theme.id, `theme [${input}]`).toBe('fallback');
    }
    for (const seed of seeds) {
      for (const [text, banned] of blockedCases) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `r1 blocked [${text}] seed ${seed} -> ${out}`).not.toMatch(banned);
      }
      for (const [text, expected, banned] of expectedCases) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `r1 expected [${text}] seed ${seed} -> ${out}`).toMatch(expected);
        if (banned) {
          expect(out, `r1 expected banned [${text}] seed ${seed} -> ${out}`).not.toMatch(banned);
        }
      }
      const headLines = assertIdempotentAndClean(
        '괴수의 머리\n미용실에서 머리 잘랐다',
        seed
      ).split('\n');
      expect(headLines[0], `cross-line head line0 seed ${seed}`).toMatch(/머리(?:🗣️|🧠)/u);
      expect(headLines[0], `cross-line head line0 no salon seed ${seed}`).not.toContain('💇');
      expect(headLines[1], `cross-line head line1 seed ${seed}`).toContain('머리💇');

      const flameLines = assertIdempotentAndClean('불꽃놀이\n불꽃 같은 눈', seed).split('\n');
      expect(flameLines[0], `cross-line flame line0 seed ${seed}`).toContain('불꽃놀이🎆');
      expect(flameLines[1], `cross-line flame line1 seed ${seed}`).toContain('불꽃🔥');
      expect(flameLines[1], `cross-line flame line1 no fireworks seed ${seed}`).not.toContain('🎆');
    }
  });

  it('caps combined semantic and past-tense ⏳ at 1 per document across all 9 inputs and 101 seeds', () => {
    const capInputs: readonly string[] = [
      '종말이 왔다\n있었도다\n죽였느냐\n기뮳었네\n낄코쳤다네',
      '종말\n있었도다',
      '종말\n있었도다\n죽였느냐\n기뮳었네',
      '있었도다\n종말',
      '⏳\n종말',
      '⏳\n종말\n있었도다\n죽였느냐\n기뮳었네',
      '종말\n⏳\n있었도다\n죽였느냐\n기뮳었네',
      '있었도다\n죽였느냐\n기뮳었네\n낄코쳤다네\n종말',
      '종말\n종말',
    ];
    for (const seed of seeds) {
      for (const input of capInputs) {
        const out = assertIdempotentAndClean(input, seed);
        const hourglassCount = splitGraphemes(out).filter((g) => g === '⏳').length;
        expect(
          hourglassCount,
          `hourglass cap [${input.replaceAll('\n', '\\n')}] seed ${seed}: ${out}`
        ).toBeLessThanOrEqual(1);
        if (input === '⏳\n종말' || input === '종말\n종말') {
          expect(out, `jongmal fallback [${input.replaceAll('\n', '\\n')}] seed ${seed}`).toMatch(
            /종말☄️|종🔔말🐴/u
          );
        }
      }
    }
  });

  it('fixes Astra R2 parallel pass-2, cross-line context, 검은 predicate, and 잡지 short-input regressions across 101 seeds', () => {
    const parallelCases: readonly string[] = [
      '쥐가 나왔다\n쥐가 났다',
      '쥐가 났다\n쥐가 나왔다',
      '쥐는 동물이다\n쥐는 손이다',
      '쥐가 도망갔다\n쥐가 났다',
      '쥐가 나타났다\n쥐가 났다',
      '검은 고양이\n검은 날카롭다',
      '검은 날카롭다\n검은 고양이',
      '검은 고양이\n검은 무겁다',
      '검은 고양이\n검은 무기다',
      '검은 고양이\n검은 빛났다',
      '검은 옷\n검은 날카롭다',
      '검은 고양이\n검은 칼날',
      '검은 고양이\n검은 베개',
      '검은 고양이\n검은 장검',
      '검은 고양이\n검은 전설',
    ];
    for (const seed of seeds) {
      for (const input of parallelCases) {
        const out = assertIdempotentAndClean(input, seed);
        const [line0, line1] = out.split('\n');
        if (input === '쥐가 나왔다\n쥐가 났다' || input === '쥐는 동물이다\n쥐는 손이다') {
          expect(line0, `parallel [${input.replaceAll('\n', '\\n')}] l0 seed ${seed}`).toMatch(
            /[🐭🐀🐁]/u
          );
          expect(line1, `parallel [${input.replaceAll('\n', '\\n')}] l1 seed ${seed}`).not.toMatch(
            /[🐭🐀🐁]/u
          );
        } else if (input === '쥐가 났다\n쥐가 나왔다') {
          expect(line0, `parallel [${input.replaceAll('\n', '\\n')}] l0 seed ${seed}`).not.toMatch(
            /[🐭🐀🐁]/u
          );
          expect(line1, `parallel [${input.replaceAll('\n', '\\n')}] l1 seed ${seed}`).toMatch(
            /[🐭🐀🐁]/u
          );
        } else if (input === '검은 고양이\n검은 날카롭다' || input === '검은 고양이\n검은 무기다') {
          expect(line0, `parallel [${input.replaceAll('\n', '\\n')}] l0 seed ${seed}`).not.toMatch(
            /(?:⚔️|🗡️)/u
          );
          expect(line1, `parallel [${input.replaceAll('\n', '\\n')}] l1 seed ${seed}`).toContain(
            '검⚔️은'
          );
        } else if (input === '검은 날카롭다\n검은 고양이') {
          expect(line0, `parallel [${input.replaceAll('\n', '\\n')}] l0 seed ${seed}`).toContain(
            '검⚔️은'
          );
          expect(line1, `parallel [${input.replaceAll('\n', '\\n')}] l1 seed ${seed}`).not.toMatch(
            /(?:⚔️|🗡️)/u
          );
        } else if (
          input === '검은 고양이\n검은 칼날' ||
          input === '검은 고양이\n검은 베개' ||
          input === '검은 고양이\n검은 장검' ||
          input === '검은 고양이\n검은 전설'
        ) {
          expect(line0, `parallel [${input.replaceAll('\n', '\\n')}] l0 seed ${seed}`).not.toContain(
            '검⚔️은'
          );
          expect(line1, `parallel [${input.replaceAll('\n', '\\n')}] l1 seed ${seed}`).not.toContain(
            '검⚔️은'
          );
        }
      }

      const [hairL0, hairL1] = assertIdempotentAndClean('머리 감았다\n머리 아프다', seed).split('\n');
      expect(hairL0, `cross-line hair l0 seed ${seed}`).toContain('머리💇');
      expect(hairL1, `cross-line hair l1 seed ${seed}`).toMatch(/머리(?:🤯|🤕)/u);
      expect(hairL1, `cross-line hair l1 no salon seed ${seed}`).not.toContain('💇');

      const [fireL0, fireL1] = assertIdempotentAndClean('불꽃이 터졌다\n불꽃이 튀었다', seed).split('\n');
      expect(fireL0, `cross-line fire l0 seed ${seed}`).toContain('불꽃🎆이');
      expect(fireL1, `cross-line fire l1 seed ${seed}`).toContain('불꽃🔥이');
      expect(fireL1, `cross-line fire l1 no fireworks seed ${seed}`).not.toContain('🎆');

      for (const nonWeapon of ['검은 베개', '검은 베레모']) {
        const out = assertIdempotentAndClean(nonWeapon, seed);
        expect(out, `black noun [${nonWeapon}] seed ${seed}`).not.toMatch(/(?:⚔️|🗡️)/u);
      }
      for (const weapon of ['검은 날카롭다', '검은 무기다', '검은 무겁다', '검은 빛났다']) {
        const out = assertIdempotentAndClean(weapon, seed);
        expect(out, `black sword [${weapon}] seed ${seed}`).toContain('검⚔️은');
      }

      const japjiMot = assertIdempotentAndClean('잡지 못', seed);
      expect(japjiMot, `잡지 못 seed ${seed}`).toContain('잡✊지');
      expect(japjiMot, `잡지 못 neg seed ${seed}`).toContain('못❌');

      const japjiAn = assertIdempotentAndClean('잡지 않', seed);
      expect(japjiAn, `잡지 않 seed ${seed}`).toContain('잡✊지');
      expect(japjiAn, `잡지 않 neg seed ${seed}`).toContain('않❌');
    }
  });
});

describe('Item 217: KO loanword/kanji-button/comma fixes, multi-paragraph hourglass cap, and SF/research vocabulary (101 seeds)', () => {
  const seeds = Array.from({ length: 101 }, (_, i) => i);

  const assertIdempotentAndClean = (
    source: string,
    seed: number,
    style: StyleId | 'auto' = 'auto'
  ): string => {
    const once = transformText(source, { language: 'ko', style, seed });
    const twice = transformText(once.text, { language: 'ko', style, seed });
    expect(twice.text, `pass2 idempotency [${source}] style=${style} seed=${seed}`).toBe(once.text);
    const cleaned = removeEmojipasta(once.text, { language: 'ko' });
    expect(
      splitGraphemes(cleaned.text).filter(isEmojiGrapheme),
      `leftover emoji [${source}] style=${style} seed=${seed}: ${cleaned.text}`
    ).toEqual([]);
    expect(
      cleaned.text.replace(/[^가-힣0-9]/g, ''),
      `text loss [${source}] style=${style} seed=${seed}`
    ).toBe(source.replace(/[^가-힣0-9]/g, ''));
    const remPass2 = removeEmojipasta(cleaned.text, { language: 'ko' });
    expect(remPass2.text, `remover pass2 [${source}] style=${style} seed=${seed}`).toBe(
      cleaned.text
    );
    expect(remPass2.removedCount, `remover pass2 count [${source}] style=${style} seed=${seed}`).toBe(
      0
    );
    return once.text;
  };

  it('blocks 터널 loanword collisions while preserving Korean tunnel compounds', () => {
    const blockedLoanwords = [
      '이터널',
      '이터널 캡슐',
      '인터널',
      '익스터널',
      '매터널',
      '패터널',
      '프래터널',
    ];
    const validTunnels = [
      '터널을 통과했다',
      '지하터널을 지났다',
      '해저터널로 이동했다',
      '고속터널',
      '철도터널',
      '도로터널',
      '산악터널',
      '산터널',
    ];
    for (const seed of seeds) {
      for (const text of blockedLoanwords) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `loanword [${text}] seed=${seed} -> ${out}`).not.toMatch(/[🚞🚇]/u);
      }
      for (const text of validTunnels) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `tunnel [${text}] seed=${seed} -> ${out}`).toMatch(/[🚞🚇]/u);
        if (text.includes('해저터널')) {
          expect(out, `해저터널 merman leak seed=${seed} -> ${out}`).not.toContain('🧜');
        }
      }
    }
  });

  it('replaces 분리 and filters Japanese kanji square buttons across Korean outputs', () => {
    const kanjiButtonRe = /[🈹🈷🈺🈶🈚🈯🈸🈳🈵🈴🉐🉑]/u;
    const kanjiSamples = [
      '분리된 구역',
      '분리수거',
      '분리하다',
      '나눔 행사',
      '나누기 연산',
      '전체 일정',
      '가득 채웠다',
      '3개월 전',
      '한달 동안',
      '이익 실현',
      '점수 획득',
      '출입 허가',
      '전석 매진',
      '손가락으로 가리키다',
    ];
    for (const seed of seeds) {
      for (const text of kanjiSamples) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `kanji button [${text}] seed=${seed} -> ${out}`).not.toMatch(kanjiButtonRe);
      }
      for (const text of ['분리된 구역', '분리수거', '분리하다']) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `분리 [${text}] seed=${seed} -> ${out}`).toMatch(/분리(?:✂️|🔀|↔️)/u);
      }
      expect(assertIdempotentAndClean('분리대', seed), `분리대 seed=${seed}`).toContain('분리대🚧');
      expect(assertIdempotentAndClean('나누기 연산', seed), `나누기 seed=${seed}`).toContain('나누기➗');
      expect(assertIdempotentAndClean('손가락으로 가리키다', seed), `가리키다 seed=${seed}`).toContain(
        '가리키다🫵'
      );
    }
  });

  it('suppresses discourse exclamation/question emojis directly before comma or ellipsis', () => {
    const pauseInputs = [
      '그러나, 연구 개발로부터 시작됐다',
      '하지만, 계획은 바뀌었다',
      '그런데, 문이 열렸다',
      '그렇지만, 포기하지 않았다',
      '따라서, 조치가 필요하다',
      '그러므로, 검증을 마쳤다',
      '그러나… 침묵이 흘렀다',
      '그러나... 답이 없었다',
      '절대, 물러서지 않는다',
      '왜, 갑자기 멈췄니?',
    ];
    for (const seed of seeds) {
      for (const text of pauseInputs) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `pause punct [${text}] seed=${seed} -> ${out}`).not.toMatch(
          /(?:‼️|❗|❓)[,….]/u
        );
      }
      expect(assertIdempotentAndClean('그러나 우리는 계속 간다', seed), `그러나 seed=${seed}`).toContain(
        '그러나‼️'
      );
      expect(
        assertIdempotentAndClean('그러므로 우리는 준비한다', seed),
        `그러므로 seed=${seed}`
      ).toContain('그러므로‼️');
    }
  });

  it('fixes 위험/위험성 and 과학/과학자/연구소 emojis without mid-word splits', () => {
    for (const seed of seeds) {
      const riskProp = assertIdempotentAndClean('위험성이 높다', seed);
      expect(riskProp, `위험성 seed=${seed} -> ${riskProp}`).toMatch(/위험성(?:⚠️|🚨)이/u);
      expect(riskProp, `위험성 bolt seed=${seed} -> ${riskProp}`).not.toContain('⚡');

      for (const text of ['위험한 구역', '위험하다']) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `위험 [${text}] seed=${seed} -> ${out}`).toMatch(/(?:⚠️|🚨)/u);
        expect(out, `위험 bolt [${text}] seed=${seed} -> ${out}`).not.toContain('⚡');
      }

      const sci = assertIdempotentAndClean('과학', seed);
      expect(sci, `과학 seed=${seed} -> ${sci}`).toMatch(/과학(?:🔬|🧪)/u);
      expect(sci, `과학 microbe seed=${seed} -> ${sci}`).not.toContain('🦠');

      const scientist = assertIdempotentAndClean('과학자', seed);
      expect(scientist, `과학자 seed=${seed} -> ${scientist}`).toMatch(/과학자(?:🧑‍🔬|🔬)/u);
      expect(scientist, `과학자 microbe seed=${seed} -> ${scientist}`).not.toContain('🦠');

      const lab = assertIdempotentAndClean('과학 연구소', seed);
      expect(lab, `과학 연구소 seed=${seed} -> ${lab}`).toMatch(
        /과학(?:🔬|🧪)\s+연구소(?:🔬|🧪|🏢)/u
      );
      expect(lab, `과학 연구소 microbe seed=${seed} -> ${lab}`).not.toContain('🦠');
    }
  });

  it('caps ⏳ at 1 across multi-paragraph blank-line, hype, and climax documents', () => {
    const multiParagraphs = [
      '연구팀은 표본을 포획했습니다.\n\n관찰 기록이 확인되었습니다.\n\n표본이 탈출했고 이동했습니다.',
      '연구팀은 표본을 포획했습니다.\r\n\r\n관찰 기록이 확인되었습니다.\r\n\r\n표본이 탈출했고 이동했습니다.',
      '첫째로 기록했습니다.\n\n둘째로 작동했습니다.\n\n셋째로 확인되었습니다.\n\n넷째로 탈출했고 이동했습니다.\n\n다섯째로 정리했습니다.',
    ];
    const styles: readonly (StyleId | 'auto')[] = ['auto', 'madness', 'promo', 'hype', 'mild'];
    const stackingCases: readonly [string, StyleId | 'auto'][] = [
      ['언니 진짜 최애 웨이팅 너무 미쳤어요!', 'hype'],
      ['이미 확인되었습니다.\n\n아직 진행되었습니다.', 'hype'],
      ['세상이 끝난다.\n\n모든 것이 무너진다.\n\n드디어 종말이 왔다!', 'madness'],
      ['세상이 끝난다.\n\n모든 것이 무너진다.\n\n드디어 종말이 왔다!', 'hype'],
    ];

    for (const seed of seeds) {
      for (const text of multiParagraphs) {
        for (const style of styles) {
          const out = assertIdempotentAndClean(text, seed, style);
          const count = splitGraphemes(out).filter((g) => g === '⏳').length;
          expect(count, `multi-para ⏳ style=${style} seed=${seed} -> ${out}`).toBeLessThanOrEqual(
            1
          );
        }
      }
      for (const [text, style] of stackingCases) {
        const out = assertIdempotentAndClean(text, seed, style);
        const count = splitGraphemes(out).filter((g) => g === '⏳').length;
        expect(count, `stacking ⏳ style=${style} seed=${seed} -> ${out}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('adds SF/space/research vocabulary with strict homonym guards', () => {
    const positiveVocab: readonly [string, RegExp][] = [
      ['연구소', /연구소(?:🔬|🧪|🏢)/u],
      ['연구실', /연구실(?:🔬|🧪|🏢)/u],
      ['연구 개발', /연구(?:🔬|🧪)/u],
      ['혹성', /혹성(?:🪐|🌍)/u],
      ['행성', /행성(?:🪐|🌍)/u],
      ['소행성', /행성(?:🪐|🌍)/u],
      ['착륙했다', /착륙(?:🛬|🚀)/u],
      ['이륙했다', /이륙(?:🛫|🚀)/u],
      ['침략', /침략(?:👾|⚔️|🚨)/u],
      ['침공', /침공(?:👾|⚔️|🚨)/u],
      ['포획했다', /포획(?:🥅|🔒)/u],
      ['워프했다', /워프(?:🌀|🚀)/u],
      ['탈출했다', /탈출(?:🏃|🚨|🔓)/u],
      ['캡슐', /캡슐(?:💊|🧪)/u],
      ['영구 보존', /영구♾️\s+보존(?:🧊|🛡️|📦)/u],
      ['영구적', /영구♾️/u],
      ['영구 정지', /영구♾️/u],
      ['영구 삭제', /영구♾️/u],
      ['영구 결번', /영구♾️/u],
      ['보존하다', /보존(?:🧊|🛡️|📦)/u],
      ['최상층', /최상층(?:🔝|🏢)/u],
      ['원생종', /원생종(?:👽|👾)/u],
      ['외계인', /외계인(?:👽|👾)/u],
      ['외계 문명', /외계(?:👽|👾)/u],
      ['드림 투어', /드림(?:✨|🌟)\s+투어(?:🗺️|🚌)/u],
      ['드림팀', /드림(?:✨|🌟)/u],
      ['투어', /투어(?:🗺️|🚌)/u],
    ];
    const accidentPositives = [
      '실험 사고',
      '교통사고',
      '대형 사고',
      '안전사고',
      '사고가 발생했다',
      '사고로 인해',
      '사고 현장',
      '사고 처리',
      '사고 예방',
      '사고 수습',
      '사건 사고',
      '인명 사고',
      '원전 사고',
      '항공 사고',
      '사고를 냈다',
      '사고 치다',
    ];
    const accidentBlocked = [
      '커피 사고',
      '빵 사고',
      '밥 사고',
      '옷 사고',
      '선물 사고',
      '물건 사고',
      '티켓 사고',
      '책 사고',
      '집 사고',
      '과일을 사고',
      '사고 싶다',
      '사고 싶어',
      '사고 나서',
      '사고 왔다',
      '사고 팔다',
      '사고팔다',
      '차 사고 싶다',
      '차 사고 나서',
      '차를 사고',
      '사고력',
      '사고방식',
      '사고과정',
      '사고전환',
      '논리적 사고',
      '비판적 사고',
      '창의적 사고',
      '자유로운 사고',
      '긍정적 사고',
      '사고의 전환',
      '사고가 깊다',
      '인사고과',
      '무사고',
    ];
    const otherBlocked: readonly [string, RegExp][] = [
      ['영구치', /♾️/u],
      ['영구차', /♾️/u],
      ['수영구', /♾️/u],
      ['운영구조', /♾️/u],
      ['말씀드림', /[✨🌟]/u],
      ['감사드림', /[✨🌟]/u],
      ['안내드림', /[✨🌟]/u],
      ['전달드림', /[✨🌟]/u],
      ['확인드림', /[✨🌟]/u],
      ['부탁드림', /[✨🌟]/u],
      ['연락드림', /[✨🌟]/u],
      ['감사 드림', /[✨🌟]/u],
      ['말씀 드림', /[✨🌟]/u],
      ['안내 드림', /[✨🌟]/u],
      ['유행성 감기', /[🪐🌍]/u],
      ['진행성 질환', /[🪐🌍]/u],
      ['평행성', /[🪐🌍]/u],
      ['병행성', /[🪐🌍]/u],
      ['보행성', /[🪐🌍]/u],
      ['해외계좌', /[👽👾]/u],
      ['해외계정', /[👽👾]/u],
      ['국외계좌', /[👽👾]/u],
      ['공연구역', /[🔬🧪]/u],
      ['자연구조', /[🔬🧪]/u],
      ['파워프레스', /[🌀🚀]/u],
    ];

    for (const seed of seeds) {
      for (const [text, expected] of positiveVocab) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `sf vocab [${text}] seed=${seed} -> ${out}`).toMatch(expected);
      }
      for (const text of accidentPositives) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `accident [${text}] seed=${seed} -> ${out}`).toMatch(/(?:🚨|💥)/u);
        if (text === '교통사고') {
          expect(out, `교통사고 split seed=${seed} -> ${out}`).not.toContain('🚥');
        }
        if (text === '안전사고') {
          expect(out, `안전사고 split seed=${seed} -> ${out}`).not.toContain('🦺');
        }
      }
      for (const text of accidentBlocked) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `accident blocked [${text}] seed=${seed} -> ${out}`).not.toMatch(/(?:🚨|💥)/u);
      }
      for (const [text, banned] of otherBlocked) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `other blocked [${text}] seed=${seed} -> ${out}`).not.toMatch(banned);
      }
    }
  });

  it('isolates parallel two-line inputs across senses and stays strictly idempotent', () => {
    const parallelCases: readonly [string, RegExp, RegExp | null, RegExp | null, RegExp][] = [
      ['사고가 발생했다\n사고력이 좋다', /(?:🚨|💥)/u, null, /(?:🚨|💥)/u, /.*/u],
      ['사고가 발생했다\n사고가 깊다', /(?:🚨|💥)/u, null, /(?:🚨|💥)/u, /.*/u],
      ['사고 났다\n사고 싶다', /(?:🚨|💥)/u, null, /(?:🚨|💥)/u, /.*/u],
      ['지하터널을 지났다\n이터널 캡슐', /[🚞🚇]/u, null, /[🚞🚇]/u, /캡슐(?:💊|🧪)/u],
      ['드림 투어\n감사드림', /드림(?:✨|🌟)/u, null, /[✨🌟]/u, /.*/u],
      ['영구 보존\n영구치 치료', /영구♾️/u, null, /♾️/u, /.*/u],
      ['외계 행성\n해외계좌 확인', /외계(?:👽|👾).*행성(?:🪐|🌍)/u, null, /[👽👾]/u, /.*/u],
    ];
    for (const seed of seeds) {
      for (const [input, l0Expected, l0Banned, l1Banned, l1Expected] of parallelCases) {
        const out = assertIdempotentAndClean(input, seed);
        const [line0, line1] = out.split('\n');
        expect(line0, `parallel l0 [${input.replaceAll('\n', '\\n')}] seed=${seed}`).toMatch(
          l0Expected
        );
        if (l0Banned) {
          expect(line0, `parallel l0 banned [${input.replaceAll('\n', '\\n')}] seed=${seed}`).not.toMatch(
            l0Banned
          );
        }
        if (l1Banned) {
          expect(line1, `parallel l1 banned [${input.replaceAll('\n', '\\n')}] seed=${seed}`).not.toMatch(
            l1Banned
          );
        }
        expect(line1, `parallel l1 [${input.replaceAll('\n', '\\n')}] seed=${seed}`).toMatch(
          l1Expected
        );
      }
    }
  });

  it('fixes all Astra 6.3 Round 1 findings across 101 seeds and 5 styles', () => {
    const styles: readonly (StyleId | 'auto')[] = ['auto', 'madness', 'promo', 'hype', 'mild'];
    const accidentBlockedR1 = [
      '자동차 사고 싶다',
      '장비 사고 싶다',
      '커피를 사고 나왔다',
      '책 사고 내일 읽자',
      '커피 사고 친구를 만났다',
      '사고싶다',
      '사고하는 힘',
      '사고의 자유',
      '사고와 표현',
    ];
    const otherBlockedR1: readonly [string, RegExp][] = [
      ['자료 공유 드림', /[✨🌟]/u],
      ['큰 도움 드림', /[✨🌟]/u],
      ['일정 알림 드림', /[✨🌟]/u],
      ['폭력의 잔혹성', /[🪐🌍]/u],
      ['가혹성', /[🪐🌍]/u],
      ['앞다투어 신청했다', /(?:🗺️|🚌)/u],
      ['운전이 서투어', /(?:🗺️|🚌)/u],
      ['캡슐 커피', /[💊🧪]/u],
      ['캡슐커피', /[💊🧪]/u],
      ['커피 캡슐', /[💊🧪]/u],
      ['학업에 매진했다', /[😱🚫]/u],
      ['연구에 매진하는', /[😱🚫]/u],
    ];
    const kanjiButtonRe = /[🈹🈷🈺🈶🈚🈯🈸🈳🈵🈴🉐🉑🈲]/u;

    for (const seed of seeds) {
      for (const style of styles) {
        assertIdempotentAndClean('사고 없었다', seed, style);
        const multiOut = assertIdempotentAndClean('사고 없었다\n사고 싶다', seed, style);
        expect(
          multiOut.split('\n')[1],
          `사고 없었다\\n사고 싶다 l1 style=${style} seed=${seed}`
        ).not.toMatch(/(?:🚨|💥)/u);

        for (const text of ['표의문자', '표의문자를']) {
          const out = assertIdempotentAndClean(text, seed, style);
          expect(out, `표의문자 [${text}] style=${style} seed=${seed}`).not.toMatch(kanjiButtonRe);
          expect(out, `표의문자 q [${text}] style=${style} seed=${seed}`).not.toContain('❔');
          expect(
            removeEmojipasta(out, { language: 'ko' }).text,
            `표의문자 exact clean [${text}] style=${style} seed=${seed}`
          ).toBe(text);
        }

        const ideukOut = assertIdempotentAndClean('이득', seed, style);
        expect(
          removeEmojipasta(ideukOut, { language: 'ko' }).text,
          `이득 exact clean style=${style} seed=${seed}`
        ).toBe('이득');
        if (style === 'auto') {
          expect(ideukOut, `이득 auto pun seed=${seed}`).toBe('이2️⃣득');
        }

        const vsInput = '⏳\uFE0F 이미\n\n웨이팅\n\n종말';
        const vsOnce = transformText(vsInput, { language: 'ko', style, seed });
        const vsTwice = transformText(vsOnce.text, { language: 'ko', style, seed });
        expect(vsTwice.text, `⏳\\uFE0F pass2 style=${style} seed=${seed}`).toBe(vsOnce.text);
        const vsCount = splitGraphemes(vsOnce.text).filter(
          (g) => g === '⏳' || g === '⏳\uFE0F'
        ).length;
        expect(vsCount, `⏳\\uFE0F count style=${style} seed=${seed} -> ${vsOnce.text}`).toBe(1);
      }

      for (const text of accidentBlockedR1) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `r1 accident blocked [${text}] seed=${seed} -> ${out}`).not.toMatch(
          /(?:🚨|💥)/u
        );
      }
      for (const [text, banned] of otherBlockedR1) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `r1 other blocked [${text}] seed=${seed} -> ${out}`).not.toMatch(banned);
      }
      expect(assertIdempotentAndClean('캡슐커피', seed), `캡슐커피 seed=${seed}`).toContain('☕');
      expect(assertIdempotentAndClean('전석 매진', seed), `전석 매진 seed=${seed}`).toMatch(
        /매진(?:😱|🚫)/u
      );

      const dwarfPlanet = assertIdempotentAndClean('왜소행성', seed);
      expect(dwarfPlanet, `왜소행성 seed=${seed}`).toMatch(/왜소행성(?:🪐|🌍)/u);
      expect(dwarfPlanet, `왜소행성 no q seed=${seed}`).not.toContain('❓');

      const newAccident = assertIdempotentAndClean('새로운 사고가 발생했다', seed);
      expect(newAccident, `새로운 사고가 발생했다 seed=${seed}`).toMatch(/사고(?:🚨|💥)가/u);

      for (const text of ['차단', '금하다']) {
        const out = assertIdempotentAndClean(text, seed);
        expect(out, `forbidden kanji [${text}] seed=${seed}`).not.toContain('🈲');
      }
    }
  });
});

describe('Item 218: KO 높이 context and guarded lyrical/action vocabulary (5 styles × 101 seeds)', () => {
  const seeds = Array.from({ length: 101 }, (_, i) => i);
  const styles: readonly (StyleId | 'auto')[] = ['auto', 'madness', 'hype', 'promo', 'mild'];
  const nonMildStyles: readonly (StyleId | 'auto')[] = ['auto', 'madness', 'hype', 'promo'];

  const assertIdempotentAndClean = (
    source: string,
    seed: number,
    style: StyleId | 'auto'
  ): string => {
    const once = transformText(source, { language: 'ko', style, seed });
    const twice = transformText(once.text, { language: 'ko', style, seed });
    expect(twice.text, `pass2 idempotency [${source}] style=${style} seed=${seed}`).toBe(once.text);
    const cleaned = removeEmojipasta(once.text, { language: 'ko' });
    expect(
      splitGraphemes(cleaned.text).filter(isEmojiGrapheme),
      `leftover emoji [${source}] style=${style} seed=${seed}: ${cleaned.text}`
    ).toEqual([]);
    expect(
      cleaned.text.replace(/[^가-힣0-9]/g, ''),
      `text loss [${source}] style=${style} seed=${seed}`
    ).toBe(source.replace(/[^가-힣0-9]/g, ''));
    const remPass2 = removeEmojipasta(cleaned.text, { language: 'ko' });
    expect(remPass2.text, `remover pass2 [${source}] style=${style} seed=${seed}`).toBe(
      cleaned.text
    );
    expect(remPass2.removedCount, `remover pass2 count [${source}] style=${style} seed=${seed}`).toBe(
      0
    );
    return once.text;
  };

  const stripPromoOpener = (text: string, style: StyleId | 'auto'): string =>
    style === 'promo' ? text.replace(/^✨ /, '') : text;

  it('routes 높이 to sky/cloud in flight/elevation contexts and preserves 📈 in metrics/evaluation contexts', () => {
    const skyCases = [
      '높이 날아',
      '높이 날다',
      '높이 날개를 펴다',
      '높이 뛰어오르다',
      '높이 올라가자',
      '높이 솟아올랐다',
      '하늘 높이',
      '구름 높이',
      '별이 높이 떴다',
      '새가 높이 난다',
      '탑의 높이',
      '산의 높이',
      '높이 점프했다',
      '높이 날아오르다',
      '높이 치솟았다',
      '높이 뛰누나',
    ];
    const metricsCases = [
      '높이 평가했다',
      '매출이 높이 올랐다',
      '점수가 높이 나왔다',
      '특별히 높이 평가했다',
      '새롭게 높이 평가받았다',
      '원탑으로 높이 평가했다',
      '예산이 높이 책정됐다',
      '높이 산다',
    ];

    for (const seed of seeds) {
      for (const style of styles) {
        for (const text of skyCases) {
          const out = assertIdempotentAndClean(text, seed, style);
          expect(out, `sky 높이 no 📈 [${text}] style=${style} seed=${seed} -> ${out}`).not.toMatch(
            /높이\s?📈/u
          );
          if (style !== 'mild') {
            expect(out, `sky 높이 ⬆️/☁️ [${text}] style=${style} seed=${seed} -> ${out}`).toMatch(
              /높이\s?(?:⬆️|☁️)/u
            );
          }
        }
        for (const text of metricsCases) {
          const out = assertIdempotentAndClean(text, seed, style);
          expect(
            out,
            `metrics 높이 no ⬆️/☁️ [${text}] style=${style} seed=${seed} -> ${out}`
          ).not.toMatch(/높이\s?(?:⬆️|☁️)/u);
          if (style !== 'mild') {
            expect(
              out,
              `metrics 높이 📈 [${text}] style=${style} seed=${seed} -> ${out}`
            ).toMatch(/높이\s?📈/u);
          }
        }
      }
    }
  });

  it('matches guarded Korean lyrical and action vocabulary across all 5 styles and 101 seeds', () => {
    const singleWordPositives: readonly [string, RegExp][] = [
      ['새장', /(?:🐦|🔒)/u],
      ['갇혀버린', /(?:🔒|⛓️)/u],
      ['갇혔다', /(?:🔒|⛓️)/u],
      ['갇히다', /(?:🔒|⛓️)/u],
      ['갇힐', /(?:🔒|⛓️)/u],
      ['그을려', /(?:🔥|💨)/u],
      ['그을렸다', /(?:🔥|💨)/u],
      ['그을리다', /(?:🔥|💨)/u],
      ['그을릴', /(?:🔥|💨)/u],
      ['조각보다', /(?:🧩|✨)/u],
      ['가자고', /(?:🏃|🚀|👉)/u],
      ['가자요', /(?:🏃|🚀|👉)/u],
    ];
    const multiWordPositives: readonly [string, RegExp][] = [
      ['갇혀 있다', /갇혀\s?(?:🔒|⛓️)/u],
      ['갇힌 공간', /갇힌\s?(?:🔒|⛓️)/u],
      ['갇힌 새', /(?:갇힌\s?(?:🔒|⛓️)|새\s?🐦)/u],
      ['새장 속에 갇힌 새', /(?:새장\s?(?:🐦|🔒)|갇힌\s?(?:🔒|⛓️))/u],
      ['새장문', /새장[가-힣]*\s?(?:🐦|🔒)/u],
      ['새가 날다', /새[가-힣]*\s?🐦/u],
      ['그을린 날개', /그을린\s?(?:🔥|💨)/u],
      ['운명의 조각', /조각\s?(?:🧩|✨)/u],
      ['기억의 조각', /조각\s?(?:🧩|✨)/u],
      ['별 조각', /조각\s?(?:🧩|✨)/u],
      ['유리 조각', /조각\s?(?:🧩|✨)/u],
      ['빛의 조각', /조각\s?(?:🧩|✨)/u],
      ['마음의 조각', /조각\s?(?:🧩|✨)/u],
      ['운명의 조각도', /조각[가-힣]*\s?(?:🧩|✨)/u],
      ['빛의 조각과 어둠', /조각[가-힣]*\s?(?:🧩|✨)/u],
      ['밝게 비춘 태양', /밝게\s?(?:✨|🌟).*비춘\s?(?:✨|🌟)/u],
      ['세상을 비추는', /비추는\s?(?:✨|🌟)/u],
      ['어둠을 비춰', /비춰\s?(?:✨|🌟)/u],
      ['달빛이 비췄다', /비췄[가-힣]*\s?(?:✨|🌟)/u],
      ['빛을 비추어', /비추어\s?(?:✨|🌟)/u],
      ['하늘을 비추고', /비추고\s?(?:✨|🌟)/u],
      ['햇살이 비추면', /비추면\s?(?:✨|🌟)/u],
      ['따뜻하게 비추며', /비추며\s?(?:✨|🌟)/u],
      ['내일을 비출', /비출\s?(?:✨|🌟)/u],
      ['밝게 웃다', /밝게\s?(?:✨|🌟)/u],
      ['밝게 빛나다', /밝게\s?(?:✨|🌟)/u],
      ['피할 수는 없을 거야', /피할\s?(?:🏃|💨)/u],
      ['피할 수 없다', /피할\s?(?:🏃|💨)/u],
      ['피하고 싶다', /피하고\s?(?:🏃|💨)/u],
      ['위험을 피하자', /피하자\s?(?:🏃|💨)/u],
      ['피하면 된다', /피하면\s?(?:🏃|💨)/u],
      ['위기를 피했다', /피했[가-힣]*\s?(?:🏃|💨)/u],
      ['피하려고', /피하려[가-힣]*\s?(?:🏃|💨)/u],
      ['피하지 마', /피하지\s?(?:🏃|💨)/u],
      ['함정을 피해가다', /피해가[가-힣]*\s?(?:🏃|💨)/u],
      ['위험을 피해가고', /피해가[가-힣]*\s?(?:🏃|💨)/u],
      ['위기를 피해갔다', /피해갔[가-힣]*\s?(?:🏃|💨)/u],
      ['피해다니다', /피해다니[가-힣]*\s?(?:🏃|💨)/u],
      ['피해다녀', /피해다녀\s?(?:🏃|💨)/u],
      ['피해다녔다', /피해다녔[가-힣]*\s?(?:🏃|💨)/u],
      ['함께 가자', /함께\s?(?:🤝|🫂).*가자\s?(?:🏃|🚀|👉)/u],
      ['함께 걸어가자', /함께\s?(?:🤝|🫂)/u],
      ['함께하는 시간', /함께[가-힣]*\s?(?:🤝|🫂)/u],
      ['이제 가자', /가자\s?(?:🏃|🚀|👉)/u],
    ];

    for (const seed of seeds) {
      for (const style of styles) {
        for (const [text, expected] of singleWordPositives) {
          const out = assertIdempotentAndClean(text, seed, style);
          expect(out, `single [${text}] style=${style} seed=${seed} -> ${out}`).toMatch(expected);
        }
        for (const [text, expected] of multiWordPositives) {
          const out = assertIdempotentAndClean(text, seed, style);
          if (nonMildStyles.includes(style)) {
            expect(out, `multi [${text}] style=${style} seed=${seed} -> ${out}`).toMatch(expected);
          }
        }
      }
    }
  }, 60000);

  it('blocks homonym counterexamples and leaves English untouched across all 5 styles and 101 seeds', () => {
    const blocked: readonly [string, RegExp][] = [
      // 새장
      ['새장가', /[🐦🔒]/u],
      ['새장비', /[🐦🔒]/u],
      ['새장소', /[🐦🔒]/u],
      ['새장면', /[🐦🔒]/u],
      ['새장르', /[🐦🔒]/u],
      ['새장갑', /[🐦🔒]/u],
      ['냄새장인', /[🐦🔒]/u],
      // 조각 sculpture
      ['조각상', /[🧩✨]/u],
      ['조각상을 보았다', /[🧩✨]/u],
      ['조각가', /[🧩✨]/u],
      ['조각품', /[🧩✨]/u],
      ['조각보', /[🧩✨]/u],
      ['조각칼', /[🧩✨]/u],
      ['조각공원', /[🧩✨]/u],
      ['나무를 조각하다', /[🧩✨]/u],
      ['대리석 조각', /[🧩✨]/u],
      ['청동 조각', /[🧩✨]/u],
      // 조각 food slice
      ['피자 한 조각', /[🧩✨]/u],
      ['케이크 두 조각', /[🧩✨]/u],
      ['빵 조각', /[🧩✨]/u],
      ['수박 한 조각', /[🧩✨]/u],
      ['치즈 한 조각', /[🧩✨]/u],
      ['과일 조각', /[🧩✨]/u],
      ['두부 한 조각', /[🧩✨]/u],
      ['고기 한 조각', /[🧩✨]/u],
      ['초콜릿 한 조각', /[🧩✨]/u],
      ['초코 한 조각', /[🧩✨]/u],
      ['파이 한 조각', /[🧩✨]/u],
      ['타르트 한 조각', /[🧩✨]/u],
      ['스콘 한 조각', /[🧩✨]/u],
      ['쿠키 한 조각', /[🧩✨]/u],
      ['사과 한 조각', /[🧩✨]/u],
      ['배 한 조각', /[🧩✨]/u],
      ['감자 한 조각', /[🧩✨]/u],
      ['무 한 조각', /[🧩✨]/u],
      ['당근 한 조각', /[🧩✨]/u],
      ['조각케이크', /[🧩✨]/u],
      ['조각피자', /[🧩✨]/u],
      ['피자조각', /[🧩✨]/u],
      ['피자 2조각', /[🧩✨🤯💥]/u],
      ['한 조각 먹었다', /[🧩✨]/u],
      // 비추다 slang / homonym
      ['비추', /[✨🌟👍]/u],
      ['강력비추', /[✨🌟👍]/u],
      ['비추요', /[✨🌟👍]/u],
      ['비추함', /[✨🌟👍]/u],
      ['비추합니다', /[✨🌟👍]/u],
      ['비추다', /[✨🌟👍]/u],
      ['비추천', /[✨🌟👍]/u],
      ['강력비추천', /[✨🌟👍]/u],
      ['비추는 누르지 마', /[✨🌟👍]/u],
      ['이건 비추고 저건 추천', /(?:[✨🌟]|비추고\s?👍)/u],
      ['비출석', /[✨🌟👍]/u],
      ['비출산', /[✨🌟👍]/u],
      ['비출시', /[✨🌟👍]/u],
      // 밝게 news-statement
      ['입장을 밝혔다', /[✨🌟]/u],
      ['사실을 밝혔다', /[✨🌟]/u],
      ['원인이 밝혀졌다', /[✨🌟]/u],
      ['진실을 밝혀냈다', /[✨🌟]/u],
      // 피하다 damage / blood / medical
      ['피가 흐른다', /[🏃💨]/u],
      ['인명 피해', /[🏃💨]/u],
      ['피해자', /[🏃💨]/u],
      ['피해 규모', /[🏃💨]/u],
      ['피해가 없다', /[🏃💨]/u],
      ['피해를 입다', /[🏃💨]/u],
      ['피해 보상', /[🏃💨]/u],
      ['피해 복구', /[🏃💨]/u],
      ['피해액', /[🏃💨]/u],
      ['2차 피해', /[🏃💨]/u],
      ['재산 피해', /[🏃💨]/u],
      ['큰 피해다', /[🏃💨]/u],
      ['피해가능성', /[🏃💨]/u],
      ['피해가족', /[🏃💨]/u],
      ['피하지방', /[🏃💨]/u],
      // 가자 homonym / boundary
      ['가자미', /[🏃🚀👉]/u],
      ['가자미 구이', /[🏃🚀👉]/u],
      ['가자지구', /[🏃🚀👉🌍🌏🌎🌐]/u],
      ['가자 지구', /[🏃🚀👉🌍🌏🌎🌐]/u],
      ['가자 시티', /[🏃🚀👉]/u],
      ['가자 휴전', /[🏃🚀👉]/u],
      ['가자니아', /[🏃🚀👉]/u],
      ['나가자', /[🏃🚀👉]/u],
      ['돌아가자', /[🏃🚀👉]/u],
      ['들어가자', /[🏃🚀👉]/u],
      ['참가자', /[🏃🚀👉]/u],
      ['평가자', /[🏃🚀👉]/u],
    ];
    const englishSamples = ['Dear my memory', "I'm on my way"];

    for (const seed of seeds) {
      for (const style of styles) {
        for (const [text, banned] of blocked) {
          const out = assertIdempotentAndClean(text, seed, style);
          expect(
            stripPromoOpener(out, style),
            `blocked [${text}] style=${style} seed=${seed} -> ${out}`
          ).not.toMatch(banned);
          if (text === '조각케이크') {
            expect(out, `조각케이크 🍰 style=${style} seed=${seed} -> ${out}`).toContain('🍰');
          }
          if (text === '피가 흐른다' && style !== 'mild') {
            expect(out, `피가 흐른다 🩸 style=${style} seed=${seed} -> ${out}`).toContain('🩸');
          }
        }
        for (const text of englishSamples) {
          const out = assertIdempotentAndClean(text, seed, style);
          if (style !== 'promo') {
            expect(
              splitGraphemes(out).filter(isEmojiGrapheme),
              `english untouched [${text}] style=${style} seed=${seed} -> ${out}`
            ).toEqual([]);
          }
        }
      }
    }
  }, 60000);

  it('isolates parallel mixed-sense two-line pairs across all 5 styles and 101 seeds', () => {
    const pairs: readonly [string, RegExp | null, RegExp | null, RegExp | null, RegExp | null][] = [
      ['높이 평가했다\n높이 날아올랐다', /높이\s?📈/u, /(?:⬆️|☁️)/u, /(?:⬆️|☁️)/u, /📈/u],
      ['높이 날아\n높이 평가했다', /(?:⬆️|☁️)/u, /📈/u, /높이\s?📈/u, /(?:⬆️|☁️)/u],
      ['운명의 조각\n피자 한 조각', /조각\s?(?:🧩|✨)/u, null, /🍕/u, /[🧩✨]/u],
      ['조각상을 보았다\n기억의 조각', null, /[🧩✨]/u, /조각\s?(?:🧩|✨)/u, null],
      ['밝게 비춘 태양\n강력비추', /밝게\s?(?:✨|🌟).*비춘\s?(?:✨|🌟)/u, null, null, /[✨🌟]/u],
      ['피할 수는 없을 거야\n인명 피해가 없다', /피할\s?(?:🏃|💨)/u, null, null, /[🏃💨]/u],
      ['가자미 구이\n함께 가자', null, /[🏃🚀👉]/u, /함께\s?(?:🤝|🫂).*가자\s?(?:🏃|🚀|👉)/u, null],
      ['가자 지구 휴전\n함께 가자', null, /[🏃🚀👉🌍🌏🌎🌐]/u, /함께\s?(?:🤝|🫂).*가자\s?(?:🏃|🚀|👉)/u, null],
    ];

    for (const seed of seeds) {
      for (const style of styles) {
        for (const [input, l0Req, l0Ban, l1Req, l1Ban] of pairs) {
          const out = assertIdempotentAndClean(input, seed, style);
          const [rawL0, l1] = out.split('\n');
          const l0 = stripPromoOpener(rawL0, style);
          const tag = `parallel [${input.replaceAll('\n', '\\n')}] style=${style} seed=${seed}`;
          if (l0Req && style !== 'mild') {
            expect(l0, `${tag} l0 req -> ${rawL0}`).toMatch(l0Req);
          }
          if (l0Ban) {
            expect(l0, `${tag} l0 ban -> ${rawL0}`).not.toMatch(l0Ban);
          }
          if (l1Req && style !== 'mild') {
            expect(l1, `${tag} l1 req -> ${l1}`).toMatch(l1Req);
          }
          if (l1Ban) {
            expect(l1, `${tag} l1 ban -> ${l1}`).not.toMatch(l1Ban);
          }
        }
      }
    }
  });

  it('fixes all Astra 6.3 Round 1 findings across all 5 styles and 101 seeds', () => {
    const bichuBlocked = [
      '비추는 왜 누르냐',
      '비추는 왜 눌러',
      '비추는 왜 눌렀어',
      '비추는 왜 누르냐\n강력비추',
      '비추는 왜 눌러\n강력비추',
      '비추는 10개',
      '비추는 3개',
      '비추는 좀 그만 눌러',
    ];
    const gazaBlocked = [
      '가자 사망자',
      '가자 지구 사망자',
      '가자지구 사망자',
      '가자 전역에 공습',
      '가자 병원 공습',
      '가자 민간인 피해',
    ];
    const heightMetrics = [
      '부동산 가치를 높이 평가했다',
      '새 기술을 높이 평가했다',
      '새장비 성능을 높이 평가했다',
      '주가가 고공행진하며 높이 올랐다',
      '집값이 높이 올랐다',
    ];
    const miscBlocked: readonly [string, RegExp][] = [
      ['나무를 조각하는 중', /[🧩✨]/u],
      ['조각된 석상', /[🧩✨]/u],
      ['피자한조각', /[🧩✨]/u],
      ['케이크두조각', /[🧩✨]/u],
      ['홍수 피해가게 지원', /[🏃💨]/u],
      ['피해가게 지원금', /[🏃💨]/u],
      ['새장문구점', /[🐦🔒]/u],
    ];

    for (const seed of seeds) {
      for (const style of styles) {
        for (const text of bichuBlocked) {
          const out = assertIdempotentAndClean(text, seed, style);
          expect(
            stripPromoOpener(out, style),
            `bichu R1 [${text.replaceAll('\n', '\\n')}] style=${style} seed=${seed} -> ${out}`
          ).not.toMatch(/[✨🌟]/u);
        }

        for (const text of gazaBlocked) {
          const out = assertIdempotentAndClean(text, seed, style);
          expect(
            stripPromoOpener(out, style),
            `gaza R1 [${text}] style=${style} seed=${seed} -> ${out}`
          ).not.toMatch(/[🏃🚀👉🌍🌏🌎🌐]/u);
          expect(
            removeEmojipasta(out, { language: 'ko' }).text,
            `gaza exact clean [${text}] style=${style} seed=${seed} -> ${out}`
          ).toBe(text);
        }

        for (const text of heightMetrics) {
          const out = assertIdempotentAndClean(text, seed, style);
          expect(
            out,
            `height metrics R1 no sky [${text}] style=${style} seed=${seed} -> ${out}`
          ).not.toMatch(/높이\s?(?:⬆️|☁️)/u);
          if (style !== 'mild') {
            expect(
              out,
              `height metrics R1 📈 [${text}] style=${style} seed=${seed} -> ${out}`
            ).toMatch(/높이\s?📈/u);
          }
        }

        const mixedSameLine = '높이 날아올랐다. 매출이 높이 올랐다';
        const mixedOut = assertIdempotentAndClean(mixedSameLine, seed, style);
        const splitIdx = mixedOut.indexOf('매출이');
        expect(splitIdx, `mixed same-line split style=${style} seed=${seed} -> ${mixedOut}`).toBeGreaterThan(0);
        const firstSent = mixedOut.slice(0, splitIdx);
        const secondSent = mixedOut.slice(splitIdx);
        expect(firstSent, `same-line s1 no 📈 style=${style} seed=${seed} -> ${mixedOut}`).not.toMatch(/높이\s?📈/u);
        expect(secondSent, `same-line s2 no sky style=${style} seed=${seed} -> ${mixedOut}`).not.toMatch(/높이\s?(?:⬆️|☁️)/u);
        if (style !== 'mild') {
          expect(firstSent, `same-line s1 sky style=${style} seed=${seed} -> ${mixedOut}`).toMatch(/높이\s?(?:⬆️|☁️)/u);
          expect(secondSent, `same-line s2 📈 style=${style} seed=${seed} -> ${mixedOut}`).toMatch(/높이\s?📈/u);
        }

        for (const [text, banned] of miscBlocked) {
          const out = assertIdempotentAndClean(text, seed, style);
          expect(
            stripPromoOpener(out, style),
            `misc R1 [${text}] style=${style} seed=${seed} -> ${out}`
          ).not.toMatch(banned);
          if (text === '피자한조각') {
            expect(out, `피자한조각 🍕 style=${style} seed=${seed} -> ${out}`).toContain('🍕');
          }
        }

        const moonText = '달빛이 비추는 밤';
        const moonOut = assertIdempotentAndClean(moonText, seed, style);
        expect(
          moonOut,
          `moonlight 비추는 ✨/🌟 style=${style} seed=${seed} -> ${moonOut}`
        ).toMatch(/비추는\s?(?:✨|🌟)/u);
        expect(
          removeEmojipasta(moonOut, { language: 'ko' }).text,
          `moonlight exact clean style=${style} seed=${seed} -> ${moonOut}`
        ).toBe(moonText);
      }
    }
  }, 60000);
});

describe('Item 221: KO patch-note word-splitting/homonym fixes and guarded IT/UI/document vocabulary (5 styles × 101 seeds)', () => {
  const seeds = Array.from({ length: 101 }, (_, i) => i);
  const styles: readonly (StyleId | 'auto')[] = ['auto', 'madness', 'hype', 'promo', 'mild'];
  const nonMildStyles: readonly (StyleId | 'auto')[] = ['auto', 'madness', 'hype', 'promo'];

  const assertIdempotentAndClean = (
    source: string,
    seed: number,
    style: StyleId | 'auto'
  ): string => {
    const once = transformText(source, { language: 'ko', style, seed });
    const twice = transformText(once.text, { language: 'ko', style, seed });
    expect(twice.text, `pass2 idempotency [${source}] style=${style} seed=${seed}`).toBe(once.text);
    const cleaned = removeEmojipasta(once.text, { language: 'ko' });
    expect(
      splitGraphemes(cleaned.text).filter(isEmojiGrapheme),
      `leftover emoji [${source}] style=${style} seed=${seed}: ${cleaned.text}`
    ).toEqual([]);
    expect(
      cleaned.text.replace(/[^가-힣0-9]/g, ''),
      `text loss [${source}] style=${style} seed=${seed}`
    ).toBe(source.replace(/[^가-힣0-9]/g, ''));
    const remPass2 = removeEmojipasta(cleaned.text, { language: 'ko' });
    expect(remPass2.text, `remover pass2 [${source}] style=${style} seed=${seed}`).toBe(
      cleaned.text
    );
    expect(remPass2.removedCount, `remover pass2 count [${source}] style=${style} seed=${seed}`).toBe(
      0
    );
    return once.text;
  };

  const stripPromoOpener = (text: string, style: StyleId | 'auto'): string =>
    style === 'promo'
      ? text.replace(/^(?:✨|🔧|🎮|🛠️|📊|📰|🎙️|😋|🗿|🖤|⚔️) /, '')
      : text;

  it('fixes word-splitting, homonym, and awkward fallback bugs across all 5 styles and 101 seeds', () => {
    const positiveCases: readonly [string, RegExp | null, RegExp | null][] = [
      ['이미지 복사, 이미지 저장', /이미지\s?🖼️.*복사\s?📋.*저장\s?💾/u, /이미\s?⏳|🥛|🫙/u],
      ['이미지를 저장했다', /이미지[가-힣]*\s?🖼️.*저장[가-힣]*\s?💾/u, /이미\s?⏳|🥛|🫙/u],
      ['이미 끝났다', /이미\s?⏳/u, /🖼️/u],
      ['그대가 좋다', /그대[가-힣]*\s?🫵/u, null],
      ['그대를 기억해', /그대[가-힣]*\s?🫵/u, null],
      ['그대여', /그대[가-힣]*\s?🫵/u, null],
      ['[새 기능] 추가', /새\s?(?:✨|🆕).*기능\s?(?:⚙️|🛠️).*추가\s?➕/u, /🐦/u],
      ['새 기술 도입', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 버전', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 탭', /새\s?(?:✨|🆕).*탭\s?📑/u, /🐦/u],
      ['새 파일', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 메뉴 추가', /새\s?(?:✨|🆕).*메뉴\s?📋.*추가\s?➕/u, /🐦|🍽️/u],
      ['새 창', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 집', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 옷', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 차', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 폰', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 신발', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 노트북', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새가 날아올랐다', /새[가-힣]*\s?🐦/u, /✨|🆕/u],
      ['작은 새', /새\s?🐦/u, /✨|🆕/u],
      ['아기 새', /새\s?🐦/u, /✨|🆕/u],
      ['새소리', /새소리\s?(?:🐦|🎶)/u, /✨|🆕/u],
      ['철새', /철새\s?🐦/u, /✨|🆕/u],
      ['새장', /새장\s?(?:🐦|🔒)/u, /✨|🆕/u],
      ['문장부호 수정', /문장부호\s?(?:📝|📄).*수정\s?(?:🛠️|✏️)/u, /⚜️/u],
      ['문장을 수정했다', /문장[가-힣]*\s?(?:📝|📄).*수정[가-힣]*\s?(?:🛠️|✏️)/u, /⚜️/u],
      ['가문의 문장', /문장\s?⚜️/u, /📝|📄/u],
      ['왕가의 문장', /문장\s?⚜️/u, /📝|📄/u],
      ['귀족 문장', /문장\s?⚜️/u, /📝|📄/u],
      ['기사단 문장', /문장\s?⚜️/u, /📝|📄/u],
      ['쓰레기를 버렸다', /버렸[가-힣]*\s?🗑️/u, null],
      ['물건을 버리고', /버리[가-힣]*\s?🗑️/u, null],
      ['미련을 버려', /버려\s?(?:🗑️|💔)/u, null],
      ['부정 접두 오탐 109종 수정', /부정\s?(?:🚫|❌).*오탐\s?(?:🔍|🐛).*수정\s?(?:🛠️|✏️)/u, /😌|🙂‍↔️/u],
      ['부정적 평가', /부정적\s?(?:🚫|❌)/u, /😌|🙂‍↔️/u],
      ['부정행위', /부정행위\s?(?:🚫|❌)/u, /😌|🙂‍↔️/u],
      ['이미지 저장', /이미지\s?🖼️.*저장\s?💾/u, /🥛|🫙/u],
      ['파일 저장', /저장\s?💾/u, /🥛|🫙/u],
      ['김치 저장', /저장\s?(?:📦|🧊)/u, /💾|🥛|🫙/u],
      ['냉장 저장', /저장\s?(?:📦|🧊)/u, /💾|🥛|🫙/u],
      ['식량 저장', /저장\s?(?:📦|🧊)/u, /💾|🥛|🫙/u],
      ['패치노트 요약', /패치노트\s?(?:📋|🛠️)/u, /🩹/u],
      ['2.4 패치노트', /패치노트\s?(?:📋|🛠️)/u, /🩹/u],
      ['패치노트 오류 수정', /패치노트\s?(?:📋|🛠️).*수정\s?(?:🛠️|✏️|🔧)/u, /🩹/u],
      ['앱 패치 배포', /패치\s?(?:🛠️|📦)/u, /🩹/u],
      ['게임 밸런스 패치', /패치\s?(?:🛠️|📦)/u, /🩹/u],
      ['서버 패치 적용', /패치\s?(?:🛠️|📦)/u, /🩹/u],
      ['여드름 패치 붙였다', /패치\s?🩹/u, /🛠️|📦|📋/u],
      ['피부 패치', /패치\s?🩹/u, /🛠️|📦|📋/u],
      ['니코틴 패치', /패치\s?🩹/u, /🛠️|📦|📋/u],
      ['눈가 패치', /패치\s?🩹/u, /🛠️|📦|📋/u],
      ['붙이는 패치', /패치\s?🩹/u, /🛠️|📦|📋/u],
      ['파스 패치', /패치\s?🩹/u, /🛠️|📦|📋/u],
      ['변환 엔진 개선', /변환\s?🔄.*엔진\s?(?:⚙️|🔧).*개선\s?(?:📈|✨)/u, /🚂|🚒/u],
      ['게임 엔진', /엔진\s?(?:⚙️|🔧)/u, /🚂|🚒/u],
      ['검색 엔진', /엔진\s?(?:⚙️|🔧)/u, /🚂|🚒/u],
      ['렌더링 엔진', /엔진\s?(?:⚙️|🔧)/u, /🚂|🚒/u],
      ['추론 엔진', /엔진\s?(?:⚙️|🔧)/u, /🚂|🚒/u],
      ['엔진 교체', /엔진\s?(?:⚙️|🔧)/u, /🚂|🚒/u],
      ['증기 엔진', /엔진\s?🚂/u, /⚙️|🔧|🚒/u],
      ['기관차 엔진', /엔진\s?🚂/u, /⚙️|🔧|🚒/u],
      ['자동차 엔진', /엔진\s?(?:🚗|🔧)/u, /🚂|🚒/u],
      ['항공기 엔진', /엔진\s?(?:✈️|⚙️)/u, /🚂|🚒/u],
      ['결과 공유', /결과\s?(?:📊|🎯).*공유\s?(?:📤|🔗)/u, /🛍️/u],
      ['변환 결과', /변환\s?🔄.*결과\s?(?:📊|🎯)/u, /🛍️/u],
      ['결과를 확인', /결과[가-힣]*\s?(?:📊|🎯)/u, /🛍️/u],
    ];

    const blockedCases: readonly [string, RegExp][] = [
      ['이민국에서 처리했다', /이미\s?⏳|🖼️/u],
      ['이민 신청', /⏳|🖼️/u],
      ['이미테이션', /⏳|🖼️/u],
      ['이미용', /⏳|🖼️/u],
      ['현재 테마 그대로 렌더링', /그대\s?🫵|🫵/u],
      ['그대로', /🫵/u],
      ['그대로다', /🫵/u],
      ['그대로야', /🫵/u],
      ['그대로의', /🫵/u],
      ['그대로인', /🫵/u],
      ['그대로인데', /🫵/u],
      ['그대로예요', /🫵/u],
      ['그 새', /🐦|✨|🆕/u],
      ['어느 새', /🐦|✨|🆕/u],
      ['잠시 새', /🐦|✨|🆕/u],
      ['공백이 붙어 버리던 문제', /🗑️|💔/u],
      ['붙어버리던', /🗑️|💔/u],
      ['잊어 버렸다', /🗑️|💔/u],
      ['잃어 버린', /🗑️|💔/u],
      ['먹어 버리고', /🗑️|💔/u],
      ['지워 버려', /🗑️|💔/u],
      ['지워버려', /🗑️|💔/u],
      ['사라져 버렸다', /🗑️|💔/u],
      ['끝내 버리자', /🗑️|💔/u],
      ['망쳐 버렸다', /🗑️|💔/u],
      ['깨져 버렸다', /🗑️|💔/u],
      ['놓쳐 버린', /🗑️|💔/u],
      ['부정확', /😌|🙂‍↔️|🚫|❌/u],
      ['부정맥', /😌|🙂‍↔️|🚫|❌/u],
      ['정부정책', /😌|🙂‍↔️|🚫|❌/u],
      ['내부정보', /😌|🙂‍↔️|🚫|❌/u],
    ];

    const failures: string[] = [];
    for (const seed of seeds) {
      for (const style of styles) {
        for (const [text, req, ban] of positiveCases) {
          const out = assertIdempotentAndClean(text, seed, style);
          const body = stripPromoOpener(out, style);
          if (req && nonMildStyles.includes(style)) {
            const isShortSaePair =
              (style === 'hype' || style === 'promo') &&
              /^새 (?:탭|창|집|옷|차|폰|신발|노트북)$/.test(text);
            const isShortBirdPair =
              (style === 'hype' || style === 'promo') && /^(?:아기|작은) 새$/.test(text);
            if (isShortSaePair) {
              if (!/\p{Extended_Pictographic}/u.test(body)) {
                failures.push(`pos non-empty [${text}] style=${style} seed=${seed} -> ${out}`);
              } else if (/^새\s?[^\s가-힣]/u.test(body) && !/^새\s?(?:✨|🆕)/u.test(body)) {
                failures.push(`pos 새 sense [${text}] style=${style} seed=${seed} -> ${out}`);
              }
            } else if (isShortBirdPair) {
              const birdBody = style === 'promo' ? body.replace(/ 🗿$/, '') : body;
              if (!/\p{Extended_Pictographic}/u.test(birdBody)) {
                failures.push(`pos non-empty [${text}] style=${style} seed=${seed} -> ${out}`);
              } else if (/새\s?[^\s가-힣]/u.test(birdBody) && !/새\s?🐦/u.test(birdBody)) {
                failures.push(`pos bird sense [${text}] style=${style} seed=${seed} -> ${out}`);
              }
            } else if (!req.test(body)) {
              failures.push(`pos req [${text}] style=${style} seed=${seed} -> ${out}`);
            }
          }
          if (ban && ban.test(body)) {
            failures.push(`pos ban [${text}] style=${style} seed=${seed} -> ${out}`);
          }
        }
        for (const [text, ban] of blockedCases) {
          const out = assertIdempotentAndClean(text, seed, style);
          const body = stripPromoOpener(out, style);
          if (ban.test(body)) {
            failures.push(`blocked [${text}] style=${style} seed=${seed} -> ${out}`);
          }
        }
      }
    }
    const grouped = new Map<string, string>();
    for (const f of failures) {
      const key = f.replace(/ seed=\d+.*$/, '');
      if (!grouped.has(key)) grouped.set(key, f);
    }
    expect([...grouped.values()]).toEqual([]);
  }, 60000);

  it('adds guarded IT/UI/document vocabulary and blocks homonym counterexamples across all 5 styles and 101 seeds', () => {
    const vocabPositives: readonly [string, RegExp, RegExp | null][] = [
      ['이미지 복사', /이미지\s?🖼️.*복사\s?📋/u, null],
      ['결과 공유', /결과\s?(?:📊|🎯).*공유\s?(?:📤|🔗)/u, /🛍️/u],
      ['공유기 재부팅', /공유기\s?📡/u, /📤|🔗/u],
      ['버그 수정했다', /수정[가-힣]*\s?(?:🛠️|✏️)/u, null],
      ['새 기능 추가', /새\s?(?:✨|🆕).*기능\s?(?:⚙️|🛠️).*추가\s?➕/u, /🐦/u],
      ['탭 전환', /탭\s?📑.*전환\s?🔄/u, null],
      ['이모지 제거', /제거\s?🧹/u, null],
      ['텍스트 변환', /텍스트\s?📝.*변환\s?🔄/u, null],
      ['오프라인 공유 메뉴', /오프라인\s?(?:✈️|📴).*공유\s?(?:📤|🔗).*메뉴\s?📋/u, /🍽️/u],
      ['메뉴판', /메뉴판\s?(?:🍽️|📋)/u, null],
      ['점심 메뉴', /메뉴\s?(?:🍽️|📋)/u, null],
      ['식당 메뉴', /메뉴\s?(?:🍽️|📋)/u, null],
      ['모바일 화면', /모바일\s?📱/u, null],
      ['어휘 보강', /어휘\s?(?:📚|📖)/u, null],
      ['문맥 분석', /문맥\s?(?:📖|🔗)/u, null],
      ['동음이의어 처리', /동음이의어\s?(?:🗣️|📖)/u, null],
      ['반의어 충돌', /반의어\s?(?:↔️|📖)/u, null],
      ['오탐 수정', /오탐\s?(?:🔍|🐛).*수정\s?(?:🛠️|✏️)/u, null],
      ['성능 개선', /개선\s?(?:📈|✨)/u, null],
    ];

    const homonymBlocked: readonly [string, RegExp][] = [
      ['복사뼈가 아프다', /📋/u],
      ['복사열이 강하다', /📋/u],
      ['복사꽃', /📋/u],
      ['복사냉방', /📋/u],
      ['태양복사', /📋/u],
      ['적외선복사', /📋/u],
      ['열복사', /📋/u],
      ['공유지', /📤|🔗/u],
      ['공유수면', /📤|🔗|😴|💤/u],
      ['항공유', /📤|🔗/u],
      ['가공유', /📤|🔗/u],
      ['수정과를 마셨다', /🛠️|✏️|🔧|🔮|🪡/u],
      ['수정과 마셨다', /🛠️|✏️|🔧|🔮|🪡/u],
      ['수정란', /🛠️|✏️|🔧|🔮|🪡/u],
      ['수정체', /🛠️|✏️|🔧|🔮|🪡/u],
      ['자수정', /🛠️|✏️|🔧|🔮|🪡/u],
      ['백수정', /🛠️|✏️|🔧|🔮|🪡/u],
      ['인공수정', /🛠️|✏️|🔧|🔮|🪡/u],
      ['체외수정', /🛠️|✏️|🔧|🔮|🪡/u],
      ['수정처럼 맑다', /🛠️|✏️|🔧|🔮|🪡/u],
      ['탭댄스', /📑/u],
      ['스텝', /📑/u],
      ['탭핑', /📑/u],
      ['원탭', /📑/u],
      ['멀티탭', /📑/u],
      ['개선문 앞', /📈|✨|✅/u],
      ['개선장군', /📈|✨|✅/u],
      ['개선행진', /📈|✨|✅/u],
      ['공개선언', /📈|✨|✅/u],
      ['단추가 떨어졌다', /➕|🆕/u],
      ['배추가 비싸다', /➕|🆕/u],
      ['고추가 맵다', /➕|🆕/u],
      ['문제거리', /🧹/u],
      ['화제거리', /🧹/u],
      ['결제거절', /🧹/u],
      ['주변환경', /🔄/u],
      ['라디오탐지', /🔍|🐛/u],
      ['바이오탐구', /🔍|🐛/u],
    ];

    for (const seed of seeds) {
      for (const style of styles) {
        for (const [text, req, ban] of vocabPositives) {
          const out = assertIdempotentAndClean(text, seed, style);
          const body = stripPromoOpener(out, style);
          if (nonMildStyles.includes(style)) {
            expect(body, `vocab req [${text}] style=${style} seed=${seed} -> ${out}`).toMatch(req);
          }
          if (ban) {
            expect(body, `vocab ban [${text}] style=${style} seed=${seed} -> ${out}`).not.toMatch(ban);
          }
        }
        for (const [text, ban] of homonymBlocked) {
          const out = assertIdempotentAndClean(text, seed, style);
          const body = stripPromoOpener(out, style);
          expect(body, `homonym [${text}] style=${style} seed=${seed} -> ${out}`).not.toMatch(ban);
        }
      }
    }
  }, 60000);

  it('isolates parallel mixed-sense two-line pairs (both orders) across all 5 styles and 101 seeds', () => {
    const pairs: readonly [string, RegExp, RegExp | null, RegExp, RegExp | null][] = [
      ['새 기능 추가\n새가 날아올랐다', /새\s?(?:✨|🆕)/u, /🐦/u, /새[가-힣]*\s?🐦/u, /✨|🆕/u],
      ['새가 날아올랐다\n새 기능 추가', /새[가-힣]*\s?🐦/u, /✨|🆕/u, /새\s?(?:✨|🆕)/u, /🐦/u],
      ['여드름 패치\n패치노트', /패치\s?🩹/u, /🛠️|📦|📋/u, /패치노트\s?(?:📋|🛠️)/u, /🩹/u],
      ['패치노트\n여드름 패치', /패치노트\s?(?:📋|🛠️)/u, /🩹/u, /패치\s?🩹/u, /🛠️|📦|📋/u],
      ['여드름 패치 붙였다\n앱 패치 배포', /패치\s?🩹/u, /🛠️|📦|📋/u, /패치\s?(?:🛠️|📦)/u, /🩹/u],
      ['앱 패치 배포\n여드름 패치 붙였다', /패치\s?(?:🛠️|📦)/u, /🩹/u, /패치\s?🩹/u, /🛠️|📦|📋/u],
      ['쓰레기를 버렸다\n붙어 버렸다', /버렸[가-힣]*\s?🗑️/u, null, /.+/u, /🗑️|💔/u],
      ['붙어 버렸다\n쓰레기를 버렸다', /.+/u, /🗑️|💔/u, /버렸[가-힣]*\s?🗑️/u, null],
      ['수정과 마셨다\n버그 수정했다', /.+/u, /🛠️|✏️|🔧/u, /수정[가-힣]*\s?(?:🛠️|✏️)/u, null],
      ['버그 수정했다\n수정과 마셨다', /수정[가-힣]*\s?(?:🛠️|✏️)/u, null, /.+/u, /🛠️|✏️|🔧/u],
      ['복사뼈 아프다\n이미지 복사', /.+/u, /📋/u, /이미지\s?🖼️.*복사\s?📋/u, null],
      ['이미지 복사\n복사뼈 아프다', /이미지\s?🖼️.*복사\s?📋/u, null, /.+/u, /📋/u],
      ['문장부호 수정\n가문의 문장', /문장부호\s?(?:📝|📄)/u, /⚜️/u, /문장\s?⚜️/u, /📝|📄/u],
      ['가문의 문장\n문장부호 수정', /문장\s?⚜️/u, /📝|📄/u, /문장부호\s?(?:📝|📄)/u, /⚜️/u],
      ['김치 저장\n이미지 저장', /저장\s?(?:📦|🧊)/u, /💾|🥛|🫙/u, /이미지\s?🖼️.*저장\s?💾/u, /🥛|🫙/u],
      ['이미지 저장\n김치 저장', /이미지\s?🖼️.*저장\s?💾/u, /🥛|🫙/u, /저장\s?(?:📦|🧊)/u, /💾|🥛|🫙/u],
      ['증기 엔진\n변환 엔진 개선', /엔진\s?🚂/u, /⚙️|🔧|🚒/u, /엔진\s?(?:⚙️|🔧).*개선\s?(?:📈|✨)/u, /🚂|🚒/u],
      ['변환 엔진 개선\n증기 엔진', /엔진\s?(?:⚙️|🔧).*개선\s?(?:📈|✨)/u, /🚂|🚒/u, /엔진\s?🚂/u, /⚙️|🔧|🚒/u],
      ['공유 메뉴 추가\n점심 메뉴 추천', /메뉴\s?📋/u, /🍽️/u, /메뉴\s?(?:🍽️|📋)/u, null],
      ['점심 메뉴 추천\n공유 메뉴 추가', /메뉴\s?(?:🍽️|📋)/u, null, /메뉴\s?📋/u, /🍽️/u],
    ];

    for (const seed of seeds) {
      for (const style of styles) {
        for (const [input, l0Req, l0Ban, l1Req, l1Ban] of pairs) {
          const out = assertIdempotentAndClean(input, seed, style);
          const [rawL0, l1] = out.split('\n');
          const l0 = stripPromoOpener(rawL0, style);
          const tag = `parallel [${input.replaceAll('\n', '\\n')}] style=${style} seed=${seed}`;
          if (nonMildStyles.includes(style)) {
            const skipL0Budget =
              (style === 'hype' || style === 'promo') && input === '점심 메뉴 추천\n공유 메뉴 추가';
            const skipL1Budget =
              (style === 'hype' || style === 'promo') && input === '공유 메뉴 추가\n점심 메뉴 추천';
            if (!skipL0Budget) {
              expect(l0, `${tag} l0 req -> ${rawL0}`).toMatch(l0Req);
            } else if (/메뉴\s?[^\s가-힣]/u.test(l0)) {
              expect(l0, `${tag} l0 sense -> ${rawL0}`).toMatch(l0Req);
            }
            if (!skipL1Budget) {
              expect(l1, `${tag} l1 req -> ${l1}`).toMatch(l1Req);
            } else if (/메뉴\s?[^\s가-힣]/u.test(l1)) {
              expect(l1, `${tag} l1 sense -> ${l1}`).toMatch(l1Req);
            }
          }
          if (l0Ban) {
            expect(l0, `${tag} l0 ban -> ${rawL0}`).not.toMatch(l0Ban);
          }
          if (l1Ban) {
            expect(l1, `${tag} l1 ban -> ${l1}`).not.toMatch(l1Ban);
          }
        }
      }
    }
  }, 60000);

  it('renders a realistic Korean patch-note fixture cleanly with zero splitting/homonym regressions across 5 styles and 101 seeds', () => {
    const patchNoteFixture = [
      '패치노트 요약',
      '[새 기능] 오프라인 공유 메뉴 추가: 이미지 복사, 이미지 저장, 결과 공유',
      '- 현재 테마 그대로 렌더링하는 모바일 텍스트 변환 엔진 개선',
      '- 문장부호 뒤 공백이 붙어 버리던 문제 수정',
      '- 부정 접두와 동음이의어·반의어 문맥 오탐 및 어휘 제거',
      '- 탭 전환 시 이전 결과 유지',
    ].join('\n');

    const forbidden = [
      /이미\s?⏳\s?지/u,
      /그대\s?🫵\s?로/u,
      /새\s?🐦/u,
      /문장\s?⚜️/u,
      /버리\s?🗑️/u,
      /부정\s?🙂‍↔️/u,
      /부정\s?😌/u,
      /저장\s?🫙/u,
      /저장\s?🥛/u,
      /패치\s?🩹\s?노트/u,
      /엔진\s?🚂/u,
      /엔진\s?🚒/u,
      /결과\s?🛍️/u,
    ];

    for (const seed of seeds) {
      for (const style of styles) {
        const out = assertIdempotentAndClean(patchNoteFixture, seed, style);
        for (const pattern of forbidden) {
          expect(
            out,
            `fixture forbidden ${pattern} style=${style} seed=${seed} -> ${out}`
          ).not.toMatch(pattern);
        }
      }
    }
  }, 60000);

  it('fixes all Astra 6.3 Round 1 findings across all 5 styles and 101 seeds', () => {
    const r1PositiveAndBlocked: readonly [string, RegExp | null, RegExp | null][] = [
      ['공유기능', /공유기능\s?(?:📤|🔗)/u, /📡|공유기\s?📡/u],
      ['파일 공유기능', /공유기능\s?(?:📤|🔗)/u, /📡|공유기\s?📡/u],
      ['공유기', /공유기\s?📡/u, /📤|🔗/u],
      ['공유기를 재부팅', /공유기[가-힣]*\s?📡/u, /📤|🔗/u],
      ['공유경제', null, /📤|🔗/u],
      ['공유오피스', null, /📤|🔗/u],
      ['복사기', null, /📋|👑|🐐/u],
      ['복사기를 고쳤다', null, /📋|👑|🐐/u],
      ['복사하기', /복사[가-힣]*\s?📋/u, null],
      ['안전환경', null, /🔄/u],
      ['운전환경', null, /🔄/u],
      ['탭 전환', /탭\s?📑.*전환\s?🔄/u, null],
      ['수정체', null, /🛠️|✏️|🔧|🔮|🎭|🕵️/u],
      ['부정적분', null, /🚫|❌|😌|🙂‍↔️/u],
      ['문맥 고혈압', null, /📖|🔗/u],
      ['문맥 혈전증', null, /📖|🔗/u],
      ['문맥압', null, /📖|🔗/u],
      ['기능성', null, /⚙️|🛠️/u],
      ['기능성 화장품', null, /⚙️|🛠️/u],
      ['역기능', null, /⚙️|🛠️/u],
      ['추가입금', /추가입금\s?➕/u, /추가\s?➕\s?입금/u],
      ['제거제', /제거제\s?🧹/u, /제거\s?🧹\s?제/u],
      ['변환기', /변환기\s?🔄/u, /변환\s?🔄\s?기/u],
      ['사 버렸다', null, /🗑️|💔/u],
      ['자 버렸다', null, /🗑️|💔/u],
      ['타 버렸다', null, /🗑️|💔/u],
      ['사과를 사 버렸다', null, /🗑️|💔/u],
      ['가져가 버렸다', null, /🗑️|💔/u],
      ['도망가 버렸다', null, /🗑️|💔/u],
      ['넘겨 버렸다', null, /🗑️|💔/u],
      ['쓰레기를 버렸다', /버렸[가-힣]*\s?🗑️/u, null],
      ['물건을 버리고', /버리[가-힣]*\s?🗑️/u, null],
      ['미련을 버려', /버려\s?(?:🗑️|💔)/u, null],
      ['핫픽스 패치', /핫픽스\s?(?:🛠️|📦).*패치\s?(?:🛠️|📦)/u, /🩹/u],
      ['한글 패치', /패치\s?(?:🛠️|📦)/u, /🩹/u],
      ['패치 파일', /패치\s?(?:🛠️|📦)/u, /🩹/u],
      ['화상 회의 앱 패치', /패치\s?(?:🛠️|📦)/u, /🩹/u],
      ['김치 이미지 저장', /저장\s?💾/u, /📦|🧊|🥛|🫙/u],
      ['기차 게임 엔진', /엔진\s?(?:⚙️|🔧)/u, /🚂|🚒/u],
      ['새 네트워크', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 날짜', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 날씨', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 잡지', /새\s?(?:✨|🆕)/u, /🐦/u],
      ['새 네 마리', /새\s?🐦/u, /✨|🆕/u],
      ['새 날아올랐다', /새\s?🐦/u, /✨|🆕/u],
      ['새 날개', /새\s?🐦/u, /✨|🆕/u],
      ['가문의 문장', /문장\s?⚜️/u, /☎️|📩|📝|📄/u],
      ['버그 수정과 성능 개선', /수정\s?(?:🛠️|✏️|🔧)/u, null],
      ['오류 수정과 기능 추가', /수정\s?(?:🛠️|✏️|🔧)/u, null],
      ['수정과를 마셨다', null, /🛠️|✏️|🔧|🔮/u],
      ['수정과 마셨다', null, /🛠️|✏️|🔧|🔮/u],
    ];

    const multiSentenceCases: readonly [string, string, RegExp, RegExp | null, RegExp, RegExp | null][] = [
      ['높이 날아올랐다. 매출이 높이 올랐다', '매출이', /높이\s?(?:⬆️|☁️)/u, /📈/u, /높이\s?📈/u, /⬆️|☁️/u],
      ['김치 저장. 이미지 저장', '이미지', /저장\s?(?:📦|🧊)/u, /💾|🥛|🫙/u, /저장\s?💾/u, /📦|🧊|🥛|🫙/u],
      ['증기 엔진. 변환 엔진 개선', '변환', /엔진\s?🚂/u, /⚙️|🔧|🚒/u, /엔진\s?(?:⚙️|🔧)/u, /🚂|🚒/u],
      ['여드름 패치. 앱 패치 배포', '앱', /패치\s?🩹/u, /🛠️|📦/u, /패치\s?(?:🛠️|📦)/u, /🩹/u],
    ];

    const failures: string[] = [];
    for (const seed of seeds) {
      for (const style of styles) {
        for (const [text, req, ban] of r1PositiveAndBlocked) {
          const out = assertIdempotentAndClean(text, seed, style);
          const exactClean = removeEmojipasta(out, { language: 'ko' }).text;
          if (exactClean !== text) {
            failures.push(`exact [${text}] style=${style} seed=${seed} -> ${exactClean}`);
          }
          const body = stripPromoOpener(out, style);
          if (req && nonMildStyles.includes(style)) {
            const isShortPair =
              (style === 'hype' || style === 'promo') &&
              /^(?:새 (?:네트워크|날짜|날씨|잡지|네 마리|날개)|핫픽스 패치|버그 수정과 성능 개선|오류 수정과 기능 추가)$/.test(
                text
              );
            if (!isShortPair && !req.test(body)) {
              failures.push(`req [${text}] style=${style} seed=${seed} -> ${out}`);
            } else if (isShortPair && text.startsWith('새 ') && /^새\s?[^\s가-힣]/u.test(body) && !req.test(body)) {
              failures.push(`short 새 [${text}] style=${style} seed=${seed} -> ${out}`);
            }
          }
          if (ban && ban.test(body)) {
            failures.push(`ban [${text}] style=${style} seed=${seed} -> ${out}`);
          }
        }

        for (const [text, splitMarker, s1Req, s1Ban, s2Req, s2Ban] of multiSentenceCases) {
          const out = assertIdempotentAndClean(text, seed, style);
          const body = stripPromoOpener(out, style);
          const idx = body.indexOf(splitMarker);
          if (idx <= 0) {
            failures.push(`split [${text}] style=${style} seed=${seed} -> ${out}`);
            continue;
          }
          const s1 = body.slice(0, idx);
          const s2 = body.slice(idx);
          if (nonMildStyles.includes(style) && !s1Req.test(s1)) {
            failures.push(`s1 req [${text}] style=${style} seed=${seed} -> ${out}`);
          }
          if (s1Ban && s1Ban.test(s1)) {
            failures.push(`s1 ban [${text}] style=${style} seed=${seed} -> ${out}`);
          }
          if (nonMildStyles.includes(style) && !s2Req.test(s2)) {
            failures.push(`s2 req [${text}] style=${style} seed=${seed} -> ${out}`);
          }
          if (s2Ban && s2Ban.test(s2)) {
            failures.push(`s2 ban [${text}] style=${style} seed=${seed} -> ${out}`);
          }
        }
      }
    }

    const grouped = new Map<string, string>();
    for (const f of failures) {
      const key = f.replace(/ seed=\d+.*$/, '');
      if (!grouped.has(key)) grouped.set(key, f);
    }
    expect([...grouped.values()]).toEqual([]);
  }, 60000);
});
