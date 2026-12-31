/**
 * @file src/ui/storage.ts
 * @brief Safe localStorage persistence for custom emoji rules.
 */
import type { CustomRule } from '../engine/types';

const CUSTOM_RULES_KEY = 'emojipasta-kr:custom-rules';
const LEGACY_LLM_CONFIG_KEY = 'emojipasta-kr:llm-config';

export function loadCustomRules(): CustomRule[] {
  try {
    const raw = localStorage.getItem(CUSTOM_RULES_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is CustomRule =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as CustomRule).id === 'string' &&
        typeof (item as CustomRule).keyword === 'string' &&
        typeof (item as CustomRule).emoji === 'string'
    );
  } catch {
    return [];
  }
}

export function saveCustomRules(rules: readonly CustomRule[]): void {
  try {
    localStorage.setItem(CUSTOM_RULES_KEY, JSON.stringify(rules));
  } catch {
    // Ignore quota/privacy-mode errors gracefully.
  }
}

export function clearLegacyLlmConfig(): void {
  try {
    localStorage.removeItem(LEGACY_LLM_CONFIG_KEY);
  } catch {
    // Ignore storage errors gracefully.
  }
}
