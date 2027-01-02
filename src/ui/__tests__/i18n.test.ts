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

  it('leaves no hardcoded Korean in the entry script, styles, theme, or share card module', () => {
    expect(source('main.ts')).not.toMatch(/[가-힣]/);
    expect(source('styles/main.css')).not.toMatch(/[가-힣]/);
    expect(source('ui/theme.ts')).not.toMatch(/[가-힣]/);
    expect(source('ui/shareCard.ts')).not.toMatch(/[가-힣]/);
  });

  it('defines KO/JA share UI copy and accessible share menu markup while keeping Copy intact', () => {
    expect(UI_COPY.ko.share).toBe('공유');
    expect(UI_COPY.ko.shareText).toBe('텍스트 공유');
    expect(UI_COPY.ko.shareImage).toBe('이미지 공유');
    expect(UI_COPY.ko.shareCopyImage).toBe('이미지 복사');
    expect(UI_COPY.ko.shareSaveImage).toBe('이미지 저장');
    expect(UI_COPY.ko.shareImageCopied).toBe('이미지 복사됨');
    expect(UI_COPY.ko.shareFailed).toBe('공유 실패');
    expect(UI_COPY.ko.shareTextFailed).toBe('공유 실패 · 복사를 이용하세요');
    expect(UI_COPY.ko.shareImageFailed).toBe('이미지 공유 실패 · 이미지 저장을 이용하세요');
    expect(UI_COPY.ko.shareImageRetry).toBe('이미지 준비됨 · 다시 누르세요');
    expect(UI_COPY.ko.shareCopyFailed).toBe('이미지 복사 실패 · 이미지 저장을 이용하세요');
    expect(UI_COPY.ko.shareCopyUnsupported).toBe('이미지 복사 미지원');

    expect(UI_COPY.ja.share).toBe('共有');
    expect(UI_COPY.ja.shareText).toBe('テキストを共有');
    expect(UI_COPY.ja.shareImage).toBe('画像を共有');
    expect(UI_COPY.ja.shareCopyImage).toBe('画像をコピー');
    expect(UI_COPY.ja.shareSaveImage).toBe('画像を保存');
    expect(UI_COPY.ja.shareImageCopied).toBe('画像をコピーしました');
    expect(UI_COPY.ja.shareFailed).toBe('共有に失敗しました');
    expect(UI_COPY.ja.shareTextFailed).toBe('共有に失敗しました · コピーをご利用ください');
    expect(UI_COPY.ja.shareImageFailed).toBe('画像共有に失敗しました · 画像を保存をご利用ください');
    expect(UI_COPY.ja.shareImageRetry).toBe('画像を準備しました · もう一度押してください');
    expect(UI_COPY.ja.shareCopyFailed).toBe('画像コピーに失敗しました · 画像を保存をご利用ください');
    expect(UI_COPY.ja.shareCopyUnsupported).toBe('画像コピー非対応');

    expect(UI_COPY.ko).not.toHaveProperty('shareImageSaved');
    expect(UI_COPY.ja).not.toHaveProperty('shareImageSaved');
    expect(UI_COPY.ko).not.toHaveProperty('shareNative');
    expect(UI_COPY.ja).not.toHaveProperty('shareNative');
    expect(UI_COPY.ko).not.toHaveProperty('shareToX');
    expect(UI_COPY.ja).not.toHaveProperty('shareToX');

    expect(html).toContain('<button id="copy-btn" type="button" class="btn-primary" data-i18n="copy">복사</button>');
    expect(html).toContain('id="share-btn"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="share-menu"');
    expect(html).toContain('id="share-menu" class="share-menu" popover="auto" role="menu" aria-labelledby="share-btn"');
    expect(html).toContain('<p id="share-status" class="share-status" hidden></p>');
    expect(html).not.toContain('share-x-btn');

    const itemPatterns = [
      'id="share-text-btn" type="button" class="share-menu-item" role="menuitem" tabindex="-1" hidden',
      'id="share-image-btn" type="button" class="share-menu-item" role="menuitem" tabindex="-1" hidden',
      'id="share-copy-image-btn" type="button" class="share-menu-item" role="menuitem" tabindex="-1"',
      'id="share-save-btn" type="button" class="share-menu-item" role="menuitem" tabindex="-1"',
    ];
    let prevIndex = -1;
    itemPatterns.forEach((pattern) => {
      const idx = html.indexOf(pattern);
      expect(idx).toBeGreaterThan(prevIndex);
      prevIndex = idx;
    });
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

  it('states that output is not generated by AI(LLM) in both Korean and Japanese footers', () => {
    expect(UI_COPY.ko.offline).toBe('AI(LLM)로 생성하지 않습니다 · 오프라인 동작 · 외부 전송 없음');
    expect(UI_COPY.ja.offline).toBe('AI(LLM)不使用 · オフライン動作 · 外部送信なし');
    expect(html).toContain(`<p data-i18n="offline">${UI_COPY.ko.offline}</p>`);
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
