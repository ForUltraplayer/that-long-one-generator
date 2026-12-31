/**
 * @file src/data/koreanMemeDict.ts
 * @brief Merged curated Korean emoji meme dictionaries, pun tables, and marker sets.
 */
import type { SingleSyllablePun } from '../engine/types';
import { PACK_MULTI_PUNS, PACK_SEMANTIC_DICT } from './memePack';

/**
 * Iconic observed puns prioritized at score 90.
 */
export const CORE_MULTI_PUNS: Readonly<Record<string, string>> = {
  초1회: '초1️⃣회',
  초2회: '초2️⃣회',
  초3회: '초3️⃣회',
  불가능: '불🔥가능',
  불꽃: '🔥불꽃🌹',
  불태: '🔥불🔥태🔥',
  불타: '🔥불🔥타🔥',
  했어요: '했🌞어요',
  했어: '했🌞어',
  했다: '했🌞다',
  구렁텅: '구렁텅⚫',
  차라리: '차🚗라리',
  이유: '이2️⃣유',
  벌해: '벌🐝해',
  차례: '차🚗례',
  이해: '이해🌞🌞',
  깨달: '깨💔달🌕',
  어림: '어림➕➖',
  살아: '살아🧬',
  뻔뻔: '뻔😎뻔😎',
  만나: '만👋나',
  죽여: '죽여🔪',
  잘못: '잘❌못',
  불과: '불🔥과',
  일단: '일1️⃣단',
  이상: '이2️⃣상',
  사실: '사4️⃣실',
  오해: '오5️⃣해🌞',
  별일: '별⭐일1️⃣',
  별로: '별⭐로',
  말해: '말💬해🌞',
  물어: '물💧어',
  눈치: '눈👀치',
  손해: '손🖐해🌞',
  피곤: '피🩸곤',
  피해: '피🩸해',
  꿀잼: '꿀🍯잼',
  꽃길: '꽃🌹길🛣️',
  밤새: '밤🌙새🐦',
  벌써: '벌🐝써',
  해결: '해🌞결',
  달라: '달🌕라',
};

/**
 * Full multi-syllable pun table: core observed puns win over pack puns on duplicate keys.
 */
export const MULTI_SYLLABLE_PUNS: Readonly<Record<string, string>> = {
  ...PACK_MULTI_PUNS,
  ...CORE_MULTI_PUNS,
};

/**
 * Disabled in favor of curated multi-syllable puns so ordinary words do not trigger
 * unrelated homophones (e.g. `이웃 -> 2️⃣`, `일하며 -> 1️⃣`).
 */
export const SINGLE_SYLLABLE_PUNS: readonly SingleSyllablePun[] = [];

const BASE_SEMANTIC_DICT: Readonly<Record<string, readonly string[]>> = {
  // Style 1: Madness / Drama core
  탐정: ['🕵️'],
  배신: ['🔪', '🔪💔'],
  인간: ['🥷', '👤'],
  사람: ['👤', '🧍'],
  돈: ['💰', '💸'],
  권력: ['✊', '👑'],
  무기: ['🔫🔪', '⚔️🔫'],
  신데렐라: ['👠🔥', '👠✨'],
  천박: ['😒', '🙄'],
  불태워: ['🔥', '🔥🔥'],
  불태: ['🔥'],
  지옥: ['🔥🔥🔥🔥', '🔥😈🔥'],
  심판: ['⚖️'],
  마음: ['❤️', '💔'],
  개미: ['🐜'],
  가여: ['😫', '🥺'],
  강력: ['💪'],
  생각: ['🧠', '💭'],
  더러: ['💩', '🤮'],
  사기꾼: ['🤴', '🤡'],
  책: ['📖'],
  죽: ['🔪', '💀'],
  복수: ['🔥🔪', '😈'],
  거짓: ['🤥'],
  진실: ['🔍'],
  비밀: ['🤫'],
  눈물: ['😭'],
  광기: ['🤪🔥', '😈'],
  천재: ['🧠✨'],
  바보: ['🤡'],
  최고: ['👑', '🏆'],
  최악: ['💀'],
  망했: ['💀', '😱'],
  도망: ['🏃💨'],

  // Style 2: Home-shopping / Promo core
  어둠: ['⚫', '👻', '🌑'],
  유폐: ['⚰️', '⛓️'],
  고독: ['🌙', '🥀'],
  친우: ['🤝', '🧛‍♂️'],
  한정: ['💰', '⏰'],
  판매: ['💰', '🏷️'],
  전향: ['🧛‍♂️', '⚡'],
  계약: ['🧛‍♀️', '📜'],
  키트: ['📦', '🎁'],
  추천: ['👍', '👍👍'],
  빛: ['🔆', '✨'],
  세계: ['🌏', '🌍'],
  고별: ['🖐', '👋'],
  방문: ['🚪'],
  잠근: ['🔒'],
  특전: ['🎁', '✨'],
  모조피: ['🩸'],
  흡혈: ['🧛‍♂️', '🩸'],
  뱀파이어: ['🧛‍♂️', '🧛‍♀️', '🩸'],
  취해: ['🍷', '🥂'],
  취하: ['🍷'],
  할인: ['💸', '🏷️'],
  특가: ['💰', '🏷️'],
  무료: ['🆓'],
  긴급: ['🚨'],
  속보: ['📢'],
  당첨: ['🎉', '🎰'],
  경고: ['⚠️'],
  주의: ['⚠️'],
  선착순: ['🏃💨'],
  강추: ['👍👍'],
  꿀팁: ['🍯💡'],

  // Everyday Korean
  오늘: ['📅'],
  내일: ['🌅'],
  아침: ['🌅', '☀️'],
  점심: ['🍱'],
  저녁: ['🌆', '🍽️'],
  커피: ['☕'],
  출근: ['💼💀', '💼'],
  퇴근: ['🏃✨', '🎉'],
  야근: ['🌙💀'],
  월급: ['💸', '💰'],
  회사: ['🏢'],
  친구: ['🤝', '🫂'],
  치킨: ['🍗'],
  피자: ['🍕'],
  라면: ['🍜'],
  밥: ['🍚'],
  술: ['🍺', '🍻'],
  와인: ['🍷'],
  사랑: ['❤️', '🥰'],
  행복: ['🥰', '✨'],
  짜증: ['💢', '😤'],
  화나: ['😡', '🤬'],
  무서: ['😱', '🥶'],
  충격: ['⚡😱', '🤯'],
  대박: ['🤯', '🔥'],
  진짜: ['💯'],
  고양이: ['🐱'],
  강아지: ['🐶'],
  게임: ['🎮'],
  공부: ['📚'],
  시험: ['📝💀'],
  여행: ['✈️'],
  바다: ['🌊'],
  선물: ['🎁'],
  축하: ['🎉'],
  생일: ['🎂'],
};

/**
 * Merged semantic meme dictionary: base curated picks take precedence over pack entries.
 */
export const SEMANTIC_MEME_DICT: Readonly<Record<string, readonly string[]>> = {
  ...PACK_SEMANTIC_DICT,
  ...BASE_SEMANTIC_DICT,
};

/**
 * Promo words that inject tightly inside the word when splitWords is enabled.
 */
export const PROMO_TIGHT_STEMS: ReadonlySet<string> = new Set([
  '빛',
  '세계',
  '고별',
  '방문',
  '흡혈',
  '어둠',
  '취해',
]);

/**
 * Promo alert keywords wrapped in siren brackets (`🚨 마감임박 🚨`).
 */
export const PROMO_ALERT_WORDS: ReadonlySet<string> = new Set([
  '긴급',
  '속보',
  '마감임박',
]);

/**
 * Fan-praise intensifiers boosted and stacked in hype style.
 */
export const HYPE_INTENSIFIERS: ReadonlySet<string> = new Set([
  '진짜',
  '너무',
  '완전',
  '미쳤',
  '미친',
  '레전드',
  '역대급',
  '언니',
  '오빠',
  '심장',
  '무대',
  '최애',
]);

/**
 * Promo standalone words that take a spaced persona emoji anchor after them.
 */
export const PROMO_PERSONA_WORDS: ReadonlySet<string> = new Set([
  '판매가',
  '보시오',
  '전향',
]);

/**
 * Negation stems paired with denial emojis.
 */
export const NEGATION_MARKERS: Readonly<Record<string, string>> = {
  아니면: '❌',
  아닌: '❌',
  않: '❌',
  안: '❌',
  못: '❌',
  없: '⛔',
  사라: '🚫',
};

/**
 * Direction and repetition markers.
 */
export const DIRECTION_MARKERS: Readonly<Record<string, string>> = {
  나아갈: '⬆️',
  나아가: '⬆️',
  향해: '⬆️',
  다시: '🔄',
  되찾: '🔄',
  반복: '🔄',
  돌아: '🔄',
};

/**
 * Interrogative words paired with question mark emoji.
 */
export const QUESTION_WORDS: ReadonlySet<string> = new Set([
  '뭘',
  '뭐',
  '무엇',
  '왜',
  '어디',
  '누구',
  '어떻게',
  '어째서',
  '얼마나',
  '무슨',
  '어떤',
  '도대체',
]);

/**
 * Short function words that should not trigger single-syllable pun matching.
 */
export const PUN_SKIP_WORDS: ReadonlySet<string> = new Set([
  '대체',
  '참',
  '또',
  '후',
  '굳게',
  '진정한',
  '그',
  '이',
  '저',
  '한',
  '된',
  '하는',
  '하고',
  '먹을',
  '거야',
  '싶다',
  '마시고',
]);
