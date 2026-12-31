/**
 * @file src/main.ts
 * @brief Application entry point wiring the zero-config auto-mode meme engine, studio UI, and local custom-rule storage.
 */
import './styles/main.css';
import { createRandomSeed } from './engine/prng';
import { transformText } from './engine/transformer';
import type { CustomRule } from './engine/types';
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

const themeToggle = getEl<HTMLButtonElement>('theme-toggle');
const sourceInput = getEl<HTMLTextAreaElement>('source-input');
const resultOutput = getEl<HTMLDivElement>('result-output');
const outputStats = getEl<HTMLSpanElement>('output-stats');
const clearBtn = getEl<HTMLButtonElement>('clear-btn');
const rerollBtn = getEl<HTMLButtonElement>('reroll-btn');
const copyBtn = getEl<HTMLButtonElement>('copy-btn');
const dictCount = getEl<HTMLSpanElement>('dict-count');
const customRuleForm = getEl<HTMLFormElement>('custom-rule-form');
const ruleKeywordInput = getEl<HTMLInputElement>('rule-keyword');
const ruleEmojiInput = getEl<HTMLInputElement>('rule-emoji');
const customRuleEmpty = getEl<HTMLParagraphElement>('custom-rule-empty');
const customRuleList = getEl<HTMLUListElement>('custom-rule-list');
const liveAnnouncer = getEl<HTMLDivElement>('live-announcer');

const state: {
  seed: number;
  customRules: CustomRule[];
  currentOutput: string;
} = {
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

clearLegacyLlmConfig();
initThemeToggle(themeToggle);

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

renderCustomRules();
renderOutput();
