/**
 * @file src/engine/__tests__/llmClient.test.ts
 * @brief Unit tests for the upgraded auto-style LLM client, few-shot messages, Hangul checks, retry, fallback, and chunking.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  buildMessages,
  normalizeCompletionsUrl,
  projectEmojisOntoSource,
  splitIntoChunks,
  transformWithLlm,
  type LlmConfig,
} from '../llmClient';
import { hangulOnly } from '../koreanMorph';

function makeConfig(overrides: Partial<LlmConfig> = {}): LlmConfig {
  return {
    preset: 'ollama',
    baseUrl: 'http://localhost:11434/v1',
    model: 'gemma3',
    apiKey: '',
    ...overrides,
  };
}

describe('normalizeCompletionsUrl & splitIntoChunks', () => {
  it('appends /chat/completions and trims trailing slashes', () => {
    expect(normalizeCompletionsUrl('http://localhost:11434/v1/')).toBe(
      'http://localhost:11434/v1/chat/completions'
    );
    expect(
      normalizeCompletionsUrl('http://localhost:11434/v1/chat/completions')
    ).toBe('http://localhost:11434/v1/chat/completions');
    expect(normalizeCompletionsUrl('   ')).toBe('');
  });

  it('splits inputs longer than 300 characters on sentence boundaries', () => {
    const sentence = '이것은 아주 긴 테스트 문장입니다. ';
    const longText = sentence.repeat(25).trim();
    const chunks = splitIntoChunks(longText, 300);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(300);
    }
    expect(hangulOnly(chunks.join(''))).toBe(hangulOnly(longText));
  });
});

describe('buildMessages', () => {
  it('sends style-specific few-shot pairs wrapped in <원문> tags', () => {
    const mad = buildMessages('테스트', 'madness', 'detective', '🕵️', 100);
    expect(mad).toHaveLength(6); // system + 2 pairs + user
    expect(mad[0].content).toContain('🕵️');
    expect(mad[0].content).toContain('<원문>');
    expect(mad[5]).toEqual({ role: 'user', content: '<원문>\n테스트\n</원문>' });

    const obs = buildMessages('왜 답장 안 해', 'madness', 'obsession', '⛓️', 100);
    expect(obs).toHaveLength(8); // system + 3 pairs + user

    const promo = buildMessages('세일합니다', 'promo', 'vampire', '🧛‍♂️', 100);
    expect(promo).toHaveLength(4);
    expect(promo[0].content).toContain('３９８００원');

    const hype = buildMessages('무대 미쳤어', 'hype', 'fan', '💖', 100);
    expect(hype).toHaveLength(4);
    expect(hype[0].content).toContain('주접·호들갑');
  });

  it('includes intra-word slicing, anti-doubling, and end-to-end density rules for madness', () => {
    const mad = buildMessages('테스트', 'madness', 'detective', '🕵️', 100);
    const sys = mad[0].content;
    expect(sys).toContain('믿었⏳는데');
    expect(sys).toContain('안❌된다는');
    expect(sys).toContain('없⛔어요');
    expect(sys).toContain('❤️❤️');
    expect(sys).toContain('후반부로 갈수록 이모지를 줄이지 않는다');
  });

  it('preserves Hangul verbatim across every style few-shot pair', () => {
    const cases: Array<Parameters<typeof buildMessages>> = [
      ['테스트', 'madness', 'detective', '🕵️', 100],
      ['테스트', 'madness', 'obsession', '⛓️', 100],
      ['테스트', 'promo', 'vampire', '🧛‍♂️', 100],
      ['테스트', 'hype', 'fan', '💖', 100],
      ['테스트', 'mild', 'general', '', 100],
    ];

    for (const args of cases) {
      const messages = buildMessages(...args);
      for (let i = 1; i < messages.length - 1; i += 2) {
        const userText = messages[i].content.replace(/^<원문>\n|\n<\/원문>$/g, '');
        const assistantText = messages[i + 1].content;
        expect(hangulOnly(assistantText)).toBe(hangulOnly(userText));
      }
    }
  });
});

describe('projectEmojisOntoSource', () => {
  it('heals minor 1-character Hangul slips while preserving LLM emojis and punctuation upgrades', () => {
    const champOrig = '이 챔피언은 진짜 너무 강하다!';
    const champLlm = '이2️⃣ 챔피온🏆은 진짜💯 너무 강💪하다‼️';
    const champRes = projectEmojisOntoSource(champOrig, champLlm);
    expect(champRes.accepted).toBe(true);
    expect(hangulOnly(champRes.text)).toBe(hangulOnly(champOrig));
    expect(champRes.text).toBe('이2️⃣ 챔피언🏆은 진짜💯 너무 강💪하다‼️');

    const resetOrig = '초기화에다가 방어력까지 올려준다.';
    const resetLlm = '초기화🔄다가 방어🛡️력까지 올려⬆️준다‼️';
    const resetRes = projectEmojisOntoSource(resetOrig, resetLlm);
    expect(resetRes.accepted).toBe(true);
    expect(hangulOnly(resetRes.text)).toBe(hangulOnly(resetOrig));
    expect(resetRes.text).toBe('초기화🔄에다가 방어🛡️력까지 올려⬆️준다‼️');

    const screamSolo = projectEmojisOntoSource('으아아악', '으아아아악🤯🔥');
    expect(screamSolo.accepted).toBe(true);
    expect(hangulOnly(screamSolo.text)).toBe(hangulOnly('으아아악'));
    expect(screamSolo.text).toBe('으아아악🤯🔥');

    const screamOrig = '끝까지 달렸는데 결국 으아아악!';
    const screamLlm = '끝까지🏃 달렸⏳는데 결국‼️ 으아아아악🤯🔥‼️';
    const screamRes = projectEmojisOntoSource(screamOrig, screamLlm);
    expect(screamRes.accepted).toBe(true);
    expect(hangulOnly(screamRes.text)).toBe(hangulOnly(screamOrig));
    expect(screamRes.text).toContain('으아아악🤯🔥‼️');

    const deadpanSolo = projectEmojisOntoSource('있고요', '있으😶고요');
    expect(deadpanSolo.accepted).toBe(true);
    expect(hangulOnly(deadpanSolo.text)).toBe(hangulOnly('있고요'));
    expect(deadpanSolo.text).toBe('있😶고요');

    const deadpanOrig = '아직 할 말이 더 있고요 정말 힘들어요.';
    const deadpanLlm = '아직⏳ 할 말💬이 더 있으😶고요 정말 힘💪들어요❗';
    const deadpanRes = projectEmojisOntoSource(deadpanOrig, deadpanLlm);
    expect(deadpanRes.accepted).toBe(true);
    expect(hangulOnly(deadpanRes.text)).toBe(hangulOnly(deadpanOrig));
    expect(deadpanRes.text).toContain('있😶고요');
    expect(deadpanRes.text.endsWith('❗')).toBe(true);
  });

  it('keeps ellipsis intact while upgrading ? to ❓ and standalone . to ❗/‼️', () => {
    const orig = '진짜 그런 거야? 기다렸는데... 결국 끝이네.';
    const llm = '진짜💯 그런 거야❓ 기다렸⏳는데... 결국 끝이네‼️';
    const res = projectEmojisOntoSource(orig, llm);
    expect(res.accepted).toBe(true);
    expect(hangulOnly(res.text)).toBe(hangulOnly(orig));
    expect(res.text).toContain('거야❓');
    expect(res.text).toContain('...');
    expect(res.text).toContain('끝이네‼️');

    const typoWithPunct = projectEmojisOntoSource(
      '이 챔피언은 진짜야? 기다렸는데... 끝이다.',
      '이2️⃣ 챔피온🏆은 진짜야❓ 기다렸⏳는데... 끝이다❗'
    );
    expect(typoWithPunct.accepted).toBe(true);
    expect(typoWithPunct.text).toBe('이2️⃣ 챔피언🏆은 진짜야❓ 기다렸⏳는데... 끝이다❗');
  });

  it('rejects severe Hangul drift or large hallucinated additions', () => {
    const severe = projectEmojisOntoSource(
      '나는 이 회사를 십 년이나 다녔다.',
      '완전히 다른 내용의 문장을 출력했습니다.'
    );
    expect(severe.accepted).toBe(false);
    expect(severe.ratio).toBeLessThan(0.88);

    const hallucinated = projectEmojisOntoSource(
      '이 챔피언은 강하다.',
      '설명입니다 이2️⃣ 챔피언🏆은 강💪하다‼️'
    );
    expect(hallucinated.accepted).toBe(false);
  });
});

describe('transformWithLlm', () => {
  it('builds OpenAI-compatible payload, omits Authorization when key is empty, and wraps input', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '테스트🧪 결과✨' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result = await transformWithLlm({
      input: '테스트 결과',
      config: makeConfig(),
      fetchFn: mockFetch,
    });

    expect(result.fellBack).toBe(false);
    expect(result.text).toBe('테스트🧪 결과✨');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:11434/v1/chat/completions');
    expect(init?.method).toBe('POST');

    const headers = init?.headers as Record<string, string>;
    expect(headers['Content-Type']).toBe('application/json');
    expect(headers.Authorization).toBeUndefined();

    const body = JSON.parse(String(init?.body)) as {
      model: string;
      temperature: number;
      reasoning_effort?: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe('gemma3');
    expect(body.reasoning_effort).toBe('low');
    expect(body.messages.at(-1)).toEqual({
      role: 'user',
      content: '<원문>\n테스트 결과\n</원문>',
    });
  });

  it('retries once without reasoning_effort when server returns HTTP 400 unknown field error', async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { message: 'Unrecognized request argument supplied: reasoning_effort' },
          }),
          { status: 400 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { content: '안녕👋하세요✨' } }] }),
          { status: 200 }
        )
      );

    const result = await transformWithLlm({
      input: '안녕하세요',
      config: makeConfig(),
      fetchFn: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(String(mockFetch.mock.calls[0][1]?.body)) as {
      reasoning_effort?: string;
    };
    const secondBody = JSON.parse(String(mockFetch.mock.calls[1][1]?.body)) as {
      reasoning_effort?: string;
    };
    expect(firstBody.reasoning_effort).toBe('low');
    expect(secondBody.reasoning_effort).toBeUndefined();
    expect(result.fellBack).toBe(false);
    expect(result.text).toBe('안녕👋하세요✨');
  });

  it('retries once without reasoning_effort on HTTP 422 extra_forbidden detail', async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            detail: [{ type: 'extra_forbidden', loc: ['body', 'reasoning_effort'] }],
          }),
          { status: 422 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { content: '완료✅' } }] }),
          { status: 200 }
        )
      );

    const result = await transformWithLlm({
      input: '완료',
      style: 'mild',
      config: makeConfig(),
      fetchFn: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String(mockFetch.mock.calls[1][1]?.body)) as {
      reasoning_effort?: string;
    };
    expect(secondBody.reasoning_effort).toBeUndefined();
    expect(result.text).toBe('완료✅');
  });

  it('does not retry reasoning_effort fallback on unrelated HTTP 400 errors', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { message: 'context length exceeded' } }),
        { status: 400 }
      )
    );

    await expect(
      transformWithLlm({
        input: '안녕',
        config: makeConfig(),
        fetchFn: mockFetch,
      })
    ).rejects.toThrow(/HTTP 400\): context length exceeded/);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('heals minor 1-character LLM slip in a single request via LCS projection without retrying', async () => {
    const input = '이 챔피언은 진짜 너무 강하다!';
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '이2️⃣ 챔피온🏆은 진짜💯 너무 강💪하다‼️' } }],
        }),
        { status: 200 }
      )
    );

    const result = await transformWithLlm({
      input,
      config: makeConfig(),
      fetchFn: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(result.fellBack).toBe(false);
    expect(hangulOnly(result.text)).toBe(hangulOnly(input));
    expect(result.text).toBe('이2️⃣ 챔피언🏆은 진짜💯 너무 강💪하다‼️');
  });

  it('retries once at temperature 0.3 when Hangul changes and succeeds on retry', async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { content: '다른 글자 출력' } }] }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '안녕👋하세요✨' } }],
          }),
          { status: 200 }
        )
      );

    const result = await transformWithLlm({
      input: '안녕하세요',
      config: makeConfig(),
      fetchFn: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    const retryBody = JSON.parse(String(mockFetch.mock.calls[1][1]?.body)) as {
      temperature: number;
      messages: Array<{ role: string; content: string }>;
    };
    expect(retryBody.temperature).toBe(0.3);
    expect(retryBody.messages.at(-1)?.content).toContain('원문 글자가 바뀌었다');
    expect(result.fellBack).toBe(false);
    expect(result.text).toBe('안녕👋하세요✨');
  });

  it('falls back to offline engine when both attempts alter Hangul', async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ choices: [{ message: { content: '엉뚱한 글' } }] }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ choices: [{ message: { content: '여전히 틀림' } }] }), { status: 200 })
      );

    const input = '나는 절대 포기하지 않는다.';
    const result = await transformWithLlm({
      input,
      config: makeConfig(),
      fetchFn: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(result.fellBack).toBe(true);
    expect(result.notice).toContain('오프라인');
    expect(hangulOnly(result.text)).toBe(hangulOnly(input));
  });

  it('repairs sparse LLM output while preserving Hangul verbatim', async () => {
    const input = '나는 이 회사를 십 년이나 다녔다. 그런데 돌아온 건 배신뿐이었다.';
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '나는 이 회사를 십 년이나 다녔다. 그런데 돌아온 건 배신🔪뿐이었다.',
              },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const result = await transformWithLlm({
      input,
      config: makeConfig(),
      fetchFn: mockFetch,
    });

    expect(result.fellBack).toBe(false);
    expect(hangulOnly(result.text)).toBe(hangulOnly(input));
    expect(result.text).toContain('배신🔪뿐이었다.');
    expect(result.text.length).toBeGreaterThan(input.length + 5);
  });

  it('sends Bearer token when apiKey is provided', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({ choices: [{ message: { content: '완료✅' } }] }),
        { status: 200 }
      )
    );

    await transformWithLlm({
      input: '완료',
      style: 'mild',
      config: makeConfig({ apiKey: 'test-token-value' }),
      fetchFn: mockFetch,
    });

    const headers = mockFetch.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer test-token-value');
  });

  it('returns Korean CORS guidance mentioning OLLAMA_ORIGINS for localhost failures', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      transformWithLlm({
        input: '안녕',
        config: makeConfig(),
        fetchFn: mockFetch,
      })
    ).rejects.toThrow(/OLLAMA_ORIGINS/);
  });

  it('formats HTTP error responses without leaking apiKey', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { message: 'model not found' } }),
        { status: 404 }
      )
    );

    await expect(
      transformWithLlm({
        input: '안녕',
        config: makeConfig({ apiKey: 'super-secret-key-123' }),
        fetchFn: mockFetch,
      })
    ).rejects.toSatisfy((err: unknown) => {
      if (!(err instanceof Error)) {
        return false;
      }
      return (
        err.message.includes('HTTP 404') &&
        err.message.includes('model not found') &&
        !err.message.includes('super-secret-key-123')
      );
    });
  });

  it('validates missing input, URL, and model before calling fetch', async () => {
    const mockFetch = vi.fn<typeof fetch>();

    await expect(
      transformWithLlm({ input: '   ', config: makeConfig(), fetchFn: mockFetch })
    ).rejects.toThrow();
    await expect(
      transformWithLlm({ input: '안녕', config: makeConfig({ baseUrl: '' }), fetchFn: mockFetch })
    ).rejects.toThrow();
    await expect(
      transformWithLlm({ input: '안녕', config: makeConfig({ model: '' }), fetchFn: mockFetch })
    ).rejects.toThrow();

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('handles AbortError cleanly in Korean', async () => {
    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    const mockFetch = vi.fn<typeof fetch>().mockRejectedValue(abortErr);

    await expect(
      transformWithLlm({ input: '안녕', config: makeConfig(), fetchFn: mockFetch })
    ).rejects.toThrow('변환이 취소되었습니다.');
  });
});
