// @file src/engine/__tests__/jaCorpus.test.ts
// @brief Synthetic Japanese and mixed-script corpus: collisions, numbers, genres, pacing, custom rules, and exact source recovery.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JA_KEY_GUARDS, JA_LEXICON } from '../../data/jaMemePack';
import { JA_RHETORIC_PROFILES, JA_WORKPLACE_LEXICON } from '../../data/jaRhetoricPack';
import jaEmojiIndex from '../../data/jaEmojiIndex.json';
import koEmojiIndex from '../../data/koEmojiIndex.json';
import { createJapanesePack } from '../jaCollector';
import { countTextStats, isEmojiGrapheme, isEmojiOnly, splitGraphemes, tokenize } from '../koreanMorph';
import { detectLanguage } from '../language';
import { createPrng, pickOne } from '../prng';
import { planDocument } from '../rhetoric';
import { removeEmojipasta } from '../remover';
import { analyzeInput, transformText } from '../transformer';
import type { CustomRule, TransformOptions } from '../types';
import { KO_GOLDEN_INPUTS } from './koGoldenInputs';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const STYLES = ['auto', 'madness', 'promo', 'hype', 'mild'] as const;
const LAUGHS = ['🤣', '😂', '💀', '😄'];

const ja = (text: string, seed = 1, options: TransformOptions = {}): string =>
  transformText(text, { language: 'ja', seed, ...options }).text;
const rule = (keyword: string, emoji: string): CustomRule => ({ id: keyword, keyword, emoji });

/**
 * Walks the output against the source and returns what the engine added, or null when a source character
 * was changed, dropped, or reordered. Emojis the writer typed are source characters like any other,
 * so they must come back in place; only extra emojis count as insertions.
 */
function readInsertions(source: string, output: string): string[] | null {
  const src = splitGraphemes(source);
  // Every way to read the output so far: source position mapped to the insertions that reading needs.
  const end = splitGraphemes(output).reduce((readings, g) => {
    const next = new Map<number, string[]>();
    for (const [at, added] of readings) {
      if (g === src[at]) {
        next.set(at + 1, added);
      }
      if (isEmojiGrapheme(g) && !next.has(at)) {
        next.set(at, [...added, g]);
      }
    }
    return next;
  }, new Map<number, string[]>([[0, []]]));
  return end.get(src.length) ?? null;
}

function insertionsOf(text: string, seed = 1, options: TransformOptions = {}): string[] {
  const output = ja(text, seed, options);
  const added = readInsertions(text, output);
  expect(added, `${JSON.stringify(text)} -> ${JSON.stringify(output)}`).not.toBeNull();
  return added ?? [];
}

const PATCH =
  '上方修正！炎の剣の火力が120%から150%に、クールタイムは12秒から9秒に。ナーフじゃなくてバフだった。';
const MANIFESTO =
  '本日をもって、推しカプ論争から引退します。発言は撤回しません。今後一切、レスバには参加しないと宣言します。';
const APOLOGY =
  'この度は長時間のメンテナンスでご迷惑をおかけし、お詫び申し上げます。再発防止に努め、補填として石を配布いたします。';
const NEWS = '【悲報】推し、また限定ガチャ。財布の残高、衝撃の三桁。推しよ、ガチで無理www';
const RANT =
  '月曜の朝から会議。定時って何？有給を申請したら上司の顔がえぐい。もう一回聞く、定時って何？帰りたい。草';
const SPEC =
  '新キャラの性能：HP4700、防御力329、攻撃力1200、射程5、クールタイム10秒→8秒、会心率35%。';
const FAN =
  '推しの新ビジュが尊すぎて無理。語彙力が溶けた。供給過多で情緒が終わってる。推ししか勝たん！！';
const OJISAN =
  'ユミチャン、今日はお仕事お疲れ様だネ！オジサンは今からラーメン食べるヨ！今度一緒にどうカナ？ナンチャッテ';

/** The 35 fixtures of the first design review, in order. */
const REVIEW_FIXTURES = [
  '会議です', '大会です', '大会議室', '一生忘れない', '一生懸', '一生懸命',
  '草', '笑ったwww', '最高ｗｗｗ', '草原', '雑草', '草を刈る', 'https://www.example.jp/草',
  'コーヒーを飲む', '食べる', 'ゲーム中', 'ｶﾞｯﾂ', 'か\u3099んばる',
  '雨。晴れ！', '誰？何？', '「えっ！？」', '待って…まだ、だよ〜',
  '1秒→500ミリ秒', '+5秒→+5秒', '1万→9000', '1️⃣→2️⃣', '+5%', '10→8秒', '500 ミリ秒 ⇒ 800 ミリ秒', '-10秒➡️-20秒',
  '회의ㅋㅋ 会議です', 'GPU性能が最高', '👩🏽‍💻🇯🇵1️⃣最高', '朝\r\n\r\n夜　です',
  // The 35th is `草` with a custom rule; see the custom rule tests.
  '草',
];
const PROSE = [
  '昨日の夜、友達とラーメンを食べに行ったんだけど、店の前に猫がいてめちゃくちゃかわいかった。結局30分くらい遊んでしまった。',
  '最高裁判所は本日、一審判決を支持する判断を示した。電力供給と人権侵害の問題も議論された。',
  'ﾔﾊﾞｲ！１０％ＯＦＦ、残り５００円…（泣）\n\n　全角スペースと\tタブ。𠮷野家で牛丼を食べた👍🏽',
  '(´・ω・`) 例: foo.ts、v2.3.1、mail@example.com、https://example.com/a?b=草。',
];
const CORPUS = [...REVIEW_FIXTURES, PATCH, MANIFESTO, APOLOGY, NEWS, RANT, SPEC, FAN, OJISAN, ...PROSE];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('language routing', () => {
  it.each([
    ['美 대통령, 中 반도체', 'ko'],
    ['회의ㅋㅋ 会議です', 'ko'],
    ['오늘 ラーメン 먹고 推しが最高라고 외쳤다', 'ko'],
    ['오늘 점심 진짜 맛있었다!', 'ko'],
    ['今日は本当に最高だった', 'ja'],
    ['친구が最高だったと言ってた', 'ja'],
    ['ｶﾞｯﾂ', 'ja'],
    ['会議', 'ja'],
    ['会議資料確認', 'ja'],
    ['GPU 12 + 3', 'ko'],
    ['A・B', 'ko'],
    ['', 'ko'],
  ])('auto reads %j as %s', (text, language) => {
    expect(detectLanguage(text)).toBe(language);
    expect(analyzeInput(text).detectedLanguage).toBe(language);
    expect(transformText(text).stats.detectedLanguage).toBe(language);
  });

  it('follows an explicit language whatever the script says, and auto equals the detected one', () => {
    for (const text of ['会議資料確認', '회의ㅋㅋ 会議です', '今日は本当に最高だった', '오늘 점심 진짜 맛있었다!']) {
      for (const language of ['ko', 'ja'] as const) {
        expect(transformText(text, { language }).stats.detectedLanguage).toBe(language);
      }
      expect(transformText(text, { seed: 7 })).toEqual(
        transformText(text, { seed: 7, language: detectLanguage(text) })
      );
    }
  });

  it('gives Korean texts the same result with the explicit Korean mode', () => {
    for (const text of KO_GOLDEN_INPUTS) {
      expect(transformText(text, { seed: 19, language: 'ko' })).toEqual(transformText(text, { seed: 19 }));
    }
  });
});

describe('mixed scripts inside one mode', () => {
  it.each([
    ['오늘 ラーメン 먹고 GPU 업글', ['ラーメン', 'GPU']],
    ['오늘 ラーメン 먹고 推しが最高라고 외쳤다', ['ラーメン', '推しが最高']],
    ['회의ㅋㅋ 会議です', ['会議です']],
  ])('Korean mode keeps foreign words whole: %s', (text, spans) => {
    for (const seed of SEEDS) {
      const { text: output, stats } = transformText(text, { language: 'ko', seed });
      expect(stats.detectedLanguage).toBe('ko');
      expect(stats.emojiCount).toBeGreaterThan(0);
      spans.forEach((span) => expect(output).toContain(span));
      expect(readInsertions(text, output), output).not.toBeNull();
    }
  });

  it.each([
    ['GPU性能が最高', ['GPU', '性能が', '最高'], /最高(?:👑|🙌)/u],
    ['회의ㅋㅋ 会議です', ['회의ㅋㅋ', '会議です'], /会議です(?:📊|💬)/u],
    ['친구랑 ラーメンを食べた', ['친구랑', 'ラーメン'], /ラーメンを食べた🍜/u],
    ['TypeScriptで仕事、진짜 最高', ['TypeScript', '진짜'], /最高(?:👑|🙌)/u],
  ])('Japanese mode keeps foreign words whole: %s', (text, spans, reaction) => {
    for (const seed of SEEDS) {
      insertionsOf(text, seed);
      const output = ja(text, seed);
      spans.forEach((span) => expect(output).toContain(span));
      expect(output).toMatch(reaction);
    }
  });
});

describe('names, amounts, and addresses', () => {
  it.each([
    ['오늘 RTX4090 会議です', 'RTX4090 会議です'],
    ['오늘 RTX-4090 샀다', 'RTX-4090'],
    ['오늘 foo2@example.com 입니다', 'foo2@example.com'],
    ['오늘 日本語 5000円 한정 특가 할인', '日本語 5000円'],
    ['오늘 5000 円 한정 특가 할인', '5000 円'],
    ['오늘 ¥5000 한정 특가 할인', '¥5000'],
    ['https://example.kr/a(b)?x=1&id=3번 이거 뭐야?', 'https://example.kr/a(b)?x=1&id=3번'],
  ])('Korean mode keeps them whole: %s', (text, span) => {
    for (const style of STYLES) {
      for (const seed of SEEDS) {
        expect(transformText(text, { language: 'ko', style, seed }).text).toContain(span);
      }
    }
  });

  it('still rewrites ordinary Korean numbers', () => {
    const ko = (text: string): string => transformText(text, { language: 'ko', seed: 1 }).text;
    expect(ko('오늘 RTX4090 한정 특가 5000원')).toContain('⚠️ ５０００원 ⚠️');
    expect(ko('초1회 3회 했다')).toContain('초1️⃣회');
    expect(ko('보조배터리 10000mAh 한정 특가 할인')).toContain('⚠️ １００００ ⚠️mAh');
    expect(tokenize('RTX4090 5000円 a@b.kr').map(({ value }) => value).join('')).toBe('RTX4090 5000円 a@b.kr');
  });

  it.each(['会議です www_test', '会議です www-dev', '会議です www.test', '会議です my-www', '会議です _www_'])(
    'Japanese mode does not laugh inside a name: %s',
    (text) => {
      for (const seed of SEEDS) {
        expect(ja(text, seed)).toMatch(new RegExp(`会議です(?:📊|💬) ${text.split(' ')[1]}$`, 'u'));
      }
    }
  );

  it.each([
    'https://example.org/a(b)?x=1', 'https://example.org/a_(b(c))?x=1&y=?z', 'www!tag@example.jp', 'a.b+c@example.co.jp',
    'example.com:8080/www', 'https://example.org/オジサン', 'https://example.org/最高!www',
  ])('Japanese mode leaves an address untouched: %s', (address) => {
    for (const style of STYLES) {
      for (const seed of SEEDS) {
        expect(ja(address, seed, { style, customRules: [rule('a', '🦊'), rule('最高', '🐻')] })).toBe(address);
      }
    }
  });

  it('ends an address at the sentence around it', () => {
    for (const seed of SEEDS) {
      expect(ja('（https://example.org/a）最高', seed)).toMatch(/^（https:\/\/example\.org\/a）最高(?:👑|🙌)$/u);
      expect(ja('(https://example.org/a)最高', seed)).toMatch(/^\(https:\/\/example\.org\/a\)最高(?:👑|🙌)$/u);
      expect(ja('https://example.org/a！最高', seed)).toMatch(/最高(?:👑|🙌)$/u);
      expect(ja('え？!tag@example.jp', seed)).toContain('!tag@example.jp');
    }
  });

  it('does not count words inside an address as cues', () => {
    const text = 'https://example.org/オジサン カナ？';
    expect(analyzeInput(text, 'ja').theme.id).not.toBe('ojisan');
    for (const seed of SEEDS) {
      expect(ja(text, seed)).not.toMatch(/😅|💦|❗/u);
    }
    expect(analyzeInput('https://example.org/速報/悲報/推し/尊い', 'ja')).toMatchObject({ rhetoric: null, theme: { id: 'fallback' } });
    // A line that is only an address does not split the paragraph around it.
    expect(analyzeInput('元気カナ？\nhttps://example.org\nナンチャッテ', 'ja').theme.id).toBe('ojisan');
  });
});

describe('source recovery', () => {
  it('has the 35 review fixtures', () => {
    expect(REVIEW_FIXTURES).toHaveLength(35);
  });

  it('only ever inserts emojis, in every style and at every density', () => {
    for (const text of CORPUS) {
      for (const style of STYLES) {
        for (const seed of SEEDS.slice(0, 10)) {
          insertionsOf(text, seed, { style });
        }
        for (const density of [1, 30, 50, 75]) {
          insertionsOf(text, 3, { style, density });
        }
      }
      expect(createJapanesePack([text], analyzeInput(text, 'ja'), []).analyzeLine(text, 0).tokens
        .map(({ value }) => value).join('')).toBe(text);
    }
  }, 20_000);

  it('survives random mixtures of scripts, marks, and protected spans', () => {
    const pieces = [
      ...'推し 尊い 無理 会議 草 www ｗ 大 神 最高 が を に から すぎて 飲む コーヒー ガチ ック １０ 10 秒 % → ➡️ + - 1️⃣ 👩🏽‍💻 🇯🇵 ❗️ ！ ？ 。 、 … 〜 ー 「 」 （泣） カナ ネ ｶﾞ 𠮷 회의 ㅋㅋ HP4700 https://a.jp/草 888'.split(' '),
      '\n', '\r', ' ', '　', '\u200D', '\uFE0F', '\u3099', 'か\u3099', 'e\u0301',
    ];
    const rand = createPrng(20270101);
    const customRules = [rule('推し', '🦊'), rule('1', '🔔'), rule('か', '🌟')];
    for (let seed = 1; seed <= 3000; seed += 1) {
      const text = Array.from({ length: 1 + Math.floor(rand() * 12) }, () => pickOne(pieces, rand)).join('');
      insertionsOf(text, seed, { style: STYLES[seed % STYLES.length], customRules: seed % 3 ? [] : customRules });
    }
    // A combining mark glued to a digit once made the tokenizer repeat the whole line.
    expect(readInsertions('10\u3099円', ja('10\u3099円'))).not.toBeNull();
  }, 20_000);

  it('returns the source untouched at zero density and for empty or blank input', () => {
    for (const text of [...CORPUS, '', ' ', '　\r\n\n']) {
      expect(ja(text, 1, { density: 0 })).toBe(text);
    }
    for (const text of ['', ' ', '　\r\n\n']) {
      expect(ja(text)).toBe(text);
    }
  });

  it('keeps typed emojis in order and counts graphemes, not code units', () => {
    const text = '👩🏽‍💻🇯🇵1️⃣最高';
    for (const seed of SEEDS) {
      const { text: output, stats } = transformText(text, { language: 'ja', seed });
      expect(output.startsWith(text)).toBe(true);
      expect(stats.charCount).toBe(splitGraphemes(output).length);
      expect(stats.emojiCount).toBe(3 + insertionsOf(text, seed).length);
    }
  });

  it('adds nothing right after a dangling joiner, even to an aligned phrase', () => {
    for (const style of STYLES) {
      for (const seed of SEEDS) {
        const text = '俺の推し、俺の猫\u200D';
        const output = ja(text, seed, { style, customRules: seed % 2 ? [] : [rule('猫\u200D', '🦊')] });
        expect(output.endsWith('俺の猫\u200D')).toBe(true);
        expect(readInsertions(text, output)).not.toBeNull();
      }
    }
  });

  it('is deterministic per seed and varies between seeds', () => {
    for (const text of CORPUS) {
      for (const seed of SEEDS) {
        expect(ja(text, seed)).toBe(ja(text, seed));
      }
    }
    for (const text of [PATCH, MANIFESTO, APOLOGY, NEWS, RANT, FAN, OJISAN]) {
      expect(new Set(SEEDS.map((seed) => ja(text, seed))).size).toBeGreaterThan(1);
    }
  }, 20_000);

  it('asks Intl.Segmenter for graphemes only', async () => {
    const granularities: (string | undefined)[] = [];
    const Original = Intl.Segmenter;
    vi.stubGlobal('Intl', {
      ...Intl,
      Collator: Intl.Collator,
      NumberFormat: Intl.NumberFormat,
      Segmenter: class extends Original {
        constructor(locale?: string, options?: Intl.SegmenterOptions) {
          super(locale, options);
          granularities.push(options?.granularity);
        }
      },
    });
    vi.resetModules();
    const fresh = await import('../transformer');
    expect(fresh.transformText(RANT, { language: 'ja', seed: 5 }).text).toBe(ja(RANT, 5));
    expect(new Set(granularities)).toEqual(new Set(['grapheme']));
  });
});

describe('word collisions', () => {
  it.each([
    ['会議です', /会議です(?:📊|💬)/u],
    ['会議', /会議(?:📊|💬)/u],
    ['一生忘れない', /一生忘れない(?:♾️|🕯️)/u],
    ['コーヒーを飲む', /^コーヒーを飲む☕$/u],
    ['食べる', /^食べる(?:🍽️|😋)$/u],
    ['ゲーム中', /^ゲーム中(?:🎮|🕹️)$/u],
    ['神回だった', /神回だった(?:🙏|🔥)/u],
    ['神すぎる', /神すぎる(?:🙏|✨)/u],
    ['推ししか勝たん', /しか勝たん(?:👑|🏆)/u],
    ['まじでえぐい', /えぐい(?:🤯|😬)/u],
    ['無理無理無理', /^無理無理無理(🫠|😭)\1\1$/u],
    ['超最高', /^超最高(?:👑|🙌)$/u],
    ['尊かった', /^尊かった(?:🙏|🥹|✨)$/u],
    ['ﾗｰﾒﾝ', /^ﾗｰﾒﾝ🍜$/u],
    ['りんごです', /^りんごです(?:🍎|🍏)$/u],
    // `におい` must not be read out of `に` + `おいしい`.
    ['ほんとにおいしい', /おいしい(?:😋|🤤)$/u],
    ['花火大会', /^花火大会🎆$/u],
  ])('%s gets a reaction', (text, pattern) => {
    for (const seed of SEEDS) {
      expect(ja(text, seed)).toMatch(pattern);
    }
  });

  it.each([
    '大会です', '大会議室', '一生懸', '一生懸命',
    '草原', '雑草', '草を刈る', '草津', '草野球', '庭の草', '枯れ草', 'ほうれん草', 'ねむりたい', 'けむり', 'かたつむりょう', 'むりょう', 'くまなく',
    'https://www.example.jp/草', 'www.example.jp', 'https://example.com/www',
    'ｶﾞｯﾂ', 'か\u3099んばる', 'マジックショー', '精神', '神様', '無理やり', '無理数', '最高裁判所', '人権侵害', '火力発電', '確率',
    '中', '顔', '中に入る', '山田さん', '桜さん', 'はい', 'だめ', 'あめ', 'ここ', 'すぐ', 'おけ',
    '今度ご飯行こう',
  ])('%s gets none', (text) => {
    for (const seed of SEEDS) {
      expect(ja(text, seed)).toBe(text);
    }
  });

  it('keeps 神 and 大草原 silent inside 神の手 and 大草原を走る', () => {
    for (const seed of SEEDS) {
      expect(ja('神の手', seed)).toMatch(/^神の手(?:🖐️|✋)$/u);
      expect(ja('大草原を走る', seed)).toMatch(/^大草原を走る(?:🏃|💨)$/u);
      expect(insertionsOf('大草原を走る', seed).filter((emoji) => LAUGHS.includes(emoji))).toEqual([]);
    }
  });

  it('reads game words as game terms only in a game text', () => {
    for (const seed of SEEDS) {
      expect(ja('火力発電の火力を上げる', seed)).not.toMatch(/⚔️|💥/u);
      expect(ja('このキャラ、火力がおかしい', seed)).toMatch(/火力が(?:⚔️|💥)/u);
    }
  });

  it('never cuts words, decomposed kana, or surrogate pairs', () => {
    for (const seed of SEEDS) {
      for (const style of STYLES) {
        expect(ja('推しが最高', seed, { style })).toMatch(/^推しが\P{L}*最高/u);
        // `𠮷` is two UTF-16 units: a code-unit offset would lose this emoji or move it.
        const options = { style, customRules: [rule('𠮷野家', '🍚'), rule('牛丼', '🐮')] };
        expect(ja('𠮷野家で牛丼', seed, options)).toBe('𠮷野家🍚で牛丼🐮');
        expect(ja('か\u3099んばる', seed, { style, customRules: [rule('が', '🌟')] })).toBe('か\u3099🌟んばる');
        expect(ja('か\u3099んばる', seed, { style, customRules: [rule('か', '🌟')] })).toBe('か\u3099んばる');
      }
    }
  });
});

describe('laughter', () => {
  it.each(['www', '草', '笑ったwww', '最高ｗｗｗ', 'それな草', 'マジで草', '草www', '草生える', 'これは草。', `やばい${'w'.repeat(80)}`, 'ワロタ', '大草原不可避', '面白すぎ笑', 'うける（笑）'])(
    '%s gets exactly one laugh right after the typed one',
    (text) => {
      for (const seed of SEEDS) {
        expect(insertionsOf(text, seed).filter((emoji) => LAUGHS.includes(emoji))).toHaveLength(1);
      }
    }
  );

  it('never invents laughter and answers a typed sob with tears', () => {
    for (const seed of SEEDS) {
      for (const text of [APOLOGY, MANIFESTO, '雨。晴れ！']) {
        expect(insertionsOf(text, seed).filter((emoji) => LAUGHS.includes(emoji))).toEqual([]);
      }
      expect(ja('終わった（泣）', seed)).toMatch(/（泣）(?:😭|🥹)$/u);
    }
  });
});

describe('punctuation', () => {
  it('ends sentences without a following space and never at a long vowel mark', () => {
    const planOf = (text: string) => {
      const pack = createJapanesePack([text], analyzeInput(text, 'ja'), []);
      const { tokens } = pack.analyzeLine(text, 0);
      return { plan: planDocument(text, [tokens], null, pack.rules), tokens };
    };
    const first = planOf('雨。晴れ！');
    expect(first.tokens[first.plan.finalStart.token].value).toBe('晴れ');
    const ellipsis = planOf('待って…まだだよ');
    expect(ellipsis.tokens[ellipsis.plan.finalStart.token].value).toBe('まだだよ');
    expect(planOf('コーヒーとケーキ').plan.finalStart.token).toBe(0);
  });

  it('keeps quoted clusters, pauses, and trailing waves intact', () => {
    for (const seed of SEEDS) {
      expect(ja('「えっ！？」', seed)).toMatch(/^「えっ！？」\P{L}*$/u);
      expect(ja('待って…まだ、だよ〜', seed)).toMatch(/待って\P{L}*…\P{L}*まだ、だよ〜/u);
    }
  });

  it('answers each question once and escalates a run', () => {
    for (const seed of SEEDS) {
      expect(ja('誰？何？', seed)).toBe('誰？❓何？❓');
      const run = 'なんで私だけこんな目に遭うの？どこで何を間違えたって言うの？誰か説明してくれないかな、本当に？';
      expect(ja(run, seed).match(/？❓+/gu)?.map((marks) => marks.length - 1)).toEqual([1, 2, 3]);
    }
  });
});

describe('numbers', () => {
  const UP = /⬆️|📈/u;
  const DOWN = /⬇️|📉/u;
  it.each(['1秒→500ミリ秒', '+5秒→+5秒', '1万→9000', '1️⃣→2️⃣', '10時→12時', '3位→1位', '10〜20秒', '10-20秒', '2026-10-01に会議', '±3%',
    '1秒→500  ミリ秒', '1秒→500　 ミリ秒', '1秒→500 ミリ秒後', '500 ミリ秒後→+1秒', '10秒→8 フレーム', '10→8 フレーム', '1位→2', '1→2位', '1 位→2', '1千円→900', '900→1千円', '1万→+9000',
    '(+5秒)→+5秒', '（+5秒）→（+5秒）', '+5秒→(+5秒)', '-0秒', '+0%', '+0.0%', '-0'])(
    '%s has no direction',
    (text) => {
      for (const seed of SEEDS) {
        expect(ja(text, seed)).not.toMatch(/⬆️|📈|⬇️|📉/u);
      }
    }
  );

  it.each([
    ['+5%', /^\+5%(?:⬆️|📈)$/u],
    ['＋５％', /^＋５％(?:⬆️|📈)$/u],
    ['10→8秒', /^10→8秒(?:⬇️|📉)$/u],
    ['500 ミリ秒 ⇒ 800 ミリ秒', /^500 ミリ秒 ⇒ 800 ミリ秒(?:⬆️|📈)$/u],
    ['-10秒➡️-20秒', /^-10秒➡️-20秒(?:⬇️|📉)$/u],
    ['120%から150%に', /^120%から150%(?:⬆️|📈)に$/u],
    ['１２秒から９秒に', /^１２秒から９秒(?:⬇️|📉)に$/u],
    ['(+5秒)→(+8秒)', /^\(\+5秒\)→\(\+8秒(?:⬆️|📈)\)$/u],
    ['10時間→8時間', /^10時間→8時間(?:⬇️|📉)$/u],
    ['10  秒→8  秒', /^10  秒→8  秒(?:⬇️|📉)$/u],
    ['12 → 9 短縮', /^12 → 9(?:⬇️|📉) 短縮/u],
    ['クールタイム 12秒 → 9 短縮', /9(?:⬇️|📉) 短縮/u],
    ['ダメージ 120 → 150 上方修正', /→ 150(?:⬆️|📈) 上方修正/u],
    ['HP 100 → 200 アップ', /→ 200(?:⬆️|📈) アップ/u],
    ['10→8 ガチャ', /^10→8(?:⬇️|📉) ガチャ/u],
    ['3社→5社', /^3社→5社(?:⬆️|📈)$/u],
  ])('%s is marked once, on the target', (text, pattern) => {
    for (const seed of SEEDS) {
      expect(ja(text, seed)).toMatch(pattern);
    }
  });

  it('points both changes of a patch the right way', () => {
    for (const seed of SEEDS) {
      const output = ja(PATCH, seed);
      expect(output).toMatch(new RegExp(`150%(?:${UP.source})に`, 'u'));
      expect(output).toMatch(new RegExp(`9秒(?:${DOWN.source})に`, 'u'));
    }
  });
});

describe('genres and themes', () => {
  it.each([
    ['patch', PATCH, /上方修正(?:📈|⬆️)/u],
    ['manifesto', MANIFESTO, /宣言します(?:📜|📣)/u],
    ['apology', APOLOGY, /お詫び申し上げます(?:🙇|🙏)/u],
    ['news', NEWS, /【悲報(?:😢|😱)】/u],
    ['spec', SPEC, /8秒(?:⬇️|📉)/u],
  ] as const)('detects %s', (rhetoric, text, pattern) => {
    expect(analyzeInput(text)).toMatchObject({ rhetoric, style: 'madness', detectedLanguage: 'ja' });
    for (const seed of SEEDS) {
      expect(ja(text, seed)).toMatch(pattern);
    }
  });

  it('needs more than one everyday cue for a genre', () => {
    for (const text of ['緊急会議が入った。', '引退を考えている。', '不具合があった。', '火力が強い。']) {
      expect(analyzeInput(text, 'ja').rhetoric).toBeNull();
    }
  });

  it('never laughs or celebrates over an apology', () => {
    for (const seed of SEEDS) {
      const added = insertionsOf(`${APOLOGY}無理なお願いで最悪の結果となりwww`, seed);
      expect(added.filter((emoji) => ['🤣', '😂', '💀', '🎉', '🔥'].includes(emoji))).toEqual([]);
    }
  });

  it('mocks work only when the text also complains', () => {
    expect(analyzeInput(RANT)).toMatchObject({ rhetoric: null, theme: { id: 'worker' } });
    for (const text of ['月曜の会議は10時からです。', '帰りたい。だるい。', '大会議室でだるい話を聞いた。']) {
      expect(analyzeInput(text, 'ja').theme.id).not.toBe('worker');
    }
    for (const seed of SEEDS) {
      expect(ja(RANT, seed)).toMatch(/月曜の(?:💀|😱)/u);
      expect(ja('月曜の会議は10時からです。', seed)).not.toMatch(/💀|😱/u);
    }
  });

  it('gives fandom talk the stacked style', () => {
    expect(analyzeInput(FAN)).toMatchObject({ rhetoric: null, style: 'hype', theme: { id: 'fan' } });
    expect(ja(FAN)).toMatch(/(\p{Extended_Pictographic})\1/u);
  });
});

describe('ojisan profile', () => {
  const OJISAN_RE = /😅|💦|❗/u;
  it.each([OJISAN, '元気カナ？ナンチャッテ', '今日も頑張ったネ！オジサンうれしいヨ', '元気カナ⁉️\nナンチャッテ'])(
    'decorates a message with two kinds of cues: %s',
    (text) => {
      expect(analyzeInput(text, 'ja').theme.id).toBe('ojisan');
      for (const seed of SEEDS) {
        expect(insertionsOf(text, seed).filter((emoji) => OJISAN_RE.test(emoji)).length).toBeGreaterThanOrEqual(2);
      }
    }
  );

  it.each([
    '今度ご飯行こう', '元気カナ？', '元気カナ？どうカナ？', 'ナンチャッテ', 'サカナ？ナンチャッテ', 'チャンスだね。チャンネル登録して',
    // Two cues, but in different paragraphs.
    '元気カナ？\n\nナンチャッテ',
  ])('stays out of ordinary messages and single cues: %s', (text) => {
    expect(analyzeInput(text, 'ja').theme.id).not.toBe('ojisan');
    for (const seed of SEEDS) {
      expect(ja(text, seed)).not.toMatch(/😅|💦/u);
    }
  });
});

describe('ojisan scope', () => {
  it('keeps its emojis on cue endings, never in the next paragraph or on other stops', () => {
    const text = '元気カナ？ナンチャッテ。明日は晴れ。\n\n明日は会議です。資料を送ります！よろしく。';
    for (const seed of SEEDS) {
      const [first, , second] = ja(text, seed).split('\n');
      expect(first.slice(0, first.indexOf('明日'))).toMatch(/😅|💦/u);
      expect(first.slice(first.indexOf('明日'))).not.toMatch(/😅|💦/u);
      expect(second).not.toMatch(/😅|💦/u);
    }
  });
});

describe('document rhythm', () => {
  const planFor = (text: string) => {
    const pack = createJapanesePack([text], analyzeInput(text, 'ja'), []);
    return planDocument(text, [pack.analyzeLine(text, 0).tokens], null, pack.rules);
  };
  // Distinct neighbours, so the repeat filter of the length check does not shorten the text.
  const ofLength = (length: number): string => '今日は雨だった'.repeat(10).slice(0, length);

  it('starts the pacing curve at 60 visible graphemes, whatever they are made of', () => {
    expect(planFor(ofLength(59)).paced).toBe(false);
    expect(planFor(ofLength(60)).paced).toBe(true);
    expect(planFor(`${ofLength(58)}　 か\u3099`).paced).toBe(false);
    expect(planFor(`${ofLength(58)}か\u3099𠮷`).paced).toBe(true);
    expect(planFor(`${ofLength(57)}${'w'.repeat(50)}`).paced).toBe(false);
  });

  it('thins the opening and lifts an emphatic climax', () => {
    const body = '友達とカフェでケーキを食べて、夜は映画を見ながらコーヒーを飲んだ。';
    const text = `${body.repeat(11)}${body.slice(0, -1)}！`;
    const total = planFor(text).totalSyllables;
    const counts = [0, 0, 0];
    for (const seed of SEEDS) {
      let seen = 0;
      for (const g of splitGraphemes(ja(text, seed, { style: 'madness' }))) {
        if (isEmojiGrapheme(g)) {
          counts[seen / total <= 0.3 ? 0 : seen / total <= 0.8 ? 1 : 2] += 1;
        } else if (
          /[\p{Script=Han}ぁ-ゖァ-ヺー]/u.test(g) &&
          !/^[ゃゅょャュョぁぃぅぇぉァィゥェォ]/.test(g)
        ) {
          seen += 1;
        }
      }
    }
    const [opening, middle, climax] = counts.map((count, i) => count / [0.3, 0.5, 0.2][i]);
    expect(opening / middle).toBeGreaterThan(0.65);
    expect(opening / middle).toBeLessThan(0.95);
    expect(climax / middle).toBeGreaterThan(1.05);
    expect(climax / middle).toBeLessThan(1.5);
  });

  it('calls a recurring keyword back to its first emoji about 70% of the time', () => {
    const text = '上司が来た。雨が降った。上司は帰った。傘を忘れた。上司に会った。';
    const later = Array.from({ length: 1000 }, (_, seed) => ja(text, seed + 1)).flatMap((output) => {
      const [first, ...rest] = [...output.matchAll(/上司[がはに](👔|👹)/gu)].map((match) => match[1]);
      return rest.map((emoji) => emoji === first);
    });
    const rate = later.filter(Boolean).length / later.length;
    expect(later.length).toBeGreaterThan(1500);
    expect(rate).toBeGreaterThan(0.64);
    expect(rate).toBeLessThan(0.76);
  }, 20_000);

  it('aligns parallel phrases', () => {
    for (const seed of SEEDS) {
      expect(ja('俺の推し、俺の嫁', seed)).toMatch(/^俺の推し\p{Extended_Pictographic}、俺の嫁\p{Extended_Pictographic}$/u);
    }
  });

  it('keeps density readable in every style', () => {
    for (const text of [PATCH, MANIFESTO, APOLOGY, NEWS, RANT, FAN, ...PROSE.slice(0, 2)]) {
      for (const seed of SEEDS) {
        const visible = countTextStats(text.replace(/\s/g, '')).charCount;
        expect(insertionsOf(text, seed).length / visible).toBeLessThan(0.4);
      }
    }
  });
});

describe('custom rules', () => {
  it('beats laughter, the lexicon, and the index', () => {
    for (const seed of SEEDS) {
      expect(ja('草', seed, { customRules: [rule('草', '🌿')] })).toBe('草🌿');
      expect(ja('草www', seed, { customRules: [rule('草', '🌿')] })).toMatch(/^草🌿www(?:🤣|😂|💀)$/u);
      expect(ja('食べ放題最高', seed, { customRules: [rule('食べ放題', '🍱')] })).toMatch(/^食べ放題🍱最高/u);
      expect(ja('推しが推し', seed, { customRules: [rule('推し', '🦊')] })).toBe('推し🦊が推し🦊');
      expect(ja('大会議室', seed, { customRules: [rule('会議', '🦊')] })).toBe('大会議🦊室');
    }
  });

  it('prefers the longest rule and never cuts numbers, names, keycaps, or URLs', () => {
    const customRules = [rule('推し', '🦊'), rule('推し活', '🐻'), rule('1', '🔔'), rule('AI', '🤖'), rule('草', '🌿')];
    for (const seed of SEEDS) {
      expect(ja('推し活', seed, { customRules })).toBe('推し活🐻');
      expect(ja('10円とAIR', seed, { customRules })).toBe('10円とAIR');
      expect(ja('1️⃣だ', seed, { customRules })).toBe('1️⃣🔔だ');
      expect(ja('https://www.example.jp/草', seed, { customRules })).toBe('https://www.example.jp/草');
    }
  });
});

describe('custom rules against built-in words, numbers, and letters', () => {
  it('outranks a longer built-in word that contains the keyword', () => {
    for (const seed of SEEDS) {
      expect(ja('大好き', seed, { customRules: [rule('好き', '🦊')] })).toBe('大好き🦊');
      expect(ja('最推し', seed, { customRules: [rule('推し', '🦊')] })).toBe('最推し🦊');
      expect(ja('誕生日ケーキ', seed, { customRules: [rule('生日', '🦊')] })).toMatch(/^誕生日🦊ケーキ/u);
      expect(ja('無理無理無理', seed, { customRules: [rule('理無', '🦊')] })).toMatch(/^無理無🦊理無🦊理/u);
    }
  });

  it('never cuts a number, and answers after the whole amount', () => {
    for (const seed of SEEDS) {
      for (const text of ['1.5秒', '5.1秒', '1,000円', '10秒', 'v1.5']) {
        expect(ja(text, seed, { customRules: [rule('1', '🦊')] })).toBe(text);
      }
      expect(ja('1秒', seed, { customRules: [rule('1', '🦊')] })).toBe('1秒🦊');
      expect(ja('1.5秒', seed, { customRules: [rule('1.5', '🦊')] })).toBe('1.5秒🦊');
      expect(ja('1.5秒', seed, { customRules: [rule('秒', '🦊')] })).toBe('1.5秒🦊');
      expect(ja('100円玉', seed, { customRules: [rule('円玉', '🦊')] })).toBe('100円玉🦊');
      expect(ja('10秒チャージ', seed, { customRules: [rule('10秒チャージ', '🦊')] })).toBe('10秒チャージ🦊');
    }
  });

  const ROUND_TWO_SEEDS = [...SEEDS, 42026];
  it.each([
    ['ko', '오늘 RTX4090 会議です', 'RTX4090', 'RTX', true],
    ['ja', '오늘 RTX4090 会議です', 'RTX4090', 'RTX', true],
    ['ja', '会議です AI2026', 'AI2026', 'AI', true],
    ['ko', '회의 AI2026', 'AI2026', 'AI', true],
    ['ko', '오늘 日本語 5000円 한정 특가 할인', '5000円', '5', false],
    ['ja', '오늘 日本語 5000円 한정 특가 할인', '5000円', '5', false],
    ['ko', '오늘 日本語 5000円 한정 특가 할인', '5000円', '5000', true],
    ['ko', '오늘 日本語 5000円 한정 특가 할인', '5000円', '円', true],
    ['ko', '오늘 5000 円 한정 특가 할인', '5000 円', '5000', true],
    ['ko', '오늘 ¥5000 한정 특가 할인', '¥5000', '¥', true],
    ['ja', '最高 ¥5000', '¥5000', '¥', true],
    ['ko', '오늘 AI-2026 샀다', 'AI-2026', 'AI', true],
    ['ja', '最高 AI-2026', 'AI-2026', 'AI', true],
    ['ko', '오늘 RTX-4090을 샀다', 'RTX-4090', '4090', true],
    ['ja', '最高 RTX4090', 'RTX4090', '4090', true],
    ['ko', '오늘 RTX4090은 좋다', 'RTX4090', 'RTX', true],
    ['ko', '오늘 RTX4090 샀다', 'RTX4090', 'RT', false],
    ['ja', '最高 4090Ti', '4090Ti', '4090', true],
    ['ja', '最高 1080p60', '1080p60', 'p', true],
    ['ja', '最高 型RTX4090', '型RTX4090', '型RTX', true],
    ['ja', '最高 HP4700', 'HP4700', 'HP', true],
    ['ja', '最高 約5000円', '約5000円', '約5000', true],
  ] as const)('keeps a name or amount whole with and without a rule: %s %s / %s (%s)', (language, text, span, keyword, answers) => {
    for (const style of STYLES) {
      for (const seed of ROUND_TWO_SEEDS) {
        const off = transformText(text, { language, style, seed }).text;
        const on = transformText(text, { language, style, seed, customRules: [rule(keyword, '🦊')] }).text;
        expect(off).toContain(span);
        expect(on).toContain(span);
        expect(on.match(/🦊/gu)?.length ?? 0).toBe(answers ? 1 : 0);
        if (answers && style !== 'promo' && style !== 'hype' && style !== 'mild') {
          const isPromo = transformText(text, { language, style, seed }).stats.detectedStyle === 'promo';
          expect(on).toContain(isPromo ? `${span} 🦊` : `${span}🦊`);
        }
      }
    }
  });

  it('keeps digit-leading product names whole under custom rules in Korean mode', () => {
    const text = '오늘 4090Ti 샀다';
    for (const seed of ROUND_TWO_SEEDS) {
      for (const style of ['auto', 'madness', 'hype', 'mild'] as const) {
        const off = transformText(text, { language: 'ko', style, seed }).text;
        const on = transformText(text, { language: 'ko', style, seed, customRules: [rule('4090', '🦊')] }).text;
        expect(off).toContain('4090Ti');
        expect(on).toContain('4090Ti');
        expect(on.match(/🦊/gu)?.length ?? 0).toBe(1);
        if (style === 'auto' || style === 'madness') {
          expect(on).toContain('4090Ti🦊');
        }
      }
      const promoOff = transformText(text, { language: 'ko', style: 'promo', seed }).text;
      const promoOn = transformText(text, { language: 'ko', style: 'promo', seed, customRules: [rule('4090', '🦊')] }).text;
      expect(promoOff).toContain('⚠️ ４０９０ ⚠️Ti');
      expect(promoOn).toContain('4090Ti 🦊');
      expect(promoOn.match(/🦊/gu)?.length ?? 0).toBe(1);
      for (const style of STYLES) {
        const cut = transformText(text, { language: 'ko', style, seed, customRules: [rule('4', '🦊')] }).text;
        expect(cut.match(/🦊/gu)?.length ?? 0).toBe(0);
      }
    }
  });

  it('still answers next to a name in the same Korean word', () => {
    const ko = (text: string, keyword: string): string =>
      transformText(text, { language: 'ko', style: 'madness', seed: 1, customRules: [rule(keyword, '🦊')] }).text;
    expect(ko('초RTX4090은 좋다', '초')).toContain('초🦊RTX4090은');
    expect(ko('RTX4090전용 좋다', '전용')).toContain('RTX4090전용🦊');
    expect(ko('회사에서 RTX4090 샀다', '회사')).toContain('회사🦊에서');
    expect(ko('오늘 5000원 냈다', '5000')).toContain('5000🦊원');
  });

  it('skips a rule that would add anything but whole emojis', () => {
    for (const emoji of ['abc', 'a🦊', '🦊!', '🦊 🐻', '好', '1', '\u200D', '🦊\u200D', '🏽', 'a\u20E3', '🇯', ' ']) {
      const customRules = [rule('最高', emoji), rule('推し', '🐻')];
      for (const seed of SEEDS.slice(0, 10)) {
        // The invalid rule steps aside for the built-in word; the valid one still works.
        expect(ja('最高', seed, { customRules })).toMatch(/^最高(?:👑|🙌)$/u);
        expect(ja('推し', seed, { customRules })).toBe('推し🐻');
      }
      expect(customRules[0].emoji).toBe(emoji);
    }
    expect(ja('最高', 1, { customRules: [rule('最高', ' 👨‍👩‍👧‍👦1️⃣🇯🇵👍🏽❤️ ')] })).toBe('最高👨‍👩‍👧‍👦1️⃣🇯🇵👍🏽❤️');
  });

  it('accepts every emoji the dictionaries use', () => {
    const all = [...Object.values(koEmojiIndex), ...Object.values(jaEmojiIndex), ...Object.values(JA_LEXICON)].flat();
    expect(all.filter((emoji) => !isEmojiOnly(emoji))).toEqual([]);
  });
});

describe('very long input', () => {
  it.each([42026, 1])('converts 15,000 repeated words with seed %i', (seed) => {
    const text = '無理'.repeat(15000);
    expect(insertionsOf(text, seed).length).toBeGreaterThan(0);
  });

  it.each(['あ', '会', 'ガチ', '草', 'w', 'a-', '(', '!', '1→', 'まじで'])('survives 20,000 characters of %j', (piece) => {
    const text = piece.repeat(20000 / piece.length);
    expect(readInsertions(text, ja(text))).not.toBeNull();
  });
});

describe('dictionaries', () => {
  const emojisOf = (dicts: readonly Readonly<Record<string, readonly string[]>>[]): string[] =>
    dicts.flatMap((dict) => Object.values(dict).flat());

  it('contains nothing but emojis on the reaction side', () => {
    const all = emojisOf([
      JA_LEXICON,
      JA_WORKPLACE_LEXICON,
      jaEmojiIndex,
      ...Object.values(JA_RHETORIC_PROFILES).map(({ lexicon }) => lexicon),
    ]);
    expect(all.filter((value) => !splitGraphemes(value).every(isEmojiGrapheme))).toEqual([]);
  });

  it('guards only keys that exist', () => {
    expect(Object.keys(JA_KEY_GUARDS).filter((key) => !Object.hasOwn(JA_LEXICON, key))).toEqual([]);
  });

  it('drops noisy tags from the generated index', () => {
    const index: Readonly<Record<string, readonly string[]>> = jaEmojiIndex;
    for (const key of ['中', '神', '顔', '女', '男', '手', '人', 'サ', 'ここ', 'すぐ', 'はい', 'だめ', 'あめ', 'おけ', '左カーブ矢印', '右カーブ矢印']) {
      expect(index[key], key).toBeUndefined();
    }
    expect(Object.keys(index).filter((key) => /^[\x20-\x7e]/.test(key))).toEqual([]);
    expect(emojisOf([index]).filter((emoji) => /↩️|↪️|[\u{1F3FB}-\u{1F3FF}]|\p{RI}/u.test(emoji))).toEqual([]);
    expect(index['バレンタインデー']).toBeDefined();
    expect(Object.keys(koEmojiIndex).length).toBe(3289);
    for (const key of ['게이', '페이', '지불', '무리', '수직', '신화']) {
      expect((koEmojiIndex as Readonly<Record<string, readonly string[]>>)[key], key).toBeUndefined();
    }
    expect(koEmojiIndex['메신저']).not.toContain('⛎');
    for (const key of ['におい', 'お腹', 'カジュアル', 'ログ', '保存', '高速', '爪', '小麦']) {
      expect(index[key], key).toBeUndefined();
    }
    expect(index['笑顔']).not.toContain('🙃');
    expect(index['計算']).not.toContain('➖');
    expect(index['封筒']).not.toContain('📧');
  });

  it('leaves the Korean tokenizer alone', () => {
    expect(tokenize('会議です')).toEqual([{ type: 'other', value: '会議です' }]);
  });
});

describe('narrative expansion, polarity, themes, and re-conversion idempotency', () => {
  const SYNTHETIC_DARK =
    'あの日、裏切り者が燃やした手紙は本当に証拠だったのか？金と力に目がくらんだ男は、卑劣な陰謀で仲間を罠にかけた。私は生き残ってしまった。みんなが倒れる中で、一人だけ逃げ出したなんて、恥ずかしい。ごめん。でもそんな結論、認められない！私が払わされた代償は、あまりにも重すぎる。もう人の嘘を信じる気はない。あいつは私から大切な記憶も、約束した未来も奪い去ったんだ。なぜ黙っているんだ、刑事さん？本当に分からないものですね、探偵さん。……まだ終わっていない。今ここで、あの男の仮面を暴き、全部ぶち壊してやる！覚悟しろ、復讐は必ず届けてやる。地獄で会おう、裏切り者。';

  const countWordVsPunct = (source: string, output: string) => {
    const src = splitGraphemes(source);
    let si = 0;
    let word = 0;
    let punct = 0;
    let prev = '';
    for (const g of splitGraphemes(output)) {
      if (g === src[si]) {
        prev = g;
        si += 1;
      } else if (isEmojiGrapheme(g)) {
        if (/[。！？!?…〜~・.,]/.test(prev)) {
          punct += 1;
        } else {
          word += 1;
        }
      }
    }
    return { word, punct, total: word + punct };
  };

  it.each([
    ['あの男、', /男(?:👨|🕺)、/u],
    ['金の力', /金の(?:💰|💴)力(?:💪|⚡)/u],
    ['人を', /人を(?:👤|🧍)/u],
    ['手を', /手を(?:🖐️|✋)/u],
    ['炎は', /炎は🔥/u],
    ['血が', /血が🩸/u],
    ['涙が', /涙が(?:💧|😭)/u],
    ['闇に', /闇に(?:🌑|🖤)/u],
    ['光を', /光を(?:🔆|🕯️)/u],
    ['銃を', /銃を🔫/u],
    ['剣を', /剣を(?:⚔️|🗡️)/u],
    ['命を', /命を(?:🫀|🕯️)/u],
    ['罪を', /罪を(?:⛓️|⚖️)/u],
  ])('matches safe 1-kanji curated noun %s', (text, pattern) => {
    for (const seed of SEEDS.slice(0, 10)) {
      expect(ja(text, seed)).toMatch(pattern);
    }
  });

  it.each([
    ['探偵さん', /探偵さん(?:🕵️|🔍)/u],
    ['先生さん', /先生さん(?:🧑‍🏫|📚)/u],
    ['猫ちゃん', /猫ちゃん(?:🐱|🐈)/u],
    ['姫様', /姫様(?:👸|👑)/u],
  ])('matches honorific role noun %s', (text, pattern) => {
    for (const seed of SEEDS.slice(0, 10)) {
      expect(ja(text, seed)).toMatch(pattern);
    }
  });

  it.each([
    '男性用', '人間関係', '手段', '火力発電', '一生懸命', '大会議室',
    '一つ目', '見た目', '落ち着いて', '飛んでもない', '必死', '血液検査',
    '神様', '山田さん', '桜さん',
  ])('blocks compound/stem trap %s', (text) => {
    for (const seed of SEEDS.slice(0, 10)) {
      expect(ja(text, seed)).toBe(text);
    }
  });

  it('prevents bare 1-kanji theme and compound misfires', () => {
    expect(analyzeInput('必死', 'ja').theme.id).not.toBe('tragedy');
    expect(analyzeInput('血液検査', 'ja').theme.id).not.toBe('dark');
    expect(analyzeInput('電気', 'ja').theme.id).not.toBe('dark');
    for (const seed of SEEDS.slice(0, 10)) {
      expect(ja('金曜日', seed)).toMatch(/^金曜日(?:🍻|🎉)$/u);
    }
  });

  it.each([
    ['死ななかった', /(?:💀|🥀)/u],
    ['死にたかった', /(?:💀|🥀)/u],
    ['生き残って', /(?:🫀|🌱|🩸)/u],
    ['生き残る', /(?:🫀|🌱|🩸)/u],
    ['信じる', /(?:🤝|🙏)/u],
    ['信じた', /(?:🤝|🙏)/u],
    ['奪い去った', /(?:💔|🏴‍☠️)/u],
    ['ぶち壊して', /(?:💥|🔨)/u],
    ['払わされた', /(?:💸|💳)/u],
    ['捧げた', /(?:🙏|🤲)/u],
    ['気づく', /(?:💡|👀)/u],
    ['受け止めて', /(?:🤲|🫂)/u],
    ['会おう', /(?:🤝|👋)/u],
    ['認められない', /(?:🙅|🚫)/u],
    ['分からない', /(?:🤷|❓)/u],
    ['わからない', /(?:🤷|❓)/u],
    ['許せない', /(?:💢|🙅)/u],
    ['信じられない', /(?:🤯|😱)/u],
    ['届かない', /(?:🥀|💔)/u],
  ])('matches verb conjugation and polarity override %s', (text, pattern) => {
    for (const seed of SEEDS.slice(0, 10)) {
      expect(ja(text, seed)).toMatch(pattern);
    }
  });

  it('keeps callbacks polarity-aware and preserves verb hits after object nouns', () => {
    const pair = '彼は事実を認めた。でもそんなの認められない。私は分かった。だけど心は分からない。';
    for (const seed of SEEDS) {
      const out = ja(pair, seed);
      const negAdmit = out.match(/認められない([^\s。]*)/)?.[1] ?? '';
      const negKnow = out.match(/分からない([^\s。]*)/)?.[1] ?? '';
      if (negAdmit) {
        expect(negAdmit).not.toMatch(/🙆|⚖️/u);
        expect(negAdmit).toMatch(/🙅|🚫/u);
      }
      if (negKnow) {
        expect(negKnow).not.toMatch(/💡|👌/u);
        expect(negKnow).toMatch(/🤷|❓/u);
      }
      expect(ja('嘘を信じた', seed)).toMatch(/^嘘を(?:🤥|🎭)信じた(?:🤝|🙏)$/u);
    }
  });

  it('detects expanded themes and vetoes hype on dark cues', () => {
    expect(analyzeInput('地獄の復讐で裏切り者をぶち壊す。', 'ja').theme.id).toBe('dark');
    expect(analyzeInput('探偵が事件の犯人と証拠を暴いた。', 'ja').theme.id).toBe('detective');
    expect(analyzeInput('孤独な別れの涙が止まらない。ごめん。', 'ja').theme.id).toBe('tragedy');
    expect(analyzeInput('大好きだから告白してデートしたい。', 'ja').theme.id).toBe('romance');
    expect(analyzeInput('テストの宿題と課題が終わらず卒業が危ない。', 'ja').theme.id).toBe('student');
    expect(analyzeInput('深夜に幽霊と怪物が怖い悪夢で叫んだ。', 'ja').theme.id).toBe('horror');
    expect(analyzeInput('勇者が魔王の封印を魔法で解いた。', 'ja').theme.id).toBe('fantasy');
    expect(analyzeInput('子猫と子犬がもふもふで可愛い癒しだ。', 'ja').theme.id).toBe('cute');
    expect(analyzeInput('推しの新ビジュが尊すぎて地獄の復讐で全部ぶち壊したい。', 'ja')).toMatchObject({
      theme: { id: 'dark' },
      style: 'madness',
    });
  });

  it('anchors >= 75% of narrative emojis on content words with zero sparkles on dark/neutral prose', () => {
    expect(analyzeInput(SYNTHETIC_DARK, 'ja').theme.id).toBe('dark');
    for (const seed of SEEDS.slice(0, 20)) {
      const output = ja(SYNTHETIC_DARK, seed);
      expect(readInsertions(SYNTHETIC_DARK, output)).not.toBeNull();
      const { word, total } = countWordVsPunct(SYNTHETIC_DARK, output);
      expect(word).toBeGreaterThanOrEqual(25);
      expect(word / total).toBeGreaterThanOrEqual(0.75);
      expect(output).not.toContain('✨');
    }
    const neutralProse = [
      '探偵が事件の真実と証拠を探している！',
      '孤独な別れ、涙が止まらない……。ごめん。',
      '深夜の怪物が本当に怖い！叫びたい。',
      '最悪だ！イライラして許せない！',
      '普通の文書です。確認します！続きも読みます。',
    ];
    for (const text of neutralProse) {
      for (const seed of SEEDS.slice(0, 10)) {
        expect(ja(text, seed)).not.toContain('✨');
      }
    }
  });

  it('is idempotent on re-conversion and keeps custom rules working next to emojis', () => {
    const samples = [
      SYNTHETIC_DARK,
      '誰？何？',
      'なんで私だけこんな目に遭うの？どこで何を間違えたって言うの？誰か説明してくれないかな、本当に？',
      PATCH,
      RANT,
      FAN,
      APOLOGY,
      NEWS,
      OJISAN,
      '地獄👹',
      '心❤️',
      '誰？❓',
      '最高！‼️',
      '炎🔥',
    ];
    for (const text of samples) {
      for (const seed of SEEDS.slice(0, 10)) {
        const once = ja(text, seed);
        const twice = ja(once, seed);
        expect(twice, `${text} (seed ${seed})`).toBe(once);
      }
    }
    const mixed = '今日は最高👑だった。明日は友達と映画を見る！';
    for (const seed of SEEDS.slice(0, 10)) {
      const out = ja(mixed, seed);
      expect(out).toContain('最高👑');
      expect(out).not.toMatch(/最高👑\p{Extended_Pictographic}/u);
      expect(insertionsOf(mixed, seed).length).toBeGreaterThan(0);
    }
    expect(ja('地獄👹', 1, { customRules: [rule('地獄', '🔥')] })).toBe('地獄🔥👹');
  });
});

describe('swarm QA P0/P1/P2 regressions (JA)', () => {
  it('stays strictly idempotent on pass 2 for ojisan, patch/spec, and emergency maintenance', () => {
    const samples = [
      'ミサキチャン、お仕事おつかれサマ〜！今日も寒かったネ〜、風邪ひいてないカナ？？ オジサンは今、ビール飲んでるところダヨ。予約しちゃおうカナ〜、ナンチャッテ！笑',
      '【v3.8.2 パッチノート】スキル1のダメージ倍率：120%→150%に上方修正、クールタイム：10秒→8秒に短縮。不具合を修正。',
      'HP：16840 / ATK：2940 / DEF：920 / 会心率：78.5% / クールタイム：10秒→8秒',
      '【重要】緊急メンテナンス実施のお知らせ（v2.4.1不具合対応）\n\n不具合の修正のため緊急メンテナンスを実施しております。ご不便をおかけし大変申し訳ございません。',
    ];
    for (const text of samples) {
      for (const seed of [1, 7, 42026]) {
        const once = ja(text, seed);
        const twice = ja(once, seed);
        expect(readInsertions(text, once)).not.toBeNull();
        expect(twice, `${text} (seed ${seed})`).toBe(once);
      }
    }
  });

  it('prevents mid-word/prefix splits, weekday kanji hits, and index homonym traps', () => {
    const traps: readonly [string, RegExp][] = [
      ['一部のお客様において二重請求', /🧄/u],
      ['お腹は空いてるのに', /🫄/u],
      ['開催日：2026/05/12（火）', /（火[^）]/u],
      ['カジュアル面談受けた', /👖/u],
      ['詳細ログを確認', /🪵/u],
      ['クラウド保存サービス', /🫙/u],
      ['処理の高速化', /🛣️/u],
      ['壁に爪を立てながら', /💅/u],
      ['盗まれた封筒は3本', /📧/u],
      ['小麦の香りが広がる', /🍞/u],
      ['12万円飛んだ計算になる', /➖/u],
      ['台パン寸前だし', /🍞/u],
      ['起き攻めの有利', /🌅/u],
      ['現場はマンションの14階で事件の捜査中', /🎫/u],
      ['床には重さ2.5キロの灰皿', /重さ(?:🪨|😮‍💨)/u],
      ['また笑顔で会おうな', /🙃/u],
      ['深夜の廊下で壁に爪を立てながらゆっくり笑っていたんだ', /笑っていたんだ(?:😂|😄)/u],
      ['チケット倍率が高すぎて全滅', /⛰️/u],
      ['傘を差し出すあの描写', /差し[^\p{Extended_Pictographic}]*☂️|傘を差し\p{Extended_Pictographic}/u],
      ['給料を突っ込んで200連', /突っ\p{Extended_Pictographic}/u],
      ['会議室で後輩たちに責任を押し付けて', /押し\p{Extended_Pictographic}/u],
      ['あんなにゆるく笑ってお菓子食べてる', /笑ってお\p{Extended_Pictographic}/u],
      ['ご契約中のお客様には', /お\p{Extended_Pictographic}客様/u],
      ['文書をお預けいただいた', /お\p{Extended_Pictographic}預け/u],
      ['ご飯でも食べてお話しできたら', /お\p{Extended_Pictographic}話し/u],
      ['思い出すのはきっとお前の不器用な励まし', /お\p{Extended_Pictographic}前/u],
      ['カートにぶち込んだら', /ぶち\p{Extended_Pictographic}込/u],
      ['結局天井交換まで連れていかれて', /結局天井交換/u],
      ['1F〜12F→3F〜10Fに縮小', /3F(?:⬇️|📉)〜10F/u],
    ];
    for (const [text, bad] of traps) {
      for (const seed of [1, 7, 42026]) {
        const out = ja(text, seed);
        expect(readInsertions(text, out)).not.toBeNull();
        expect(out, `${text} (seed ${seed})`).not.toMatch(bad);
      }
    }
    expect(ja('ご飯でも食べてお話しできたら', 42026)).toContain('お話し');
    for (const seed of [1, 7, 42026]) {
      expect(ja('1F〜12F→3F 〜 10Fに縮小', seed)).toContain('3F 〜 10F');
    }
    expect(ja('絶望感たるや', 42026)).toMatch(/絶望感.*(?:🕳️|😱)/u);
    expect(ja('加賀温泉の温泉旅館に北陸新幹線で行った。定例会議で残業削減の話。', 42026)).toMatch(
      /加賀温泉の♨️.*温泉旅館に(?:♨️|🏯).*北陸新幹線で🚅.*定例会議で📊.*残業削減の🌙/u
    );
  });

  it('handles negated polarity and prevents climax stacking on weak or negated slots', () => {
    const negations: readonly [string, RegExp][] = [
      ['何かが嫌になったのか分からなくて', /💡|👌/u],
      ['分からなかった', /💡|👌/u],
      ['まともに遊べないんだけど', /🎮|🎉/u],
      ['甘すぎないのが最高', /甘すぎない(?:のに|のが)?(?:🍯|🍬)/u],
      ['単位を落としたら卒業できないって', /🌸|🎓/u],
      ['もう誰も助けに来ない', /🆘|🤝/u],
      ['無理をして笑わなくていいから', /😂|😄/u],
      ['心が折れた', /❤️(?!‍)/u],
      ['もう二度とあんたの言葉を信じるつもりはない', /🤝/u],
      ['俺の足はもう動かないから', /🏃|⚡/u],
      ['頭が働かないのに', /💼/u],
      ['感謝の言葉ひとつない', /感謝[^\p{Extended_Pictographic}]*(?:🙏|🙇)/u],
    ];
    for (const [text, banned] of negations) {
      for (const seed of [1, 7, 42026]) {
        expect(ja(text, seed), `${text} (seed ${seed})`).not.toMatch(banned);
      }
    }
    expect(ja('ボコボコに指摘されて心が折れた', 42026)).toContain('💔');

    const weakClimax = `${'毎日いろんなことを考えていて、なかなか答えが出ない。'.repeat(3)}結局どこにも応募できてない！`;
    const cheapClimax = `${'雰囲気はとても素敵で、落ち着いて過ごせる良いお店だった。'.repeat(3)}安くはないけど雰囲気込みでリピ確定！`;
    const notTastyClimax = `${'毎日いろんなことを考えていて、なかなか答えが出ない。'.repeat(3)}あまり美味しくないです！`;
    for (const seed of [1, 7, 19, 42026]) {
      expect(ja(weakClimax, seed)).not.toContain('💥💥');
      expect(ja(cheapClimax, seed)).not.toContain('🏷️🏷️');
      const notTastyOut = transformText(notTastyClimax, {
        language: 'ja',
        stackEmojis: false,
        seed,
      }).text;
      expect(notTastyOut, `B7-JA seed ${seed}`).not.toMatch(/美味しくないです.*(?:😋|🤤)/u);
      expect(notTastyOut, `B7-JA seed ${seed}`).not.toMatch(/美味しくないです(\p{Extended_Pictographic})\1/u);
    }

    // B8: katakana boundary guard for ピング inside ショッピング / タイピング
    for (const text of ['今夜は家族でショッピング！', 'タイピング練習中！']) {
      expect(analyzeInput(text, 'ja').theme.id, text).not.toBe('gamer');
      expect(ja(text, 42026), text).not.toContain('🎮');
    }
    expect(analyzeInput('ピング300msでパケロスひどい', 'ja').theme.id).toBe('gamer');
  });

  it('scores worker fairly, detects travel, and treats retirement notices as manifesto rather than hype', () => {
    const oshiWithOvertime =
      '推し活でビジュ最高だし生誕祭に向けて痛バとアクスタ準備してる。残業でも頑張れるから本当に無理しなくて大丈夫なレベルで供給が尊い。';
    expect(analyzeInput(oshiWithOvertime, 'ja').theme.id).toBe('fan');

    const romanceWithWork =
      '彼氏に既読無視されて4日目。仕事が忙しいだけなのか別れたいのか分からなくて追いLINEするか悩んでる。';
    expect(analyzeInput(romanceWithWork, 'ja').theme.id).toBe('romance');

    const casualControl =
      '今週もお疲れさま！もし予定が入っちゃってたら無理しなくて大丈夫だし、最近ずっと残業続きだったみたいだから今日は早めに帰って休んでね。';
    expect(analyzeInput(casualControl, 'ja').theme.id).not.toBe('worker');

    const retireNotice =
      '突然のお知らせになりますが、今月末をもってこのアカウントでの応援活動を終了し、推し活から離れることにしました。無理に笑顔で追い続けることが苦しくなり、ここで一区切りつける選択をしました。';
    expect(analyzeInput(retireNotice, 'ja')).toMatchObject({
      rhetoric: 'manifesto',
      style: 'madness',
    });

    const travelPost =
      '週末に2泊3日で旅行して温泉旅館と露天風呂を満喫し、北陸新幹線で帰ってお土産も買った。';
    expect(analyzeInput(travelPost, 'ja').theme.id).toBe('travel');
  });
});

describe('external review improvements (period-before, pure-kanji, halfwidth-kata, time-word demotion)', () => {
  const ALL_SEEDS = [...Array.from({ length: 100 }, (_, i) => i), 42026];
  const SCENIC_SUN_RE = /🌅|🌄|☀️|🌞/u;

  it('places period-attached ornaments before 。 while keeping …… intact, ！/？ trailing, and pass 2 idempotent', () => {
    const samples = [
      '誠心誠意努めます。',
      '申し訳ございません。再発防止に努めます。',
      APOLOGY,
      'お詫び申し上げます……。',
      '元気カナ？ナンチャッテ。',
    ];
    for (const text of samples) {
      for (const seed of ALL_SEEDS) {
        const out = ja(text, seed);
        expect(readInsertions(text, out), `${text} (seed ${seed}) -> ${out}`).not.toBeNull();
        expect(out, `${text} (seed ${seed})`).not.toMatch(/。\p{Extended_Pictographic}/u);
        if (text.includes('……')) {
          expect(out, `${text} (seed ${seed})`).toContain('……');
        }
        expect(ja(out, seed), `pass2 ${text} (seed ${seed})`).toBe(out);
      }
    }
    for (const seed of ALL_SEEDS) {
      expect(ja('努めます🙇。', seed)).toBe('努めます🙇。');
      expect(ja('誰？何？', seed)).toBe('誰？❓何？❓');
      expect(ja('やった！', seed)).toMatch(/やった！\p{Extended_Pictographic}/u);
      expect(ja('雨。晴れ！', seed)).not.toMatch(/\p{Extended_Pictographic}！/u);
    }
  }, 20_000);

  it('segments pure-Kanji inputs in ja mode while preserving collision and protected-span guards', () => {
    const pureKanji = [
      '会議資料確認完了、明日提出予定。',
      '会議資料確認',
      '緊急事態発生、至急対応願います。',
      '予算承認済、来週契約締結予定。',
    ];
    for (const text of pureKanji) {
      for (const seed of ALL_SEEDS) {
        const out = ja(text, seed);
        const added = readInsertions(text, out);
        expect(added, `${text} (seed ${seed}) -> ${out}`).not.toBeNull();
        expect(added?.length ?? 0, `${text} (seed ${seed}) -> ${out}`).toBeGreaterThanOrEqual(2);
        expect(out, `${text} (seed ${seed})`).not.toMatch(SCENIC_SUN_RE);
        expect(ja(out, seed), `pass2 ${text} (seed ${seed})`).toBe(out);
      }
    }
    for (const seed of ALL_SEEDS) {
      const memo = ja('会議資料確認完了、明日提出予定。', seed);
      expect(memo).toMatch(/📊|💬/u);
      expect(memo).toMatch(/📄|📋/u);
      expect(memo).toMatch(/✅|👀|📌/u);
      expect(memo).toMatch(/📅|🗓️/u);
    }
    for (const text of ['大会議室', '最高裁判所', '電力供給', '人権侵害', '火力発電', '血液検査', '一生懸命']) {
      for (const seed of [0, 1, 7, 42026]) {
        expect(ja(text, seed), text).toBe(text);
      }
    }
    for (const seed of [0, 1, 7, 42026]) {
      expect(ja('開催日：2026/05/12（火）', seed)).toBe('開催日：2026/05/12（火）');
      expect(ja('RTX4090', seed)).toBe('RTX4090');
    }
  }, 20_000);

  it('matches half-width katakana via lookup normalization without altering surface text or splitting voicing marks', () => {
    const samples = [
      'ｶﾞﾁでﾔﾊﾞｲ、ﾗｰﾒﾝ食べたい',
      'ﾜﾛﾀｗｺｰﾋｰ飲んでｶﾞﾝﾊﾞﾙ',
      'ｽﾏﾎ充電ｷﾚﾀ',
      'ｶﾞﾁﾔﾊﾞｲ',
    ];
    for (const text of samples) {
      for (const seed of ALL_SEEDS) {
        const out = ja(text, seed);
        const added = readInsertions(text, out);
        expect(added, `${text} (seed ${seed}) -> ${out}`).not.toBeNull();
        expect(added?.length ?? 0, `${text} (seed ${seed}) -> ${out}`).toBeGreaterThanOrEqual(text === 'ｶﾞﾁﾔﾊﾞｲ' ? 1 : 2);
        expect(out, `${text} (seed ${seed})`).not.toMatch(
          /\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*[\uFF9E\uFF9F]/u
        );
        expect(ja(out, seed), `pass2 ${text} (seed ${seed})`).toBe(out);
      }
    }
  }, 20_000);

  it('demotes generic time words, removes scenic sunrise clashes, and keeps hype/daily rhythm', () => {
    for (const seed of ALL_SEEDS) {
      const rain = ja('明日は大雨らしい。', seed);
      expect(readInsertions('明日は大雨らしい。', rain)).not.toBeNull();
      expect(rain).not.toMatch(SCENIC_SUN_RE);
      expect(rain).toMatch(/大雨らしい(?:🌧️|☔)/u);
      expect(ja(rain, seed)).toBe(rain);
    }
    const timeSamples = [
      '今日は大雨で台風も来て締切もある。',
      'あしたは台風らしい。',
      'きょうも会議と締切。',
      'きのうの会議資料。',
    ];
    for (const text of timeSamples) {
      for (const seed of ALL_SEEDS) {
        const out = ja(text, seed);
        expect(readInsertions(text, out)).not.toBeNull();
        expect(out, `${text} (seed ${seed})`).not.toMatch(SCENIC_SUN_RE);
        expect(ja(out, seed), `pass2 ${text} (seed ${seed})`).toBe(out);
      }
    }
    for (const text of ['きょうみがある', 'べんきょうする', 'きょうだい', 'きのうてき']) {
      for (const seed of [0, 1, 7, 42026]) {
        expect(ja(text, seed), text).toBe(text);
      }
    }
    for (const seed of ALL_SEEDS) {
      const hype = ja('推しが尊すぎて無理無理無理', seed);
      expect(readInsertions('推しが尊すぎて無理無理無理', hype)).not.toBeNull();
      expect(hype).toMatch(/(\p{Extended_Pictographic})\1\1/u);
      expect(ja(hype, seed)).toBe(hype);

      const daily = ja('今日は会議が長くて疲れた', seed);
      expect(readInsertions('今日は会議が長くて疲れた', daily)).not.toBeNull();
      expect(daily).not.toMatch(SCENIC_SUN_RE);
      expect(daily).toMatch(/会議が(?:📊|🥱|💬)/u);
      expect(daily).toMatch(/疲れた(?:😮‍💨|🫠)/u);
      expect(ja(daily, seed)).toBe(daily);
    }
  }, 20_000);

  it('handles omitted-particle kanji+verb weather/business phrases without breaking protected spans', () => {
    const cases: readonly [string, RegExp][] = [
      ['明日台風来るって', /🌀|⛈️/u],
      ['明日台風来たって', /🌀|⛈️/u],
      ['明日大雨降るって', /🌧️|☔/u],
      ['明日大雨降ったって', /🌧️|☔/u],
      ['明日会議始まるって', /📊|💬/u],
      ['明日会議入るって', /📊|💬/u],
    ];
    for (const [text, expectedEmoji] of cases) {
      for (const seed of ALL_SEEDS) {
        const out = ja(text, seed);
        expect(readInsertions(text, out), `${text} (seed ${seed}) -> ${out}`).not.toBeNull();
        expect(out, `${text} (seed ${seed})`).toMatch(expectedEmoji);
        expect(out, `${text} (seed ${seed})`).not.toMatch(SCENIC_SUN_RE);
        expect(ja(out, seed), `pass2 ${text} (seed ${seed})`).toBe(out);
      }
    }
    for (const text of ['2026年5月12日（火）', '東京都渋谷区', '東京都渋谷区確認完了']) {
      for (const seed of [0, 1, 7, 42026]) {
        expect(ja(text, seed), text).toBe(text);
      }
    }
  }, 20_000);

  it('places mixed question/exclamation+period ornaments before 。 while keeping standalone trailing', () => {
    for (const text of ['誰？。', 'やった！。', 'えっ！？。', '誰？。」']) {
      for (const seed of ALL_SEEDS) {
        const out = ja(text, seed);
        const added = readInsertions(text, out);
        expect(added, `${text} (seed ${seed}) -> ${out}`).not.toBeNull();
        expect(added?.length ?? 0, `${text} (seed ${seed}) -> ${out}`).toBeGreaterThanOrEqual(1);
        expect(out, `${text} (seed ${seed})`).not.toMatch(/。\p{Extended_Pictographic}/u);
        expect(ja(out, seed), `pass2 ${text} (seed ${seed})`).toBe(out);
      }
    }
    for (const seed of ALL_SEEDS) {
      expect(ja('誰？何？', seed)).toBe('誰？❓何？❓');
      expect(ja('やった！', seed)).toMatch(/やった！\p{Extended_Pictographic}/u);
    }
  }, 20_000);

  it('suppresses double-sided period ornaments when 。 already has a trailing emoji', () => {
    for (const seed of ALL_SEEDS) {
      const single = ja('誠心誠意努めます。🙇', seed);
      expect(readInsertions('誠心誠意努めます。🙇', single)).not.toBeNull();
      expect(single).toContain('。🙇');
      expect(single).not.toMatch(/\p{Extended_Pictographic}。🙇/u);
      expect(ja(single, seed)).toBe(single);

      const multi = ja('申し訳ございません。🙇再発防止に努めます。', seed);
      expect(readInsertions('申し訳ございません。🙇再発防止に努めます。', multi)).not.toBeNull();
      expect(multi).toContain('申し訳ございません。🙇');
      expect(multi).not.toMatch(/\p{Extended_Pictographic}。🙇/u);
      expect(multi).not.toMatch(/努めます。\p{Extended_Pictographic}/u);
      expect(ja(multi, seed)).toBe(multi);
    }
  }, 20_000);
});

describe('mixed-script prefix and post-negation antonym collision protection (JA, 24 types)', () => {
  const allSeeds = [...Array.from({ length: 100 }, (_, i) => i), 42026];

  const assertRemoverRoundTrip = (source: string, output: string, label: string): void => {
    const cleaned = removeEmojipasta(output, { language: 'ja' });
    expect(splitGraphemes(cleaned.text).filter(isEmojiGrapheme), `${label} leftover emoji`).toEqual([]);
    expect(cleaned.text, `${label} text loss`).toBe(source);
    const pass2 = removeEmojipasta(cleaned.text, { language: 'ja' });
    expect(pass2.text, `${label} remover pass2`).toBe(cleaned.text);
    expect(pass2.removedCount, `${label} remover pass2 count`).toBe(0);
  };

  it('blocks all 6 mixed-script prefix collisions (未, 非, ノー) across 101 seeds', () => {
    const mixedCases: readonly [string, RegExp][] = [
      ['これは未チェックです', /☑️|✅/u],
      ['未アップデート', /🆕/u],
      ['非オタクだよ', /🤓/u],
      ['非ゲーム分野の', /🎮/u],
      ['非カップル向けの', /💑|💏/u],
      ['ノー残業デー', /🌙/u],
    ];
    for (const seed of allSeeds) {
      for (const [text, banned] of mixedCases) {
        const out = ja(text, seed);
        expect(readInsertions(text, out), `${text} subseq seed ${seed} -> ${out}`).not.toBeNull();
        expect(out, `${text} seed ${seed} -> ${out}`).not.toMatch(banned);
        expect(ja(out, seed), `${text} pass2 seed ${seed}`).toBe(out);
        assertRemoverRoundTrip(text, out, `${text} seed ${seed}`);
      }
    }
  }, 20_000);

  it('blocks all 18 P0 post-negation collisions across 101 seeds', () => {
    const bannedPos = /🏆|🎉|🌸|✅|😍|😊|😆|💕|👔|👍|📌|👀|🎫/;
    const postNegCases = [
      '勝利ならず',
      '優勝ならず',
      '合格ならず',
      '当選ならず',
      '合格は無理だった',
      '内定ゼロ',
      '内定がない',
      '当選しなかった',
      '承認されていない',
      '承認されなかった',
      '完了していない',
      '完了してません',
      '確認していません',
      '好きじゃなくなった',
      'うれしくないよ',
      'うれしくなかった',
      '楽しめない',
      '楽しめなかった',
    ];
    for (const seed of allSeeds) {
      for (const text of postNegCases) {
        const out = ja(text, seed);
        expect(readInsertions(text, out), `${text} subseq seed ${seed} -> ${out}`).not.toBeNull();
        expect(out, `${text} seed ${seed} -> ${out}`).not.toMatch(bannedPos);
        expect(ja(out, seed), `${text} pass2 seed ${seed}`).toBe(out);
        assertRemoverRoundTrip(text, out, `${text} seed ${seed}`);
      }
    }
  }, 20_000);

  it('preserves positive controls, non-negated guards, existing negative forms, and custom rules', () => {
    const positiveControls: readonly [string, RegExp][] = [
      ['チェック', /☑️|✅/u],
      ['アップデート', /🆕|🔄/u],
      ['オタク', /🤓|💖/u],
      ['ゲーム', /🎮|🕹️/u],
      ['カップル', /💑|💏/u],
      ['残業', /🌙|💀/u],
      ['是非チェックして', /☑️|✅/u],
      ['スノー残業', /🌙|💀/u],
      ['合格', /🎉|🌸/u],
      ['当選', /🎉|🎫/u],
      ['内定', /🎉|👔/u],
      ['承認', /✅|👍/u],
      ['完了', /✅|📌/u],
      ['確認', /✅|👀/u],
      ['嬉しい', /😊|🎉/u],
      ['うれしい', /😊|🎉/u],
      ['楽しい', /😆|🎉/u],
      ['合格したら必ず報告', /🎉|🌸/u],
      ['推しが尊すぎて無理無理無理', /🫠|😭/u],
      ['失恋', /💔/u],
    ];
    for (const seed of allSeeds) {
      for (const [text, expected] of positiveControls) {
        const out = ja(text, seed);
        expect(readInsertions(text, out), `${text} subseq seed ${seed} -> ${out}`).not.toBeNull();
        expect(out, `${text} seed ${seed} -> ${out}`).toMatch(expected);
        expect(ja(out, seed), `${text} pass2 seed ${seed}`).toBe(out);
      }
      for (const neg of ['不合格', '不味い', '不満足']) {
        const out = ja(neg, seed);
        expect(readInsertions(neg, out), `${neg} subseq seed ${seed}`).not.toBeNull();
        expect(out, `${neg} seed ${seed}`).not.toMatch(/🎉|🌸|😋|😊|😆/u);
      }
      const custom = ja('未チェック', seed, { customRules: [rule('チェック', '🦊')] });
      expect(custom, `custom rule seed ${seed}`).toContain('チェック🦊');
    }
  }, 20_000);

  it('fixes Astra 6.3 Japanese clause-boundary and が無理 edge cases across 101 seeds', () => {
    const positiveCases: readonly [string, RegExp][] = [
      ['当選したけど行けない', /🎉|🎫/u],
      ['当選者が少ない', /🎉|🎫/u],
      ['確認したら問題ない', /✅|👀/u],
    ];
    for (const seed of allSeeds) {
      for (const [text, expected] of positiveCases) {
        const out = ja(text, seed);
        expect(readInsertions(text, out), `${text} subseq seed ${seed} -> ${out}`).not.toBeNull();
        expect(out, `${text} seed ${seed} -> ${out}`).toMatch(expected);
        expect(ja(out, seed), `${text} pass2 seed ${seed}`).toBe(out);
        assertRemoverRoundTrip(text, out, `${text} seed ${seed}`);
      }
      const gaMuri = ja('合格が無理だった', seed);
      expect(readInsertions('合格が無理だった', gaMuri), `合格が無理だった subseq seed ${seed}`).not.toBeNull();
      expect(gaMuri, `合格が無理だった seed ${seed} -> ${gaMuri}`).not.toMatch(/🎉|🌸/u);
      expect(ja(gaMuri, seed), `合格が無理だった pass2 seed ${seed}`).toBe(gaMuri);
      assertRemoverRoundTrip('合格が無理だった', gaMuri, `合格が無理だった seed ${seed}`);
    }
  }, 20_000);
});
