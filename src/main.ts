/**
 * @file src/main.ts
 * @brief Application entry point wiring the zero-config auto-mode meme engine, studio UI, storage, and optional LLM client.
 */
import './styles/main.css';
import { countTextStats } from './engine/koreanMorph';
import { LLM_PRESETS, transformWithLlm, type LlmConfig, type LlmPresetId } from './engine/llmClient';
import { createRandomSeed } from './engine/prng';
import { transformText } from './engine/transformer';
import type { CustomRule } from './engine/types';
import {
  hasConfiguredLlm,
  loadCustomRules,
  loadLlmConfig,
  saveCustomRules,
  saveLlmConfig,
} from './ui/storage';
import { initThemeToggle } from './ui/theme';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required element: #${id}`);
  }
  return el as T;
}

const themeToggle = getEl<HTMLButtonElement>('theme-toggle');
const sourceInput = getEl<HTMLTextAreaElement>('source-input');
const resultOutput = getEl<HTMLDivElement>('result-output');
const outputStats = getEl<HTMLSpanElement>('output-stats');
const clearBtn = getEl<HTMLButtonElement>('clear-btn');
const rerollBtn = getEl<HTMLButtonElement>('reroll-btn');
const copyBtn = getEl<HTMLButtonElement>('copy-btn');
const quickLlmBtn = getEl<HTMLButtonElement>('quick-llm-btn');
const quickLlmCancelBtn = getEl<HTMLButtonElement>('quick-llm-cancel-btn');
const quickLlmStatus = getEl<HTMLParagraphElement>('quick-llm-status');
const dictCount = getEl<HTMLSpanElement>('dict-count');
const customRuleForm = getEl<HTMLFormElement>('custom-rule-form');
const ruleKeywordInput = getEl<HTMLInputElement>('rule-keyword');
const ruleEmojiInput = getEl<HTMLInputElement>('rule-emoji');
const customRuleEmpty = getEl<HTMLParagraphElement>('custom-rule-empty');
const customRuleList = getEl<HTMLUListElement>('custom-rule-list');
const llmUrlInput = getEl<HTMLInputElement>('llm-url');
const llmModelInput = getEl<HTMLInputElement>('llm-model');
const llmKeyInput = getEl<HTMLInputElement>('llm-key');
const llmRunBtn = getEl<HTMLButtonElement>('llm-run-btn');
const llmCancelBtn = getEl<HTMLButtonElement>('llm-cancel-btn');
const llmError = getEl<HTMLParagraphElement>('llm-error');
const liveAnnouncer = getEl<HTMLDivElement>('live-announcer');

const llmPresetRadios = Array.from(
  document.querySelectorAll<HTMLInputElement>('input[name="llm-preset"]')
);

const state: {
  seed: number;
  customRules: CustomRule[];
  llmConfig: LlmConfig;
  llmConfigured: boolean;
  currentOutput: string;
} = {
  seed: 42026,
  customRules: loadCustomRules(),
  llmConfig: loadLlmConfig(),
  llmConfigured: hasConfiguredLlm(),
  currentOutput: '',
};

let copyResetTimer: number | null = null;
let llmAbortController: AbortController | null = null;

function announce(message: string): void {
  liveAnnouncer.textContent = '';
  window.setTimeout(() => {
    liveAnnouncer.textContent = message;
  }, 20);
}

function updateStats(charCount: number, emojiCount: number): void {
  outputStats.textContent = `${charCount}자 · 이모지 ${emojiCount}개`;
}

function renderOutput(): void {
  const result = transformText(sourceInput.value, {
    seed: state.seed,
    customRules: state.customRules,
  });

  state.currentOutput = result.text;
  resultOutput.textContent = result.text;
  updateStats(result.stats.charCount, result.stats.emojiCount);
}

function renderCustomRules(): void {
  customRuleList.textContent = '';
  dictCount.textContent =
    state.customRules.length > 0 ? `${state.customRules.length}개` : '';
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
    delBtn.setAttribute('aria-label', `${rule.keyword} 규칙 삭제`);
    delBtn.addEventListener('click', () => {
      state.customRules = state.customRules.filter((item) => item.id !== rule.id);
      saveCustomRules(state.customRules);
      renderCustomRules();
      renderOutput();
      announce(`${rule.keyword} 규칙을 삭제했습니다.`);
    });

    li.append(label, delBtn);
    customRuleList.append(li);
  });
}

function syncLlmInputs(): void {
  llmPresetRadios.forEach((radio) => {
    radio.checked = radio.value === state.llmConfig.preset;
  });
  llmUrlInput.value = state.llmConfig.baseUrl;
  llmModelInput.value = state.llmConfig.model;
  llmKeyInput.value = state.llmConfig.apiKey;
}

function syncQuickLlmVisibility(): void {
  quickLlmBtn.hidden = !state.llmConfigured;
  if (!state.llmConfigured) {
    quickLlmCancelBtn.hidden = true;
  }
}

function setLlmBusy(busy: boolean): void {
  const label = busy ? '변환 중...' : 'AI 변환';
  for (const button of [llmRunBtn, quickLlmBtn]) {
    button.disabled = busy;
    button.textContent = label;
    button.setAttribute('aria-busy', String(busy));
  }
  llmCancelBtn.hidden = !busy;
  quickLlmCancelBtn.hidden = !busy || !state.llmConfigured;
}

function updateLlmConfigFromInputs(): void {
  state.llmConfig = {
    ...state.llmConfig,
    baseUrl: llmUrlInput.value.trim(),
    model: llmModelInput.value.trim(),
    apiKey: llmKeyInput.value,
  };
  state.llmConfigured = Boolean(state.llmConfig.baseUrl && state.llmConfig.model);
  saveLlmConfig(state.llmConfig);
  syncQuickLlmVisibility();
}

function setLlmError(message: string): void {
  const hidden = message.length === 0;
  llmError.textContent = message;
  llmError.hidden = hidden;
  quickLlmStatus.textContent = message;
  quickLlmStatus.hidden = hidden;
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

  if (copied) {
    copyBtn.textContent = '복사됨';
    announce('변환 결과를 복사했습니다.');
    if (copyResetTimer !== null) {
      window.clearTimeout(copyResetTimer);
    }
    copyResetTimer = window.setTimeout(() => {
      copyBtn.textContent = '복사';
      copyResetTimer = null;
    }, 1800);
  } else {
    announce('복사에 실패했습니다. 결과 영역에서 직접 선택해 복사하세요.');
  }
}

initThemeToggle(themeToggle);

sourceInput.addEventListener('input', () => {
  setLlmError('');
  renderOutput();
});

clearBtn.addEventListener('click', () => {
  sourceInput.value = '';
  setLlmError('');
  renderOutput();
  sourceInput.focus();
});

rerollBtn.addEventListener('click', () => {
  state.seed = createRandomSeed();
  setLlmError('');
  renderOutput();
  announce('새 조합으로 다시 섞었습니다.');
});

copyBtn.addEventListener('click', () => {
  void copyResult();
});

customRuleForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const keyword = ruleKeywordInput.value.trim();
  const emoji = ruleEmojiInput.value.trim();
  if (!keyword || !emoji) {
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
  announce(`${keyword} 규칙을 추가했습니다.`);
});

llmPresetRadios.forEach((radio) => {
  radio.addEventListener('change', () => {
    if (!radio.checked) {
      return;
    }
    const presetId = radio.value as LlmPresetId;
    const preset = LLM_PRESETS.find((item) => item.id === presetId);
    if (!preset) {
      return;
    }
    state.llmConfig = {
      ...state.llmConfig,
      preset: presetId,
      baseUrl: preset.id === 'custom' ? state.llmConfig.baseUrl : preset.baseUrl,
      model: preset.id === 'custom' ? state.llmConfig.model : preset.defaultModel,
    };
    state.llmConfigured = Boolean(state.llmConfig.baseUrl && state.llmConfig.model);
    saveLlmConfig(state.llmConfig);
    syncLlmInputs();
    syncQuickLlmVisibility();
    setLlmError('');
  });
});

llmUrlInput.addEventListener('input', updateLlmConfigFromInputs);
llmModelInput.addEventListener('input', updateLlmConfigFromInputs);
llmKeyInput.addEventListener('input', updateLlmConfigFromInputs);

async function runLlmTransform(): Promise<void> {
  updateLlmConfigFromInputs();
  setLlmError('');

  if (llmAbortController) {
    llmAbortController.abort();
  }
  const controller = new AbortController();
  llmAbortController = controller;
  setLlmBusy(true);

  try {
    const result = await transformWithLlm({
      input: sourceInput.value,
      config: state.llmConfig,
      signal: controller.signal,
    });
    state.currentOutput = result.text;
    resultOutput.textContent = result.text;
    const stats = countTextStats(result.text);
    updateStats(stats.charCount, stats.emojiCount);
    if (result.notice) {
      setLlmError(result.notice);
    }
    announce(result.fellBack ? result.notice ?? '오프라인 결과로 대체했습니다.' : 'AI 변환이 완료되었습니다.');
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'AI 변환 중 오류가 발생했습니다.';
    setLlmError(message);
  } finally {
    if (llmAbortController === controller) {
      llmAbortController = null;
    }
    setLlmBusy(false);
  }
}

function cancelLlmTransform(): void {
  llmAbortController?.abort();
}

llmRunBtn.addEventListener('click', () => {
  void runLlmTransform();
});

quickLlmBtn.addEventListener('click', () => {
  void runLlmTransform();
});

llmCancelBtn.addEventListener('click', cancelLlmTransform);
quickLlmCancelBtn.addEventListener('click', cancelLlmTransform);

renderCustomRules();
syncLlmInputs();
syncQuickLlmVisibility();
renderOutput();
