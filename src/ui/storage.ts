/**
 * @file src/ui/storage.ts
 * @brief Safe localStorage persistence for custom emoji rules and opt-in AI server settings.
 */
import { LLM_PRESETS, type LlmConfig } from '../engine/llmClient';
import type { CustomRule } from '../engine/types';

const CUSTOM_RULES_KEY = 'emojipasta-kr:custom-rules';
const LLM_CONFIG_KEY = 'emojipasta-kr:llm-config';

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

export function hasConfiguredLlm(): boolean {
  try {
    const raw = localStorage.getItem(LLM_CONFIG_KEY);
    if (!raw) {
      return false;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return false;
    }
    const candidate = parsed as Partial<LlmConfig>;
    return (
      typeof candidate.baseUrl === 'string' &&
      candidate.baseUrl.trim().length > 0 &&
      typeof candidate.model === 'string' &&
      candidate.model.trim().length > 0
    );
  } catch {
    return false;
  }
}

export function loadLlmConfig(): LlmConfig {
  const defaultPreset = LLM_PRESETS[0];
  const fallback: LlmConfig = {
    preset: defaultPreset.id,
    baseUrl: defaultPreset.baseUrl,
    model: defaultPreset.defaultModel,
    apiKey: '',
  };

  try {
    const raw = localStorage.getItem(LLM_CONFIG_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return fallback;
    }
    const candidate = parsed as Partial<LlmConfig>;
    const validPreset =
      candidate.preset === 'ollama' ||
      candidate.preset === 'lmstudio' ||
      candidate.preset === 'custom'
        ? candidate.preset
        : fallback.preset;

    return {
      preset: validPreset,
      baseUrl:
        typeof candidate.baseUrl === 'string' ? candidate.baseUrl : fallback.baseUrl,
      model: typeof candidate.model === 'string' ? candidate.model : fallback.model,
      apiKey: typeof candidate.apiKey === 'string' ? candidate.apiKey : '',
    };
  } catch {
    return fallback;
  }
}

export function saveLlmConfig(config: LlmConfig): void {
  try {
    localStorage.setItem(LLM_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors gracefully.
  }
}
