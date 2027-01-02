/**
 * @file src/main.ts
 * @brief Application entry point wiring the zero-config auto-mode meme engine, studio UI, and local custom-rule storage.
 */
import './styles/main.css';
import { isEmojiOnly } from './engine/koreanMorph';
import { detectLanguage } from './engine/language';
import { createRandomSeed } from './engine/prng';
import { removeEmojipasta } from './engine/remover';
import { transformText } from './engine/transformer';
import type { CustomRule, Language } from './engine/types';
import { initLanguageToggle, loadLanguage, UI_COPY } from './ui/i18n';
import {
  buildShareFilename,
  getShareMenuVisibility,
  isMobileShareDevice,
  renderShareCardBlob,
} from './ui/shareCard';
import {
  clearLegacyLlmConfig,
  loadCustomRules,
  saveCustomRules,
} from './ui/storage';
import { getResolvedTheme, initThemeToggle } from './ui/theme';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required element: #${id}`);
  }
  return el as T;
}

const languageToggle = getEl<HTMLDivElement>('language-toggle');
const themeToggle = getEl<HTMLButtonElement>('theme-toggle');
const modeTabs = getEl<HTMLDivElement>('mode-tabs');
const modePanel = getEl<HTMLDivElement>('mode-panel');
const modeTabButtons = [...modeTabs.querySelectorAll<HTMLButtonElement>('[role="tab"][data-mode]')];
const sourceInput = getEl<HTMLTextAreaElement>('source-input');
const resultOutput = getEl<HTMLDivElement>('result-output');
const outputStats = getEl<HTMLSpanElement>('output-stats');
const clearBtn = getEl<HTMLButtonElement>('clear-btn');
const rerollBtn = getEl<HTMLButtonElement>('reroll-btn');
const copyBtn = getEl<HTMLButtonElement>('copy-btn');
const shareBtn = getEl<HTMLButtonElement>('share-btn');
const shareMenu = getEl<HTMLDivElement>('share-menu');
const shareStatus = getEl<HTMLParagraphElement>('share-status');
const shareTextBtn = getEl<HTMLButtonElement>('share-text-btn');
const shareImageBtn = getEl<HTMLButtonElement>('share-image-btn');
const shareCopyImageBtn = getEl<HTMLButtonElement>('share-copy-image-btn');
const shareSaveBtn = getEl<HTMLButtonElement>('share-save-btn');
const dictDrawers = getEl<HTMLDivElement>('dict-drawers');
const dictCount = getEl<HTMLSpanElement>('dict-count');
const customRuleForm = getEl<HTMLFormElement>('custom-rule-form');
const ruleKeywordInput = getEl<HTMLInputElement>('rule-keyword');
const ruleEmojiInput = getEl<HTMLInputElement>('rule-emoji');
const customRuleEmpty = getEl<HTMLParagraphElement>('custom-rule-empty');
const customRuleList = getEl<HTMLUListElement>('custom-rule-list');
const liveAnnouncer = getEl<HTMLDivElement>('live-announcer');

type AppMode = 'generate' | 'remove';

const state: {
  mode: AppMode;
  language: Language;
  seed: number;
  customRules: CustomRule[];
  currentOutput: string;
} = {
  mode: 'generate',
  language: loadLanguage(),
  seed: 42026,
  customRules: loadCustomRules(),
  currentOutput: '',
};

let copyResetTimer: number | null = null;
let shareResetTimer: number | null = null;
let pendingFocusTarget: 'first' | 'last' | null = null;
let preparedShareImage: { key: string; file: File } | null = null;

const supportsPopover = 'popover' in HTMLElement.prototype;
const supportsCommand = 'commandForElement' in HTMLButtonElement.prototype;
const supportsAnchorPositioning =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('position-area: block-end');

const shareMenuItems = [
  shareTextBtn,
  shareImageBtn,
  shareCopyImageBtn,
  shareSaveBtn,
];

function safeCanShare(data: ShareData): boolean {
  if (typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return navigator.canShare(data);
  } catch {
    return false;
  }
}

const hasShare = typeof navigator.share === 'function';
const isMobileDevice = isMobileShareDevice();
const canShareText =
  hasShare &&
  isMobileDevice &&
  (typeof navigator.canShare !== 'function' || safeCanShare({ text: 'a' }));
const canShareImageFile =
  hasShare &&
  isMobileDevice &&
  typeof navigator.canShare === 'function' &&
  typeof File !== 'undefined' &&
  safeCanShare({
    files: [new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'share.png', { type: 'image/png' })],
  });
const canCopyImage =
  Boolean(navigator.clipboard) &&
  typeof navigator.clipboard.write === 'function' &&
  typeof ClipboardItem !== 'undefined' &&
  (typeof ClipboardItem.supports !== 'function' || ClipboardItem.supports('image/png'));

function getVisibleShareItems(): HTMLButtonElement[] {
  return shareMenuItems.filter((item) => !item.hidden && !item.disabled);
}

function isShareMenuOpen(): boolean {
  return supportsPopover ? shareMenu.matches(':popover-open') : !shareMenu.hidden;
}

function clearShareFeedback(): void {
  if (shareResetTimer !== null) {
    window.clearTimeout(shareResetTimer);
    shareResetTimer = null;
  }
  shareStatus.hidden = true;
  shareStatus.textContent = '';
  delete shareStatus.dataset.kind;
}

function showShareFeedback(message: string, kind: 'ok' | 'error'): void {
  if (shareResetTimer !== null) {
    window.clearTimeout(shareResetTimer);
  }
  shareStatus.textContent = message;
  shareStatus.dataset.kind = kind;
  shareStatus.hidden = false;
  announce(message);
  shareResetTimer = window.setTimeout(() => {
    shareStatus.hidden = true;
    shareStatus.textContent = '';
    delete shareStatus.dataset.kind;
    shareResetTimer = null;
  }, 3000);
}

function positionShareMenuFallback(): void {
  if (supportsAnchorPositioning || !isShareMenuOpen()) {
    return;
  }
  const margin = 8;
  const gap = 6;
  const triggerRect = shareBtn.getBoundingClientRect();
  const menuRect = shareMenu.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = triggerRect.right - menuRect.width;
  if (left < margin) {
    left = triggerRect.left;
  }
  left = Math.max(margin, Math.min(left, vw - menuRect.width - margin));

  let top = triggerRect.bottom + gap;
  if (top + menuRect.height > vh - margin) {
    const above = triggerRect.top - menuRect.height - gap;
    if (above >= margin) {
      top = above;
    } else {
      top = Math.max(margin, Math.min(top, vh - menuRect.height - margin));
    }
  }

  shareMenu.style.left = `${Math.round(left)}px`;
  shareMenu.style.top = `${Math.round(top)}px`;
}

function openShareMenuFromScript(): void {
  if (shareBtn.disabled || isShareMenuOpen()) {
    return;
  }
  if (supportsPopover) {
    try {
      (shareMenu as HTMLElement & { showPopover: (options?: { source?: HTMLElement }) => void }).showPopover({
        source: shareBtn,
      });
    } catch {
      shareMenu.showPopover();
    }
    return;
  }
  shareMenu.hidden = false;
  shareBtn.setAttribute('aria-expanded', 'true');
  clearShareFeedback();
  positionShareMenuFallback();
  focusPendingShareItem();
}

function closeShareMenu(restoreFocus: boolean): void {
  pendingFocusTarget = null;
  if (!isShareMenuOpen()) {
    shareBtn.setAttribute('aria-expanded', 'false');
    return;
  }
  if (supportsPopover) {
    shareMenu.hidePopover();
  } else {
    shareMenu.hidden = true;
    shareBtn.setAttribute('aria-expanded', 'false');
  }
  if (restoreFocus && !shareBtn.disabled) {
    shareBtn.focus({ preventScroll: true });
  }
}

function focusPendingShareItem(): void {
  const items = getVisibleShareItems();
  const targetMode = pendingFocusTarget;
  pendingFocusTarget = null;
  if (items.length === 0) {
    return;
  }
  const target = targetMode === 'last' ? items[items.length - 1] : items[0];
  target.focus({ preventScroll: true });
}

function syncOutputShareState(): void {
  preparedShareImage = null;
  clearShareFeedback();
  const hasOutput = state.currentOutput.trim().length > 0;
  shareBtn.disabled = !hasOutput;
  if (!hasOutput) {
    closeShareMenu(false);
  }
}

function getShareCardOptions(): { theme: 'dark' | 'light'; fontFamily: string } {
  return {
    theme: getResolvedTheme(),
    fontFamily: window.getComputedStyle(resultOutput).fontFamily,
  };
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function announce(message: string): void {
  liveAnnouncer.textContent = '';
  window.setTimeout(() => {
    liveAnnouncer.textContent = message;
  }, 20);
}

function syncModeUi(): void {
  const copy = UI_COPY[state.language];
  const isRemove = state.mode === 'remove';
  const activeTab = modeTabButtons.find((button) => button.dataset.mode === state.mode);
  modeTabButtons.forEach((button) => {
    const selected = button.dataset.mode === state.mode;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  if (activeTab) {
    modePanel.setAttribute('aria-labelledby', activeTab.id);
  }
  rerollBtn.hidden = isRemove;
  dictDrawers.hidden = isRemove;
  sourceInput.placeholder = isRemove ? copy.removeInputPlaceholder : copy.inputPlaceholder;
  resultOutput.dataset.placeholder = isRemove ? copy.removeOutputEmpty : copy.outputEmpty;
}

function setMode(nextMode: AppMode): void {
  if (state.mode === nextMode) {
    return;
  }
  closeShareMenu(false);
  state.mode = nextMode;
  syncModeUi();
  renderOutput();
}

function renderOutput(): void {
  if (state.mode === 'remove') {
    const result = removeEmojipasta(sourceInput.value, { language: state.language });
    state.currentOutput = result.text;
    sourceInput.lang = state.language;
    resultOutput.lang = result.text ? detectLanguage(result.text) : state.language;
    resultOutput.textContent = result.text;
    outputStats.textContent = UI_COPY[state.language].removeStats(
      result.charCount,
      result.removedCount
    );
    syncOutputShareState();
    return;
  }

  const result = transformText(sourceInput.value, {
    language: state.language,
    seed: state.seed,
    customRules: state.customRules,
  });

  state.currentOutput = result.text;
  // `lang` picks Korean or Japanese glyph shapes for the same kanji.
  sourceInput.lang = state.language;
  resultOutput.lang = result.stats.detectedLanguage;
  resultOutput.textContent = result.text;
  outputStats.textContent = UI_COPY[state.language].stats(
    result.stats.charCount,
    result.stats.emojiCount
  );
  syncOutputShareState();
}

function renderCustomRules(): void {
  const copy = UI_COPY[state.language];
  customRuleList.textContent = '';
  dictCount.textContent =
    state.customRules.length > 0 ? copy.ruleCount(state.customRules.length) : '';
  customRuleEmpty.hidden = state.customRules.length > 0;

  state.customRules.forEach((rule) => {
    const li = document.createElement('li');
    li.className = 'rule-item';

    const label = document.createElement('span');
    label.textContent = `${rule.keyword} → ${rule.emoji}`;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'rule-delete-btn';
    delBtn.textContent = '×';
    delBtn.setAttribute('aria-label', copy.deleteRule(rule.keyword));
    delBtn.addEventListener('click', () => {
      state.customRules = state.customRules.filter((item) => item.id !== rule.id);
      saveCustomRules(state.customRules);
      renderCustomRules();
      renderOutput();
      announce(copy.ruleDeleted(rule.keyword));
    });

    li.append(label, delBtn);
    customRuleList.append(li);
  });
}

async function copyResult(): Promise<void> {
  const text = state.currentOutput;
  if (!text) {
    return;
  }

  let copied = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch {
    copied = false;
  }

  if (!copied) {
    const temp = document.createElement('textarea');
    temp.value = text;
    temp.setAttribute('readonly', '');
    temp.style.position = 'fixed';
    temp.style.opacity = '0';
    document.body.append(temp);
    temp.select();
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    temp.remove();
  }

  const copy = UI_COPY[state.language];
  if (copied) {
    copyBtn.textContent = copy.copied;
    announce(copy.copyDone);
    if (copyResetTimer !== null) {
      window.clearTimeout(copyResetTimer);
    }
    copyResetTimer = window.setTimeout(() => {
      copyBtn.textContent = UI_COPY[state.language].copy;
      copyResetTimer = null;
    }, 1800);
  } else {
    announce(copy.copyFailed);
  }
}

async function handleShareText(): Promise<void> {
  const text = state.currentOutput;
  if (!text.trim() || typeof navigator.share !== 'function') {
    return;
  }
  closeShareMenu(true);
  try {
    await navigator.share({ text });
  } catch (error) {
    if (!isAbortError(error)) {
      showShareFeedback(UI_COPY[state.language].shareTextFailed, 'error');
    }
  }
}

async function handleShareImage(): Promise<void> {
  const text = state.currentOutput;
  if (!text.trim() || typeof navigator.share !== 'function') {
    return;
  }
  closeShareMenu(true);
  const copy = UI_COPY[state.language];
  const options = getShareCardOptions();
  const cacheKey = `${options.theme}\0${options.fontFamily}\0${text}`;

  let file: File;
  if (preparedShareImage?.key === cacheKey) {
    file = preparedShareImage.file;
  } else {
    try {
      const blob = await renderShareCardBlob(text, options);
      file = new File([blob], buildShareFilename(), { type: 'image/png' });
      preparedShareImage = { key: cacheKey, file };
    } catch {
      showShareFeedback(copy.shareImageFailed, 'error');
      return;
    }
  }

  if (!safeCanShare({ files: [file] })) {
    showShareFeedback(copy.shareImageFailed, 'error');
    return;
  }

  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    if (isAbortError(error)) {
      return;
    }
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      showShareFeedback(copy.shareImageRetry, 'error');
      return;
    }
    showShareFeedback(copy.shareImageFailed, 'error');
  }
}

async function handleSaveShareImage(): Promise<void> {
  const text = state.currentOutput;
  if (!text.trim()) {
    return;
  }
  closeShareMenu(true);
  const copy = UI_COPY[state.language];
  try {
    const blob = await renderShareCardBlob(text, getShareCardOptions());
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildShareFilename();
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  } catch {
    showShareFeedback(copy.shareFailed, 'error');
  }
}

async function handleCopyShareImage(): Promise<void> {
  const text = state.currentOutput;
  if (!text.trim()) {
    return;
  }
  closeShareMenu(true);
  const copy = UI_COPY[state.language];

  if (!canCopyImage) {
    showShareFeedback(copy.shareCopyUnsupported, 'error');
    return;
  }

  // Start rendering synchronously inside the click gesture for Safari and Chromium.
  const blobPromise = renderShareCardBlob(text, getShareCardOptions());
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
    showShareFeedback(copy.shareImageCopied, 'ok');
    return;
  } catch (error) {
    if (!(error instanceof TypeError)) {
      showShareFeedback(copy.shareCopyFailed, 'error');
      return;
    }
  }

  try {
    const blob = await blobPromise;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    showShareFeedback(copy.shareImageCopied, 'ok');
  } catch {
    showShareFeedback(copy.shareCopyFailed, 'error');
  }
}

clearLegacyLlmConfig();
initThemeToggle(themeToggle, () => {
  preparedShareImage = null;
  clearShareFeedback();
});

const shareVisibility = getShareMenuVisibility({
  hasShare,
  isMobileDevice,
  canShareText,
  canShareImageFile,
  canCopyImage,
});
shareTextBtn.hidden = !shareVisibility.showTextShare;
shareImageBtn.hidden = !shareVisibility.showImageShare;
shareCopyImageBtn.hidden = !shareVisibility.showCopyImage;

if (supportsPopover && !supportsCommand) {
  shareBtn.setAttribute('popovertarget', 'share-menu');
} else if (!supportsPopover) {
  shareMenu.hidden = true;
}

shareBtn.addEventListener('click', () => {
  if (!supportsPopover) {
    if (isShareMenuOpen()) {
      closeShareMenu(false);
    } else {
      openShareMenuFromScript();
    }
  }
});

shareBtn.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && !isShareMenuOpen()) {
    pendingFocusTarget = 'first';
    return;
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (isShareMenuOpen()) {
      const first = getVisibleShareItems()[0];
      first?.focus({ preventScroll: true });
    } else {
      pendingFocusTarget = 'first';
      openShareMenuFromScript();
    }
    return;
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    if (isShareMenuOpen()) {
      const items = getVisibleShareItems();
      items[items.length - 1]?.focus({ preventScroll: true });
    } else {
      pendingFocusTarget = 'last';
      openShareMenuFromScript();
    }
    return;
  }
  if (event.key === 'Escape' && isShareMenuOpen()) {
    event.preventDefault();
    closeShareMenu(true);
  }
});

shareMenu.addEventListener('toggle', (event) => {
  const open =
    'newState' in event
      ? (event as ToggleEvent).newState === 'open'
      : shareMenu.matches(':popover-open');
  shareBtn.setAttribute('aria-expanded', String(open));
  if (open) {
    clearShareFeedback();
    positionShareMenuFallback();
    focusPendingShareItem();
  } else {
    pendingFocusTarget = null;
  }
});

shareMenu.addEventListener('keydown', (event) => {
  const items = getVisibleShareItems();
  if (event.key === 'Escape') {
    event.preventDefault();
    closeShareMenu(true);
    return;
  }
  if (event.key === 'Tab') {
    if (supportsPopover) {
      shareMenu.hidePopover();
    } else {
      shareMenu.hidden = true;
      shareBtn.setAttribute('aria-expanded', 'false');
    }
    pendingFocusTarget = null;
    shareBtn.focus({ preventScroll: true });
    return;
  }
  if (items.length === 0) {
    return;
  }
  const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
  let targetIndex = -1;
  if (event.key === 'ArrowDown') {
    targetIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
  } else if (event.key === 'ArrowUp') {
    targetIndex = currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
  } else if (event.key === 'Home') {
    targetIndex = 0;
  } else if (event.key === 'End') {
    targetIndex = items.length - 1;
  }
  if (targetIndex < 0) {
    return;
  }
  event.preventDefault();
  items[targetIndex].focus({ preventScroll: true });
});

shareTextBtn.addEventListener('click', () => {
  void handleShareText();
});

shareImageBtn.addEventListener('click', () => {
  void handleShareImage();
});

shareCopyImageBtn.addEventListener('click', () => {
  void handleCopyShareImage();
});

shareSaveBtn.addEventListener('click', () => {
  void handleSaveShareImage();
});

document.addEventListener('focusin', (event) => {
  if (!isShareMenuOpen()) {
    return;
  }
  const target = event.target as Node | null;
  if (target && (shareMenu.contains(target) || shareBtn.contains(target))) {
    return;
  }
  closeShareMenu(false);
});

if (!supportsPopover) {
  document.addEventListener('click', (event) => {
    if (!isShareMenuOpen()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && (shareMenu.contains(target) || shareBtn.contains(target))) {
      return;
    }
    closeShareMenu(false);
  });
}

if (!supportsAnchorPositioning) {
  window.addEventListener('resize', () => {
    positionShareMenuFallback();
  });
  window.addEventListener(
    'scroll',
    () => {
      positionShareMenuFallback();
    },
    { passive: true }
  );
}

modeTabButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const nextMode: AppMode = button.dataset.mode === 'remove' ? 'remove' : 'generate';
    setMode(nextMode);
  });
});

modeTabs.addEventListener('keydown', (event) => {
  const currentIndex = modeTabButtons.findIndex((button) => button.dataset.mode === state.mode);
  if (currentIndex < 0) {
    return;
  }
  let targetIndex = -1;
  if (event.key === 'ArrowRight') {
    targetIndex = (currentIndex + 1) % modeTabButtons.length;
  } else if (event.key === 'ArrowLeft') {
    targetIndex = (currentIndex - 1 + modeTabButtons.length) % modeTabButtons.length;
  } else if (event.key === 'Home') {
    targetIndex = 0;
  } else if (event.key === 'End') {
    targetIndex = modeTabButtons.length - 1;
  }
  if (targetIndex < 0) {
    return;
  }
  event.preventDefault();
  const target = modeTabButtons[targetIndex];
  target.focus();
  setMode(target.dataset.mode === 'remove' ? 'remove' : 'generate');
});

sourceInput.addEventListener('input', () => {
  renderOutput();
});

clearBtn.addEventListener('click', () => {
  sourceInput.value = '';
  renderOutput();
  sourceInput.focus();
});

rerollBtn.addEventListener('click', () => {
  state.seed = createRandomSeed();
  renderOutput();
  announce(UI_COPY[state.language].rerolled);
});

copyBtn.addEventListener('click', () => {
  void copyResult();
});

// An input with a custom error blocks every submit until the error is cleared.
ruleEmojiInput.addEventListener('input', () => {
  ruleEmojiInput.setCustomValidity('');
});

customRuleForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const keyword = ruleKeywordInput.value.trim();
  const emoji = ruleEmojiInput.value.trim();
  if (!keyword || !emoji) {
    return;
  }
  if (!isEmojiOnly(emoji)) {
    ruleEmojiInput.setCustomValidity(UI_COPY[state.language].emojiOnly);
    ruleEmojiInput.reportValidity();
    return;
  }

  const existingIndex = state.customRules.findIndex(
    (item) => item.keyword === keyword
  );
  if (existingIndex >= 0) {
    state.customRules = state.customRules.map((item, idx) =>
      idx === existingIndex ? { ...item, emoji } : item
    );
  } else {
    state.customRules = [
      ...state.customRules,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, keyword, emoji },
    ];
  }

  saveCustomRules(state.customRules);
  ruleKeywordInput.value = '';
  ruleEmojiInput.value = '';
  ruleKeywordInput.focus();
  renderCustomRules();
  renderOutput();
  announce(UI_COPY[state.language].ruleAdded(keyword));
});

initLanguageToggle(languageToggle, state.language, (language) => {
  state.language = language;
  if (copyResetTimer !== null) {
    window.clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
  preparedShareImage = null;
  clearShareFeedback();
  // The last announcement and the last hint were in the other language.
  liveAnnouncer.textContent = '';
  ruleEmojiInput.setCustomValidity('');
  renderCustomRules();
  syncModeUi();
  renderOutput();
});
