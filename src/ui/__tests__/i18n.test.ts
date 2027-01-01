// @file src/ui/__tests__/i18n.test.ts
// @brief Checks UI copy parity, markup coverage, and the initial language choice.
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pickLanguage, UI_COPY } from '../i18n';

const html = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
const source = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('UI copy', () => {
  it('has the same keys in both languages and no Korean in the Japanese copy', () => {
    expect(Object.keys(UI_COPY.ja)).toEqual(Object.keys(UI_COPY.ko));
    const japanese = Object.values(UI_COPY.ja).map((value) =>
      typeof value === 'function' ? (value as (...args: unknown[]) => string)(1, 2) : value
    );
    expect(japanese.join('\n')).not.toMatch(/[가-힣]/);
  });

  it('covers every key the markup asks for, and the markup fallback equals the Korean copy', () => {
    const keys = [...html.matchAll(/data-i18n(?:-label|-placeholder|-empty)?="(\w+)"/g)].map((match) => match[1]);
    expect(keys.length).toBeGreaterThan(15);
    keys.forEach((key) => expect(UI_COPY.ko).toHaveProperty(key));
    for (const [, key, text] of html.matchAll(/data-i18n="(\w+)"[^>]*>([^<]*)</g)) {
      expect(text.trim()).toBe(UI_COPY.ko[key as keyof typeof UI_COPY.ko]);
    }
  });

  it('leaves no hardcoded Korean in the entry script or the styles', () => {
    expect(source('main.ts')).not.toMatch(/[가-힣]/);
    expect(source('styles/main.css')).not.toMatch(/[가-힣]/);
  });

  it('provides concise mode tab copy, localized remove stats, and accessible initial tab markup', () => {
    expect(UI_COPY.ko.modeGenerate).toBe('생성');
    expect(UI_COPY.ko.modeRemove).toBe('제거');
    expect(UI_COPY.ja.modeGenerate).toBe('生成');
    expect(UI_COPY.ja.modeRemove).toBe('除去');
    expect(UI_COPY.ko.removeStats(10, 3)).toBe('10자 · 이모지 3개 제거');
    expect(UI_COPY.ja.removeStats(10, 3)).toBe('10文字 · 絵文字3個除去');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('id="mode-tab-generate" type="button" role="tab" data-mode="generate" aria-selected="true" aria-controls="mode-panel" tabindex="0"');
    expect(html).toContain('id="mode-tab-remove" type="button" role="tab" data-mode="remove" aria-selected="false" aria-controls="mode-panel" tabindex="-1"');
    expect(html).toContain('role="tabpanel" aria-labelledby="mode-tab-generate"');
  });
});

describe('custom rule form', () => {
  it('has a short hint for non-emoji text in both languages and checks it before saving', () => {
    expect(UI_COPY.ko.emojiOnly).toBe('이모지만 입력하세요');
    expect(UI_COPY.ja.emojiOnly).toBe('絵文字だけを入力してください');
    const main = source('main.ts');
    const check = main.indexOf('if (!isEmojiOnly(emoji))');
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(main.indexOf('saveCustomRules(state.customRules);', main.indexOf("'submit'")));
  });

  it('leaves room for several joined emojis', () => {
    expect(Number(html.match(/id="rule-emoji"[^>]*maxlength="(\d+)"/)?.[1])).toBeGreaterThanOrEqual('👨‍👩‍👧‍👦'.length * 3);
  });
});

describe('initial language', () => {
  it.each([
    [null, ['ja-JP', 'en'], 'ja'],
    [null, ['ja'], 'ja'],
    [null, ['ko-KR', 'ja'], 'ko'],
    [null, ['en-US', 'ja', 'ko'], 'ja'],
    [null, ['en-US'], 'ko'],
    [null, [], 'ko'],
    ['ko', ['ja'], 'ko'],
    ['ja', ['ko'], 'ja'],
    ['en', ['ja'], 'ja'],
  ] as const)('stored %j with %j picks %s', (stored, preferred, language) => {
    expect(pickLanguage(stored, preferred)).toBe(language);
  });
});
