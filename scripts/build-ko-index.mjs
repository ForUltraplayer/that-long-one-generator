/**
 * @file scripts/build-ko-index.mjs
 * @brief Builds a filtered offline Korean keyword-to-emoji inverted index from emojibase-data.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = resolve(rootDir, 'node_modules/emojibase-data/ko/data.json');
const outputPath = resolve(rootDir, 'src/data/koEmojiIndex.json');

const MAX_EMOJIS_PER_KEYWORD = 4;

const STOPWORDS = new Set([
  // Function words, pronouns, inflected junk, generic modifiers
  '나는', '들어', '여기', '못난', '않아', '옳을', '있다', '없다', '하다', '되다',
  '좋아', '좋은', '좋다', '어쨌든', '얼굴', '표정', '기호', '버튼', '사람', '남자',
  '여자', '이거', '저거', '그거', '거기', '저기', '위로', '아래로', '오른쪽', '왼쪽',
  '하나', '모두', '아니', '아니요', '아니야', '그래', '이런', '저런', '그런', '진짜',
  '정말', '너무', '매우', '아주', '어서', '이제', '지금', '보통', '정도', '때문',
  '가지', '라지', '명의', '뒤의', '갖고', '하는', '되는', '무엇이든', '얘기해', '생각하는',
  '말하는', '저리', '거의', '누가', '아무', '시작', '이름', '나이',
  // Structural descriptor noise
  '마크', '손짓', '방향', '남성', '여성', '피부', '색상', '국기', '깃발', '기념',
  '문자', '글자', '숫자', '기하학', '도형', '모양', '종류', '모음', '스마일리', '이모티콘',
  '아이콘', '지역', '지표', '유형', '피부색', '기타', '일반', '기본', '부분', '그냥',
  '항상', '완전', '가장', '있음', '미소', '스마일', '화살표', '표시', '의미', '사이',
  '위에', '아래', '앞으로', '뒤로', '옆으로', '들고', '모습',
  // Noisy emojibase Korean tags that misfire on everyday and civic words
  '쏠려', '서비스', '변화', '미국', '가이드', '안내', '보조', '영광', '갱신',
  '아무거나', '끝났어', '지겨워',
  '게이', '페이', '지불', '내기', '아메리카', '파이프', '무리', '조각',
  '신화', '입장', '수직', '수정', '기술', '사고', '비용', '한시', '정각',
  '가로', '드라이버',
]);

const ZODIAC_EMOJIS = new Set([
  '♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓', '⛎',
]);

const ZODIAC_EXCLUDED_KEYS = new Set([
  '메신저', '별점', '양', '별', '물', '뱀', '활', '사자', '황소', '전갈',
  '염소', '물고기', '물병', '쌍둥이', '처녀', '천칭', '궁수', '사수', '게',
]);

const KEY_EMOJI_EXCLUSIONS = {
  불: new Set(['💲']),
  다리: new Set(['🍗']),
};

function isExcludedKeyEmoji(keyword, emoji) {
  if (ZODIAC_EXCLUDED_KEYS.has(keyword) && ZODIAC_EMOJIS.has(emoji)) {
    return true;
  }
  return KEY_EMOJI_EXCLUSIONS[keyword]?.has(emoji) ?? false;
}

const ONE_SYLLABLE_ALLOWLIST = new Set([
  '잠', '술', '별', '칼', '총', '꿈', '땀', '뼈', '약', '춤',
  '빵', '밥', '불', '꽃', '산', '숲', '섬', '새', '돌', '집',
  '손', '귀', '입', '코', '발', '옷', '국', '떡', '똥', '벽',
  '비', '책', '컵', '펜', '표', '풀', '혀', '힘', '곰', '닭',
  '뱀', '벌', '소', '쥐', '용', '개', '뇌', '숨', '잎',
  '잔', '종', '창', '탑', '탕', '톱', '활', '문', '왕', '욕',
  '귤', '콩', '면', '쌀', '재', '끈', '덫', '닻', '북', '붓',
  '빗', '실', '벨', '링', '꿀',
]);

const GROUP_PENALTY = {
  4: 0, // Food & Drink
  3: 1, // Animals & Nature
  5: 2, // Travel & Places
  7: 3, // Objects
  6: 4, // Activities
  1: 5, // People & Body
  0: 6, // Smileys & Emotion
  8: 7, // Symbols
};

const WHOLE_WORD_RE = /^[가-힣]{2,6}$/;
const ONE_SYL_RE = /^[가-힣]$/;
const TRAILING_PARTICLE_RE = /(?:을|를|에|의|은|는|고|면서|해서|으로)$/;

/**
 * Checks whether an emojibase data entry should be excluded.
 * @param {object} entry Raw emojibase ko/data.json entry.
 * @returns {boolean} True when entry should be skipped.
 */
function shouldSkipEntry(entry) {
  const emoji = entry.emoji ?? entry.unicode;
  if (typeof emoji !== 'string' || typeof entry.label !== 'string') {
    return true;
  }
  if (typeof entry.group !== 'number' || entry.group === 9 || entry.group === 2) {
    return true;
  }
  if (typeof entry.version === 'number' && entry.version >= 16) {
    return true;
  }
  if (/피부|깃발:|국기:|지역 지표/.test(entry.label)) {
    return true;
  }
  if (entry.hexcode && /1F3F[B-F]/.test(entry.hexcode)) {
    return true;
  }
  return false;
}

const rawData = JSON.parse(readFileSync(sourcePath, 'utf8'));

/** @type {Map<string, Map<string, { score: number; order: number }>>} */
const indexMap = new Map();
let skippedVersion16 = 0;

function addCandidate(keyword, emoji, score, order) {
  let bucket = indexMap.get(keyword);
  if (!bucket) {
    bucket = new Map();
    indexMap.set(keyword, bucket);
  }
  const existing = bucket.get(emoji);
  if (!existing || score > existing.score || (score === existing.score && order < existing.order)) {
    bucket.set(emoji, { score, order });
  }
}

for (const entry of rawData) {
  if (typeof entry.version === 'number' && entry.version >= 16) {
    skippedVersion16 += 1;
  }
  if (shouldSkipEntry(entry)) {
    continue;
  }
  const emoji = entry.emoji ?? entry.unicode;
  const order = typeof entry.order === 'number' ? entry.order : 99999;
  const tags = Array.isArray(entry.tags) ? entry.tags : [];
  const groupPenalty = (GROUP_PENALTY[entry.group] ?? 8) * 2;

  const pairs = [[entry.label, 3], ...tags.map((tag) => [tag, 2])];
  for (const [rawText, baseScore] of pairs) {
    if (typeof rawText !== 'string') {
      continue;
    }
    const key = rawText.trim();
    const isOneSyl = ONE_SYL_RE.test(key);
    if (isOneSyl) {
      if (!ONE_SYLLABLE_ALLOWLIST.has(key)) {
        continue;
      }
    } else if (!WHOLE_WORD_RE.test(key) || STOPWORDS.has(key)) {
      continue;
    }
    if (!isOneSyl && key.length > 2 && baseScore < 3 && TRAILING_PARTICLE_RE.test(key)) {
      continue;
    }
    if (isExcludedKeyEmoji(key, emoji)) {
      continue;
    }
    const score = baseScore * 100 - tags.length - groupPenalty;
    addCandidate(key, emoji, score, order);
  }
}

const sortedKeys = [...indexMap.keys()].sort((a, b) => a.localeCompare(b, 'ko'));
/** @type {Record<string, string[]>} */
const output = {};

for (const key of sortedKeys) {
  const bucket = indexMap.get(key);
  if (!bucket) {
    continue;
  }
  const ranked = [...bucket.entries()]
    .sort((a, b) => b[1].score - a[1].score || a[1].order - b[1].order)
    .slice(0, MAX_EMOJIS_PER_KEYWORD)
    .map(([emoji]) => emoji);
  if (ranked.length > 0) {
    output[key] = ranked;
  }
}

mkdirSync(dirname(outputPath), { recursive: true });
const serialized = JSON.stringify(output);
writeFileSync(outputPath, serialized, 'utf8');

const byteSize = Buffer.byteLength(serialized, 'utf8');
console.log(
  `Built koEmojiIndex.json: ${sortedKeys.length} keywords, ${(byteSize / 1024).toFixed(1)} KB (skipped ${skippedVersion16} Emoji 16+ entries)`
);
