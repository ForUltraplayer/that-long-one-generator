// @file src/engine/addresses.ts
// @brief Finds URLs, emails, and domains that both language paths must leave untouched.

export interface TextSpan {
  start: number;
  end: number;
}

const URL_CHAR = '[^\\s、。！？…「」『』【】（）｡｢｣､()<>"]';
const URL_LAST = '[^\\s、。！？…「」『』【】（）｡｢｣､()<>".,!?:;]';
// Balanced parentheses belong to the path, as in `/a(b)?x=1`; a lone `)` closes the sentence around the URL.
const URL_GROUP = `\\((?:${URL_CHAR}|\\(${URL_CHAR}*\\))*\\)`;
const URL_BODY = `(?:${URL_CHAR}|${URL_GROUP})*(?:${URL_LAST}|${URL_GROUP})`;
const LOCAL_CHAR = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]";
const LABEL = '[A-Za-z0-9-]+';

const ADDRESS_RE = new RegExp(
  [
    `(?<![A-Za-z0-9])(?:(?:https?|ftp)://|www\\.(?=${LABEL}\\.[A-Za-z]))${URL_BODY}`,
    // The lookbehinds let each run start once, so a long run without an address is scanned only once.
    `(?<!${LOCAL_CHAR}|${LOCAL_CHAR}\\.)${LOCAL_CHAR}+(?:\\.${LOCAL_CHAR}+)*@${LABEL}(?:\\.${LABEL})+`,
    `(?<![A-Za-z0-9-]|[A-Za-z0-9-]\\.)(?:${LABEL}\\.)+(?:com|net|org|jp|io|dev|tv|co|me|gg|app|kr)(?![A-Za-z0-9])` +
      `(?::\\d+)?(?:(?:/|[?#](?=[A-Za-z0-9_]))${URL_BODY}|/)?`,
  ].join('|'),
  'gi'
);

export function findAddresses(text: string): TextSpan[] {
  return [...text.matchAll(ADDRESS_RE)].map(({ index, 0: found }) => ({
    start: index,
    end: index + found.length,
  }));
}

/** Blanks addresses with equally long spaces, so words inside them never count as cues. */
export function maskAddresses(text: string): string {
  return text.replace(ADDRESS_RE, (found) => ' '.repeat(found.length));
}
