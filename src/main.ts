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
  clearLegacyLlmConfig,
  loadCustomRules,
  saveCustomRules,
} from './ui/storage';
import { initThemeToggle } from './ui/theme';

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

clearLegacyLlmConfig();
initThemeToggle(themeToggle);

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
  // The last announcement and the last hint were in the other language.
  liveAnnouncer.textContent = '';
  ruleEmojiInput.setCustomValidity('');
  renderCustomRules();
  syncModeUi();
  renderOutput();
});
