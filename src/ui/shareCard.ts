/**
 * @file src/ui/shareCard.ts
 * @brief Offline Canvas PNG card renderer, grapheme-safe line wrapper, share menu visibility helper, and filename helper.
 */

export type ShareCardTheme = 'dark' | 'light';

export interface ShareCardOptions {
  theme: ShareCardTheme;
  fontFamily?: string;
}

export interface ShareCardLayout {
  lines: string[];
  width: number;
  height: number;
  scale: number;
  physicalWidth: number;
  physicalHeight: number;
  outerPadding: number;
  innerPaddingX: number;
  innerPaddingY: number;
  cardRadius: number;
  fontSize: number;
  lineHeight: number;
  truncated: boolean;
}

export const SHARE_CARD_DEFAULTS = {
  logicalWidth: 720,
  scale: 2,
  outerPadding: 16,
  innerPaddingX: 40,
  innerPaddingY: 40,
  cardRadius: 16,
  fontSize: 24,
  lineHeight: 42,
  minLogicalHeight: 160,
  maxPhysicalDim: 16_000,
  maxCanvasPixels: 16_000_000,
} as const;

interface ShareCardTier {
  logicalWidth: number;
  scale: number;
  fontSize: number;
  lineHeight: number;
}

const SHARE_CARD_TIERS: readonly ShareCardTier[] = [
  { logicalWidth: 720, scale: 2, fontSize: 24, lineHeight: 42 },
  { logicalWidth: 720, scale: 1.5, fontSize: 24, lineHeight: 42 },
  { logicalWidth: 960, scale: 1.5, fontSize: 24, lineHeight: 42 },
  { logicalWidth: 960, scale: 1.25, fontSize: 24, lineHeight: 42 },
  { logicalWidth: 960, scale: 1, fontSize: 24, lineHeight: 42 },
  { logicalWidth: 1200, scale: 1, fontSize: 20, lineHeight: 35 },
  { logicalWidth: 1200, scale: 1, fontSize: 16, lineHeight: 28 },
];

export const SHARE_CARD_PALETTES = {
  light: {
    canvasBg: '#f3f4f6',
    cardBg: '#ffffff',
    cardBorder: '#d4d9e2',
    text: '#14171f',
    shadow: 'rgba(20, 23, 31, 0.08)',
  },
  dark: {
    canvasBg: '#101217',
    cardBg: '#181b22',
    cardBorder: '#2e3442',
    text: '#f2f4f8',
    shadow: 'rgba(0, 0, 0, 0.35)',
  },
} as const;

const ELLIPSIS = '\u2026';
const EMOJI_FONTS = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'";
const DEFAULT_FONT_FAMILY = `'Pretendard Variable', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', 'Segoe UI', system-ui, -apple-system, ${EMOJI_FONTS}, sans-serif`;

const graphemeSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

export interface ShareCapabilities {
  hasShare: boolean;
  isMobileDevice: boolean;
  canShareText: boolean;
  canShareImageFile: boolean;
  canCopyImage: boolean;
}

export interface MobileShareDeviceEnv {
  userAgentDataMobile?: boolean;
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
}

/** Returns true on mobile phones and iPads (including desktop-UA iPadOS) so desktop OS share sheets stay hidden. */
export function isMobileShareDevice(env?: MobileShareDeviceEnv): boolean {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { userAgentData?: { mobile?: boolean } })
      : undefined;
  if ((env?.userAgentDataMobile ?? nav?.userAgentData?.mobile) === true) {
    return true;
  }
  const userAgent = env?.userAgent ?? nav?.userAgent ?? '';
  if (/Android|iPhone|iPad|iPod/i.test(userAgent)) {
    return true;
  }
  const platform = env?.platform ?? nav?.platform ?? '';
  const maxTouchPoints = env?.maxTouchPoints ?? nav?.maxTouchPoints ?? 0;
  return platform === 'MacIntel' && maxTouchPoints > 1;
}

export interface ShareMenuVisibility {
  showTextShare: boolean;
  showImageShare: boolean;
  showCopyImage: boolean;
  showSaveImage: true;
}

/** Determines which share menu items are shown for the current browser capabilities. */
export function getShareMenuVisibility(capabilities: ShareCapabilities): ShareMenuVisibility {
  const canUseOsShare = capabilities.hasShare && capabilities.isMobileDevice;
  const showTextShare = canUseOsShare && capabilities.canShareText;
  const showImageShare = canUseOsShare && capabilities.canShareImageFile;
  const showCopyImage = capabilities.canCopyImage;
  return {
    showTextShare,
    showImageShare,
    showCopyImage,
    showSaveImage: true,
  };
}

/** Splits text into user-perceived grapheme clusters without breaking emoji sequences. */
export function splitGraphemes(text: string): string[] {
  if (!text) {
    return [];
  }
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

type ParagraphToken =
  | { kind: 'space'; text: string }
  | { kind: 'word'; graphemes: string[]; text: string };

function tokenizeParagraph(paragraph: string): ParagraphToken[] {
  const graphemes = splitGraphemes(paragraph);
  const tokens: ParagraphToken[] = [];
  let wordGraphemes: string[] = [];

  const flushWord = (): void => {
    if (wordGraphemes.length > 0) {
      tokens.push({ kind: 'word', graphemes: wordGraphemes, text: wordGraphemes.join('') });
      wordGraphemes = [];
    }
  };

  for (const grapheme of graphemes) {
    if (/^\s+$/.test(grapheme)) {
      flushWord();
      tokens.push({ kind: 'space', text: grapheme });
    } else {
      wordGraphemes.push(grapheme);
    }
  }
  flushWord();
  return tokens;
}

/**
 * Wraps text into lines within maxWidth using grapheme-cluster boundaries so
 * ZWJ emojis, flags, skin-tone sequences, keycaps, and CJK characters stay intact.
 */
export function wrapGraphemeLines(
  text: string,
  maxWidth: number,
  measure: (s: string) => number
): string[] {
  if (text === '') {
    return [];
  }
  const paragraphs = text.replace(/\r\n?/g, '\n').split('\n');
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    if (paragraph === '') {
      lines.push('');
      continue;
    }

    const tokens = tokenizeParagraph(paragraph);
    let current = '';
    let skipFollowingSpaces = false;
    let emittedLine = false;

    for (const token of tokens) {
      if (token.kind === 'space') {
        if (skipFollowingSpaces) {
          continue;
        }
        if (current === '' || measure(current + token.text) <= maxWidth) {
          current += token.text;
        } else {
          lines.push(current.trimEnd());
          emittedLine = true;
          current = '';
          skipFollowingSpaces = true;
        }
        continue;
      }

      skipFollowingSpaces = false;
      if (measure(current + token.text) <= maxWidth) {
        current += token.text;
      } else if (current.trimEnd().length > 0 && measure(token.text) <= maxWidth) {
        lines.push(current.trimEnd());
        emittedLine = true;
        current = token.text;
      } else {
        for (const grapheme of token.graphemes) {
          if (current === '' || measure(current + grapheme) <= maxWidth) {
            current += grapheme;
          } else {
            lines.push(current.trimEnd());
            emittedLine = true;
            current = grapheme;
          }
        }
      }
    }

    const trailing = current.trimEnd();
    if (trailing.length > 0 || !emittedLine) {
      lines.push(trailing);
    }
  }

  return lines;
}

/** Builds a collision-resistant local-timestamp PNG filename using dashes only. */
export function buildShareFilename(now: Date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `that-long-one-${datePart}-${timePart}.png`;
}

/** Computes adaptive card geometry within safe browser canvas limits, clamping only on extreme overflow. */
export function computeShareCardLayout(
  text: string,
  measure: (s: string, fontSize: number) => number
): ShareCardLayout {
  const {
    outerPadding,
    innerPaddingX,
    innerPaddingY,
    cardRadius,
    minLogicalHeight,
    maxPhysicalDim,
    maxCanvasPixels,
  } = SHARE_CARD_DEFAULTS;

  for (const tier of SHARE_CARD_TIERS) {
    const maxTextWidth = tier.logicalWidth - outerPadding * 2 - innerPaddingX * 2;
    const physicalWidth = Math.round(tier.logicalWidth * tier.scale);
    const maxPhysicalHeight = Math.min(maxPhysicalDim, Math.floor(maxCanvasPixels / physicalWidth));
    const lines = wrapGraphemeLines(text, maxTextWidth, (s) => measure(s, tier.fontSize));
    const rawHeight =
      outerPadding * 2 + innerPaddingY * 2 + Math.max(1, lines.length) * tier.lineHeight;
    const height = Math.max(minLogicalHeight, rawHeight);
    const physicalHeight = Math.ceil(height * tier.scale);

    if (physicalHeight <= maxPhysicalHeight) {
      return {
        lines,
        width: tier.logicalWidth,
        height,
        scale: tier.scale,
        physicalWidth,
        physicalHeight,
        outerPadding,
        innerPaddingX,
        innerPaddingY,
        cardRadius,
        fontSize: tier.fontSize,
        lineHeight: tier.lineHeight,
        truncated: false,
      };
    }
  }

  const fallbackTier = SHARE_CARD_TIERS[SHARE_CARD_TIERS.length - 1];
  const maxTextWidth = fallbackTier.logicalWidth - outerPadding * 2 - innerPaddingX * 2;
  const physicalWidth = Math.round(fallbackTier.logicalWidth * fallbackTier.scale);
  const maxPhysicalHeight = Math.min(maxPhysicalDim, Math.floor(maxCanvasPixels / physicalWidth));
  const maxLogicalHeight = Math.floor(maxPhysicalHeight / fallbackTier.scale);
  const maxContentHeight = maxLogicalHeight - outerPadding * 2 - innerPaddingY * 2;
  const maxLines = Math.max(1, Math.floor(maxContentHeight / fallbackTier.lineHeight));

  const lines = wrapGraphemeLines(text, maxTextWidth, (s) => measure(s, fallbackTier.fontSize)).slice(
    0,
    maxLines
  );
  const lastGraphemes = splitGraphemes(lines[lines.length - 1] ?? '');
  while (
    lastGraphemes.length > 0 &&
    measure(lastGraphemes.join('').trimEnd() + ELLIPSIS, fallbackTier.fontSize) > maxTextWidth
  ) {
    lastGraphemes.pop();
  }
  lines[lines.length - 1] = lastGraphemes.join('').trimEnd() + ELLIPSIS;

  const rawHeight =
    outerPadding * 2 + innerPaddingY * 2 + Math.max(1, lines.length) * fallbackTier.lineHeight;
  const height = Math.min(maxLogicalHeight, Math.max(minLogicalHeight, rawHeight));
  const physicalHeight = Math.min(maxPhysicalHeight, Math.ceil(height * fallbackTier.scale));

  return {
    lines,
    width: fallbackTier.logicalWidth,
    height,
    scale: fallbackTier.scale,
    physicalWidth,
    physicalHeight,
    outerPadding,
    innerPaddingX,
    innerPaddingY,
    cardRadius,
    fontSize: fallbackTier.fontSize,
    lineHeight: fallbackTier.lineHeight,
    truncated: true,
  };
}

function resolveFontFamily(fontFamily?: string): string {
  const trimmed = fontFamily?.trim();
  if (!trimmed) {
    return DEFAULT_FONT_FAMILY;
  }
  if (/Color Emoji|Segoe UI Emoji/i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}, ${EMOJI_FONTS}`;
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  const r = Math.min(radius, width / 2, height / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Renders clean result text only to an offline 2x PNG Blob matching the active theme. */
export async function renderShareCardBlob(
  text: string,
  options: ShareCardOptions
): Promise<Blob> {
  if (text.trim().length === 0) {
    throw new Error('Cannot render an empty share card.');
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  const palette = SHARE_CARD_PALETTES[options.theme];
  const fontFamily = resolveFontFamily(options.fontFamily);
  let activeFontSize = -1;
  const setFontSize = (size: number): void => {
    if (activeFontSize !== size) {
      ctx.font = `${size}px ${fontFamily}`;
      activeFontSize = size;
    }
  };

  const layout = computeShareCardLayout(text, (segment, fontSize) => {
    setFontSize(fontSize);
    return ctx.measureText(segment).width;
  });
  canvas.width = layout.physicalWidth;
  canvas.height = layout.physicalHeight;
  ctx.scale(layout.scale, layout.scale);

  // Solid outer backdrop prevents harsh corners in dark or light messaging apps.
  ctx.fillStyle = palette.canvasBg;
  ctx.fillRect(0, 0, layout.width, layout.height);

  const cardX = layout.outerPadding;
  const cardY = layout.outerPadding;
  const cardWidth = layout.width - layout.outerPadding * 2;
  const cardHeight = layout.height - layout.outerPadding * 2;

  ctx.save();
  ctx.shadowColor = palette.shadow;
  ctx.shadowBlur = 18;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 4;
  traceRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, layout.cardRadius);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.restore();

  traceRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, layout.cardRadius);
  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  const rawHeight =
    layout.outerPadding * 2 +
    layout.innerPaddingY * 2 +
    Math.max(1, layout.lines.length) * layout.lineHeight;
  const textStartY =
    layout.height > rawHeight
      ? (layout.height - Math.max(1, layout.lines.length) * layout.lineHeight) / 2
      : layout.outerPadding + layout.innerPaddingY;
  const textX = layout.outerPadding + layout.innerPaddingX;
  const contentWidth = layout.width - layout.outerPadding * 2 - layout.innerPaddingX * 2;

  ctx.font = `${layout.fontSize}px ${fontFamily}`;
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  layout.lines.forEach((line, index) => {
    if (line.length > 0) {
      const y = textStartY + index * layout.lineHeight + layout.lineHeight / 2;
      if (ctx.measureText(line).width > contentWidth) {
        ctx.fillText(line, textX, y, contentWidth);
      } else {
        ctx.fillText(line, textX, y);
      }
    }
  });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode share card PNG.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}
