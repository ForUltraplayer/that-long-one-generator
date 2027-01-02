/**
 * @file src/ui/__tests__/shareCard.test.ts
 * @brief Unit tests for grapheme-safe wrapping, share menu visibility, theme sync, and offline Canvas PNG card layout.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildShareFilename,
  computeShareCardLayout,
  getShareMenuVisibility,
  isMobileShareDevice,
  renderShareCardBlob,
  SHARE_CARD_DEFAULTS,
  SHARE_CARD_PALETTES,
  splitGraphemes,
  wrapGraphemeLines,
} from '../shareCard';
import { getResolvedTheme, initThemeToggle } from '../theme';

const unitMeasure = (text: string): number => splitGraphemes(text).length * 10;
const fontMeasure = (text: string, fontSize: number): number =>
  splitGraphemes(text).length * (fontSize * (10 / 24));

describe('wrapGraphemeLines', () => {
  it('returns an empty list for empty input', () => {
    expect(wrapGraphemeLines('', 100, unitMeasure)).toEqual([]);
  });

  it('keeps ZWJ, flag, skin-tone, keycap, Hangul, Kana, and Kanji clusters intact', () => {
    const samples = ['👨‍👩‍👧‍👦', '👩‍💻', '🇰🇷', '🇯🇵', '👍🏽', '1️⃣', '#️⃣', '가', 'な', '漢'];
    const joined = samples.join('');
    const lines = wrapGraphemeLines(joined, 20, unitMeasure);

    expect(lines).toEqual([
      '👨‍👩‍👧‍👦👩‍💻',
      '🇰🇷🇯🇵',
      '👍🏽1️⃣',
      '#️⃣가',
      'な漢',
    ]);
    expect(lines.join('')).toBe(joined);
  });

  it('preserves explicit newlines, CRLF endings, and blank lines', () => {
    expect(wrapGraphemeLines('첫 줄\n\n둘째 줄', 200, unitMeasure)).toEqual([
      '첫 줄',
      '',
      '둘째 줄',
    ]);
    expect(wrapGraphemeLines('a\r\n\r\nb\rc', 200, unitMeasure)).toEqual(['a', '', 'b', 'c']);
  });

  it('breaks ultra-long unbroken tokens safely without splitting graphemes or looping', () => {
    const longJa = '今日はとても良い天気ですね絵文字ミーム';
    const lines = wrapGraphemeLines(longJa, 50, unitMeasure);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.join('')).toBe(longJa);

    const singleEmoji = wrapGraphemeLines('👨‍👩‍👧‍👦👩‍💻', 5, unitMeasure);
    expect(singleEmoji).toEqual(['👨‍👩‍👧‍👦', '👩‍💻']);
  });

  it('does not insert a spurious blank line when a trailing space overflows while preserving blank paragraphs', () => {
    expect(wrapGraphemeLines('abc \nx', 30, unitMeasure)).toEqual(['abc', 'x']);
    expect(wrapGraphemeLines('abc   \nx', 30, unitMeasure)).toEqual(['abc', 'x']);
    expect(wrapGraphemeLines('ab cde ', 30, unitMeasure)).toEqual(['ab', 'cde']);
    expect(wrapGraphemeLines('a\n\nb', 30, unitMeasure)).toEqual(['a', '', 'b']);
  });
});

describe('isMobileShareDevice', () => {
  it('excludes Windows/Linux touch-primary PCs and detects Android, iPhone, and desktop-UA iPadOS', () => {
    expect(
      isMobileShareDevice({
        userAgentDataMobile: false,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/140.0',
        platform: 'Win32',
        maxTouchPoints: 0,
      })
    ).toBe(false);

    const windowsTouchPc = isMobileShareDevice({
      userAgentDataMobile: false,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0',
      platform: 'Win32',
      maxTouchPoints: 10,
    });
    expect(windowsTouchPc).toBe(false);
    expect(
      getShareMenuVisibility({
        hasShare: true,
        isMobileDevice: windowsTouchPc,
        canShareText: true,
        canShareImageFile: true,
        canCopyImage: true,
      })
    ).toEqual({
      showTextShare: false,
      showImageShare: false,
      showCopyImage: true,
      showSaveImage: true,
    });

    expect(
      isMobileShareDevice({
        userAgentDataMobile: false,
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0',
        platform: 'Linux x86_64',
        maxTouchPoints: 10,
      })
    ).toBe(false);

    expect(
      isMobileShareDevice({
        userAgentDataMobile: false,
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'MacIntel',
        maxTouchPoints: 0,
      })
    ).toBe(false);

    expect(
      isMobileShareDevice({
        userAgentDataMobile: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 16; SM-S938N)',
        platform: 'Linux armv81',
        maxTouchPoints: 5,
      })
    ).toBe(true);

    expect(
      isMobileShareDevice({
        userAgentDataMobile: false,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)',
        platform: 'iPhone',
        maxTouchPoints: 5,
      })
    ).toBe(true);

    const ipadDesktopUa = isMobileShareDevice({
      userAgentDataMobile: false,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      platform: 'MacIntel',
      maxTouchPoints: 5,
    });
    expect(ipadDesktopUa).toBe(true);
    expect(
      getShareMenuVisibility({
        hasShare: true,
        isMobileDevice: ipadDesktopUa,
        canShareText: true,
        canShareImageFile: true,
        canCopyImage: true,
      })
    ).toEqual({
      showTextShare: true,
      showImageShare: true,
      showCopyImage: true,
      showSaveImage: true,
    });
  });
});

describe('getShareMenuVisibility', () => {
  it('gates OS share items to mobile devices and always shows Copy Image when PNG clipboard write is supported', () => {
    expect(
      getShareMenuVisibility({
        hasShare: true,
        isMobileDevice: false,
        canShareText: true,
        canShareImageFile: true,
        canCopyImage: true,
      })
    ).toEqual({
      showTextShare: false,
      showImageShare: false,
      showCopyImage: true,
      showSaveImage: true,
    });

    expect(
      getShareMenuVisibility({
        hasShare: true,
        isMobileDevice: false,
        canShareText: true,
        canShareImageFile: true,
        canCopyImage: false,
      })
    ).toEqual({
      showTextShare: false,
      showImageShare: false,
      showCopyImage: false,
      showSaveImage: true,
    });

    expect(
      getShareMenuVisibility({
        hasShare: true,
        isMobileDevice: true,
        canShareText: true,
        canShareImageFile: true,
        canCopyImage: true,
      })
    ).toEqual({
      showTextShare: true,
      showImageShare: true,
      showCopyImage: true,
      showSaveImage: true,
    });

    expect(
      getShareMenuVisibility({
        hasShare: true,
        isMobileDevice: true,
        canShareText: true,
        canShareImageFile: true,
        canCopyImage: false,
      })
    ).toEqual({
      showTextShare: true,
      showImageShare: true,
      showCopyImage: false,
      showSaveImage: true,
    });

    expect(
      getShareMenuVisibility({
        hasShare: true,
        isMobileDevice: true,
        canShareText: true,
        canShareImageFile: false,
        canCopyImage: true,
      })
    ).toEqual({
      showTextShare: true,
      showImageShare: false,
      showCopyImage: true,
      showSaveImage: true,
    });

    expect(
      getShareMenuVisibility({
        hasShare: true,
        isMobileDevice: true,
        canShareText: true,
        canShareImageFile: false,
        canCopyImage: false,
      })
    ).toEqual({
      showTextShare: true,
      showImageShare: false,
      showCopyImage: false,
      showSaveImage: true,
    });

    expect(
      getShareMenuVisibility({
        hasShare: false,
        isMobileDevice: false,
        canShareText: false,
        canShareImageFile: false,
        canCopyImage: true,
      })
    ).toEqual({
      showTextShare: false,
      showImageShare: false,
      showCopyImage: true,
      showSaveImage: true,
    });

    expect(
      getShareMenuVisibility({
        hasShare: false,
        isMobileDevice: true,
        canShareText: false,
        canShareImageFile: false,
        canCopyImage: false,
      })
    ).toEqual({
      showTextShare: false,
      showImageShare: false,
      showCopyImage: false,
      showSaveImage: true,
    });

    expect(
      getShareMenuVisibility({
        hasShare: true,
        isMobileDevice: true,
        canShareText: false,
        canShareImageFile: true,
        canCopyImage: true,
      })
    ).toEqual({
      showTextShare: false,
      showImageShare: true,
      showCopyImage: true,
      showSaveImage: true,
    });
  });
});

describe('theme consistency when localStorage is blocked', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps meta theme, getResolvedTheme, and rendered card palette in sync across toggles', async () => {
    const meta = { content: 'light dark' };
    const buttonListeners: Array<() => void> = [];
    const mockButton = {
      addEventListener: vi.fn((type: string, cb: () => void) => {
        if (type === 'click') {
          buttonListeners.push(cb);
        }
      }),
    } as unknown as HTMLButtonElement;

    const filledColors: string[] = [];
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      textAlign: 'left',
      textBaseline: 'alphabetic',
      measureText: (s: string) => ({ width: unitMeasure(s) }),
      scale: vi.fn(),
      fillRect: vi.fn(() => {
        filledColors.push(String(mockCtx.fillStyle));
      }),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(() => {
        filledColors.push(String(mockCtx.fillStyle));
      }),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      fillText: vi.fn(),
    };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => mockCtx),
      toBlob: vi.fn((cb: (blob: Blob | null) => void, type?: string) => {
        cb(new Blob(['png'], { type: type ?? 'image/png' }));
      }),
    };

    vi.stubGlobal('document', {
      querySelector: vi.fn((sel: string) => (sel === 'meta[name="color-scheme"]' ? meta : null)),
      createElement: vi.fn(() => mockCanvas),
    });
    vi.stubGlobal('window', {
      matchMedia: vi.fn(() => ({ matches: false })),
      addEventListener: vi.fn(),
    });
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => {
        throw new Error('blocked');
      }),
      setItem: vi.fn(() => {
        throw new Error('blocked');
      }),
      removeItem: vi.fn(() => {
        throw new Error('blocked');
      }),
    });

    const onChange = vi.fn();
    initThemeToggle(mockButton, onChange);

    expect(getResolvedTheme()).toBe('light');

    buttonListeners[0]();
    expect(meta.content).toBe('dark');
    expect(getResolvedTheme()).toBe('dark');
    expect(onChange).toHaveBeenLastCalledWith('dark');
    await renderShareCardBlob('hello', { theme: getResolvedTheme() });
    expect(filledColors).toContain(SHARE_CARD_PALETTES.dark.cardBg);

    filledColors.length = 0;
    buttonListeners[0]();
    expect(meta.content).toBe('light dark');
    expect(getResolvedTheme()).toBe('light');
    expect(onChange).toHaveBeenLastCalledWith('light');
    await renderShareCardBlob('hello', { theme: getResolvedTheme() });
    expect(filledColors).toContain(SHARE_CARD_PALETTES.light.cardBg);
  });
});

describe('buildShareFilename', () => {
  it('formats a local timestamp PNG filename with dashes only', () => {
    const name = buildShareFilename(new Date(2027, 0, 2, 3, 4, 5));
    expect(name).toBe('that-long-one-20270102-030405.png');
  });
});

describe('computeShareCardLayout', () => {
  it('keeps normal text at 720px logical / 1440px physical width (2x scale) with generous line height', () => {
    const sample = Array.from({ length: 10 }, (_, i) => `라인 ${i + 1} hello 😀`).join('\n');
    const layout = computeShareCardLayout(sample, fontMeasure);

    expect(layout.width).toBe(720);
    expect(layout.physicalWidth).toBe(1440);
    expect(layout.scale).toBe(2);
    expect(layout.fontSize).toBe(24);
    expect(layout.lineHeight).toBe(42);
    expect(layout.lineHeight).toBeGreaterThanOrEqual(layout.fontSize * 1.65);
    expect(layout.truncated).toBe(false);
    expect(layout.lines).toHaveLength(10);
    expect(SHARE_CARD_PALETTES.light.cardBg).toBe('#ffffff');
    expect(SHARE_CARD_PALETTES.dark.cardBg).toBe('#181b22');
  });

  it('renders 100 and 250 lines of Korean and emoji text with zero truncation inside hardware limits', () => {
    for (const lineCount of [100, 250]) {
      const lines = Array.from(
        { length: lineCount },
        (_, i) => `긴 문장 ${i + 1} 야근 🔥👨‍👩‍👧‍👦🇯🇵`
      );
      const layout = computeShareCardLayout(lines.join('\n'), fontMeasure);

      expect(layout.truncated).toBe(false);
      expect(layout.lines).toEqual(lines);
      expect(layout.lines[layout.lines.length - 1].endsWith('…')).toBe(false);
      expect(layout.physicalWidth).toBeLessThanOrEqual(SHARE_CARD_DEFAULTS.maxPhysicalDim);
      expect(layout.physicalHeight).toBeLessThanOrEqual(SHARE_CARD_DEFAULTS.maxPhysicalDim);
      expect(layout.physicalWidth * layout.physicalHeight).toBeLessThanOrEqual(
        SHARE_CARD_DEFAULTS.maxCanvasPixels
      );
    }
  });

  it('clamps extreme 2000-line overflow safely inside hardware canvas pixel and dimension ceilings', () => {
    const huge = Array.from({ length: 2000 }, (_, i) => `line ${i + 1}`).join('\n');
    const layout = computeShareCardLayout(huge, fontMeasure);

    expect(layout.truncated).toBe(true);
    expect(layout.physicalWidth).toBeGreaterThan(0);
    expect(layout.physicalHeight).toBeGreaterThan(0);
    expect(layout.physicalWidth).toBeLessThanOrEqual(SHARE_CARD_DEFAULTS.maxPhysicalDim);
    expect(layout.physicalHeight).toBeLessThanOrEqual(SHARE_CARD_DEFAULTS.maxPhysicalDim);
    expect(layout.physicalWidth * layout.physicalHeight).toBeLessThanOrEqual(
      SHARE_CARD_DEFAULTS.maxCanvasPixels
    );
    expect(layout.lines[layout.lines.length - 1].endsWith('…')).toBe(true);
  });

  it('contains only result text lines with no branding or URL watermark', () => {
    const sample = '점심 맛있다 🍜🔥';
    const layout = computeShareCardLayout(sample, fontMeasure);
    const joined = layout.lines.join('\n');

    expect(joined).toBe(sample);
    expect(joined).not.toMatch(/그 긴거|例の長いやつ|github|https?:/i);
  });
});

describe('renderShareCardBlob', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects empty or whitespace-only text', async () => {
    await expect(renderShareCardBlob('', { theme: 'light' })).rejects.toThrow(/empty/i);
    await expect(renderShareCardBlob('   \n  ', { theme: 'dark' })).rejects.toThrow(/empty/i);
  });

  it('draws only wrapped result text lines and emits an image/png Blob', async () => {
    const drawnTexts: string[] = [];
    const filledColors: string[] = [];
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      textAlign: 'left',
      textBaseline: 'alphabetic',
      measureText: (s: string) => ({ width: unitMeasure(s) }),
      scale: vi.fn(),
      fillRect: vi.fn(() => {
        filledColors.push(String(mockCtx.fillStyle));
      }),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(() => {
        filledColors.push(String(mockCtx.fillStyle));
      }),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      fillText: vi.fn((text: string) => {
        drawnTexts.push(text);
      }),
    };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => mockCtx),
      toBlob: vi.fn((cb: (blob: Blob | null) => void, type?: string) => {
        cb(new Blob(['png-bytes'], { type: type ?? 'image/png' }));
      }),
    };
    vi.stubGlobal('document', {
      createElement: vi.fn(() => mockCanvas),
    });

    const sample = '첫 줄 😀\n둘째 줄 🇰🇷';
    const blob = await renderShareCardBlob(sample, { theme: 'dark' });

    expect(blob.type).toBe('image/png');
    expect(blob.size).toBeGreaterThan(0);
    expect(mockCanvas.width).toBe(1440);
    expect(drawnTexts).toEqual(['첫 줄 😀', '둘째 줄 🇰🇷']);
    expect(filledColors).toContain(SHARE_CARD_PALETTES.dark.canvasBg);
    expect(filledColors).toContain(SHARE_CARD_PALETTES.dark.cardBg);
  });

  it('passes contentWidth as maxWidth to fillText only when a single grapheme exceeds contentWidth', async () => {
    const megaGrapheme = '👨‍👩‍👧‍👦' + '\u200D👩'.repeat(90);
    const normalLine = 'normal line';
    const fillText = vi.fn();
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      textAlign: 'left',
      textBaseline: 'alphabetic',
      measureText: (s: string) => ({ width: s === megaGrapheme ? 1383 : 80 }),
      scale: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      fillText,
    };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => mockCtx),
      toBlob: vi.fn((cb: (blob: Blob | null) => void, type?: string) => {
        cb(new Blob(['png-bytes'], { type: type ?? 'image/png' }));
      }),
    };
    vi.stubGlobal('document', {
      createElement: vi.fn(() => mockCanvas),
    });

    await renderShareCardBlob(`${megaGrapheme}\n${normalLine}`, { theme: 'light' });

    const expectedContentWidth =
      SHARE_CARD_DEFAULTS.logicalWidth -
      SHARE_CARD_DEFAULTS.outerPadding * 2 -
      SHARE_CARD_DEFAULTS.innerPaddingX * 2;
    expect(expectedContentWidth).toBe(608);
    expect(fillText).toHaveBeenCalledTimes(2);
    expect(fillText.mock.calls[0]).toHaveLength(4);
    expect(fillText.mock.calls[0][0]).toBe(megaGrapheme);
    expect(fillText.mock.calls[0][3]).toBe(expectedContentWidth);
    expect(fillText.mock.calls[1]).toHaveLength(3);
    expect(fillText.mock.calls[1][0]).toBe(normalLine);
  });
});
