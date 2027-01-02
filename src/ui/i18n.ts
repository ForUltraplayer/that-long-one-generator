// @file src/ui/i18n.ts
// @brief Korean and Japanese UI copy, initial language choice, and the header toggle that sets both UI and conversion language.
import type { Language } from '../engine/types';

const STORAGE_KEY = 'emojipasta-kr:language';

const KO_COPY = {
  title: '그 긴거 제네레이터 | 한국어 · 일본어 이모지 밈 변환기',
  brand: '그 긴거 제네레이터',
  mode: '모드',
  modeGenerate: '생성',
  modeRemove: '제거',
  language: '언어',
  toDark: '다크 모드로 전환',
  toLight: '라이트 모드로 전환',
  input: '원문',
  inputPlaceholder: '문장을 입력하거나 붙여넣으세요',
  removeInputPlaceholder: '이모지 문장을 붙여넣으세요',
  clear: '지우기',
  output: '결과',
  outputRegion: '변환 결과',
  outputEmpty: '변환 결과가 여기에 표시됩니다',
  removeOutputEmpty: '제거 결과가 여기에 표시됩니다',
  reroll: '다시 섞기',
  copy: '복사',
  copied: '복사됨',
  share: '공유',
  shareText: '텍스트 공유',
  shareImage: '이미지 공유',
  shareCopyImage: '이미지 복사',
  shareSaveImage: '이미지 저장',
  shareImageCopied: '이미지 복사됨',
  shareFailed: '공유 실패',
  shareTextFailed: '공유 실패 · 복사를 이용하세요',
  shareImageFailed: '이미지 공유 실패 · 이미지 저장을 이용하세요',
  shareImageRetry: '이미지 준비됨 · 다시 누르세요',
  shareCopyFailed: '이미지 복사 실패 · 이미지 저장을 이용하세요',
  shareCopyUnsupported: '이미지 복사 미지원',
  dict: '내 사전',
  word: '단어',
  emoji: '이모지',
  wordPlaceholder: '예: 야근',
  emojiPlaceholder: '예: 💀🔥',
  emojiOnly: '이모지만 입력하세요',
  add: '추가',
  noRules: '등록된 규칙이 없습니다',
  offline: 'AI(LLM)로 생성하지 않습니다 · 오프라인 동작 · 외부 전송 없음',
  footerLinks: '라이선스 및 저장소',
  notices: '오픈소스 라이선스 고지',
  rerolled: '새 조합으로 다시 섞었습니다.',
  copyDone: '변환 결과를 복사했습니다.',
  copyFailed: '복사에 실패했습니다. 결과 영역에서 직접 선택해 복사하세요.',
  stats: (chars: number, emojis: number) => `${chars}자 · 이모지 ${emojis}개`,
  removeStats: (chars: number, removed: number) => `${chars}자 · 이모지 ${removed}개 제거`,
  ruleCount: (count: number) => `${count}개`,
  deleteRule: (keyword: string) => `${keyword} 규칙 삭제`,
  ruleDeleted: (keyword: string) => `${keyword} 규칙을 삭제했습니다.`,
  ruleAdded: (keyword: string) => `${keyword} 규칙을 추가했습니다.`,
};

export type UiCopy = typeof KO_COPY;

const JA_COPY: UiCopy = {
  title: '例の長いやつ | 日本語・韓国語の絵文字ミーム変換',
  brand: '例の長いやつ',
  mode: 'モード',
  modeGenerate: '生成',
  modeRemove: '除去',
  language: '言語',
  toDark: 'ダークモードに切り替え',
  toLight: 'ライトモードに切り替え',
  input: '原文',
  inputPlaceholder: '文章を入力・貼り付け',
  removeInputPlaceholder: '絵文字入りの文章を貼り付け',
  clear: '消去',
  output: '結果',
  outputRegion: '変換結果',
  outputEmpty: '変換結果がここに表示されます',
  removeOutputEmpty: '除去結果がここに表示されます',
  reroll: 'シャッフル',
  copy: 'コピー',
  copied: 'コピー済み',
  share: '共有',
  shareText: 'テキストを共有',
  shareImage: '画像を共有',
  shareCopyImage: '画像をコピー',
  shareSaveImage: '画像を保存',
  shareImageCopied: '画像をコピーしました',
  shareFailed: '共有に失敗しました',
  shareTextFailed: '共有に失敗しました · コピーをご利用ください',
  shareImageFailed: '画像共有に失敗しました · 画像を保存をご利用ください',
  shareImageRetry: '画像を準備しました · もう一度押してください',
  shareCopyFailed: '画像コピーに失敗しました · 画像を保存をご利用ください',
  shareCopyUnsupported: '画像コピー非対応',
  dict: 'マイ辞書',
  word: '単語',
  emoji: '絵文字',
  wordPlaceholder: '例: 残業',
  emojiPlaceholder: '例: 💀🔥',
  emojiOnly: '絵文字だけを入力してください',
  add: '追加',
  noRules: '登録されたルールはありません',
  offline: 'AI(LLM)不使用 · オフライン動作 · 外部送信なし',
  footerLinks: 'ライセンスとリポジトリ',
  notices: 'オープンソースライセンス',
  rerolled: '新しい組み合わせでシャッフルしました。',
  copyDone: '変換結果をコピーしました。',
  copyFailed: 'コピーできませんでした。結果欄を直接選択してコピーしてください。',
  stats: (chars, emojis) => `${chars}文字 · 絵文字${emojis}個`,
  removeStats: (chars, removed) => `${chars}文字 · 絵文字${removed}個除去`,
  ruleCount: (count) => `${count}件`,
  deleteRule: (keyword) => `${keyword} のルールを削除`,
  ruleDeleted: (keyword) => `${keyword} のルールを削除しました。`,
  ruleAdded: (keyword) => `${keyword} のルールを追加しました。`,
};

export const UI_COPY: Readonly<Record<Language, UiCopy>> = { ko: KO_COPY, ja: JA_COPY };

/** First supported language in the browser's preference order, or Korean. */
export function pickLanguage(stored: string | null, preferred: readonly string[]): Language {
  if (stored === 'ko' || stored === 'ja') {
    return stored;
  }
  return (
    preferred
      .map((tag) => tag.toLowerCase().split('-')[0])
      .find((tag): tag is Language => tag === 'ko' || tag === 'ja') ?? 'ko'
  );
}

export function loadLanguage(): Language {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked; the browser preference still applies.
  }
  return pickLanguage(stored, navigator.languages);
}

/** Fills every `data-i18n*` element. Attribute and text keys come from the markup. */
export function applyUiCopy(language: Language): void {
  const copy: Readonly<Record<string, unknown>> = UI_COPY[language];
  const fill = (attribute: string, write: (el: HTMLElement, text: string) => void): void => {
    document.querySelectorAll<HTMLElement>(`[${attribute}]`).forEach((el) => {
      write(el, String(copy[el.getAttribute(attribute) ?? '']));
    });
  };
  document.documentElement.lang = language;
  document.title = UI_COPY[language].title;
  fill('data-i18n', (el, text) => {
    el.textContent = text;
  });
  fill('data-i18n-label', (el, text) => el.setAttribute('aria-label', text));
  fill('data-i18n-placeholder', (el, text) => el.setAttribute('placeholder', text));
  fill('data-i18n-empty', (el, text) => {
    el.dataset.placeholder = text;
  });
}

/**
 * Wires the two header buttons. One choice sets the UI language and the conversion language together.
 */
export function initLanguageToggle(
  group: HTMLElement,
  initial: Language,
  onChange: (language: Language) => void
): void {
  const buttons = [...group.querySelectorAll<HTMLButtonElement>('button[data-language]')];
  const select = (language: Language): void => {
    buttons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.language === language));
    });
    applyUiCopy(language);
    onChange(language);
  };
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const language = pickLanguage(button.dataset.language ?? null, []);
      try {
        localStorage.setItem(STORAGE_KEY, language);
      } catch {
        // Proceed even if storage is blocked.
      }
      select(language);
    });
  });
  select(initial);
}
