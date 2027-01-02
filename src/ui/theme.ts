/**
 * @file src/ui/theme.ts
 * @brief Two-state color-scheme toggle backed by `<meta name="color-scheme">` and localStorage.
 */

const STORAGE_KEY = 'color-scheme';

function getMetaTag(): HTMLMetaElement | null {
  return document.querySelector('meta[name="color-scheme"]');
}

function getSystemScheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredScheme(): 'light' | 'dark' | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === 'light' || raw === 'dark' ? raw : null;
  } catch {
    return null;
  }
}

function readMetaScheme(): 'light' | 'dark' | null {
  const content = getMetaTag()?.content.trim();
  return content === 'light' || content === 'dark' ? content : null;
}

function applySchemeToMeta(scheme: 'light' | 'dark' | null): void {
  const meta = getMetaTag();
  if (!meta) {
    return;
  }
  meta.content = scheme ?? 'light dark';
}

/**
 * Initializes the header theme toggle button and cross-tab storage synchronization.
 */
export function initThemeToggle(
  button: HTMLButtonElement,
  onChange?: (theme: 'light' | 'dark') => void
): void {
  const initial = readStoredScheme();
  applySchemeToMeta(initial);

  button.addEventListener('click', () => {
    const system = getSystemScheme();
    const currentRendered = getResolvedTheme();
    const target: 'light' | 'dark' = currentRendered === 'dark' ? 'light' : 'dark';
    const nextStored = target === system ? null : target;

    try {
      if (nextStored === null) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, nextStored);
      }
    } catch {
      // Proceed even if storage is blocked.
    }

    applySchemeToMeta(nextStored);
    onChange?.(getResolvedTheme());
  });

  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) {
      return;
    }
    const next =
      event.newValue === 'light' || event.newValue === 'dark'
        ? event.newValue
        : null;
    applySchemeToMeta(next);
    onChange?.(getResolvedTheme());
  });
}

/** Returns the active light or dark theme from the document meta tag, falling back to system preference in auto mode. */
export function getResolvedTheme(): 'light' | 'dark' {
  return readMetaScheme() ?? getSystemScheme();
}
