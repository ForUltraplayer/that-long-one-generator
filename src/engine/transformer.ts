/**
 * @file src/engine/transformer.ts
 * @brief Korean and Japanese emoji meme engine with auto style/theme/genre detection, budgeted slots, gap repair, document pacing, and human texture rules.
 */
import { disassemble, hasBatchim } from 'es-hangul';
import koEmojiIndexRaw from '../data/koEmojiIndex.json';
import {
  CORE_MULTI_PUNS,
  DIRECTION_MARKERS,
  HYPE_INTENSIFIERS,
  MULTI_SYLLABLE_PUNS,
  NEGATION_MARKERS,
  PROMO_ALERT_WORDS,
  PROMO_PERSONA_WORDS,
  PROMO_TIGHT_STEMS,
  QUESTION_WORDS,
  SEMANTIC_MEME_DICT,
} from '../data/koreanMemeDict';
import {
  BARE_ONLY_PRONOUNS,
  CONNECTOR_WORDS,
  ENDING_REACTIONS,
  EXPLICIT_NEGATIVE_COMPOUND_KEYS,
  FALLBACK_THEME,
  FIRST_PERSON_PRONOUNS,
  JAMO_SLANG_RULES,
  ONE_SYLLABLE_VERBS,
  PLURAL_PRONOUNS,
  PRONOUN_SKIP_PREFIXES,
  SECOND_PERSON_PRONOUNS,
  THEME_PROFILES,
  TIME_CLOCK_WORDS,
  TIME_HOURGLASS_WORDS,
  VERB_ENDING_PATTERN,
  WORD_INITIAL_KEYS,
} from '../data/memePack';
import {
  ABSOLUTE_KEYS,
  ARROW_SOURCE,
  COMPLAINT_CUE_RE,
  CONTRAST_SLOTS,
  FAN_LEXICON,
  GAME_LEXICON,
  RHETORIC_PROFILES,
  SPEC_STAT_RE,
  hasTheaterContextCue,
  isChildcareContext,
  isFruitGrapeContext,
  THEATER_LEXICON,
  WORKPLACE_CUE_RE,
} from '../data/rhetoricPack';
import type { TextSpan } from './addresses';
import {
  countTextStats,
  cutsWord,
  findInnerMatches,
  findWholeNames,
  getKoreanNegativeProtection,
  hasPastTenseBatchim,
  isBlockedByKoreanNegation,
  isEmojiGrapheme,
  isHangulSyllable,
  splitGraphemes,
  stripKoreanSuffix,
  tokenize,
  tokenSyllables,
  type TextToken,
} from './koreanMorph';
import { analyzeJapanese, createJapanesePack } from './jaCollector';
import { detectLanguage } from './language';
import { createPrng, pickOne } from './prng';
import {
  detectRhetoric,
  findInterjection,
  hasUnrelatedTail,
  isAtOrAfter,
  KOREAN_RULES,
  PACING_ZONES,
  planDocument,
  refKey,
  scaleQuestionRuns,
  zoneAt,
  type PacingZone,
  type TokenRef,
} from './rhetoric';
import {
  extractCheckEmojis,
  pickWeightedEmoji,
  type ExistingAnchor,
  type LanguagePack,
  type LineCandidates,
  type LineOptions,
  type RhythmState,
  type SlotCandidate,
} from './slots';
import type {
  CustomRule,
  InputAnalysis,
  LanguageMode,
  StyleId,
  ThemeProfile,
  TransformOptions,
  TransformResult,
} from './types';

const KO_EMOJI_INDEX: Readonly<Record<string, readonly string[]>> = koEmojiIndexRaw;

const KO_KANJI_BUTTON_EMOJIS: ReadonlySet<string> = new Set([
  '🈹', '🈷️', '🈷', '🈺', '🈶', '🈚', '🈯', '🈸', '🈳', '🈵', '🈴', '🉐', '🉑', '🈲',
]);

function getKoIndexEmojis(key: string): readonly string[] {
  if (!Object.hasOwn(KO_EMOJI_INDEX, key)) {
    return [];
  }
  return KO_EMOJI_INDEX[key].filter((emoji) => !KO_KANJI_BUTTON_EMOJIS.has(emoji));
}

const SORTED_MULTI_PUN_KEYS: readonly string[] = Object.keys(MULTI_SYLLABLE_PUNS).sort(
  (a, b) => b.length - a.length
);

const SORTED_NEG_KEYS: readonly string[] = Object.keys(NEGATION_MARKERS).sort(
  (a, b) => b.length - a.length
);

const DENSITY_AT_100: Readonly<Record<StyleId, number>> = {
  madness: 4.6,
  promo: 3.0,
  hype: 3.6,
  mild: 4.5,
};

const MAX_GAP_AT_100: Readonly<Record<StyleId, number>> = {
  madness: 4,
  promo: 7,
  hype: 7,
  mild: 999,
};

const PROMO_EXCLUSIVE_CUES: readonly string[] = [
  '한정', '판매가', '특전', '할인', '특가', '세일', '반값', '쿠폰',
  '선착순', '마감임박', '대방출', '사은품', '한정판', '추천하오', '키트',
  '전 품목', '단 하루', '신제품', '품절', '매진',
];

const PROMO_SECONDARY_CUES: readonly string[] = [
  '판매', '무료', '이벤트', '혜택', '구매', '주문', '배송', '신청',
  '서두르세요', '긴급', '속보', '보시오', '계약',
];

const HYPE_EXCLUSIVE_CUES: readonly string[] = [
  '최애', '덕질', '입덕', '콘서트', '무대', '레전드', '비주얼', '미모',
  '얼굴천재', '갓벽', '아이돌', '얼빡', '심쿵', '여신', '존예', '존잘',
];

const HYPE_PRAISE_CUES: readonly string[] = [
  '언니', '오빠', '사랑해', '귀여워', '귀엽', '예뻐', '예쁘', '잘생',
  '멋있', '멋지', '천사', '심장', '미쳤어요', '미쳤다', '미쳤어',
];

const HYPE_AMPLIFIER_CUES: readonly string[] = [
  '진짜', '너무', '완전', '대박', '역대급', '찐',
];

const HYPE_DARK_VETO_THEMES: ReadonlySet<string> = new Set([
  'villain', 'detective', 'gangster', 'obsession', 'rant',
]);

const HYPE_DARK_MARKERS: readonly string[] = [
  '배신', '죽여', '살인', '지옥', '복수', '답장', '읽씹', '짜증', '열받', '빡치', '억울', '답답',
  '탈덕', '휴덕', '덕질을 정리',
];

const FAN_FAREWELL_VETO_RE = /탈덕|휴덕|덕질을 정리|운영을 잠시 멈추|운영을 멈추/;
const PROMO_COMPLAINT_VETO_RE =
  /불만(?!족\s*시)|최악|다시는\s*안|별\s*1개|누락|피눈물|실종|절약\s*실패|텅장|환불(?!\s*보장)|불편|죄송|사과문|인내심|바닥남|눅눅|식었|미지근|안\s*시켜|실망|짜증|열받|빡치|억울|답답|후회(?!하십니다|하실)/;

const DELIVERY_TIP_ANGER_RE =
  /비싸|미쳤|미친|장난|창렬|아깝|아까워|폭리|과하|냈는데|받네|받냐|뜯어|선\s*넘|에바/;

function hasPromoComplaintVeto(input: string): boolean {
  return (
    PROMO_COMPLAINT_VETO_RE.test(input) ||
    (input.includes('배달팁') && DELIVERY_TIP_ANGER_RE.test(input))
  );
}

const KO_POSITIVE_KEYS: ReadonlySet<string> = new Set([
  '행복', '괜찮', '축하', '좋아', '좋은', '좋', '기쁘', '기쁨', '기뻐', '기쁜', '기뻤',
  '사랑', '감사', '고마', '성공', '웃', '미소',
  '합격', '통과', '승리', '이겼', '이기', '이겨', '이긴', '이길', '우승', '완벽', '최고', '만족',
  '기대', '재밌', '재미', '재미있', '훌륭',
  '맛있', '예쁘', '예뻐', '예쁜', '예뻤', '멋지', '멋있', '멋져', '멋진', '귀여', '귀엽',
  '믿어', '믿었', '믿을', '도움', '도와',
  '해결', '안전', '정상', '건강', '신나', '신났', '즐겁', '즐거', '즐겼',
  '추천', '당첨', '확실', '분명', '인정', '동의', '합의', '완료', '확인',
  '수익', '효과', '보장', '능력', '이익', '평등', '득점', '성장',
  '편안', '평온', '평화', '반갑', '부러', '부럽', '설레', '아름다', '잘생',
]);

const KO_CLAUSE_ENDING_RE =
  /(?:됐지만|됐는데|했지만|했는데|았지만|었지만|였지만|았으나|었으나|였으나|지만|는데|으나)$/;

const JOSA_CHAIN_RE =
  /^(?:은|는|이|가|을|를|의|도|만|와|과|랑|에게|한테|께|조차|마저|처럼|보다|까지|부터|로|으로|라는|라고|야|여|뿐|만큼|같은|들|들은|들이|들을|들도|님|님은|님이|이여)*$/;

const ONE_SYL_VERB_RE = new RegExp(
  `^(${Object.keys(ONE_SYLLABLE_VERBS).join('|')})(?=${VERB_ENDING_PATTERN})`
);

const ONE_SYL_AUX_TAIL =
  '(?:주(?:다|고|면|며|지|세|셔|시|소서|라|자|는|니|네|게|기|려|겠)[가-힣]*|준(?:다|다고|다니|다면|다며|데|지|걸)?|줄(?:까|까요|래|래요|게|게요|지)?|줘(?:요|서|도|야|라)?|줬[가-힣]*|보(?:다|고|면|며|지|세|셔|시|라|자|는|니|네|게|기|려|겠)[가-힣]*|본(?:다|다고|다니|다면|다며|데|지|걸)?|볼(?:까|까요|래|래요|게|게요|지)?|봐(?:요|서|도|야|라)?|봤[가-힣]*|가(?:다|고|면|며|지|세|셔|시|라|자|는|니|네|게|기|려|겠|는다)[가-힣]*|간(?:다|다고|다니|다면|다며|데|지|걸)?|갈(?:까|까요|래|래요|게|게요|지)?|갔[가-힣]*|오(?:다|고|면|며|지|세|셔|시|라|자|는|니|네|게|기|려|겠)[가-힣]*|온(?:다|다고|다니|다면|다며|데|지|걸)?|올(?:까|까요|래|래요|게|게요|지)?|와(?:요|서|도|야|라)?|왔[가-힣]*|먹(?:$|다|고|면|며|지|세|셔|시|라|자|는|니|네|게|기|려|겠|어|었|으|은|을|는다|더라|던|나|냐|소서|히|혀|혔|힌|힐)[가-힣]*|두(?:다|고|면|며|지|세|셔|시|라|자|는|니|네|게|기|려|겠)[가-힣]*|둔(?:다|다고|다니|다면|다며|데|지|걸)?|둘(?:까|까요|래|래요|게|게요|지)?|둬(?:요|서|도|야|라)?|뒀[가-힣]*|놓(?:다|고|면|며|지|세|셔|시|라|자|는|니|네|게|기|려|겠|아|았|으|는다)[가-힣]*|놔(?:요|서|도|야|라)?|놨[가-힣]*|내(?:다|고|면|며|지|세|셔|시|라|자|는|니|네|게|기|려|겠|는다)[가-힣]*|낸(?:다|다고|다니|다면|다며|데|지|걸)?|낼(?:까|까요|래|래요|게|게요|지)?|냈[가-힣]*|버리[가-힣]*|버려[가-힣]*|버렸[가-힣]*|버린[가-힣]*|버릴[가-힣]*|치우[가-힣]*|치워[가-힣]*|치웠[가-힣]*|치운[가-힣]*|치울[가-힣]*|당기[가-힣]*|당겨[가-힣]*|당겼[가-힣]*|당긴[가-힣]*|당길[가-힣]*|채[가-힣]*|챘[가-힣]*|챈[가-힣]*|챌[가-힣]*|들(?:어|었|고|면|다|지|자|기|게|어간|어온)[가-힣]*|끌[가-힣]*|넣[가-힣]*|대(?:다|고|면|지|는|니|네|자|게|기|려|겠)[가-힣]*|댄[가-힣]*|댈[가-힣]*|댔[가-힣]*|빠지[가-힣]*|빠져[가-힣]*|빠졌[가-힣]*|빠진[가-힣]*|빠질[가-힣]*|지(?:다|고|면|며|지|는|니|네|게|기|려|겠|는다)|진(?:다|다고|다니|다면|다며|데|지|걸)?|질(?:까|까요|래|래요|게|게요|지)?|져(?:요|서|도|야)?|졌[가-힣]*)';

const VALID_ONE_SYL_VERB_TAIL_RE = new RegExp(
  `^(?:(?:으?(?:시|셔|셨|십))?(?:았|었|였)?(?:겠)?(?:(?:아|어|여)(?:요|서(?:요|는|도)?|도(?:요)?|야(?:지|죠|만|돼|되|겠(?:다|어|어요|네|네요|지|죠|군|구나))?|라(?:고|며|면|니|도)?|다(?:가|니)?|${ONE_SYL_AUX_TAIL})?|다(?:가|고|고는|고도|고요|니|니까|면|며|면서|네|네요|던|더라|더라면|더라고|더라도|든|든지|마는|만)?|고(?:요|서|서는|서도|도|는|만|자|나|나서|야|말고)?|는(?:데|데도|데요|지|지도|지는|지만|가|가요|걸|걸요|구나|군|군요|다|다고|다니|다면|다며|다네|대로|듯|듯이|바|편|척|체)?|지(?:요|만|만은|도|는|를|를요|말고|않[가-힣]*|못[가-힣]*)?|으?(?:면(?:서(?:요|는|도)?)?|며(?:요)?|니(?:까(?:요)?|라)?|나(?:요|봐|보다)?|려(?:고|고요|면|며|나|니|는|던|다|다가|줘|줘요|줬[가-힣]*|주[가-힣]*)?|리(?:라|요|까)?)|네(?:요)?|노라|누나|느냐|느니|느라(?:고)?|던(?:가|가요|데|데요|지|걸)?|더(?:라(?:고(?:요)?|구(?:요)?|도|면|니(?:까)?|는)?|니(?:까(?:요)?)?|군(?:요)?|구나|냐|뇨)?|을(?:까|까요|래|래요|게|게요|지|지도|수록|뿐|터|텐데|테니|테니까|걸|걸요|만|만큼|듯|듯이)?|은(?:데|데도|데요|지|지도|가|가요|걸|걸요|채|듯|듯이|만|만큼)?|자(?:고|고요|마자|면|며|니|는|네|꾸나)?|죠|세(?:요)?|소(?:서)?|시오|십시오|습니다|습니까|습디다|도다|도(?:요)?|든(?:지|가|요)?|거(?:든|든요|나|늘|니|라|려니|니와|야|예요|에요)?|게(?:요|끔|나|서|도|는|만)?|기(?:요|는|도|를|만|에|에는|에도|로|로는|라도|야|보다|까지|부터|조차|마저|나|라도|가)?|긴|길|냐(?:고|고요|며|면|니|는)?)|시(?:오|고|면|며|지|는|는데|니|네|나|자|게|기|던|더라|다|려|겠|소서)?)$`
);

const JWI_VERB_RE =
  /^쥐(?:고|어|며|었|는|자|니|면|게|다|던|려|지|시|셔|셨|십|세|겠|네|죠|거|라)/;
const JWI_GRASP_PREV_RE =
  /(?:손에|손으로|양손에|양손으로|두손에|두손으로|한손에|한손으로|꽉|힘껏|단단히|꼭|검을|칼을|창을|활을|무기를|지팡이를|자루를|손잡이를|주먹을|주먹에|멱살을|고삐를)$/;
const JWI_MOUSE_NEXT_RE =
  /^(?:동물|포유류|설치류|해충|야행성|치즈|고양이|쥐덫|구멍|굴|꼬리|작고|작은|작다|귀엽|귀여|무섭|무서|더럽|더러|싫|빠르|빠른|많|살|산다|숨|도망|찍찍|번식|병균|전염|곡식|먹이|천적|잡아먹)/;
const JWI_CRAMP_NEXT_RE =
  /^(?:났|난다|나서|날|나면|나고|나는|나네|나겠|나버|나지|내려|풀렸|풀리|풀어|올라)/;
const JWI_CRAMP_PREV_RE = /(?:다리에|종아리에|발에|발바닥에|허벅지에|팔에|손에|근육에)$/;
const SWORD_TOPIC_NEXT_RE =
  /^(?:날카롭|날카로|부러지|부러졌|부러져|부러진|부러질|뽑|휘두르|휘둘렀|휘둘러|베(?:다|고|며|면|는|니|네|지|자|어|었|려|겠|던|더라|기|게|여|였)|벴|벤(?:다|다고|데|지)?|빛나|빛났|빛난|빛날|무겁|무거|길다|길고|길어|길었|길지|예리|녹슬|번뜩|무기(?:다|이다|였다|입니다|야|예요|에요|고|라|지|네|죠|군|구나))/;
const PORRIDGE_FOOD_PREV_RE =
  /(?:전복|호박|단호박|팥|야채|소고기|쇠고기|닭|흰|쌀|콩|깨|잣|참치|새우|굴|버섯|흑임자|미음|뜨거운|따뜻한|따끈한|식은|한\s?그릇|아침|환자|병원)$/;
const PORRIDGE_FOOD_NEXT_RE =
  /^(?:맛있|맛없|식었|식어|식는|식기|식히|먹|끓|뜨겁|뜨거|따뜻|따끈|고소|담백|부드럽|부드러|넘어가|좋아|나왔|나오)/;
const HAIR_SALON_RE =
  /미용실|미용|파마(?!산)|펌|염색(?!체)|탈색|단발(?!성)|장발|앞머리|뒷머리|생머리|곱슬머리|머리숱|머리결|머릿결|머리카락|샴푸|린스|트리트먼트|드라이기|이발|헤어(?!지|졌|진|질|져|짐)|커트/;
const SWORD_COMPOUND_CUE =
  '(?<![가-힣])(?:보팔검|(?:장검|성검|마검|단검|대검|보검|명검|쌍검)(?![색사증토정찰역진문수열출]))';
const COMBAT_HEAD_RE = new RegExp(
  `괴수|요괴|괴물|${SWORD_COMPOUND_CUE}|칼날|죽이(?!$|[^가-힣])|죽였|죽여|죽인|베어|베고|벤|베었|참수|전투|전쟁|검을|칼을|칼로|검으로`
);
const FIREWORKS_RE = /불꽃놀이|불꽃축제|불꽃쇼|폭죽|밤하늘/;
const FLAME_NEXT_RE = /^(?:같은|처럼|같이|타|타오|튀|뿜|이글|눈|일|번지)/;
const FIREWORKS_NEXT_RE = /^(?:터지|터졌|터뜨|터트|쇼|축제|놀이)/;
const HAIR_LOCAL_PREV_RE =
  /^(?:긴|짧은|단발|곱슬|생|검은|노란|빨간|하얀|흰|갈색|금발|흑발)$/;
const HAIR_LOCAL_NEXT_RE =
  /^(?:자르|잘랐|잘라|자를|자른|감(?:고|아|았|는|을|으|자|기|다|네|지|면|며|려|겠|던|더라)|스타일|깎|깎았|깎고|빗|빗고|말리|말려|묶|묶고|묶었|기르|길러|다듬|숱|결|카락)/;
const HEAD_PAIN_NEXT_RE = /^(?:아프|아파|아팠|아픈|지끈|깨질|터질|핑|어지러|복잡|터지)/;
const HEAD_THINK_NEXT_RE = /^(?:쓰|써|썼|쓸|쓴|굴리|굴려|좋|나쁘|똑똑)/;
const BITING_PREV_RE =
  /(?:턱으로|턱에|이로|이빨로|이빨에|입으로|입에|송곳니로|주둥이로|부리로|꽉|세게|힘껏|덥석|콱)$/;
const BITING_MULGO_RE = /^물(?:고(?:서|도|는)?|었[가-힣]*|며|면|면서|다)$/;
const ANGI_VERB_TAIL_RE =
  /^(?:$|다|고|며|면|면서|는|는데|지|지만|게|기|니|니까|나|네|냐|자|거라|거|던|더라|려|리|소서|세|시|셔|셨|십|습|도|든|어|었|요)/;
const ANGI_KEYS: ReadonlySet<string> = new Set(['안기', '안겨', '안겼', '안긴', '안길']);
const ANGI_ABSTRACT_PREV_RE =
  /(?:패배|충격|기쁨|승리|실망|고통|아픔|상처|선물|우승|감동|좌절|공포|불안|피해|손실|굴욕|역전|희망|절망|슬픔|분노|눈물|웃음|행복|기적|영광|수치|타격|고배|모욕)(?:을|를|만|도|까지|조차|마저|이나)?$/;
const TUNNEL_COMPOUND_PREFIX_RE =
  /(?:지하|해저|고속|철도|도로|산악|산|광산|수로|풍동|타임|비밀|지하철|기차|보행|차량|연결|비상|탈출|우회|암반|관통|단선|복선|쌍굴|장대)$/;
const PLANET_COMPOUND_PREFIX_RE =
  /(?:소|외|내|왜|준|원시|거대|가스|암석|외계|쌍|다중|적색|청색|미지|신|구|\d)$/;
const ACCIDENT_COMPOUND_PREFIX_RE =
  /(?:교통|안전|대형|인명|원전|항공|실험|사건|추락|폭발|화재|차량|자동차|열차|철도|선박|해상|우주|산업|산재|작업|공사|건설|추돌|접촉|충돌|전복|탈선|침몰|누출|유출|감전|붕괴|질식|익사|낙상|실족|조난|의료|방송|보안|해킹|전산|시스템|데이터|결제|배송|운송|배달|음주|뺑소니|단독|중대|치명|돌발|우발|참사|인재|재난|재해|오작동|연구|기계|장비|설비|시설|전기|가스|화학|방사능|핵|핵융합|도로|터널|교량|비행기|버스|택시|트럭|오토바이|자전거|킥보드|보행자|어린이|스쿨존|등산|물놀이|익수|화상|중독|식중독|낙하|협착|끼임|매몰|싱크홀|화물)$/;
const SAGO_COGNITION_PREV_RE =
  /(?:논리적|비판적|창의적|자유로운|긍정적|부정적|합리적|과학적|철학적|전략적|유연한|독립적|주체적|입체적|다각적|수평적|수직적|체계적|분석적|종합적|추상적|구체적|직관적|이성적|감성적|객관적|주관적|개방적|폐쇄적|고정적|전통적|현대적|미래적|인간적|기계적|심층적|깊은|넓은|새로운|열린|닫힌|올바른|건강한|성숙한|고차원적|고등|추상|창의|논리|비판|유연|긍정|부정|합리|이성|자유|철학|인간|심리|인지|판단|추론)(?:인|이고|이며|으로)?$/;
const SAGO_COGNITION_NEXT_RE =
  /^(?:전환|확장|정지|능력|방식|과정|체계|구조|틀|회로|실험|훈련|발달|성장|유연성|깊이|폭|흐름|작용|활동|력|깊|넓|유연|바꾸|바뀌|깨뜨|깨|열|닫|멈추|멈췄|마비|정체|고착|지배|형성|자극|촉진|향상|기르|키우)/;
const SAGO_UI_COGNITION_NEXT_RE =
  /^(?:자유|독립|영역|한계|차이|변화|지평|주체|중심|기반|출발|방향|수준|범위)/;
const SAGO_WA_COGNITION_NEXT_RE =
  /^(?:표현|언어|행동|판단|감정|인식|추론|철학|논리|창의|인지|개념|의식|이성|성찰|학습|탐구)/;
const SAGO_ACCIDENT_NOUN_NEXT_RE =
  /^(?:발생|현장|처리|예방|수습|조사|원인|피해|위험|다발|접수|경위|지점|대응|대책|보고|소식|영상|기록|방지|보험|보상)/;
const SAGO_ACCIDENT_PREV_RE =
  /(?:실험|교통|대형|안전|사건|인명|원전|항공|추락|폭발|화재|차량|자동차|열차|철도|선박|해상|우주|산업|산재|작업|공사|건설|추돌|접촉|충돌|전복|탈선|침몰|누출|유출|감전|붕괴|질식|익사|낙상|실족|조난|의료|방송|보안|해킹|전산|시스템|데이터|결제|배송|운송|배달|음주|뺑소니|단독|중대|치명|돌발|우발|참사|연구|기계|장비|설비|시설|전기|가스|화학|방사능|큰|작은|끔찍한|심각한|치명적인|예상치|불의의|갑작스러운|갑작스런|갑자기|또|연쇄|다중|집단|현장|최근|이번|지난|그|이런|저런|무슨|어떤)$/;
const SAGO_ACCIDENT_NEXT_RE =
  /^(?:발생|현장|처리|예방|수습|조사|원인|피해|위험|다발|접수|경위|지점|대응|대책|보고|소식|영상|기록|방지|보험|보상|사망|부상|중상|경상|유발|책임|과실|당사자|차량|열차|구역|지역|지대|시각|당시|직후|직전|이후|이전|관련|뉴스|기사|속보|건수|비율|률|율|치(?:다|고|며|면|는|네|니|지|자|기|게|던|더|려|겠|시|셔|셨|세|소|요|$)|쳤|칠(?![가-힣])|친(?:다|다고|데|지|게|거|걸|$)|쳐(?:요|서|도|야|라|버|$)|나(?:다|고|며|면|는|네|니|지|자|기|게|던|더|려|겠|시|셔|셨|세|소|요|버|$)|났|난(?:다|다고|데|지|게|거|걸|$)|날(?:까|래|게|지|듯|만|뻔|수|$)|내(?:다|고|며|면|는|네|니|지|자|기|게|던|더|려|겠|시|셔|셨|세|소|요|버|$)|냈|낸(?:다|다고|데|지|게|거|걸|$)|낼(?:까|래|게|지|듯|만|뻔|수|$)|당하|당해|당했|당할|당함|터지|터졌|터져|터질|일어나|일어났|일어날|생기|생겼|생겨|생길|겪|막(?:다|고|며|면|는|아|았|으|지|자|기|게|던|더|려|겠|$)|줄이|줄여|피하|피해|빚|빚었|있었|없었)/;
const SAGO_BUY_PREV_RE =
  /(?:커피|아메리카노|라떼|음료|물|우유|주스|술|맥주|소주|와인|밥|빵|케이크|과자|간식|디저트|음식|과일|사과|딸기|포도|바나나|고기|치킨|피자|라면|김밥|도시락|떡볶이|반찬|재료|식재료|쌀|야채|채소|물건|상품|제품|용품|생필품|선물|티켓|표|입장권|항공권|기차표|승차권|책|소설|만화|잡지|앨범|포카|굿즈|옷|신발|가방|모자|안경|시계|반지|목걸이|화장품|향수|향초|꽃|화분|인형|장난감|게임|폰|핸드폰|스마트폰|노트북|컴퓨터|태블릿|이어폰|카메라|가구|가전|부품|장비|도구|약|마스크|우산|휴지|세제|집|땅|건물|아파트|주식|코인|복권|로또|권|장|개|병|잔|캔|봉지|박스|상자|팩|통|송이|알|마리|벌|켤레|세트|그릇|접시|인분|하나|둘|셋|몇개|많이|조금|좀|잔뜩|미리|직접|새로|따로|싸게|비싸게|저렴하게|급하게|몰래|대신|같이|함께|다|전부|모두|그거|이거|저거|뭐|뭔가|아무거나)$/;
const SAGO_BUY_NEXT_RE =
  /^(?:싶|나서|왔|와|갔|가|팔|파|먹|마시|마셨|입|신|쓰|썼|읽|보|봤|주|줬|줘|드렸|드리|챙기|챙겨|챙겼|돌아|귀가|집에|집으로|저녁|점심|아침|배달|결제|계산|주문|포장|들고|챙겨서|넣고|담고|안고|가지고|갖고)/;
const DRIM_HONORIFIC_PREV_RE =
  /(?:말씀|감사|안내|전달|확인|부탁|연락|사과|공지|요청|문의|답변|양해|인사|보고|추천|지원|제공|공유|도움|알림|설명|소개|제안|회신|답장|발송|송부|첨부|배려|협조|이해|관심|응원|축복|기원|축하|위로|조의|애도|송구|죄송|선물|무료|나눔|을|를|께|에게|한테|배상|올림|올려|알려|보내|전해|해|드려|다)$/;
const COFFEE_CAPSULE_CONTEXT_RE =
  /(?:커피|에스프레소|아메리카노|라떼|카푸치노|원두|디카페인|네스프레소|돌체구스토|일리|스타벅스|머신|추출|로스팅|바리스타|카페인)/;
const MAEJIN_STRIVE_PREV_RE =
  /(?:학업|연구|훈련|연습|공부|업무|개발|제작|준비|창작|수련|집필|촬영|경기|시합|사업|경영|임무|일)에$/;

const HEIGHT_EXPLICIT_SKY_RE =
  /하늘|구름|날아|날개|(?<![가-힣])날(?:다|고|며|면|자|리|려|렸|린|릴)|높이\s*난(?:다|다고|데)|점프|(?<![가-힣])(?:창공|상공|고공(?!행진)|공중|허공|비행|새떼|철새)|(?<![가-힣])새장(?=$|[^가-힣]|(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|까지|부터|처럼|보다|속|안|밖|문|들)(?:$|[^가-힣]))|(?<![가-힣])새(?:(?:가|는|를|와|도|만|처럼|보다|의|들)(?=$|[^가-힣])|\s+(?:높이|날))|(?<![가-힣])별(?:빛|똥별|자리|하늘)|(?<![가-힣])별(?=$|[^가-힣]|(?:이|은|을|에|에서|까지|처럼|보다|도|만|과|의|들)(?:$|[^가-힣]))|(?:(?:시계|석|전망|에펠|바벨|상아|첨|등대)탑|(?<![가-힣])탑)(?=$|[^가-힣]|(?:이|은|을|의|에|에서|까지|으로|로|보다|처럼|도|만|들)(?:$|[^가-힣]))|(?:(?<![가-힣])(?:등산|산악|산맥|산봉우리|산꼭대기|산정상|산등성이|산기슭|산자락|화산|설산|태산|명산|고산|뒷산|앞산|동산)|(?<![가-힣])산(?=$|[^가-힣]|(?:이|은|을|의|에|에서|까지|으로|로|보다|처럼|도|만|위|아래|정상|길|꼭대기|봉우리|들)(?:$|[^가-힣])))|(?<![가-힣])띄(?:우|워|웠|운|울)/;
const HEIGHT_MOTION_UP_RE =
  /(?<![가-힣])뛰(?:어|었|다|고|며|면|는|자|지|니|네|누나|던|려|리|기|게|놀)|올라|올랐|오르(?:다|고|며|면|는|자|지|네|던|려|내리)|솟(?:아|았|으|고|는|구치|구쳐|구쳤)|치솟/;
const HEIGHT_METRICS_RE =
  /평가|매출|점수|주가|수익|수치|비율|성적|평점|실적|이익|물가|금리|환율|인기|지지도|순위|등급|효율|품질|수준|가치|위상|신뢰|인지도|경쟁력|생산성|예산|성과|기여|공로|인정|가격|집값|땅값|시세|연봉|임금|급여|월급|지수|지표|수요|공급|판매량|거래량|시청률|지지율|경쟁률|합격률|성장률|상승률|수익률|점유율|고공행진|기준|성능|스펙|기술|부동산|높이\s*사(?:다|고|며|면|는|자|지|아|았|요)|높이\s*산(?:다|다고|데)|높이\s*샀/;
const HEIGHT_IMMEDIATE_METRICS_NEXT_RE =
  /^(?:평가|사(?:다|고|며|면|는|자|지|아|았|요)|산(?:다|다고|데)|샀|책정|산정|인정|측정|기록|유지|형성)/;
const HEIGHT_CAUSATIVE_VERB_RE =
  /^높이(?:다|고|며|면|자|지|네|던|려|기|게|시|셔|셨|십|세|겠|죠|니|나|어|었|요)/;

const SAEJANG_PART_BATCHIM_TAIL =
  '(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|에는|에서는|에도|에게|한테|께|까지|부터|조차|마저|처럼|보다|이나|이라도|뿐|만큼|이야|이여|이다|입니다|이고|인데|들(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|까지|부터)?)?';
const SAEJANG_PART_VOWEL_TAIL =
  '(?:는|가|를|와|로|랑|의|도|만|에|에서|에는|에서는|에도|에게|한테|께|까지|부터|조차|마저|처럼|보다|나|라도|뿐|만큼|야|여|다|입니다|고|ㄴ데|들(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|까지|부터)?)?';
const SAEJANG_TAIL_RE = new RegExp(
  `^(?:(?:속|안|밖|문|옆|밑|창살)${SAEJANG_PART_BATCHIM_TAIL}|(?:위|아래|열쇠)${SAEJANG_PART_VOWEL_TAIL}|(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|에는|에서는|에도|에게|한테|께|까지|부터|조차|마저|처럼|보다|이나|이라도|뿐|만큼|이야|이여|이다|입니다|이고|인데|아|야|이네|이군|이구나|이잖아|이죠|인가|인지)|들(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|까지|부터)?)?$`
);

const JOGAK_FOOD_PREFIX_RE =
  /(?:피자|케이크|케익|빵|수박|치즈|과일|두부|고기|초콜릿|초코|파이|타르트|스콘|쿠키|사과|감자|당근|고구마|딸기|망고|멜론|메론|복숭아|바나나|토마토|오이|양파|버터|떡|치킨|만두|생선|연어|참치|어묵|김치|호박|과자|디저트|음식|간식)$/;
const JOGAK_SCULPTURE_PREFIX_RE =
  /(?:대리석|석고|청동|화강암|화강석|얼음|모래|목재|나무|현대|추상|미술|예술|인체|반신|전신)$/;
const JOGAK_FOOD_WORD_RE =
  /(?:피자|케이크|케익|빵|식빵|바게트|크루아상|수박|치즈|과일|두부|고기|소고기|돼지고기|닭고기|스테이크|베이컨|햄|초콜릿|초코|파이|타르트|스콘|쿠키|사과|감자|고구마|당근|양파|오이|토마토|딸기|망고|멜론|메론|파인애플|복숭아|키위|오렌지|레몬|자몽|귤|바나나|아보카도|버터|떡|카스텔라|카스테라|브라우니|마카롱|와플|팬케이크|도넛|샌드위치|김밥|초밥|생선|연어|참치|어묵|만두|치킨|피클|단무지|김치|마늘|생강|호박|단호박|브로콜리|양배추|배추|파전|부침개|과자|크래커|비스킷|디저트|음식|간식|안주|식사|도시락|샐러드)/;
const JOGAK_BARE_FOOD_WORD_RE = /^(?:배|무)(?:를|가|는|와|도|만|의|랑|이나|라도)?$/;
const JOGAK_EAT_NEXT_RE =
  /^(?:먹|씹|삼키|삼켜|삼켰|베어|맛보|맛있|맛없|달콤|고소|바삭|촉촉|짭짤|매콤|새콤|시원|따뜻|따끈|식었|배불|남겼|남겨|나눠|잘라|썰|포장|배달|시켰|시켜|구워|구웠|튀겨|튀겼|삶아|삶았|볶아|볶았|데워|데웠)/;
const JOGAK_SCULPTURE_PREV_RE =
  /(?:대리석|석고|청동|화강암|화강석|목재|현대|추상|회화|미술|예술|박물관|미술관|전시|부조|환조)(?:은|는|이|가|을|를|의|와|과|랑|으로|로|에|에서)?$/;
const JOGAK_SCULPTURE_NEXT_RE =
  /^(?:작품|전시|미술|예술|기법|양식|분야|전공|학과|작가|미남|미녀)/;

const BICHUL_TAIL_RE =
  /^(?:$|까(?:요)?|게(?:요)?|래(?:요)?|지(?:도|는|만|요)?|뿐(?:이[가-힣]*)?|만큼|수록|듯(?:이|하[가-힣]*)?|터(?:이[가-힣]*)?|텐데(?:요)?|테니(?:까(?:요)?)?|걸(?:요)?|만(?:하[가-힣]*)?|뻔(?:했[가-힣]*|하[가-힣]*)?|거(?:야|다|라|든(?:요)?|예요|에요)?|건(?:데(?:요)?|가(?:요)?|지)?|것(?:이[가-힣]*|은|을|도|만)?)$/;
const BICHUN_TAIL_RE =
  /^(?:$|다(?:고(?:요)?|니(?:까)?|면|며|네(?:요)?|는|더라)?|데(?:요|도)?|지(?:도|는|만|요)?|가(?:요)?|걸(?:요)?|채(?:로)?|듯(?:이)?|만(?:큼)?|바|편|척|거(?:야|다|예요|에요)?|건(?:데)?|것(?:이[가-힣]*|은|을|도|만)?)$/;
const BICHU_SLANG_NEIGHBOR_RE =
  /(?:추천|비추천|강추|개추|싫어요|좋아요|누르|눌러|눌렀|박아|박았|테러|폭탄|사양|자제|댓글|게시글|리뷰|후기|별점|평점|구독|어그로)/;
const BICHUDA_KEYS: ReadonlySet<string> = new Set([
  '비춘', '비추는', '비춰', '비췄', '비추어', '비추고', '비추면', '비추며', '비출',
]);
const BICHUDA_LIGHT_CUE_RE =
  /달빛|햇빛|햇살|별빛|불빛|조명|손전등|가로등|등불|촛불|형광등|서광|광선|빛살|여명|노을|태양|(?<![가-힣])빛(?=$|[^가-힣]|(?:이|은|을|으로|로|에|의|도|만|과|처럼|보다)(?:$|[^가-힣]))/;
const BICHU_COUNT_NEXT_RE =
  /^\d[\d,]*(?:개|표|건|회|번|점|명|프로|%)(?:$|[^가-힣]|(?:가|는|도|만|나|이나|씩|쯤|정도|넘|이상|이하|미만|초과|받|달|찍|박))/;

const PIHAEGA_VERB_TAIL_RE =
  /^(?:다(?:가|고|니|니까|면|며|네|던|더라)?|고(?:요|서|도|는|만|자)?|며(?:요)?|면(?:서(?:요|는|도)?)?|는(?:데|지|가|걸|구나|군|다|듯)?|자(?:고|고요|마자|면|며|니|는|네|꾸나)?|지(?:요|만|도|는|를|말고|않[가-힣]*|못[가-힣]*)?|니(?:까(?:요)?|라)?|네(?:요)?|냐(?:고|고요)?|라(?:고|며|면|니|도)?|던(?:가|데|지)?|더라(?:고|도|면|니)?|려(?:고|면|며|나|니|는|다)?|리(?:라|요|까)?|기(?:요|는|도|를|만|에|로|가)?|게(?:요|나|서|도|는|만)?|요|서(?:요|는|도)?|도(?:요)?|야(?:지|죠|만|돼|되|겠[가-힣]*)?|(?:시|셔|셨|십|세|겠)[가-힣]*|잖아(?:요)?|죠)$/;
const PIHAEGAN_TAIL_RE =
  /^(?:$|다(?:고(?:요)?|니(?:까)?|면|며|네(?:요)?|는|더라)?|데(?:요|도)?|지(?:도|는|만|요)?|가(?:요)?|걸(?:요)?|채(?:로)?|듯(?:이)?)$/;
const PIHAEGAL_TAIL_RE = BICHUL_TAIL_RE;
const PIHAEGAGE_DAMAGE_NEXT_RE =
  /^(?:지원|보상|복구|구제|대출|접수|조사|현황|신고|수습|대상|주인|사장|업주|소상공인|자영업)/;
const PIHAEGAGE_DAMAGE_PREV_RE =
  /(?:홍수|태풍|침수|화재|폭우|수해|지진|산불|폭설|재난|재해|사고|사기|절도|강도|폭력|파손|영업|상권|시장|전통시장)$/;

const GAJA_TAIL_RE =
  /^(?:$|고(?:요)?|구(?:요|나)?|꾸나|요|마자|면|며|니(?:까(?:요)?)?|는|네(?:요)?)$/;
const GAZA_CONTEXT_NEXT_RE =
  /^(?:지구|시티|시(?:의|에|에서|는|가|를)?$|지역|북부|남부|중부|동부|서부|전역|국경|휴전|전쟁|봉쇄|난민|난민촌|민간인|피난민|주민|공습|폭격|포격|사망자|사상자|부상자|희생자|인질|사태|회랑|항구|해안|분쟁|교전|지상전|지상군|철수|진입|침공|피란|구호|임시휴전|인도적)/;
const GAZA_PLACE_NEXT_RE = /^(?:병원|학교|캠프|시내|도심|주택가|시설|인근|일대)/;
const GAZA_INCIDENT_AFTER_PLACE_RE =
  /^(?:공습|폭격|포격|타격|피격|사망|사상|부상|희생|피해|붕괴|파괴|봉쇄|진입|교전|난민|구호|철수|휴전|전쟁|사태)/;
const GAZA_CONTEXT_PREV_RE = /(?:팔레스타인|이스라엘|하마스|중동|라파|칸유니스)$/;

const SAE_INTERVAL_PREV_RE = /(?:그|이|저|어느|잠시|깜짝할|한눈판|눈깜짝할|어언|얼마)$/;
const SAE_BIRD_NEXT_RE =
  /^(?:날개|날(?:아|았|고|다|면|며|지|자|려|리|니|네|던|더|기|게|겠|으|을|은)|난(?:다|다고|데|지)|나는|울(?:어|었|고|다|면|며|지|자|려|리|니|네|던|음|부짖)|지저귀|지저겨|짹|앉|높이|떼(?:$|가|를|는|도|만|의|로|에)|소리|둥지|깃털|부리|모이|먹이|마리|잡(?:아|았|고|다|면|며|는|으|을|은|히|혀|혔|힌)|키우|키워|기르|길러|보이|보여|봤|있다|있어|있었|없다|없어|같|처럼|이다|이야|예요|에요|인가|인지|일까|구나)/;
const SAE_STRICT_BIRD_PREV_RE =
  /^(?:아기|어린|갇힌|야생|다친|죽은|날아가는|날아온|지저귀는|우짖는|새장)$/;

function isNewDeterminerSae(
  word: string,
  prevWord: string,
  nextValue: string,
  nextNextValue: string
): boolean {
  if (word !== '새' || nextValue === '') {
    return false;
  }
  if (
    SAE_BIRD_NEXT_RE.test(nextValue) ||
    SAE_STRICT_BIRD_PREV_RE.test(prevWord) ||
    (/^(?:한|두|세|네|다섯|몇|\d+)$/.test(nextValue) && nextNextValue.startsWith('마리'))
  ) {
    return false;
  }
  return true;
}

const HERALDRY_MUNJANG_RE =
  /(?:가문|왕가|왕실|황실|황가|귀족|기사단|영주|공작|후작|백작|자작|남작|방패|깃발|문장학|휘장|기사(?:의)?\s*문장)/;
const SENTENCE_MUNJANG_RE =
  /(?:문장부호|문장력|문장구조|문장\s*(?:성분|형식|부호|끝|처음|길이|수정|변환|입력|출력|분석|번역|작성|표현|교정|다듬))/;

const BEORIDA_KEYS: ReadonlySet<string> = new Set(['버리', '버려', '버렸', '버린', '버릴']);
const DISCARD_OBJECT_CUE_RE =
  /(?:쓰레기|물건|폐기|휴지|종이|봉투|박스|상자|병|캔|음식물|재활용|잡동사니|고물|폐지|부품|짐)/;
const AUX_BEORIDA_EXCLUDED_PREV_RE =
  /^(?:내가|네가|누가|엄마가|아빠가|다|뭐|이거|그거|저거|아까|진짜|상자|과자|피자|의자|사과|소파|카메라|단어|영어|오징어|문제|과제|화재|피해|냄새|샤워|타워|휴지|종이|비닐|그릇|접시|바구니|모자|감자|고구마|사자|호랑이|타자|기자|판사|의사|교사|회사|가게|노래|영화|드라마|바다|나라|도시|어머니|아버지|누나|언니|오빠|자기|여기|거기|저기|담배|침대|야채|기대|반대|이해|오해|손해|아내|막내|선배|후배|동네|세대|시대|무대|군대|부대|초대|광대|전체|단체|상태|형태|사태|부채|소재|재료|자재|현재|존재|어제|축제|결제|경제|삭제|해제|요새|자세|신세|왕겨|쌀겨)$/;
const AUX_BEORIDA_CAUSAL_RE =
  /(?:에서|아서|어서|여서|해서|돼서|와서|가서|줘서|봐서|써서|꺼서|떠서|나서|져서|쳐서|켜서|려서|워서|내서|빼서|깨서)$/;
const AUX_BEORIDA_ONE_SYL_VERB_RE =
  /^[가사자타와봐줘둬놔해돼써꺼떠서내빼깨채태쏴쳐져켜펴베떼메재파싸짜]$/;
const AUX_BEORIDA_GA_VERB_RE =
  /(?:들어|나|돌아|지나|올라|내려|날아|다가|따라|흘러|뛰어|걸어|넘어|달아|피해|찾아|밀려|끌려|사라|무너|잊혀|지워|녹아|식어|마셔|먹어|떠나|빠져|죽어|늙어|썩어|가져|데려|도망|이어|몰아|끌어|밀어|변해|쓰러져|사라져|무너져|굳어)가$/;
const AUX_BEORIDA_NA_VERB_RE =
  /(?:지|끝|떠|일어|생겨|나타|드러|벗어|튀어|흘러|달아|뛰어|피어|살아|깨어|화|겁|티|열)나$/;
const AUX_BEORIDA_WA_VERB_RE =
  /(?:나|들어|돌아|올라|내려|날아|다가|따라|흘러|뛰어|걸어|넘어|찾아|밀려|끌려|끌어|가져|데려|받아|사|달라|깨|치|비)와$/;
const AUX_BEORIDA_RA_VERB_RE =
  /(?:몰|올|잘|달|골|발|말|갈|자|바|따|사|오|가)라$/;
const AUX_BEORIDA_REO_VERB_RE =
  /(?:질|눌|불|흘|굴|들|일|실|쓰|부|오|가|걸|떨|버|거|들여|내려|올려|찔|잘|몰|달|골|발|말|갈)러$/;
const AUX_BEORIDA_SEO_VERB_RE =
  /(?:맞|앞장|나|올라|물러|돌아|일어|멈춰|앞)서$/;
const AUX_BEORIDA_TA_VERB_RE =
  /(?:불|애|속|녹아|갈아|올라|내려)타$/;
const AUX_BEORIDA_OPEN_VOWEL_LAST_RE =
  /[어아여겨져쳐켜려벼셔혀껴펴녀뎌며텨워숴돼봐놔줘둬꿔춰쏴써꺼떠해내깨빼채태때재배대베떼꿰]$/;

function isAuxiliaryBeoridaPrev(prevWord: string): boolean {
  if (!prevWord || AUX_BEORIDA_EXCLUDED_PREV_RE.test(prevWord)) {
    return false;
  }
  const last = prevWord[prevWord.length - 1];
  if (!isHangulSyllable(last) || hasBatchim(last)) {
    return false;
  }
  if (prevWord.length === 1) {
    return AUX_BEORIDA_ONE_SYL_VERB_RE.test(prevWord);
  }
  if (AUX_BEORIDA_CAUSAL_RE.test(prevWord)) {
    return false;
  }
  if (last === '가') {
    return AUX_BEORIDA_GA_VERB_RE.test(prevWord);
  }
  if (last === '나') {
    return AUX_BEORIDA_NA_VERB_RE.test(prevWord);
  }
  if (last === '와') {
    return AUX_BEORIDA_WA_VERB_RE.test(prevWord);
  }
  if (last === '라') {
    return AUX_BEORIDA_RA_VERB_RE.test(prevWord);
  }
  if (last === '러') {
    return AUX_BEORIDA_REO_VERB_RE.test(prevWord);
  }
  if (last === '서') {
    return AUX_BEORIDA_SEO_VERB_RE.test(prevWord);
  }
  if (last === '타') {
    return AUX_BEORIDA_TA_VERB_RE.test(prevWord);
  }
  return AUX_BEORIDA_OPEN_VOWEL_LAST_RE.test(last);
}

const FOOD_STORAGE_CUE_RE =
  /(?:김치|냉장|냉동|식량|곡물|곡식|쌀|과일|채소|야채|음식|식품|식재료|반찬|된장|고추장|간장|젓갈|장아찌|절임|발효|곳간|저장식품|상온|실온|저온|밀폐용기)/;
const FOOD_STORAGE_IMMEDIATE_PREV_RE =
  /(?:김치|냉장|냉동|식량|곡물|곡식|쌀|과일|채소|야채|음식|식품|식재료|반찬|된장|고추장|간장|젓갈|장아찌|절임|발효|상온|실온|저온)(?:을|를|은|는|이|가|도|만|으로|로|에|에서)?$/;
const DIGITAL_STORAGE_IMMEDIATE_PREV_RE =
  /(?:이미지|사진|파일|문서|설정|데이터|코드|텍스트|결과|링크|기록|내역|초안|버전|로그|캐시|메모|노트|화면|카드|캡처|스크린샷|영상|동영상|음성|녹음|오디오|프로젝트|작업|문장|어휘|사전|로컬|임시|자동|백업|클라우드|스토리지|디스크|메모리|PNG|JPG|JPEG|WEBP|PDF|JSON|CSV|TXT)(?:을|를|은|는|이|가|도|만|으로|로|에|에서)?$/i;

const PATCH_MEDICAL_STRONG_RE =
  /(?:파스|여드름|트러블|스팟|피부|니코틴|금연|눈가|아이\s*패치|볼\s*패치|코\s*패치|턱\s*패치|이마|미간|관절|근육|통증|멀미|상처|화상(?!\s*(?:회의|통화|채팅|수업|면접|강의|상담|진료|교육|미팅|연결|카메라|전화|장비|시스템|솔루션|앱|프로그램))|흉터|보습|진정|쿨링|온열|수면\s*패치|하이드로콜로이드|약국|피부과|화장품|올리브영)/;
const PATCH_SOFTWARE_CUE_RE =
  /(?:패치\s*노트|업데이트|버그|오류|릴리스|릴리즈|게임|밸런스|핫픽스|서버|앱|어플|클라이언트|수정|배포|버전|보안|취약점|긴급|정기|시스템|프로그램|소프트웨어|엔진|코드|브랜치|커밋|빌드|프레임|최적화|상향|하향|너프|버프|조정|기능|적용|롤백|\bv?\d+\.\d+\b|(?:한글|한국어|영문|일본어|언어|번역|유저|공식|비공식|데이원)\s*패치|패치\s*(?:파일|다운로드|다운|설치|적용|배포|링크|공지|일정|내역|내용|목록|용량|크기))/;
const PATCH_MEDICAL_STICK_RE = /붙(?:이|여|였|인|일)/;
const PATCH_IMMEDIATE_MED_PREV_RE =
  /(?:여드름|트러블|스팟|피부|니코틴|금연|눈가|아이|볼|코|턱|이마|미간|관절|근육|통증|멀미|상처|보습|진정|쿨링|온열|수면|파스|하이드로콜로이드|붙이는)$/;
const PATCH_IMMEDIATE_SW_PREV_RE =
  /(?:앱|어플|게임|서버|클라이언트|밸런스|보안|긴급|정기|핫픽스|업데이트|버그|오류|시스템|엔진|소프트웨어|프로그램|한글|한국어|영문|일본어|언어|번역|공식|비공식|유저|모드|데이원|\d+\.\d+)$/;
const PATCH_IMMEDIATE_SW_NEXT_RE =
  /^(?:노트|파일|다운로드|다운|설치|적용|배포|버전|릴리스|릴리즈|수정|업데이트|일정|공지|내역|내용|목록|롤백|링크|용량)/;

const ENGINE_TRAIN_CUE_RE = /(?:증기|기관차|기차|열차|철도)/;
const ENGINE_AIR_CUE_RE = /(?:항공기|비행기|제트|우주선|로켓)/;
const ENGINE_CAR_CUE_RE =
  /(?:자동차|차량|승용차|트럭|버스|오토바이|바이크|엔진오일|내연기관|디젤|가솔린|휘발유|배기량|실린더|연비|시동|소방차)/;
const ENGINE_TRAIN_IMMEDIATE_PREV_RE = /(?:증기|기관차|기차|열차|철도)(?:용|의)?$/;
const ENGINE_AIR_IMMEDIATE_PREV_RE = /(?:항공기|비행기|제트|우주선|로켓)(?:용|의)?$/;
const ENGINE_CAR_IMMEDIATE_PREV_RE =
  /(?:자동차|차량|승용차|트럭|버스|오토바이|바이크|내연기관|디젤|가솔린|휘발유|소방차)(?:용|의)?$/;
const ENGINE_SW_IMMEDIATE_PREV_RE =
  /(?:게임|검색|변환|렌더링|추론|추천|물리|그래픽|사운드|오디오|스크립트|브라우저|자바스크립트|정규식|템플릿|워크플로|워크플로우|자동화|규칙|룰|번역|음성|인식|합성|AI|ML|LLM|웹|앱|코어|핵심|신규|차세대|내장|자체|독자)(?:용|의)?$/i;

const BOKSA_COPY_PREFIX_RE =
  /(?:이미지|텍스트|링크|코드|파일|문서|문장|내용|결과|주소|URL|글|화면|카드|클립보드|전체|일괄|자동|빠른|단축)$/i;
const BOKSA_BLOCK_PREV_RE =
  /(?:태양|적외선|자외선|열|지구|대기|흑체|전자기|우주배경|호킹|미사|성당|안쪽|바깥쪽|발목)$/;
const BOKSA_BLOCK_NEXT_RE = /^(?:에너지|냉방|난방|냉각|평형|강도|방출|흡수|스펙트럼|파장)/;

const GONGYU_SHARE_PREFIX_RE =
  /(?:이미지|텍스트|링크|파일|문서|화면|결과|자료|정보|데이터|사진|영상|일정|위치|계정|코드|메모|노트|자막|오프라인|카톡|SNS|소셜|실시간|상호|공동)$/i;

const SUJEONGGWA_JOSA_RE =
  /^수정과(?:를|가|는|도|만|의|에|에서|로|랑|와|야|다|예요|에요|네|죠|라|부터|까지|처럼|보다|밖에|조차|마저)/;
const SUJEONG_CONJ_PREV_RE =
  /(?:버그|오류|코드|문서|오탐|데이터|설정|문장|문장부호|어휘|로직|엔진|기능|화면|스타일|레이아웃|텍스트|번역|오타|결함|이슈|규칙|정책|스펙|테스트|패치|UI|UX)$/i;
const SUJEONG_CONJ_NEXT_RE =
  /^(?:개선|추가|제거|삭제|변경|보완|정리|반영|배포|업데이트|리팩터링|패치|테스트|검증|리뷰|작업|관리|요청|이력|내역|사항|기능|오류|버그|성능|품질|안정성|호환성|최적화|어휘|문맥|보강|확장|강화)/;
const SUJEONG_CONJ_PAIR_NEXT1_RE =
  /^(?:성능|품질|속도|메모리|안정성|호환성|보안|기능|코드|문서|어휘|문맥|엔진|화면|UI|UX|로직|데이터|텍스트|패치)/i;
const SUJEONG_CONJ_PAIR_NEXT2_RE =
  /^(?:개선|추가|제거|삭제|변경|보완|정리|반영|배포|업데이트|최적화|강화|보강|확장|수정|해결|처리|대응)/;
const SUJEONG_BIO_CUE_RE =
  /(?:난자|정자|착상|배아|수정란|수정체|인공수정|체외수정|체내수정|시험관|임신|불임)/;

const TAP_BLOCK_PREV_RE = /(?:원|투|더블|멀티|갤럭시)$/;
const TAP_BLOCK_NEXT_RE = /^(?:댄스|댄서|핑|하우스|룸|볼)/;
const TAP_BLOCK_CUE_RE = /(?:댄스|댄서|생맥주|수제맥주|탭하우스|탭룸|멀티탭|콘센트)/;

const MENU_FOOD_STRONG_RE =
  /(?:메뉴판|점심|저녁|아침|브런치|야식|간식|오늘(?:의)?\s*메뉴|추천\s*메뉴|대표\s*메뉴|인기\s*메뉴|신메뉴|세트\s*메뉴|코스\s*메뉴|맛집|식당|카페|음식점|레스토랑|주점|술집|분식|배달|요리|음식|반찬|디저트|음료|커피|국밥|치킨|피자|라면|파스타|초밥|삼겹살|고깃집)/;
const MENU_UI_STRONG_RE =
  /(?:공유\s*메뉴|설정\s*메뉴|옵션\s*메뉴|오프라인|드롭다운|컨텍스트|메뉴바|사이드바|툴바|네비게이션|내비게이션|버튼|탭|UI|UX|앱|화면|클릭|터치|브라우저|모바일|데스크톱|데스크탑|웹|사이트|패치|업데이트|기능|파일|편집|도움말|메뉴\s*(?:항목|추가|제거|삭제|수정|전환|변경|구현|개선|열기|닫기|접기|펼치기|아이콘))/;
const MENU_UI_CONTEXT_RE = new RegExp(
  `${MENU_UI_STRONG_RE.source}|(?:공유|설정|옵션|선택|열기|열고|열어|열면|열었|닫기|상단|하단|메인|서브|추가|제거|전환|변경|항목)`
);
const MENU_FOOD_CONTEXT_RE = MENU_FOOD_STRONG_RE;

const TWO_TOKEN_MOM_RE =
  /^몸(?:은|는|이|가|을|를|의|도|만|에게|한테|께|으로|로|까지|부터|조차|마저)?$/;

const SINO_GEON_NOUNS: ReadonlySet<string> = new Set([
  '안건', '문건', '관건', '인건', '건건', '선건', '전건', '본건', '원건',
]);

const STREET_PREFIXES: readonly string[] = [
  '밤', '뒷', '앞', '길', '큰', '작은', '번화', '시장', '먹자', '대학',
  '가로수', '도심', '옛', '시내', '중심', '상가', '유흥', '명동', '홍대',
  '강남', '이태원', '서울', '동네', '골목',
];

const GEORI_VERB_ENDING_RE =
  /^(?:다|는|고|며|면|려|렸|린|릴|네|지|ㄴ다|던|자|기|니|나|군|는데|지만|니까|듯)/;

const NUMBER_WORD_RE = /^(\d[\d,]*(?:\.\d+)?)/;
const PRICE_UNIT_RE = /^(?:만|억)?(?:원|달러|엔|%)/;
const KEYCAP_COUNTER_RE = /^(?:회|시간|개|번|명|배|차|단계|종|가지|일|개월|주|년|살|점)/;
const AN_NEG_BLOCK_RE =
  /^안(?:경|녕|개|정|전|내|주|기(?!쁘|뻐|뻤|쁜|쁨|대)|겨|겼|긴|길(?!어|었)|고(?:$|서|도|는|만)|쪽|방|부|심|타|락|위|식|마|장|과|면|도|목|치|배|건|보|팎|에(?:서|는|도)?|으로(?:는|도)?|의|이(?:라|야|다)?|을|은|만|까지|부터)/;
const SPATIAL_AN_NEXT_NOUN_RE =
  /^(?:온도|공기|분위기|상황|냄새|소리|빛|풍경|모습|구석|곳곳|사람|물건|전부|모두|물|불|쪽|밖|팎|기온|습도|조명|인테리어|구조|공간|바닥|벽|천장|좌석|객실|내부)(?:들)?(?:은|는|이|가|을|를|의|에|에서|도|만|까지|부터|으로|로|와|과|랑|이나|나|조차|마저|뿐|처럼|보다)?$/;
const SPATIAL_AN_CONTAINER_RE =
  /(?:방|실|관|함|통|고|집|차|손|눈|입|품|속|마음|맘|가슴|머리|가방|주머니|서랍|금고|건물|버스|지하철|상자|박스|병|컵|그릇)$/;
const SPATIAL_AN_OBJECT_NOUN_RE =
  /^(?:침대|책상|의자|소파|탁자|테이블|선반|옷장|장롱|서랍|화장대|거울|창문|커튼|카펫|러그|이불|베개|매트리스|에어컨|선풍기|냉장고|세탁기|컴퓨터|노트북|모니터|키보드|핸드폰|스마트폰|휴대폰|지갑|열쇠|현금|서류|문서|봉투|편지|사진|인형|선물|보물|반지|카드|신발|우산|안경|모자|가구|가전|짐|옷|책|돈|음식|커피|음료|간식|시계|달력|화분|쓰레기|휴지|벽지|승객|손님|기사|고양이|강아지|벌레|먼지|물기|습기|열기|냉기|연기|불빛|햇빛|그림자)(?:들)?(?:은|는|이|가|을|를|의|에|에서|도|만|까지|부터|으로|로|와|과|랑|이나|나|조차|마저|뿐|처럼|보다)?$/;
const AN_PREDICATE_ENDING_RE =
  /(?:다|요|어|아|여|해|돼|워|러|지|고|면|네|냐|니|음|ㅁ|서|는데|지만|더라|겠|었|았|했|됐|됨|임|함)$/;
const MOT_NEG_BLOCK_RE = /^못(?:난|지|을|이(?!기|겨|겼|긴|길|김)|은|에|으로|도|만|의|과|까지|질|박)/;
const QUESTION_PREFIX_RE =
  /^(?:왜(?!소|곡|성|가리|란|색|군|관|구|장|화|인)|뭘|뭐|무엇|누구|어디|어떻게|어째서|얼마나|무슨|어떤)/;
const PROMO_PRICE_GLOBAL_RE = /(?:\d[\d,]*\s*(?:만|억)?(?:원|달러|엔)|\d+%)/g;
const PURE_HANGUL_RE = /[가-힣]/;
const DIGIT_RE = /[0-9]/;

const CALLBACK_RATE = 0.7;
const CALLBACK_WINDOW = 4;
const MOTIF_WINDOW = 6;
const MOTIF_RATE = 0.3;
const MOTIF_CAP = 3;
const CONTRAST_RATE = 0.05;
// Below this density nothing is guaranteed a slot, so question runs must not escalate either.
const PRIORITY_MIN_DENSITY = 50;
// Rhythm decisions draw from their own stream so they never shift the base emoji picks.
const RHYTHM_SEED_SALT = 0x5bd1e995;

function toKoreanCueText(input: string): string {
  return splitGraphemes(input)
    .filter((g) => /^[→⇒➡]/.test(g) || !isEmojiGrapheme(g))
    .join('')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ ?\r?\n ?/g, '\n')
    .trim();
}

const THEME_WORD_INITIAL_KEYWORDS: ReadonlySet<string> = new Set([
  '자첫', '자둘', '자셋', '자첫자막', '관크', '중블', '종일반', '총막', '막공', '첫공', '캐슷',
  '장검', '성검', '마검', '보검', '명검', '단검', '대검', '쌍검', '검사',
]);

const STANDALONE_NOUN_KEYS: ReadonlySet<string> = new Set(['오글', '넘버', '오케', '페어', '첫공']);
const BATCHIM_NOUN_TAIL_RE =
  /^(?:(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|에는|에서는|에도|에게|한테|께|까지|부터|조차|마저|처럼|보다|이나|이라도|뿐|만큼|이야|이여|이다|입니다|이고|인데)|들(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|까지|부터)?)?$/;
const VOWEL_NOUN_TAIL_RE =
  /^(?:(?:는|가|를|와|로|랑|의|도|만|에|에서|에는|에서는|에도|에게|한테|께|까지|부터|조차|마저|처럼|보다|나|라도|뿐|만큼|야|여|다|입니다|고|ㄴ데)|들(?:은|이|을|과|으로|로|이랑|의|도|만|에|에서|까지|부터)?)?$/;
const JAMAK_THEATER_TAIL_RE =
  /^(?:(?:은|이|을|의|도|만|과|으로|로|에|에서|에는|에서는|에도|까지|부터|조차|마저|처럼|보다|이나|이라도|이야|이여|이다|입니다|이고|인데)|(?:하|해|했|할|한|함|합)[가-힣]*)?$/;
const SUBTITLE_NEXT_MODIFIER_RE = /^(?:안|못|잘|다|전혀|아예|계속|갑자기|자꾸|왜|도)$/;
const SUBTITLE_DISPLAY_RE =
  /^(?:켜|켰|끄|껐|꺼|달|넣|깔|띄우|띄워|입히|입혀|입혔|지원|제공|설정|싱크|번역|제작|파일|옵션|기능|크기|폰트|색상|위치|유무|없이|없어|없다|없네|없으면|나오|나와|나왔|나온|보이|보여|보였|보인|뜨|떴|떠|뜬|밀리|밀려|밀렸|깨지|깨져|깨졌|영어|한글|한국어|일본어|중국어|영문|국문|외국어|자동|실시간)/;

function isWordFinalPrayerKey(key: string): boolean {
  return key.endsWith('소서') || key === '비나이다' || key === '신이시여';
}

function countOccurrences(text: string, keyword: string): number {
  if (!keyword) {
    return 0;
  }
  if (keyword === '종일반' && isChildcareContext(text)) {
    return 0;
  }
  if (keyword === '포도알' && isFruitGrapeContext(text)) {
    return 0;
  }
  let count = 0;
  let pos = 0;
  while (pos < text.length) {
    const idx = text.indexOf(keyword, pos);
    if (idx === -1) {
      break;
    }
    if (keyword === '연차' && idx > 0 && /[0-9]/.test(text[idx - 1])) {
      pos = idx + keyword.length;
      continue;
    }
    if (THEME_WORD_INITIAL_KEYWORDS.has(keyword) && idx > 0 && isHangulSyllable(text[idx - 1])) {
      pos = idx + keyword.length;
      continue;
    }
    if (hasUnrelatedTail(text.slice(idx), keyword, keyword.length)) {
      pos = idx + keyword.length;
      continue;
    }
    if (
      keyword === '검사' &&
      (/^(?:하|해|했|할|한|함|받|결과|소견|수치|대상|비용|예약|항목|키트|청|장|관|원)/.test(
        text.slice(idx + keyword.length)
      ) ||
        /(?:체력|건강|혈액|소변|시력|청력|정밀|종합|안전|품질|보안|성능)\s*$/.test(
          text.slice(0, idx)
        ))
    ) {
      pos = idx + keyword.length;
      continue;
    }
    if (keyword === '첫공') {
      const tail = (text.slice(idx + keyword.length).match(/^[가-힣]*/) ?? [''])[0];
      if (!BATCHIM_NOUN_TAIL_RE.test(tail)) {
        pos = idx + keyword.length;
        continue;
      }
    }
    if (isWordFinalPrayerKey(keyword)) {
      const nextChar = text[idx + keyword.length];
      if (nextChar !== undefined && isHangulSyllable(nextChar)) {
        pos = idx + keyword.length;
        continue;
      }
    }
    count += 1;
    pos = idx + keyword.length;
  }
  return count;
}

/**
 * Scores the 16 curated themes by keyword matches and returns the best fit or fallback.
 */
export function detectTheme(input: string): ThemeProfile {
  const wordCharLen = input.replace(/[^가-힣A-Za-z0-9]/g, '').length;
  const vetoFan = FAN_FAREWELL_VETO_RE.test(input);
  let best: ThemeProfile | null = null;
  let bestScore = 0;

  for (const theme of THEME_PROFILES) {
    if (vetoFan && theme.id === 'fan') {
      continue;
    }
    const score = theme.keywords.reduce(
      (sum, kw) => sum + countOccurrences(input, kw) * (kw.length >= 3 ? 1.5 : 1),
      0
    );
    if (score > bestScore && (score >= 2 || (wordCharLen < 45 && score > 0))) {
      bestScore = score;
      best = theme;
    }
  }

  return best ?? FALLBACK_THEME;
}

// Longest first, so `한정판` is read once instead of also counting as `한정`.
const PROMO_CUE_RE = new RegExp(
  [...PROMO_EXCLUSIVE_CUES, ...PROMO_SECONDARY_CUES].sort((a, b) => b.length - a.length).join('|'),
  'g'
);

function scorePromoCues(input: string): { exclusive: number; secondary: number } {
  const cues = [...new Set(input.match(PROMO_CUE_RE) ?? [])];
  const exclusive = cues.filter((cue) => PROMO_EXCLUSIVE_CUES.includes(cue)).length;
  return { exclusive: exclusive * 2, secondary: cues.length - exclusive };
}

/**
 * Automatically selects the meme style profile from the input text without user presets.
 */
export function detectAutoStyle(input: string, theme: ThemeProfile): StyleId {
  const priceMatches = input.match(PROMO_PRICE_GLOBAL_RE);
  const priceScore = Math.min(5, (priceMatches?.length ?? 0) * 2.5);
  const { exclusive, secondary } = scorePromoCues(input);
  // Prices or percentages alone are ordinary prose; promo style would rewrite their digits.
  const cueScore = exclusive + secondary;
  if (cueScore > 0 && priceScore + cueScore >= 4 && !hasPromoComplaintVeto(input)) {
    return 'promo';
  }

  const exclusiveHype = HYPE_EXCLUSIVE_CUES.reduce(
    (sum, cue) => sum + (input.includes(cue) ? 2 : 0),
    0
  );
  const praiseHype = HYPE_PRAISE_CUES.reduce(
    (sum, cue) => sum + (input.includes(cue) ? 1.2 : 0),
    0
  );
  const hasCoreHype = exclusiveHype > 0 || praiseHype > 0;
  const ampHype = hasCoreHype
    ? HYPE_AMPLIFIER_CUES.reduce((sum, cue) => sum + (input.includes(cue) ? 0.8 : 0), 0)
    : 0;
  const hasDarkVeto =
    HYPE_DARK_VETO_THEMES.has(theme.id) ||
    HYPE_DARK_MARKERS.some((marker) => input.includes(marker));
  const hypeScore = exclusiveHype + praiseHype + ampHype - (hasDarkVeto ? 4 : 0);
  if (hypeScore >= 3.5) {
    return 'hype';
  }

  return 'madness';
}

/**
 * Inspects input text and returns detected theme, genre, style, and default speaker persona.
 * A detected genre keeps percentages and praise words from tipping the text into promo or hype.
 */
export function analyzeInput(input: string, language: LanguageMode = 'auto'): InputAnalysis {
  if ((language === 'auto' ? detectLanguage(input) : language) === 'ja') {
    return analyzeJapanese(input);
  }
  const cueText = toKoreanCueText(input);
  const rhetoric =
    scorePromoCues(cueText).exclusive >= 4 && !hasPromoComplaintVeto(cueText)
      ? null
      : detectRhetoric(cueText);
  const theme = rhetoric?.theme ?? detectTheme(cueText);
  const style = rhetoric ? 'madness' : detectAutoStyle(cueText, theme);
  return {
    theme,
    rhetoric: rhetoric?.id ?? null,
    style,
    persona: theme.emoji,
    detectedLanguage: 'ko',
  };
}

function toFullwidthDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) =>
    String.fromCharCode(0xff10 + Number(digit))
  );
}

function isBlockedMimeticGeori(word: string, start: number, end: number): boolean {
  if (word.slice(start, end) !== '거리' || start === 0) {
    return false;
  }
  const before = word.slice(0, start);
  if (STREET_PREFIXES.some((prefix) => before.endsWith(prefix))) {
    return false;
  }
  const after = word.slice(end);
  return after.length === 0 ? false : GEORI_VERB_ENDING_RE.test(after);
}

function isBlockedInnerMatch(word: string, start: number, end: number): boolean {
  if (isBlockedMimeticGeori(word, start, end)) {
    return true;
  }
  const sub = word.slice(start, end);
  if (sub === '주의' && start > 0) {
    return true;
  }
  if (sub === '지도' && /^[자력부하원층]/.test(word.slice(end))) {
    return true;
  }
  if (sub === '져서' && start > 0) {
    return true;
  }
  if (sub === '사랑' && start > 0 && end === word.length) {
    return true;
  }
  if (sub === '연차' && /\d/.test(word.slice(0, start))) {
    return true;
  }
  if (sub.endsWith('불가') && word.slice(end).startsWith('능')) {
    return true;
  }
  if (sub.endsWith('취소') && word.slice(end).startsWith('표')) {
    return true;
  }
  if (sub === '죽이' && start > 0 && end === word.length) {
    return true;
  }
  if (sub === '머리' && start > 0 && /(?:글|말|책|줄|표|들|날)$/.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '터널' && start > 0 && !TUNNEL_COMPOUND_PREFIX_RE.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '행성' && start > 0 && !PLANET_COMPOUND_PREFIX_RE.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '사고' && start > 0 && !ACCIDENT_COMPOUND_PREFIX_RE.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '워프' && start > 0 && word.slice(0, start).endsWith('파')) {
    return true;
  }
  if (sub === '혹성' && start > 0 && /(?:잔|가|현|유|매|미|의|고)$/.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '투어' && start > 0 && /^(?:(?:앞|맞|입|말)?다|서)$/.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '조각' && start > 0) {
    const rawBefore = word.slice(0, start);
    const before = rawBefore.replace(/(?:한|두|세|네|반|\d+)$/, '');
    if (
      JOGAK_FOOD_PREFIX_RE.test(rawBefore) ||
      JOGAK_SCULPTURE_PREFIX_RE.test(rawBefore) ||
      rawBefore === '배' ||
      rawBefore === '무' ||
      (before.length > 0 &&
        (JOGAK_FOOD_PREFIX_RE.test(before) ||
          JOGAK_SCULPTURE_PREFIX_RE.test(before) ||
          before === '배' ||
          before === '무'))
    ) {
      return true;
    }
  }
  if (sub === '부정' && start > 0) {
    return true;
  }
  if (sub === '복사' && start > 0 && !BOKSA_COPY_PREFIX_RE.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '공유' && start > 0 && !GONGYU_SHARE_PREFIX_RE.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '수면' && start > 0 && /(?:공유|해|호|강|저|내|표)$/.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '변환' && start > 0 && /(?:주|해|강|수|답)$/.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '정체' && start > 0 && word.slice(0, start).endsWith('수')) {
    return true;
  }
  if (sub === '문의' && start === 1 && /[가-힣]/.test(word[0])) {
    return true;
  }
  if (sub === '기능' && start > 0 && /(?:역|무|저)$/.test(word.slice(0, start))) {
    return true;
  }
  if (sub === '사기' && start > 0 && word.slice(0, start).endsWith('복')) {
    return true;
  }
  return hasUnrelatedTail(word, sub, end);
}

/**
 * `사기` is game slang for overpowered, but `사기 위해` and `사기로 했다` are the verb "to buy".
 */
function isBuyingVerb(word: string, nextWord: string): boolean {
  return (
    (word === '사기' && /^(?:위|전|직전|힘|어|쉬|쉽|좋|싫|시작)/.test(nextWord)) ||
    (word === '사기로' && /^(?:했|한|하)/.test(nextWord)) ||
    word.startsWith('사기엔')
  );
}

interface NumberSlot {
  emoji: string;
  score: number;
  offset: number;
}

function readNumber(token: TextToken | undefined): number | null {
  const match = token?.type === 'word' ? token.value.match(NUMBER_WORD_RE) : null;
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

const ARROW_END_RE = new RegExp(`${ARROW_SOURCE}$`);
const ARROW_START_RE = new RegExp(`^=?${ARROW_SOURCE}`);
const SIGN_RE = /[+\-−]$/;
const UNIT_JOSA = '(?:으로|로|에서|까지|부터|은|는|이|가|을|를|의|도|씩|간)';
const UNIT_JOSA_RE = new RegExp(`${UNIT_JOSA}+$`);
const KNOWN_UNIT_RE = /^(?:만(?!큼)|억|초|분|시간|배|회|명|원)/;
// Units that may stand apart from their number (`50 초`, `500 ms`). Other words there are not units.
const SPACED_UNIT_RE = new RegExp(
  `^(?:만|억|초|분|시간|배|회|명|원|개|번|점|일|칸|턴|단계|레벨|%|%?[A-Za-z]+)${UNIT_JOSA}?$`
);
// Words after a changed number that describe the change or open the next stat: `10초 → 8 하향`.
const NOT_UNIT_RE = new RegExp(
  `^(?:상향|하향|증가|감소|상승|하락|버프|너프|강화|약화|조정|변경|수정|적용|${SPEC_STAT_RE.source})`
);

interface NumberSpan {
  value: number;
  /** Empty only when no unit was written; an unfamiliar one such as `ms` is kept as it is. */
  unit: string;
  sign: '+' | '-' | null;
  /** First and last token of the number, including its sign and a unit written apart from it. */
  start: number;
  end: number;
}

/** Steps over spaces, closing brackets or quotes, and the shaft of `->`. */
function skipBridge(tokens: readonly TextToken[], from: number, step: 1 | -1): number {
  let at = from;
  while (
    tokens[at]?.type === 'space' ||
    (tokens[at]?.type === 'punct' && /^[-)\]}"'’”]+$/.test(tokens[at].value))
  ) {
    at += step;
  }
  return at;
}

function isArrow(token: TextToken | undefined): boolean {
  return token?.type === 'other' && ARROW_START_RE.test(token.value);
}

function readUnit(written: string): string {
  return written.match(KNOWN_UNIT_RE)?.[0] ?? written.replace(UNIT_JOSA_RE, '').toLowerCase();
}

interface ChangeMark {
  /** Index of the arrow, or of the `에서` word. */
  at: number;
  kind: 'arrow' | 'from';
}

/**
 * Finds the arrow or `에서` right before a number that starts at `start` (sign included) and sits at `ti`.
 */
function findChangeMark(tokens: readonly TextToken[], start: number, ti: number): ChangeMark | null {
  // `→-5` and `→+5` glue the sign onto the arrow side, so look at what remains without it.
  if (start < ti && ARROW_END_RE.test(tokens[start].value.replace(SIGN_RE, ''))) {
    return { at: start, kind: 'arrow' };
  }
  let at = start - 1;
  while (tokens[at]?.type === 'space') {
    at -= 1;
  }
  if (tokens[at]?.type === 'other' && ARROW_END_RE.test(tokens[at].value)) {
    return { at, kind: 'arrow' };
  }
  return tokens[at]?.value.endsWith('에서') ? { at, kind: 'from' } : null;
}

/**
 * Reads a number with the sign glued to it and its unit, attached or spaced.
 * A hyphen between two numbers is a range, not a sign.
 */
function readSpan(tokens: readonly TextToken[], ti: number): NumberSpan | null {
  const value = readNumber(tokens[ti]);
  if (value === null) {
    return null;
  }
  const glued = tokens[ti - 1];
  const isRange = glued?.value.length === 1 && readNumber(tokens[ti - 2]) !== null;
  const mark =
    glued && glued.type !== 'word' && !isRange ? glued.value.match(SIGN_RE)?.[0] : undefined;
  const sign = mark === undefined ? null : mark === '+' ? '+' : '-';
  const start = sign === null ? ti : ti - 1;

  const attached = tokens[ti].value.replace(NUMBER_WORD_RE, '');
  const apart = tokens[ti + 1]?.type === 'space' ? tokens[ti + 2] : undefined;
  const isListedUnit = apart !== undefined && SPACED_UNIT_RE.test(apart.value);
  // On either side of a change, an unfamiliar word after the number is its unit: `5 스택 → 500 밀리초`.
  const isUnfamiliarUnit = (word: string): boolean => {
    const mark = findChangeMark(tokens, start, ti);
    return (
      !NOT_UNIT_RE.test(word) &&
      (mark?.kind === 'arrow' ||
        (mark?.kind === 'from' && word.endsWith('로')) ||
        word.endsWith('에서') ||
        isArrow(tokens[skipBridge(tokens, ti + 3, 1)]))
    );
  };
  const isApartUnit =
    attached === '' &&
    apart !== undefined &&
    (isListedUnit ||
      (apart.type === 'word' && readNumber(apart) === null && isUnfamiliarUnit(apart.value)));
  // Listed units are matched whole, so `회복` or `분노` is not cut down to `회` or `분`.
  const apartUnit = isListedUnit
    ? readUnit(apart.value)
    : apart?.value.replace(UNIT_JOSA_RE, '').toLowerCase();
  return {
    value: sign === '-' ? -value : value,
    unit: isApartUnit ? (apartUnit ?? '') : readUnit(attached),
    sign,
    start,
    end: isApartUnit ? ti + 2 : ti,
  };
}

/**
 * Finds the number a change started from: `A → B`, `A->B`, or `A에서 B로`.
 */
function readOrigin(tokens: readonly TextToken[], ti: number, target: NumberSpan): NumberSpan | null {
  const mark = findChangeMark(tokens, target.start, ti);
  if (!mark || (mark.kind === 'from' && !tokens[target.end].value.endsWith('로'))) {
    return null;
  }
  const last = mark.kind === 'arrow' ? skipBridge(tokens, mark.at - 1, -1) : mark.at;
  const attached = readSpan(tokens, last);
  if (attached) {
    return attached;
  }
  const spaced = readSpan(tokens, last - 2);
  return spaced?.end === last ? spaced : null;
}

/** `10 → 8초` shares one unit written once; `1만 → 9000` and `1초 → 500ms` do not compare directly. */
function hasSameUnit(a: NumberSpan, b: NumberSpan): boolean {
  return a.unit === b.unit || ((a.unit === '' || b.unit === '') && !/^[만억]$/.test(a.unit + b.unit));
}

/** True for the left side of a change, whose own sign is a value rather than a direction. */
function startsChange(tokens: readonly TextToken[], span: NumberSpan): boolean {
  return (
    tokens[span.end].value.endsWith('에서') || isArrow(tokens[skipBridge(tokens, span.end + 1, 1)])
  );
}

/**
 * Picks the emoji for a number in spec or patch text: change direction first, then sign, then unit.
 */
function pickSpecSlot(tokens: readonly TextToken[], ti: number, rand: () => number): NumberSlot {
  const word = tokens[ti].value;
  const target = readSpan(tokens, ti);
  const value = target?.value ?? 0;
  const before = tokens.slice(0, ti).filter((t) => t.type !== 'space');
  const origin = target && readOrigin(tokens, ti, target);
  const pointTo = (isUp: boolean, score: number): NumberSlot => ({
    emoji: pickOne(isUp ? ['⬆️', '📈'] : ['⬇️', '📉'], rand),
    score,
    offset: word.length,
  });
  if (origin && hasSameUnit(origin, target) && origin.value !== value) {
    return pointTo(value > origin.value, 93);
  }
  if (!origin && target?.sign && !startsChange(tokens, target)) {
    return pointTo(target.sign === '+', 91);
  }

  const digits = word.match(NUMBER_WORD_RE)?.[1] ?? '';
  const unit = word.slice(digits.length);
  const isChance = before.slice(-2).some((t) => t.value.startsWith('확률'));
  const unitEmoji = unit.startsWith('초')
    ? '⏱️'
    : unit.startsWith('배')
      ? '💥'
      : unit.startsWith('%')
        ? isChance ? '🎲' : value >= 100 ? '💥' : '📊'
        : null;
  return unitEmoji
    ? { emoji: unitEmoji, score: 84, offset: digits.length + 1 }
    : { emoji: '📊', score: 62, offset: word.length };
}

/**
 * Exaggerated quantities in prose (`70억 명`, `1000%`). Money amounts stay ordinary numbers.
 */
function pickHyperbolicNumber(word: string, nextWord: string, rand: () => number): NumberSlot | null {
  const match = word.match(/^(\d[\d,]*)(억|조|%)(.*)$/);
  if (
    !match ||
    (match[2] === '조' && match[3].startsWith('각')) ||
    /^(?:원|달러|엔)/.test(match[3]) ||
    /^(?:원|달러|엔)/.test(nextWord) ||
    /^\d[\d,]*(?:만|억)?(?:원|달러|엔)/.test(nextWord)
  ) {
    return null;
  }
  const value = Number(match[1].replace(/,/g, ''));
  if (match[2] === '%' && value < 100) {
    return null;
  }
  const pool =
    match[2] === '%'
      ? value > 100 ? ['💯🔥', '🤯'] : ['💯']
      : match[2] === '억' && value >= 70 && value <= 82 ? ['🌍', '🤯'] : ['🤯', '💥'];
  return { emoji: pickOne(pool, rand), score: 95, offset: match[1].length + 1 };
}

/**
 * True when the written word is an allowed inflection standing on its own. `회의-테크`, `(주)회의`,
 * and `업무.com` are names even though one of their tokens is an ordinary noun.
 */
function isContrastWord(tokens: readonly TextToken[], ti: number, forms: RegExp): boolean {
  const [prev, next, afterNext] = [tokens[ti - 1], tokens[ti + 1], tokens[ti + 2]];
  return (
    forms.test(tokens[ti].value) &&
    (!prev || prev.type === 'space' || /^["'“‘]+$/.test(prev.value)) &&
    (!next ||
      next.type === 'space' ||
      /^[ㄱ-ㅎㅏ-ㅣ]+$/.test(next.value) ||
      (/^[.,!?~…"'”’]+$/.test(next.value) && afterNext?.type !== 'word'))
  );
}

function matchPronounLength(word: string, set: ReadonlySet<string>): number {
  if (PRONOUN_SKIP_PREFIXES.some((prefix) => word.startsWith(prefix))) {
    return 0;
  }
  const maxLen = Math.min(3, word.length);
  for (let len = maxLen; len > 0; len -= 1) {
    const head = word.slice(0, len);
    if (!set.has(head)) {
      continue;
    }
    if (BARE_ONLY_PRONOUNS.has(head) && word !== head && word !== `${head}가`) {
      continue;
    }
    if (JOSA_CHAIN_RE.test(word.slice(len))) {
      return len;
    }
  }
  return 0;
}

function isSafeFinalGeon(word: string): boolean {
  if (word.length < 2 || !word.endsWith('건')) {
    return false;
  }
  if (SINO_GEON_NOUNS.has(word)) {
    return false;
  }
  if (Object.hasOwn(SEMANTIC_MEME_DICT, word) || Object.hasOwn(KO_EMOJI_INDEX, word)) {
    return false;
  }
  const prev = word[word.length - 2];
  return isHangulSyllable(prev) && disassemble(prev).endsWith('ㄴ');
}

function parsePunInsertions(
  word: string,
  matchStart: number,
  template: string
): readonly (readonly [number, string])[] {
  const insertions: (readonly [number, string])[] = [];
  let cursor = matchStart;
  for (const g of splitGraphemes(template)) {
    if (isEmojiGrapheme(g)) {
      insertions.push([cursor, g]);
    } else if (cursor < word.length && g === word[cursor]) {
      cursor += 1;
    } else if (PURE_HANGUL_RE.test(g) || DIGIT_RE.test(g)) {
      cursor += 1;
    } else {
      insertions.push([cursor, g]);
    }
  }
  return insertions;
}

function hasSpanOverlap(a: SlotCandidate, b: SlotCandidate): boolean {
  if (a.spanEnd <= a.spanStart || b.spanEnd <= b.spanStart) {
    return false;
  }
  return Math.max(a.spanStart, b.spanStart) < Math.min(a.spanEnd, b.spanEnd);
}

function hasRepeatConflict(
  a: SlotCandidate,
  b: SlotCandidate,
  windowSyllables: number,
  signature: readonly string[]
): boolean {
  if (a.repeatCheckEmojis.length === 0 || b.repeatCheckEmojis.length === 0) {
    return false;
  }
  const dist = Math.abs(a.syllablePos - b.syllablePos);
  const isCallback = a.recurring && b.recurring && a.coreKey === b.coreKey;
  const isMotif = a.repeatCheckEmojis.every((emoji) => signature.includes(emoji));
  const window = Math.min(
    windowSyllables,
    isCallback ? CALLBACK_WINDOW : isMotif ? MOTIF_WINDOW : windowSyllables
  );
  if (dist >= window) {
    return false;
  }
  return a.repeatCheckEmojis.some((emoji) => b.repeatCheckEmojis.includes(emoji));
}

function shouldSuppressForHypeStack(emoji: string, isIntensifier: boolean, rand: () => number): string {
  const graphemes = splitGraphemes(emoji);
  if (graphemes.length !== 1) {
    return emoji;
  }
  if (isIntensifier) {
    return `${emoji}${emoji}`;
  }
  if (rand() < 0.35) {
    return `${emoji}${emoji}`;
  }
  return emoji;
}

function applyStacking(
  emoji: string,
  allowStack: boolean,
  isIntensifier: boolean,
  rand: () => number
): string {
  if (!allowStack) {
    return emoji;
  }
  return shouldSuppressForHypeStack(emoji, isIntensifier, rand);
}

/** Adds emojis at code-point offsets, so a surrogate pair such as `𠮷` counts as one character. */
function insertAt(text: string, insertions: readonly (readonly [number, string])[]): string {
  const chars = Array.from(text);
  let out = '';
  for (let i = 0; i <= chars.length; i += 1) {
    for (const [pos, em] of insertions) {
      if (pos === i) {
        out += em;
      }
    }
    if (i < chars.length) {
      out += chars[i];
    }
  }
  return out;
}

const VOICING_MARKS: ReadonlySet<string> = new Set(['\uFF9E', '\uFF9F', '\u3099', '\u309A']);

function renderToken(
  token: TextToken,
  selected: readonly SlotCandidate[],
  style: StyleId,
  splitWords: boolean,
  stackEmojis: boolean,
  insertOnly: boolean,
  rand: () => number
): string {
  if (selected.length === 0) {
    return token.value;
  }

  if (insertOnly) {
    const chars = Array.from(token.value);
    const snapVoicing = (pos: number): number => {
      let p = pos;
      while (p < chars.length && VOICING_MARKS.has(chars[p])) {
        p += 1;
      }
      return p;
    };
    return insertAt(
      token.value,
      selected
        .map((c) => ({ c, offset: snapVoicing(c.offset) }))
        // An emoji right after a dangling joiner would fuse with the character before it.
        .filter(({ offset }) => chars[offset - 1] !== '\u200D')
        .map(({ c, offset }) => [
          offset,
          c.stackTimes
            ? c.emoji.repeat(c.stackTimes)
            : applyStacking(c.emoji, stackEmojis && c.kind === 'word', Boolean(c.stackable), rand),
        ])
    );
  }

  const wholeReplacement = selected.find((c) => c.replacement !== undefined);
  if (wholeReplacement) {
    return wholeReplacement.replacement ?? token.value;
  }

  const insertions = selected.flatMap((c) => {
    const rawList: readonly (readonly [number, string])[] =
      c.insertions ?? [[c.offset, c.emoji]];
    if (
      c.kind === 'pun' ||
      c.kind === 'custom' ||
      c.insertions !== undefined ||
      (style !== 'hype' && !stackEmojis && !c.stackTimes)
    ) {
      return rawList;
    }
    if (c.stackTimes) {
      return rawList.map(([pos, em]) => [pos, em.repeat(c.stackTimes ?? 1)] as const);
    }
    return rawList.map(([pos, em]) => [
      pos,
      em === '⏳' || em === '⏳\uFE0F'
        ? em
        : applyStacking(em, stackEmojis || style === 'hype', Boolean(c.stackable), rand),
    ] as const);
  });

  if (style === 'promo' && !selected.some((c) => c.kind === 'pun' || c.isTightPromo)) {
    return `${token.value} ${insertions.map(([, em]) => em).join('')}`;
  }

  if (style === 'mild' || style === 'hype' || !splitWords) {
    return `${token.value}${insertions.map(([, em]) => em).join('')}`;
  }

  return insertAt(token.value, insertions);
}

/**
 * Custom rules for tokens that hold part of a name or a foreign amount. A rule that ends inside one answers
 * after the whole of it (`RTX` in `RTX4090🦊`), and one that cuts its letters or digits (`5` in `5000円`) is skipped.
 */
function placeRulesByName(
  tokens: readonly TextToken[],
  rules: readonly CustomRule[]
): ReadonlyMap<number, { rule: CustomRule; offset: number } | null> {
  const line = tokens.map(({ value }) => value).join('');
  const names = rules.length > 0 ? findWholeNames(line) : [];
  const placed = new Map<number, { rule: CustomRule; offset: number } | null>();
  if (names.length === 0) {
    return placed;
  }
  let length = 0;
  const spans = tokens.map(({ value }) => {
    const start = length;
    length += value.length;
    return { start, end: length };
  });
  const nameAt = (at: number): TextSpan | undefined =>
    names.find(({ start, end }) => start < at && at < end);
  spans.forEach((span, ti) => {
    if (names.some(({ start, end }) => start < span.end && span.start < end)) {
      placed.set(ti, null);
    }
  });
  for (const rule of rules) {
    for (let at = line.indexOf(rule.keyword); at >= 0; at = line.indexOf(rule.keyword, at + 1)) {
      const stop = at + rule.keyword.length;
      const isCut = [at, stop].some((edge) => nameAt(edge) && cutsWord(line, edge));
      const end = nameAt(stop)?.end ?? stop;
      const ti = spans.findIndex((span) => span.start < end && end <= span.end);
      if (!isCut && placed.get(ti) === null) {
        placed.set(ti, { rule, offset: end - spans[ti].start });
      }
    }
  }
  return placed;
}

const KOREAN_PACK: LanguagePack = {
  rules: KOREAN_RULES,
  densityAt100: DENSITY_AT_100,
  maxGapAt100: MAX_GAP_AT_100,
  insertOnly: false,
  analyzeLine: (line) => {
    const tokens = tokenize(line);
    return { tokens, collect: (opts, rand) => collectLineCandidates(tokens, opts, rand) };
  },
  targetEnd: (word, dict) => stripKoreanSuffix(word, (key) => Object.hasOwn(dict, key)).stem.length,
};

function hasEmojiToken(token: TextToken | undefined): boolean {
  return (
    token !== undefined &&
    token.type === 'other' &&
    !token.isAddress &&
    splitGraphemes(token.value).some(isEmojiGrapheme)
  );
}

function isPureEmojiToken(token: TextToken | undefined): boolean {
  return (
    hasEmojiToken(token) &&
    splitGraphemes(token!.value).every((g) => isEmojiGrapheme(g) || g === '\uFE0F')
  );
}

const STOP_EMOJI_RE = /(?:❗|❕|‼️|❓|❔|⁉️)/u;

function isBridgeableEmojiToken(token: TextToken | undefined): boolean {
  return (
    isPureEmojiToken(token) &&
    !STOP_EMOJI_RE.test(token!.value) &&
    !token!.value.includes('\u20E3')
  );
}

function isInnerWordKeycap(tokens: readonly TextToken[], index: number): boolean {
  const tok = tokens[index];
  return (
    tok !== undefined &&
    tok.type === 'other' &&
    /^[0-9]\uFE0F?\u20E3$/.test(tok.value) &&
    tokens[index - 1]?.type === 'word' &&
    PURE_HANGUL_RE.test(tokens[index - 1].value) &&
    tokens[index + 1]?.type === 'word' &&
    PURE_HANGUL_RE.test(tokens[index + 1].value)
  );
}

function readWordLeftWithIndex(
  tokens: readonly TextToken[],
  beforeIndex: number
): { word: string; startIndex: number } {
  let k = beforeIndex - 1;
  while (k >= 0 && isBridgeableEmojiToken(tokens[k])) {
    k -= 1;
  }
  if (k < 0 || tokens[k].type !== 'space') {
    return { word: '', startIndex: beforeIndex };
  }
  k -= 1;
  while (
    k >= 0 &&
    (isBridgeableEmojiToken(tokens[k]) ||
      (tokens[k].type === 'space' && isBridgeableEmojiToken(tokens[k + 1])))
  ) {
    k -= 1;
  }
  if (k < 0 || tokens[k].type !== 'word') {
    return { word: '', startIndex: beforeIndex };
  }
  const parts: string[] = [];
  let startIndex = k;
  while (
    k >= 0 &&
    (tokens[k].type === 'word' || isBridgeableEmojiToken(tokens[k]) || isInnerWordKeycap(tokens, k))
  ) {
    if (tokens[k].type === 'word') {
      parts.push(tokens[k].value);
      startIndex = k;
    }
    k -= 1;
  }
  return { word: parts.reverse().join(''), startIndex };
}

function readWordRight(
  tokens: readonly TextToken[],
  afterIndex: number
): { word: string; endIndex: number } {
  let k = afterIndex + 1;
  while (k < tokens.length && isBridgeableEmojiToken(tokens[k])) {
    k += 1;
  }
  if (k >= tokens.length || tokens[k].type !== 'space') {
    return { word: '', endIndex: afterIndex };
  }
  k += 1;
  while (
    k < tokens.length &&
    (isBridgeableEmojiToken(tokens[k]) ||
      (tokens[k].type === 'space' && isBridgeableEmojiToken(tokens[k - 1])))
  ) {
    k += 1;
  }
  if (k >= tokens.length || tokens[k].type !== 'word') {
    return { word: '', endIndex: afterIndex };
  }
  let word = '';
  let endIndex = k;
  while (
    k < tokens.length &&
    (tokens[k].type === 'word' || isBridgeableEmojiToken(tokens[k]) || isInnerWordKeycap(tokens, k))
  ) {
    if (tokens[k].type === 'word') {
      word += tokens[k].value;
      endIndex = k;
    }
    k += 1;
  }
  return { word, endIndex };
}

function readRightWordsForBichu(
  tokens: readonly TextToken[],
  afterIndex: number,
  maxWords = 3
): string[] {
  const words: string[] = [];
  let cursor = afterIndex;
  let prevWasQuestion = false;
  while (words.length < maxWords) {
    let k = cursor + 1;
    while (
      k < tokens.length &&
      (isBridgeableEmojiToken(tokens[k]) ||
        (prevWasQuestion && tokens[k].type === 'other' && /^❓+$/.test(tokens[k].value)))
    ) {
      k += 1;
    }
    if (k >= tokens.length || tokens[k].type !== 'space') {
      break;
    }
    k += 1;
    while (
      k < tokens.length &&
      (isBridgeableEmojiToken(tokens[k]) ||
        (prevWasQuestion && tokens[k].type === 'other' && /^❓+$/.test(tokens[k].value)) ||
        (tokens[k].type === 'space' &&
          (isBridgeableEmojiToken(tokens[k - 1]) ||
            (prevWasQuestion && tokens[k - 1]?.type === 'other' && /^❓+$/.test(tokens[k - 1].value)))))
    ) {
      k += 1;
    }
    if (k >= tokens.length) {
      break;
    }
    let word = '';
    let endIndex = k;
    if (tokens[k].type === 'other' && /^[0-9]\uFE0F?\u20E3$/.test(tokens[k].value)) {
      word += tokens[k].value[0];
      endIndex = k;
      k += 1;
    }
    if (word === '' && tokens[k]?.type !== 'word') {
      break;
    }
    while (
      k < tokens.length &&
      (tokens[k].type === 'word' || isBridgeableEmojiToken(tokens[k]) || isInnerWordKeycap(tokens, k))
    ) {
      if (tokens[k].type === 'word') {
        word += tokens[k].value;
        endIndex = k;
      }
      k += 1;
    }
    if (word === '') {
      break;
    }
    words.push(word);
    prevWasQuestion = QUESTION_WORDS.has(word) || QUESTION_PREFIX_RE.test(word);
    cursor = endIndex;
  }
  return words;
}

function isSentenceSplitToken(tokens: readonly TextToken[], index: number): boolean {
  const tok = tokens[index];
  if (!tok) {
    return false;
  }
  if (tok.type === 'punct' && /[.!?…]/.test(tok.value)) {
    const prev = tokens[index - 1];
    const next = tokens[index + 1];
    if (
      tok.value === '.' &&
      prev?.type === 'word' &&
      /\d$/.test(prev.value) &&
      next?.type === 'word' &&
      /^\d/.test(next.value)
    ) {
      return false;
    }
    return true;
  }
  return tok.type === 'other' && STOP_EMOJI_RE.test(tok.value);
}

function isKoHomographBlocked(
  key: string,
  word: string,
  prevWord: string,
  nextValue: string,
  rhetoric: LineOptions['rhetoric'],
  nextNextValue = '',
  getSentenceCue: () => string = () => ''
): boolean {
  if (key === '의사') {
    return (
      /(?:방문|구매|참여|참석|이직|퇴사|결혼|찬성|반대|협조|지원|계약|합의|거절|수락)$/.test(prevWord) ||
      /^(?:소통|결정|표시|표명|전달|타진|100%|있|없)/.test(nextValue)
    );
  }
  if (key === '갓' && word === '갓') {
    return /^(?:담근|담가|구운|구워|지은|지어|끓인|끓여|튀긴|튀겨|뽑은|뽑아|만든|만들|나온|나와|잡은|잡아|딴|따|삶은|삶아|찐|쪄|볶은|볶아|내린|내려|데운|태어난|들어온|입사|졸업|시작|개봉|출시|도착)/.test(nextValue);
  }
  if (key === '산' && word === '산') {
    return nextValue !== '' && !/^(?:정상|아래|위|속|길|행|불|사태|골|기슭|자락|능선|봉우리|중턱|등반|타기)/.test(nextValue);
  }
  if (key === '총' && word === '총') {
    return /^(?:\d|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|수십|수백|수천|몇|얼마|매출|금액|인원|합계|시간|비용|규모|예산|점수|개수|수량|길|무게|거리)/.test(nextValue);
  }
  if (key === '약' && word === '약') {
    return /^(?:\d|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|백|천|만|억|조|반|절반|수십|수백|수천|일|이|삼|사|오|육|칠|팔|구|십)/.test(nextValue);
  }
  if (key === '가면' && word === '가면') {
    return (
      /(?:으로|로|에|에서|까지|한테|에게|만|도)$/.test(prevWord) ||
      /^(?:집|학교|회사|거기|여기|저기|그냥|먼저|혼자|같이|함께|바로|직접|다시|또|못|안|잘|계속|이대로|그대로)$/.test(prevWord)
    );
  }
  if (key === '속이' && word === '속이') {
    return true;
  }
  if (key === '대단') {
    return rhetoric === 'apology' || /^(?:죄송|송구|유감|불편|실망)/.test(nextValue);
  }
  if (key === '개') {
    return /^(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스무|서른|몇|여러|수십|수백|매|각)$/.test(prevWord) || /\d$/.test(prevWord);
  }
  if (key === '표' && word === '표') {
    return (
      /^(?:테두리|셀|행|열|크기|정렬|작성|만들|그리|정리|서식|양식|색상|머리|제목|칸)/.test(nextValue) ||
      /(?:PPT|엑셀|문서|한글|워드|보고서|슬라이드|아래)$/i.test(prevWord)
    );
  }
  if (key === '지하' && word === '지하') {
    return /^(?:창고|실|층|주차장|세계|감옥|던전|통로|벙커|굴|배수로|하수도|방|공간|기지|연구소|아지트)/.test(nextValue);
  }
  if (key === '배우' && /^배우(?:자|러|고|는|려|기|게|지|면|며|다|니|네|던|시|셔|신|실|십|겠)/.test(word)) {
    return true;
  }
  if (
    (key === '죽이' && word === '죽이') ||
    (key === '죽' &&
      (word === '죽이' ||
        (/^죽(?:을|은|이|도|만|에|으로)?$/.test(word) &&
          (PORRIDGE_FOOD_PREV_RE.test(prevWord) || PORRIDGE_FOOD_NEXT_RE.test(nextValue)))))
  ) {
    return true;
  }
  if (
    key === '쥐' &&
    ((JWI_VERB_RE.test(word) && !(word === '쥐는' && JWI_MOUSE_NEXT_RE.test(nextValue))) ||
      (/^쥐(?:가|도|만)?$/.test(word) && JWI_CRAMP_NEXT_RE.test(nextValue)) ||
      JWI_CRAMP_PREV_RE.test(prevWord))
  ) {
    return true;
  }
  if (
    key === '검' &&
    word.startsWith('검은') &&
    !(word === '검은' && SWORD_TOPIC_NEXT_RE.test(nextValue))
  ) {
    return true;
  }
  if (
    key === '턱' &&
    (word === '턱'
      ? prevWord === '한' || /^(?:없|막히|막혔|막혀|걸리|걸렸|걸려|하니|하고|내려놓|앉|놓)/.test(nextValue)
      : /^턱(?:없이|걸이|밑|시도|하고|하니)/.test(word))
  ) {
    return true;
  }
  if (
    key === '품' &&
    ((word === '품이' && /^(?:들|드|든|듭|많이|적게|크게)/.test(nextValue)) ||
      ((word === '품을' || word === '품') && /^(?:팔|들|드|든|듭)/.test(nextValue)))
  ) {
    return true;
  }
  if (key === '숨' && /^돌(?:리|려|렸|릴|린)/.test(nextValue)) {
    return true;
  }
  if (key === '사고') {
    if (
      word === '사고서' ||
      hasUnrelatedTail(word, '사고', 2) ||
      SAGO_COGNITION_NEXT_RE.test(nextValue) ||
      (word === '사고의' && SAGO_UI_COGNITION_NEXT_RE.test(nextValue)) ||
      (word === '사고와' && SAGO_WA_COGNITION_NEXT_RE.test(nextValue)) ||
      (SAGO_COGNITION_PREV_RE.test(prevWord) && !SAGO_ACCIDENT_NEXT_RE.test(nextValue))
    ) {
      return true;
    }
    if (/^사고(?:도|는|만|야)?$/.test(word)) {
      if (/^(?:싶|나서|팔|파)/.test(nextValue)) {
        return true;
      }
      if (/(?:을|를)$/.test(prevWord) && !SAGO_ACCIDENT_NOUN_NEXT_RE.test(nextValue)) {
        return true;
      }
      if (
        !SAGO_ACCIDENT_PREV_RE.test(prevWord) &&
        !SAGO_ACCIDENT_NEXT_RE.test(nextValue) &&
        (SAGO_BUY_NEXT_RE.test(nextValue) || SAGO_BUY_PREV_RE.test(prevWord))
      ) {
        return true;
      }
    }
  }
  if (key === '드림' && word === '드림' && DRIM_HONORIFIC_PREV_RE.test(prevWord)) {
    return true;
  }
  if (
    key === '캡슐' &&
    (COFFEE_CAPSULE_CONTEXT_RE.test(word.slice(2)) ||
      COFFEE_CAPSULE_CONTEXT_RE.test(prevWord) ||
      COFFEE_CAPSULE_CONTEXT_RE.test(nextValue))
  ) {
    return true;
  }
  if (
    key === '매진' &&
    (/^매진(?:하|해|했|할|한|함|합)/.test(word) ||
      (word === '매진' && MAEJIN_STRIVE_PREV_RE.test(prevWord)))
  ) {
    return true;
  }
  if (
    key === '가자' &&
    (!GAJA_TAIL_RE.test(word.slice(2)) ||
      GAZA_CONTEXT_NEXT_RE.test(nextValue) ||
      GAZA_CONTEXT_PREV_RE.test(prevWord) ||
      (GAZA_PLACE_NEXT_RE.test(nextValue) && GAZA_INCIDENT_AFTER_PLACE_RE.test(nextNextValue)))
  ) {
    return true;
  }
  if (key === '지구' && prevWord === '가자') {
    return true;
  }
  if (key === '새' && (word === '새' || word === '새에') && SAE_INTERVAL_PREV_RE.test(prevWord)) {
    return true;
  }
  if (BEORIDA_KEYS.has(key) && isAuxiliaryBeoridaPrev(prevWord)) {
    return true;
  }
  if (key === '부정' && hasUnrelatedTail(word, '부정', 2)) {
    return true;
  }
  if (key === '부정적' && hasUnrelatedTail(word, '부정적', 3)) {
    return true;
  }
  if (
    key === '복사' &&
    (hasUnrelatedTail(word, '복사', 2) ||
      BOKSA_BLOCK_PREV_RE.test(prevWord) ||
      BOKSA_BLOCK_NEXT_RE.test(nextValue))
  ) {
    return true;
  }
  if (key === '공유' && hasUnrelatedTail(word, '공유', 2)) {
    return true;
  }
  if (key === '공유기' && hasUnrelatedTail(word, '공유기', 3)) {
    return true;
  }
  if (key === '전환' && hasUnrelatedTail(word, '전환', 2)) {
    return true;
  }
  if (key === '기능' && hasUnrelatedTail(word, '기능', 2)) {
    return true;
  }
  if (
    key === '문맥' &&
    (hasUnrelatedTail(word, '문맥', 2) ||
      /^(?:고혈압|혈전증|혈전|압|고압|혈류|순환|계)/.test(nextValue) ||
      /(?:간|정맥|혈관)$/.test(prevWord))
  ) {
    return true;
  }
  if (key === '수정') {
    const isSujeongConjunction =
      word === '수정과' &&
      (SUJEONG_CONJ_PREV_RE.test(prevWord) ||
        SUJEONG_CONJ_NEXT_RE.test(nextValue) ||
        (SUJEONG_CONJ_PAIR_NEXT1_RE.test(nextValue) &&
          SUJEONG_CONJ_PAIR_NEXT2_RE.test(nextNextValue)));
    if (
      /^수정(?:란|체|구|궁|옥|탑|동굴|빛|처럼)/.test(word) ||
      SUJEONGGWA_JOSA_RE.test(word) ||
      (word === '수정과' && !isSujeongConjunction) ||
      SUJEONG_BIO_CUE_RE.test(getSentenceCue())
    ) {
      return true;
    }
  }
  if (
    key === '탭' &&
    (TAP_BLOCK_PREV_RE.test(prevWord) ||
      TAP_BLOCK_NEXT_RE.test(nextValue) ||
      TAP_BLOCK_CUE_RE.test(getSentenceCue()))
  ) {
    return true;
  }
  if (
    key === '제거' &&
    /^제거(?:야|예요|에요|지|임)$/.test(word) &&
    /^(?:이거|그거|저거|이건|그건|저건|다|전부|원래)$/.test(prevWord)
  ) {
    return true;
  }
  if (key === '개선' && hasUnrelatedTail(word, '개선', 2)) {
    return true;
  }
  return false;
}

const THEATER_AMBIENT_EMOJIS: ReadonlySet<string> = new Set(['🎭', '🎫', '🎟️', '✨', '🙏']);
const PRAYER_AMBIENT_EMOJIS: ReadonlySet<string> = new Set(['🙏', '✨']);

function semanticRepeatEmojis(
  emoji: string,
  persona: string,
  themeId: string,
  hasTheaterLexicon: boolean
): string[] {
  const base = extractCheckEmojis(emoji, persona);
  if (base.length <= 1 || (!hasTheaterLexicon && themeId !== 'theater' && themeId !== 'prayer')) {
    return base;
  }
  const ambient =
    hasTheaterLexicon || themeId === 'theater' ? THEATER_AMBIENT_EMOJIS : PRAYER_AMBIENT_EMOJIS;
  const distinctive = base.filter((g) => !ambient.has(g));
  return distinctive.length > 0 ? distinctive : base;
}

function isJogakContextBlocked(
  prevWords: readonly string[],
  nextWords: readonly string[]
): boolean {
  const isFoodToken = (tok: string): boolean =>
    tok !== '' && (JOGAK_FOOD_WORD_RE.test(tok) || JOGAK_BARE_FOOD_WORD_RE.test(tok));
  return (
    prevWords.some(isFoodToken) ||
    nextWords.slice(0, 2).some(isFoodToken) ||
    JOGAK_EAT_NEXT_RE.test(nextWords[0] ?? '') ||
    prevWords.slice(0, 2).some((tok) => JOGAK_SCULPTURE_PREV_RE.test(tok)) ||
    JOGAK_SCULPTURE_NEXT_RE.test(nextWords[0] ?? '')
  );
}

function isBlockedContextDictKey(
  key: string,
  word: string,
  end: number,
  prevWords: readonly string[],
  nextWords: readonly string[],
  bichuNextWords: readonly string[] = nextWords,
  getSentenceCue: () => string = () => ''
): boolean {
  const prevWord = prevWords[0] ?? '';
  const nextValue = nextWords[0] ?? '';
  if (isWordFinalPrayerKey(key) && end !== word.length) {
    return true;
  }
  if (key.endsWith('불가') && word.slice(end).startsWith('능')) {
    return true;
  }
  if (key.endsWith('취소') && word.slice(end).startsWith('표')) {
    return true;
  }
  if (STANDALONE_NOUN_KEYS.has(key)) {
    const tail = word.slice(key.length);
    const tailRe = hasBatchim(key[key.length - 1]) ? BATCHIM_NOUN_TAIL_RE : VOWEL_NOUN_TAIL_RE;
    if (!tailRe.test(tail)) {
      return true;
    }
    if (
      key === '넘버' &&
      /(?:폰|전화|백|시리얼|트랙|차량|자동차|모델|버전|로또|카드|계좌|계정|고유|일련|주민|비밀)의?$/.test(
        prevWord
      )
    ) {
      return true;
    }
    if (key === '페어' && /^(?:플레이|프로그래밍|트레이드|룩|링|매치)/.test(nextValue)) {
      return true;
    }
    return false;
  }
  if (key === '자막') {
    let idx = 0;
    while (idx < nextWords.length && SUBTITLE_NEXT_MODIFIER_RE.test(nextWords[idx])) {
      idx += 1;
    }
    const afterMod = nextWords[idx] ?? '';
    return (
      !JAMAK_THEATER_TAIL_RE.test(word.slice(2)) ||
      /(?:영어|한글|한국어|일본어|중국어|영문|국문|외국어|자동|실시간|유튜브|영화|영상|드라마|넷플릭스|다국어|번역|폐쇄)$/.test(prevWord) ||
      SUBTITLE_DISPLAY_RE.test(nextValue) ||
      (idx > 0 && SUBTITLE_DISPLAY_RE.test(afterMod))
    );
  }
  if (key === '양도') {
    return (
      /^(?:소득|세|차익|가액|담보|계약)/.test(word.slice(2)) ||
      /(?:고기|밥|국|반찬|음식|물|커피|국물|면|떡|양|부동산|주식|지분|채권|권리|영업|명의|토지|주택|아파트)$/.test(prevWord) ||
      /^(?:넉넉|많|적|푸짐|충분|부족|줄|늘|적당|소득|세|차익)/.test(nextValue)
    );
  }
  if (key === '본진') {
    return (
      /(?:적|아군|상대|우리팀|상대팀|기지|스타)$/.test(prevWord) ||
      /^(?:수비|공격|방어|복귀|터졌|터지|밀|뚫|파괴|함락)/.test(nextValue)
    );
  }
  if (key === '퇴근길') {
    return /(?:직장|회사|야근|사무실|출근|칼퇴|업무)$/.test(prevWord);
  }
  if (key === '안기' && !ANGI_VERB_TAIL_RE.test(word.slice(2))) {
    return true;
  }
  if (
    ANGI_KEYS.has(key) &&
    (/(?:을|를)$/.test(prevWord) ||
      ANGI_ABSTRACT_PREV_RE.test(prevWord) ||
      (key === '안겨' && /^안겨(?:주|줘|줬|준|줄)/.test(word)))
  ) {
    return true;
  }
  if (key === '새장' && !SAEJANG_TAIL_RE.test(word.slice(2))) {
    return true;
  }
  if (
    key === '조각' &&
    (hasUnrelatedTail(word, '조각', end) || isJogakContextBlocked(prevWords, nextWords))
  ) {
    return true;
  }
  if (key === '비출' && !BICHUL_TAIL_RE.test(word.slice(2))) {
    return true;
  }
  if (key === '비춘' && !BICHUN_TAIL_RE.test(word.slice(2))) {
    return true;
  }
  if (key === '비추는' || key === '비추고' || key === '비추면') {
    const tail = word.slice(3);
    const validTail =
      key === '비추는'
        ? /^(?:$|데(?:요|도)?|지(?:도|는|만|요)?|가(?:요)?|걸(?:요)?|구나|군(?:요)?|다(?:고|니|면|며|네)?|대로|듯(?:이)?|바|편|척|거(?:야|다|예요|에요)?|건(?:데)?|것(?:이[가-힣]*|은|을|도|만)?)$/.test(tail)
        : key === '비추고'
          ? /^(?:$|요|서(?:요|는|도)?|도(?:요)?|는|만|자|나(?:서)?|야)$/.test(tail)
          : /^(?:$|서(?:요|는|도)?)$/.test(tail);
    const bn0 = bichuNextWords[0] ?? '';
    const bn1 = bichuNextWords[1] ?? '';
    const hasCountCue =
      key === '비추는' &&
      (BICHU_COUNT_NEXT_RE.test(bn0) ||
        (/^(?:\d[\d,]*|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|몇)$/.test(bn0) &&
          /^(?:개|표|건|회|번|점)/.test(bn1)));
    const hasSlangNeighbor = [...prevWords.slice(0, 2), ...bichuNextWords.slice(0, 3)].some(
      (tok) => tok !== '' && BICHU_SLANG_NEIGHBOR_RE.test(tok)
    );
    if (!validTail || hasCountCue || hasSlangNeighbor) {
      return true;
    }
  }
  if (key === '피해가') {
    if (!PIHAEGA_VERB_TAIL_RE.test(word.slice(3))) {
      return true;
    }
    if (
      word.startsWith('피해가게') &&
      (PIHAEGAGE_DAMAGE_NEXT_RE.test(nextValue) || PIHAEGAGE_DAMAGE_PREV_RE.test(prevWord))
    ) {
      return true;
    }
  }
  if (key === '피해간' && !PIHAEGAN_TAIL_RE.test(word.slice(3))) {
    return true;
  }
  if (key === '피해갈' && !PIHAEGAL_TAIL_RE.test(word.slice(3))) {
    return true;
  }
  if (key === '메뉴') {
    const cue = getSentenceCue();
    if (!MENU_UI_CONTEXT_RE.test(cue) && !MENU_FOOD_CONTEXT_RE.test(cue)) {
      return true;
    }
  }
  return false;
}

function collectLineCandidates(
  tokens: readonly TextToken[],
  opts: LineOptions,
  rand: () => number
): LineCandidates {
  const { style, enablePuns, fullwidthNumbers, persona, theme, customRules, dict, plan, rhythm } = opts;
  const isSpecLike = opts.rhetoric === 'spec' || opts.rhetoric === 'patch';
  const isKnownKey = (candidate: string): boolean =>
    Object.hasOwn(dict, candidate) || Object.hasOwn(KO_EMOJI_INDEX, candidate);
  const isMad = style === 'madness';
  const isPromo = style === 'promo';
  const isHype = style === 'hype';
  const isMild = style === 'mild';
  const lineCueText = toKoreanCueText(tokens.map((t) => t.value).join(''));
  const isHairSalonLine = HAIR_SALON_RE.test(lineCueText);
  const isCombatHeadLine = COMBAT_HEAD_RE.test(lineCueText);
  const isFireworksLine = FIREWORKS_RE.test(lineCueText);
  const isHairSalonDoc = HAIR_SALON_RE.test(opts.cueText);
  const isCombatHeadDoc = COMBAT_HEAD_RE.test(opts.cueText);
  const isFireworksDoc = FIREWORKS_RE.test(opts.cueText);

  const candidates: SlotCandidate[] = [];
  const existingEmojiPositions: { pos: number; emoji: string }[] = [];
  const existingAnchors: ExistingAnchor[] = [];
  let existingEmojiCount = 0;
  let existingSlots = 0;
  let syl = 0;
  let hasAlert = false;

  const namedRules = placeRulesByName(tokens, customRules);

  let cachedSentenceStart = 0;
  let cachedSentenceEnd = -1;
  let cachedSentenceCue = '';
  const getSentenceCueFor = (tokenIndex: number): string => {
    if (tokenIndex < cachedSentenceStart || tokenIndex >= cachedSentenceEnd) {
      let start = tokenIndex;
      while (start > 0 && !isSentenceSplitToken(tokens, start - 1)) {
        start -= 1;
      }
      let end = tokenIndex + 1;
      while (end < tokens.length && !isSentenceSplitToken(tokens, end)) {
        end += 1;
      }
      cachedSentenceStart = start;
      cachedSentenceEnd = end;
      cachedSentenceCue = toKoreanCueText(
        tokens
          .slice(start, end)
          .map((t) => t.value)
          .join('')
      );
    }
    return cachedSentenceCue;
  };

  tokens.forEach((token, ti) => {
    const tokenStartSyl = syl;
    if (token.isAddress) {
      return;
    }
    const isFinal = plan.paced && isAtOrAfter({ line: opts.line, token: ti }, plan.finalStart);

    const tokenHasEmoji = hasEmojiToken(token);
    if (tokenHasEmoji) {
      const tokenEmojis = splitGraphemes(token.value).filter(
        (g) => isEmojiGrapheme(g) && !/^[→⇒➡]/.test(g)
      );
      if (tokenEmojis.length > 0) {
        existingEmojiCount += tokenEmojis.length;
        existingAnchors.push({ syllablePos: tokenStartSyl, emojiCount: tokenEmojis.length });
        tokenEmojis.forEach((emoji) => existingEmojiPositions.push({ pos: tokenStartSyl, emoji }));
      }
      const isAttached = ti > 0 && tokens[ti - 1]?.type !== 'space';
      const isPromoSpaced =
        ti >= 2 &&
        tokens[ti - 1]?.type === 'space' &&
        (tokens[ti - 2]?.type === 'word' || tokens[ti - 2]?.type === 'punct');
      const isAlertMarker = token.value.startsWith('🚨') || token.value.startsWith('⚠️') || token.value.startsWith('⚠');
      const isKeycapBeforeWord =
        /[0-9#*]\uFE0F?\u20E3/.test(token.value) && tokens[ti + 1]?.type === 'word';
      if (isAttached || isPromoSpaced || isAlertMarker || isKeycapBeforeWord) {
        existingSlots += 1;
      }
    }

    const named = namedRules.get(ti);
    const matchedCustom =
      named === undefined
        ? customRules.find((rule) => token.value.includes(rule.keyword))
        : named?.rule;

    // Laughter, crying, and screams keep their exact spelling; only the emoji burst after them grows.
    const interjection = isMild ? undefined : findInterjection(token);
    if (matchedCustom && token.type !== 'word' && (interjection || token.type === 'other')) {
      candidates.push({
        tokenIndex: ti,
        syllablePos: tokenStartSyl,
        // At the end, so a keyword such as `1` cannot split the keycap `1️⃣`.
        offset: Array.from(token.value.slice(0, named?.offset)).length,
        spanStart: 0,
        spanEnd: 0,
        emoji: matchedCustom.emoji,
        emojiCount: countTextStats(matchedCustom.emoji).emojiCount,
        score: 100,
        jitteredScore: 0,
        kind: 'custom',
        isPunct: true,
        repeatCheckEmojis: [],
      });
      return;
    }
    if (interjection && !matchedCustom) {
      if (hasEmojiToken(tokens[ti + 1]) || hasEmojiToken(tokens[ti - 1])) {
        syl += tokenSyllables(token);
        return;
      }
      const { emojis } = interjection;
      const nth = rhythm.interjections;
      rhythm.interjections += 1;
      const lead = emojis[nth % emojis.length];
      const isLong = plan.paced && token.value.length >= 4;
      const burst = isFinal
        ? lead.repeat(isLong ? 3 : 2)
        : isLong
          ? `${lead}${emojis[(nth + 1) % emojis.length]}`
          : lead;
      const cue = token.value.replace(/[?!]+/g, (stops) => (stops.includes('?') ? '❓' : '‼️'));
      const replacement = `${cue}${burst}`;
      const span = tokenSyllables(token);
      candidates.push({
        tokenIndex: ti,
        syllablePos: tokenStartSyl + span,
        offset: token.value.length,
        spanStart: 0,
        spanEnd: 0,
        emoji: burst,
        emojiCount: countTextStats(replacement).emojiCount,
        score: 90,
        jitteredScore: 0,
        kind: 'punct',
        replacement,
        isPunct: true,
        priority: 'pinned',
        repeatCheckEmojis: extractCheckEmojis(burst, persona),
      });
      syl += span;
      return;
    }

    if (
      token.type === 'other' &&
      !isMild &&
      !matchedCustom &&
      !tokenHasEmoji &&
      !hasEmojiToken(tokens[ti + 1]) &&
      !hasEmojiToken(tokens[ti - 1])
    ) {
      const jamoHit = JAMO_SLANG_RULES.find((rule) => rule.pattern.test(token.value));
      if (jamoHit) {
        const picked = pickWeightedEmoji(jamoHit.emojis, rand);
        candidates.push({
          tokenIndex: ti,
          syllablePos: tokenStartSyl + 1,
          offset: token.value.length,
          spanStart: 0,
          spanEnd: token.value.length,
          emoji: picked,
          emojiCount: countTextStats(picked).emojiCount,
          score: 84,
          jitteredScore: 0,
          kind: 'word',
          coreKey: jamoHit.key,
          emojiPool: jamoHit.emojis,
          noClimaxStack: true,
          repeatCheckEmojis: extractCheckEmojis(picked, persona),
        });
        syl += 1;
        return;
      }
    }

    if (token.type === 'punct') {
      if (
        hasEmojiToken(tokens[ti + 1]) ||
        hasEmojiToken(tokens[ti - 1]) ||
        (isPromo && tokens[ti + 1]?.value === ' ' && isPureEmojiToken(tokens[ti + 2]))
      ) {
        return;
      }
      const prevToken = tokens[ti - 1];
      const nextToken = tokens[ti + 1];
      const v = token.value;
      let rep: string | null = null;
      let sc = 70;
      let checkEmojis: string[] = [];
      let isOrnament = false;
      let ornamentKey: string | undefined;

      // Swap only the first `?`/`!` run so ellipses, quotes, brackets, and later stops survive.
      const swapStops = (burst: string): string => v.replace(/[?!]+/, burst);
      const questionSize = opts.questionSizes.get(refKey(opts.line, ti));

      if (v.includes('?') && v.includes('!')) {
        rep = swapStops(isMad || isHype ? '❓‼️' : '❓❗');
        sc = 95;
      } else if (v.includes('!')) {
        if (isHype) {
          rep = swapStops('‼️‼️');
        } else {
          rep = swapStops(v.length > 1 || rand() < 0.6 ? '‼️' : '❗');
        }
        sc = 95;
      } else if (v.includes('?')) {
        rep = swapStops(
          isMild
            ? '❓'
            : '❓'.repeat(questionSize ?? 1)
        );
        sc = 92;
      } else if (!isMild && /^(\.{2,}|…)/.test(v)) {
        const ellipsisPool =
          theme.id === 'obsession'
            ? ['🥀', '🥀', '💧', '😶']
            : ['💧', '🥀', '😶'];
        const picked = pickOne(ellipsisPool, rand);
        rep = `${v}${isFinal && picked !== '😶' ? picked.repeat(2) : picked}`;
        sc = 60;
        checkEmojis = extractCheckEmojis(picked, persona);
        isOrnament = true;
        ornamentKey = 'ellipsis';
      } else if (
        !isMild &&
        v.startsWith('.') &&
        !(prevToken?.type === 'word' && /^[A-Za-z]{1,2}$/.test(prevToken.value)) &&
        (nextToken === undefined || nextToken.type === 'space' || nextToken.type === 'punct')
      ) {
        const beats = theme.beats.filter((beat) => beat !== '😶');
        const usesMotif =
          isMad &&
          (opts.rhetoric !== null ||
            (plan.paced &&
              opts.signature.length > 0 &&
              rhythm.motifsUsed < MOTIF_CAP &&
              rhythm.rand() < MOTIF_RATE));
        const plain = isMad
          ? pickOne(['‼️', '❗'], rand)
          : isHype
            ? rand() < 0.35
              ? pickOne(['💓💓💓', '😭😭😭', '‼️‼️'], rand)
              : pickOne(['‼️', '✨', '💓'], rand)
            : pickOne(['❗', '✨'], rand);
        const picked = usesMotif ? beats[rhythm.motifsUsed % beats.length] : plain;
        rhythm.motifsUsed += usesMotif ? 1 : 0;
        rep = `${picked}${v.slice(1)}`;
        sc = 66;
        checkEmojis = extractCheckEmojis(picked, persona);
      } else if (!isMild && v === '~') {
        const prevNonSpace =
          tokens[ti - 1]?.type === 'space' ? tokens[ti - 2] : tokens[ti - 1];
        const nextNonSpace =
          tokens[ti + 1]?.type === 'space' ? tokens[ti + 2] : tokens[ti + 1];
        if (!(/\d/.test(prevNonSpace?.value ?? '') && /\d/.test(nextNonSpace?.value ?? ''))) {
          const picked = pickOne(['✨', '🎶', '😉'], rand);
          rep = `~${picked}`;
          sc = 50;
          checkEmojis = extractCheckEmojis(picked, persona);
        }
      }

      if (rep !== null) {
        candidates.push({
          tokenIndex: ti,
          syllablePos: tokenStartSyl,
          offset: 0,
          spanStart: 0,
          spanEnd: 0,
          emoji: rep,
          emojiCount: countTextStats(rep).emojiCount,
          score: sc,
          jitteredScore: 0,
          kind: 'punct',
          replacement: rep,
          isPunct: true,
          isOrnament,
          ornamentKey,
          priority: questionSize === undefined ? undefined : 'pinned',
          repeatCheckEmojis: checkEmojis,
        });
      }
      return;
    }

    if (token.type !== 'word') {
      return;
    }

    const w = token.value;
    const n = w.length;
    const hangulCount = (w.match(/[가-힣]/g) ?? []).length;

    const { stem } = stripKoreanSuffix(w, isKnownKey);
    const negProtection = getKoreanNegativeProtection(w, KO_POSITIVE_KEYS, isKnownKey);
    // `왜?` already gets its mark from the question mark when the run is scaled or emojis are sparse.
    const stop = tokens[ti + 1];
    const isMarkedByStop =
      stop?.type === 'punct' &&
      stop.value.includes('?') &&
      (opts.density < PRIORITY_MIN_DENSITY || opts.questionSizes.has(refKey(opts.line, ti + 1)));
    const next1 = readWordRight(tokens, ti);
    const nextValue = next1.word;
    const next2 = next1.word ? readWordRight(tokens, next1.endIndex) : { word: '', endIndex: ti };
    const nextNextValue = next2.word;
    const next3 = next2.word ? readWordRight(tokens, next2.endIndex) : { word: '', endIndex: ti };
    const nextWords: readonly string[] = [nextValue, nextNextValue, next3.word];
    const prev1 = readWordLeftWithIndex(tokens, ti);
    const prevWord = prev1.word;
    const prev2 = prev1.word ? readWordLeftWithIndex(tokens, prev1.startIndex) : { word: '', startIndex: ti };
    const prev3 = prev2.word ? readWordLeftWithIndex(tokens, prev2.startIndex) : { word: '', startIndex: ti };
    const prevWords: readonly string[] = [prevWord, prev2.word, prev3.word];
    const bichuNextWords: readonly string[] = w.startsWith('비추')
      ? readRightWordsForBichu(tokens, ti, 3)
      : nextWords;
    const getSentenceCue = (): string => getSentenceCueFor(ti);

    const prevBracketEmoji =
      tokens[ti - 1]?.type === 'punct' &&
      /^[[(【「『]/.test(tokens[ti - 1].value) &&
      (hasEmojiToken(tokens[ti - 2]) ||
        (tokens[ti - 2]?.type === 'space' && hasEmojiToken(tokens[ti - 3])));
    const nextBracketEmoji =
      tokens[ti + 1]?.type === 'punct' &&
      /^[\])】」』]/.test(tokens[ti + 1].value) &&
      (hasEmojiToken(tokens[ti + 2]) ||
        (tokens[ti + 2]?.type === 'space' && hasEmojiToken(tokens[ti + 3])));

    const hasAdjacentEmoji =
      hasEmojiToken(tokens[ti - 1]) ||
      hasEmojiToken(tokens[ti + 1]) ||
      prevBracketEmoji ||
      nextBracketEmoji ||
      (isPromo && tokens[ti + 1]?.value === ' ' && isPureEmojiToken(tokens[ti + 2])) ||
      (tokens[ti - 1]?.value === ' ' &&
        tokens[ti - 2] !== undefined &&
        (tokens[ti - 2].value.startsWith('⚠️') ||
          tokens[ti - 2].value.startsWith('⚠') ||
          tokens[ti - 2].value.startsWith('🚨')));

    const isPostAnNegated =
      (nextValue === '안' || nextValue === '못') &&
      /^(?:하|해|했|할|함|합|한|돼|되|됐|될|됨|됩|된)/.test(nextNextValue);

    const isNegatedPositive = (key: string): boolean => {
      if (!KO_POSITIVE_KEYS.has(key)) {
        return false;
      }
      if (prevWord === '안' || prevWord === '못') {
        return true;
      }
      if (w.length > key.length && KO_CLAUSE_ENDING_RE.test(w.slice(key.length))) {
        return false;
      }
      if (isPostAnNegated || /^(?:않|아니|못|없)/.test(nextValue)) {
        return true;
      }
      let seenWords = 0;
      for (let k = ti + 1; k < tokens.length && seenWords < 4; k += 1) {
        const tk = tokens[k];
        if (tk.type === 'space') {
          continue;
        }
        if (tk.type === 'punct') {
          break;
        }
        if (tk.type === 'word') {
          seenWords += 1;
          if (/^(?:아닙니다|아니야|아니라|않|못)/.test(tk.value)) {
            return true;
          }
          if (KO_CLAUSE_ENDING_RE.test(tk.value)) {
            break;
          }
        }
      }
      return false;
    };

    const pushCandidate = (
      offset: number,
      spanStart: number,
      spanEnd: number,
      emoji: string,
      score: number,
      kind: SlotCandidate['kind'],
      extra: Partial<SlotCandidate> = {}
    ): void => {
      if (
        kind === 'word' &&
        isBlockedByKoreanNegation(
          negProtection,
          spanStart,
          spanEnd,
          extra.coreKey,
          EXPLICIT_NEGATIVE_COMPOUND_KEYS
        )
      ) {
        return;
      }
      const repeatCheckEmojis =
        extra.repeatCheckEmojis ??
        (kind === 'persona' ? [] : extractCheckEmojis(emoji, persona));
      candidates.push({
        tokenIndex: ti,
        syllablePos: tokenStartSyl + Math.min(offset, Math.max(0, hangulCount)),
        offset,
        spanStart,
        spanEnd,
        emoji,
        emojiCount: countTextStats(emoji).emojiCount,
        score,
        jitteredScore: 0,
        kind,
        repeatCheckEmojis,
        ...extra,
      });
    };

    // 0. Custom user dictionary rules (highest priority, never budgeted)
    if (matchedCustom) {
      const end = named?.offset ?? w.indexOf(matchedCustom.keyword) + matchedCustom.keyword.length;
      pushCandidate(
        end,
        Math.max(0, end - matchedCustom.keyword.length),
        end,
        matchedCustom.emoji,
        100,
        'custom',
        { repeatCheckEmojis: [] }
      );
    }

    if (hasAdjacentEmoji) {
      syl += hangulCount || 1;
      return;
    }

    // 1. Promo alert brackets (긴급 / 속보 / 마감임박)
    if (
      isPromo &&
      opts.rhetoric !== 'news' &&
      (PROMO_ALERT_WORDS.has(w) || PROMO_ALERT_WORDS.has(stem))
    ) {
      hasAlert = true;
      pushCandidate(0, 0, n, `🚨 ${w} 🚨`, 96, 'number', {
        replacement: `🚨 ${w} 🚨`,
        emojiCount: 2,
        priority: 'pinned',
        repeatCheckEmojis: [],
      });
    }

    if (opts.rhetoric === 'news' && /^(?:속보|단독|긴급)$/.test(w)) {
      pushCandidate(0, 0, n, '🚨🚨', 96, 'grammar', {
        insertions: [[0, '🚨'], [n, '🚨']],
        priority: 'pinned',
        repeatCheckEmojis: [],
      });
    }

    // 2. Numbers & price brackets
    // `RTX4090` and `5000円` keep their digits as they are.
    const numMatch = token.isForeignNumber ? null : w.match(/^(\d[\d,]*(?:\.\d+)?)(.*)$/);
    if (numMatch) {
      const rawDigits = numMatch[1].replace(/,|\.\d+/g, '');
      const rest = numMatch[2];
      const unitMatch = rest.match(PRICE_UNIT_RE);
      const isPriceTag = fullwidthNumbers && (unitMatch !== null || rawDigits.length >= 4);
      if (isPriceTag) {
        const unit = unitMatch ? unitMatch[0] : '';
        const tail = rest.slice(unit.length);
        const wrapped = `⚠️ ${toFullwidthDigits(numMatch[1])}${unit} ⚠️${tail}`;
        pushCandidate(0, 0, n, wrapped, 97, 'number', {
          replacement: wrapped,
          emojiCount: 2,
          repeatCheckEmojis: [],
        });
      } else if (!isMild && isSpecLike && !/^(?:패치|버전|시즌)/.test(nextValue)) {
        const slot = pickSpecSlot(tokens, ti, rhythm.rand);
        pushCandidate(slot.offset, 0, n, slot.emoji, slot.score, 'number', {
          syllablePos: tokenStartSyl + (hangulCount || 1),
        });
      } else if (!isMild && numMatch[1].length === 1 && KEYCAP_COUNTER_RE.test(rest)) {
        const keycapped = `${numMatch[1]}\uFE0F\u20E3${rest}`;
        pushCandidate(0, 0, n, keycapped, 74, 'number', {
          replacement: keycapped,
          emojiCount: 1,
          repeatCheckEmojis: [],
        });
      }
      const hyperbole =
        isMild || isSpecLike || isPriceTag ? null : pickHyperbolicNumber(w, nextValue, rhythm.rand);
      if (hyperbole) {
        pushCandidate(hyperbole.offset, 0, n, hyperbole.emoji, hyperbole.score, 'number', {
          syllablePos: tokenStartSyl + 1,
          priority: 'bypass',
        });
      }
    } else if (!token.isForeignNumber && !isMild && enablePuns && /\d/.test(w)) {
      const keycapped = w.replace(/[0-9]/g, (digit) => `${digit}\uFE0F\u20E3`);
      const digitCount = (w.match(/[0-9]/g) ?? []).length;
      pushCandidate(0, 0, n, keycapped, 96, 'number', {
        replacement: keycapped,
        emojiCount: digitCount,
        repeatCheckEmojis: [],
      });
    }

    // 3. Multi-syllable puns (core observed puns score 90)
    if (!isMild && enablePuns) {
      const hasMeaningAtStart =
        Object.hasOwn(dict, w) ||
        Object.hasOwn(dict, stem) ||
        Array.from({ length: Math.min(6, n) }, (_, i) => Math.min(6, n) - i).some(
          (len) => len >= 2 && Object.hasOwn(dict, w.slice(0, len))
        );
      const punKey = SORTED_MULTI_PUN_KEYS.find((key) => {
        if (/\d/.test(key)) {
          return false;
        }
        const idx = w.indexOf(key);
        if (idx === -1) {
          return false;
        }
        if (key === '했어요') {
          return idx === 0 && w === '했어요';
        }
        if (key === '이유') {
          return idx === 0 && theme.id === 'detective';
        }
        if (key === '이득' && (isPromo || isHype || !opts.splitWords)) {
          return false;
        }
        if (key === '종일' && w.startsWith('종일반')) {
          return false;
        }
        if (
          key === '불꽃' &&
          (w.startsWith('불꽃놀이') ||
            w.startsWith('불꽃축제') ||
            w.startsWith('불꽃쇼') ||
            isFireworksLine ||
            isFireworksDoc ||
            isCombatHeadLine ||
            isCombatHeadDoc ||
            FLAME_NEXT_RE.test(nextValue) ||
            FIREWORKS_NEXT_RE.test(nextValue))
        ) {
          return false;
        }
        if (
          key === '물어' &&
          (w.startsWith('물어뜯') ||
            (w.startsWith('물어') &&
              /(?:턱으로|이빨로|송곳니로|주둥이로|부리로|입으로|덥석|콱)$/.test(prevWord)))
        ) {
          return false;
        }
        if (idx === 0) {
          return true;
        }
        return Object.hasOwn(CORE_MULTI_PUNS, key) && key.length >= 2 && !hasMeaningAtStart;
      });

      if (punKey) {
        const rawTemplate = MULTI_SYLLABLE_PUNS[punKey].replace(/\{P\}/g, persona);
        const idx = w.indexOf(punKey);
        const insertions = parsePunInsertions(w, idx, rawTemplate).filter(
          ([, emoji]) =>
            !(isMarkedByStop && emoji === '❓') &&
            !(punKey === '사망' && !opts.splitWords && /[0-9]\uFE0F?\u20E3/.test(emoji))
        );
        if (insertions.length > 0) {
          const punEmojis = insertions.map(([, em]) => em).join('');
          const isCore =
            Object.hasOwn(CORE_MULTI_PUNS, punKey) || /^불[태타꽃]/.test(punKey);
          const punScore = isCore ? 90 : isPromo ? 52 : 79;
          candidates.push({
            tokenIndex: ti,
            syllablePos: tokenStartSyl + Math.min(insertions[0][0], Math.max(0, hangulCount)),
            offset: insertions[0][0],
            spanStart: idx,
            spanEnd: idx + punKey.length,
            emoji: punEmojis,
            emojiCount: insertions.reduce(
              (acc, [, em]) => acc + countTextStats(em).emojiCount,
              0
            ),
            score: punScore,
            jitteredScore: 0,
            kind: 'pun',
            insertions,
            repeatCheckEmojis: isCore ? [] : extractCheckEmojis(punEmojis, persona),
          });
        }
      }
    }

    // 4. Two-token pronoun rule (`이 몸[조사]`) at score 89 (beats semantic `몸: 💪` at 88)
    const isTwoTokenMom =
      ti >= 2 &&
      tokens[ti - 2].type === 'word' &&
      tokens[ti - 2].value === '이' &&
      tokens[ti - 1].type === 'space' &&
      TWO_TOKEN_MOM_RE.test(w);
    if (isTwoTokenMom && !isMild && persona) {
      pushCandidate(1, 0, 1, persona, 89, 'persona', { repeatCheckEmojis: [] });
    }

    // 5. Curated semantic meme dictionary (exact > stem > prefix > inner >= 2)
    let firstHit: { key: string; start: number; end: number; score: number } | null = null;
    let blockWordFallback = false;
    const isBuying = isBuyingVerb(w, nextValue);
    const isFruitSagwa =
      stem === '사과' &&
      (/^(?:먹|깎|씻|갈|즙|주스|파이|잼|타르트|사|샀|살|맛|달|새콤|아삭|한\s?개|두\s?개|세\s?개|네\s?개|\d+개|한\s?알|한\s?쪽|한\s?조각|한\s?박스|한\s?봉지|한\s?상자|한\s?접시|반\s?쪽|반\s?개|몇\s?개)/.test(
        nextValue
      ) ||
        /^하나(?:를|만|도|가|는|씩|쯤|로|에|와|랑|면|뿐|밖에|라도|조차|마저)?$/.test(nextValue) ||
        (/^(?:한|두|세|네|다섯|여섯|몇)$/.test(nextValue) &&
          /^(?:개|알|쪽|조각|박스|봉지|상자|접시|바구니|무더기|덩이)/.test(nextNextValue)));
    const isApologySagwa =
      !isFruitSagwa &&
      (/^사과(?:드립|드리|드려|드린|드렸|하(?!나(?:를|만|도|가|는|씩|쯤|로|에|와|랑|면|뿐|밖에|라도|조차|마저)?$)|합|했|할|해|받|글|공지|방송|영상|편지|요구|요청|표명)/.test(
        w
      ) ||
        (stem === '사과' &&
          (/^(?:한마디|드립|드리|드려|드린|드렸|하(?!나(?:를|만|도|가|는|씩|쯤|로|에|와|랑|면|뿐|밖에|라도|조차|마저)?$)|합|했|할|해|받|없|요청|요구|표명|글|공지|방송|영상|편지|부터|조차|없이|말)/.test(
            nextValue
          ) ||
            (nextValue === '한' && /^(?:줄|마디|자|번도)/.test(nextNextValue)) ||
            /(?:공식|깊은|깊이|진심으로|진심어린|정중히|정중한|공개|대국민|머리|직접|즉각|서면|즉시|진정성|형식적|성의|무조건)$/.test(
              prevWord
            ) ||
            opts.rhetoric === 'apology')));
    const isClauseClosed = KO_CLAUSE_ENDING_RE.test(w);
    const isNegatedPredicate =
      prevWord === '안' ||
      prevWord === '못' ||
      (!isClauseClosed && (isPostAnNegated || /^(?:않|아니|못|없)/.test(nextValue))) ||
      /(?:않|못하|못했|못할|없다|없어|없음|없었|없네|없지|없고|아니)/.test(w);
    const hasUsableDict = (key: string, end: number): boolean =>
      Object.hasOwn(dict, key) &&
      !isBlockedContextDictKey(key, w, end, prevWords, nextWords, bichuNextWords, getSentenceCue);
    const isGraspJwi =
      (JWI_VERB_RE.test(w) || /^쥔(?:다|지|게|고|채)?$/.test(w)) &&
      JWI_GRASP_PREV_RE.test(prevWord);
    if (isBuying) {
      firstHit = null;
    } else if (isGraspJwi) {
      pushCandidate(1, 0, 1, '✊', 86, 'word', {
        coreKey: '쥐다',
        emojiPool: ['✊'],
        noClimaxStack: true,
      });
      blockWordFallback = true;
    } else if (/^돌(?:리|려|렸|릴|린)/.test(w) && /^숨(?:을|도|만|은|이|좀)?$/.test(prevWord)) {
      firstHit = { key: '숨돌리', start: 0, end: Math.min(2, n), score: 86 };
    } else if (BITING_MULGO_RE.test(w) && BITING_PREV_RE.test(prevWord)) {
      pushCandidate(Math.min(2, n), 0, Math.min(2, n), '🦷', 86, 'word', {
        coreKey: '물고',
        emojiPool: ['🦷'],
        noClimaxStack: true,
      });
      blockWordFallback = true;
    } else if (w === '화가' && /^(?:나|났|난|날|내)/.test(nextValue)) {
      firstHit = { key: '화나', start: 0, end: 2, score: 86 };
    } else if (isApologySagwa) {
      firstHit = { key: '사과문', start: 0, end: 2, score: 86 };
    } else if (hasUsableDict(w, n)) {
      firstHit = { key: w, start: 0, end: n, score: 88 };
    } else if (stem.length > 0 && hasUsableDict(stem, stem.length)) {
      firstHit = { key: stem, start: 0, end: stem.length, score: 88 };
    } else {
      for (let len = Math.min(6, n); len >= 2; len -= 1) {
        const pref = w.slice(0, len);
        if (
          hasUsableDict(pref, len) &&
          !isBlockedMimeticGeori(w, 0, len) &&
          !hasUnrelatedTail(w, pref)
        ) {
          firstHit = { key: pref, start: 0, end: len, score: 86 };
          break;
        }
      }
    }
    if (
      firstHit &&
      (isKoHomographBlocked(
        firstHit.key,
        w,
        prevWord,
        nextValue,
        opts.rhetoric,
        nextNextValue,
        getSentenceCue
      ) ||
        isNegatedPositive(firstHit.key))
    ) {
      firstHit = null;
      blockWordFallback = true;
    }

    const semanticHits: { key: string; start: number; end: number; score: number }[] = [];
    if (firstHit) {
      semanticHits.push(firstHit);
    }
    if (!isMild && !isHype && !isBuying && !blockWordFallback) {
      const startFrom = firstHit ? firstHit.end : 0;
      const innerHits = findInnerMatches(
        w,
        (sub, s, e) =>
          Object.hasOwn(dict, sub) &&
          !(s > 0 && WORD_INITIAL_KEYS.has(sub)) &&
          !(
            s === 0 &&
            isBlockedContextDictKey(sub, w, e, prevWords, nextWords, bichuNextWords, getSentenceCue)
          ) &&
          !(sub === '조각' && isJogakContextBlocked(prevWords, nextWords)) &&
          !(isWordFinalPrayerKey(sub) && e !== w.length) &&
          !isBlockedInnerMatch(w, s, e) &&
          !isBlockedByKoreanNegation(negProtection, s, e, sub, EXPLICIT_NEGATIVE_COMPOUND_KEYS),
        startFrom
      );
      for (const match of innerHits) {
        semanticHits.push({
          key: match.key,
          start: match.start,
          end: match.end,
          score: firstHit ? 40 : 72,
        });
      }
    }

    for (const hit of semanticHits) {
      let pool = dict[hit.key];
      let coreKey = hit.key;
      if (hit.key === '머리') {
        if (HEAD_PAIN_NEXT_RE.test(nextValue)) {
          pool = ['🤯', '🤕'];
        } else if (HEAD_THINK_NEXT_RE.test(nextValue)) {
          pool = ['🧠'];
        } else if (
          !isCombatHeadLine &&
          (HAIR_LOCAL_PREV_RE.test(prevWord) || HAIR_LOCAL_NEXT_RE.test(nextValue))
        ) {
          pool = ['💇'];
        } else if (isHairSalonLine && !isCombatHeadLine) {
          pool = ['💇'];
        } else if (isCombatHeadLine) {
          pool = ['🗣️', '🧠'];
        } else if (isHairSalonDoc && !isCombatHeadDoc) {
          pool = ['💇'];
        } else if (isCombatHeadDoc) {
          pool = ['🗣️', '🧠'];
        }
      } else if (hit.key === '불꽃') {
        if (FLAME_NEXT_RE.test(nextValue)) {
          pool = ['🔥'];
        } else if (
          isFireworksLine ||
          FIREWORKS_NEXT_RE.test(nextValue) ||
          (isFireworksDoc && !isCombatHeadLine)
        ) {
          pool = ['🎆'];
        }
      } else if (hit.key === '높이') {
        const sentenceCue = getSentenceCue();
        const isHeightSkyClause =
          !HEIGHT_CAUSATIVE_VERB_RE.test(w) &&
          !HEIGHT_IMMEDIATE_METRICS_NEXT_RE.test(nextValue) &&
          (HEIGHT_EXPLICIT_SKY_RE.test(sentenceCue) ||
            (HEIGHT_MOTION_UP_RE.test(sentenceCue) && !HEIGHT_METRICS_RE.test(sentenceCue)));
        if (isHeightSkyClause) {
          pool = ['⬆️', '☁️'];
        }
      } else if (hit.key === '새') {
        if (isNewDeterminerSae(w, prevWord, nextValue, nextNextValue)) {
          pool = ['✨', '🆕'];
          coreKey = '새_new';
        }
      } else if (hit.key === '문장') {
        const sentenceCue = getSentenceCue();
        if (HERALDRY_MUNJANG_RE.test(sentenceCue) && !SENTENCE_MUNJANG_RE.test(sentenceCue)) {
          pool = ['⚜️'];
          coreKey = '문장_heraldry';
        }
      } else if (BEORIDA_KEYS.has(hit.key)) {
        if (DISCARD_OBJECT_CUE_RE.test(getSentenceCue())) {
          pool = ['🗑️'];
          coreKey = `${hit.key}_trash`;
        }
      } else if (hit.key === '저장') {
        if (FOOD_STORAGE_IMMEDIATE_PREV_RE.test(prevWord)) {
          pool = ['📦', '🧊'];
          coreKey = '저장_food';
        } else if (DIGITAL_STORAGE_IMMEDIATE_PREV_RE.test(prevWord)) {
          pool = ['💾'];
          coreKey = '저장';
        } else if (FOOD_STORAGE_CUE_RE.test(getSentenceCue())) {
          pool = ['📦', '🧊'];
          coreKey = '저장_food';
        }
      } else if (hit.key === '패치') {
        if (PATCH_IMMEDIATE_MED_PREV_RE.test(prevWord)) {
          pool = ['🩹'];
          coreKey = '패치_med';
        } else if (
          PATCH_IMMEDIATE_SW_PREV_RE.test(prevWord) ||
          PATCH_IMMEDIATE_SW_NEXT_RE.test(nextValue)
        ) {
          pool = ['🛠️', '📦'];
          coreKey = '패치_sw';
        } else {
          const sentenceCue = getSentenceCue();
          if (PATCH_MEDICAL_STRONG_RE.test(sentenceCue)) {
            pool = ['🩹'];
            coreKey = '패치_med';
          } else if (PATCH_SOFTWARE_CUE_RE.test(sentenceCue)) {
            pool = ['🛠️', '📦'];
            coreKey = '패치_sw';
          } else if (PATCH_MEDICAL_STICK_RE.test(sentenceCue)) {
            pool = ['🩹'];
            coreKey = '패치_med';
          }
        }
      } else if (hit.key === '엔진') {
        if (ENGINE_TRAIN_IMMEDIATE_PREV_RE.test(prevWord)) {
          pool = ['🚂'];
          coreKey = '엔진_train';
        } else if (ENGINE_AIR_IMMEDIATE_PREV_RE.test(prevWord)) {
          pool = ['✈️', '⚙️'];
          coreKey = '엔진_air';
        } else if (ENGINE_CAR_IMMEDIATE_PREV_RE.test(prevWord)) {
          pool = ['🚗', '🔧'];
          coreKey = '엔진_car';
        } else if (!ENGINE_SW_IMMEDIATE_PREV_RE.test(prevWord)) {
          const sentenceCue = getSentenceCue();
          if (ENGINE_TRAIN_CUE_RE.test(sentenceCue)) {
            pool = ['🚂'];
            coreKey = '엔진_train';
          } else if (ENGINE_AIR_CUE_RE.test(sentenceCue)) {
            pool = ['✈️', '⚙️'];
            coreKey = '엔진_air';
          } else if (ENGINE_CAR_CUE_RE.test(sentenceCue)) {
            pool = ['🚗', '🔧'];
            coreKey = '엔진_car';
          }
        }
      } else if (hit.key === '메뉴') {
        const sentenceCue = getSentenceCue();
        if (MENU_FOOD_STRONG_RE.test(sentenceCue) && !MENU_UI_STRONG_RE.test(sentenceCue)) {
          pool = ['🍽️', '📋'];
          coreKey = '메뉴_food';
        } else {
          pool = ['📋'];
          coreKey = '메뉴_ui';
        }
      }
      const hasImmediatePausePunct =
        tokens[ti + 1]?.type === 'punct' &&
        (/^[,…]/.test(tokens[ti + 1].value) || /^\.{2,}/.test(tokens[ti + 1].value));
      if (hit.end === n && hasImmediatePausePunct) {
        const nonStopPool = pool.filter((em) => !STOP_EMOJI_RE.test(em));
        if (nonStopPool.length > 0) {
          pool = nonStopPool;
        }
      }
      const picked = pickWeightedEmoji(pool, rand);
      const hasBichudaLightBoost =
        BICHUDA_KEYS.has(hit.key) && BICHUDA_LIGHT_CUE_RE.test(getSentenceCue());
      const boost = hasBichudaLightBoost
        ? Math.max(hit.score, 98)
        : isHype && HYPE_INTENSIFIERS.has(hit.key)
          ? 90
          : hit.score;
      pushCandidate(hit.end, hit.start, hit.end, picked, boost, 'word', {
        isTightPromo: isPromo && PROMO_TIGHT_STEMS.has(hit.key),
        stackable: isHype && HYPE_INTENSIFIERS.has(hit.key),
        noClimaxStack: hit.start > 0 || hit.end < stem.length || isNegatedPredicate,
        coreKey,
        emojiPool: pool,
        repeatCheckEmojis: semanticRepeatEmojis(
          picked,
          persona,
          theme.id,
          dict.자막 === THEATER_LEXICON.자막
        ),
        priority:
          !isMild && hit.start === 0 && ABSOLUTE_KEYS.has(hit.key) ? 'bypass' : undefined,
      });
    }

    // 6. Promo standalone persona words
    if (isPromo && persona && PROMO_PERSONA_WORDS.has(w)) {
      pushCandidate(n, 0, n, persona, 80, 'persona', { repeatCheckEmojis: [] });
    }

    // 7. Pronouns, plural, time (clock / hourglass), direction, negation, questions, connectors, past, 1-syl verbs, endings
    if (!isMild && !isTwoTokenMom) {
      const nextWord = tokens[ti + 1]?.type === 'space' ? tokens[ti + 2] : undefined;
      const p1Len = matchPronounLength(w, FIRST_PERSON_PRONOUNS);
      const plLen = matchPronounLength(w, PLURAL_PRONOUNS);
      const p2Len = matchPronounLength(w, SECOND_PERSON_PRONOUNS);

      const isTimeBeforeNoun =
        w === '전' &&
        (/(?:년|개월|달|주|일|시간|분|초|며칠|얼마|조금|방금|아까|오래|패치|회의|시험|출발|도착|시작|종료|결혼|입사|퇴사|졸업|계약|발매|공개|업데이트|점검|마감|그|이|한|두|세|네)$/.test(prevWord) ||
          /\d$/.test(prevWord) ||
          /^(?:그날|날|밤|일|이야기|기억|얘기|모습|시절)/.test(nextValue));
      const isCounterNe =
        w === '네' &&
        /^(?:번|번째|개|명|마리|잔|병|권|장|대|채|벌|켤레|송이|알|조각|그릇|접시|판|회|차|층|칸|쪽|줄|배|시|시간|분|초|일|주|달|개월|년|살|가지|종|세트|팀|사람|곳|군데|편|곡|화|통|봉지|상자|박스)/.test(nextValue);

      if (
        persona &&
        p1Len > 0 &&
        !(w === '저' && nextWord?.type === 'word') &&
        !(w.startsWith('짐') && theme.id !== 'royal') &&
        !isTimeBeforeNoun
      ) {
        pushCandidate(p1Len, 0, p1Len, persona, 80, 'persona', { repeatCheckEmojis: [] });
      } else if (plLen > 0) {
        pushCandidate(plLen, 0, plLen, '👥', 76, 'grammar');
      } else if (p2Len > 0 && !isCounterNe) {
        const secondEmoji =
          theme.id === 'detective' && w.startsWith('당신') ? persona || '🕵️' : '🫵';
        pushCandidate(p2Len, 0, p2Len, secondEmoji, 76, 'grammar', {
          repeatCheckEmojis: secondEmoji === persona ? [] : extractCheckEmojis(secondEmoji, persona),
        });
      }

      if (TIME_CLOCK_WORDS.has(w) || TIME_CLOCK_WORDS.has(stem)) {
        const end = TIME_CLOCK_WORDS.has(w) ? n : stem.length;
        pushCandidate(end, 0, end, '🕒', 78, 'grammar');
      } else if (
        TIME_HOURGLASS_WORDS.has(w) ||
        (TIME_HOURGLASS_WORDS.has(stem) && (stem !== '이미' || /^이미(?:는|도|만)$/.test(w)))
      ) {
        const end = TIME_HOURGLASS_WORDS.has(w) ? n : stem.length;
        pushCandidate(end, 0, end, '⏳', 78, 'grammar');
      } else if (
        /^분(?=[은이을]$)/.test(w) &&
        (/\d$/.test(prevWord) || /^(?:일|이|삼|사|오|육|칠|팔|구|십|몇)$/.test(prevWord))
      ) {
        pushCandidate(1, 0, 1, '🕒', 78, 'grammar');
      }

      if (Object.hasOwn(DIRECTION_MARKERS, w)) {
        pushCandidate(n, 0, n, DIRECTION_MARKERS[w], 78, 'grammar');
      }

      const isSpatialAn =
        w === '안' &&
        (SPATIAL_AN_NEXT_NOUN_RE.test(nextValue) ||
          (SPATIAL_AN_CONTAINER_RE.test(prevWord) &&
            (nextValue === '' ||
              SPATIAL_AN_OBJECT_NOUN_RE.test(nextValue) ||
              (nextValue.length >= 2 &&
                !AN_PREDICATE_ENDING_RE.test(nextValue) &&
                (Object.hasOwn(KO_EMOJI_INDEX, nextValue) ||
                  (/(?:은|는|이|가|을|를|의|에|에서|도|만|까지|부터|으로|로|와|과|랑)$/.test(
                    nextValue
                  ) &&
                    !(nextValue.length === 2 && /(?:는|은|가|와)$/.test(nextValue))))))));
      const isNailMot = w === '못' && /^(?:박|뽑|질|대가리|자국)/.test(nextValue);

      const negKey = SORTED_NEG_KEYS.find((key) => {
        if (!w.startsWith(key)) {
          return false;
        }
        if (key === '안' && (AN_NEG_BLOCK_RE.test(w) || isSpatialAn)) {
          return false;
        }
        if (key === '못' && (MOT_NEG_BLOCK_RE.test(w) || isNailMot)) {
          return false;
        }
        return true;
      });
      if (negKey) {
        const negOffset =
          negKey === '없' && prevWord === '사고' && (isHype || isPromo) ? n : negKey.length;
        pushCandidate(negOffset, 0, negKey.length, NEGATION_MARKERS[negKey], 82, 'grammar');
      } else if (/^아니(?:다|야|라)?/.test(w)) {
        pushCandidate(2, 0, 2, '❌', 82, 'grammar');
      } else if (w.includes('않')) {
        const idx = w.indexOf('않');
        pushCandidate(idx + 1, idx, idx + 1, '❌', 82, 'grammar');
      } else if (w.includes('없')) {
        const idx = w.indexOf('없');
        if (!(firstHit && idx >= firstHit.start && idx < firstHit.end)) {
          pushCandidate(idx + 1, idx, idx + 1, '⛔', 82, 'grammar');
        }
      }

      const hasImmediateComma =
        tokens[ti + 1]?.type === 'punct' && tokens[ti + 1].value.startsWith(',');
      if (!isMarkedByStop && !hasImmediateComma && (QUESTION_WORDS.has(w) || QUESTION_PREFIX_RE.test(w))) {
        pushCandidate(n, 0, n, '❓', 75, 'grammar', { repeatCheckEmojis: [] });
      }

      const nextNonSpace =
        tokens[ti + 1]?.type === 'space' ? tokens[ti + 2] : tokens[ti + 1];
      const hasFollowingStopPunct =
        nextNonSpace?.type === 'punct' &&
        (/[!?…,]/.test(nextNonSpace.value) || /\.{2,}/.test(nextNonSpace.value));
      if (CONNECTOR_WORDS.has(w) && !hasFollowingStopPunct) {
        const connEmoji = isMad || isHype ? '‼️' : '✨';
        const connScore = isMad ? 71 : isHype ? 55 : 45;
        pushCandidate(n, 0, n, connEmoji, connScore, 'grammar');
      }

      if (!firstHit && !blockWordFallback) {
        const verbMatch = w.match(ONE_SYL_VERB_RE);
        if (verbMatch) {
          const verbStem = verbMatch[1];
          const isBlockedJa =
            verbStem === '자' &&
            /^자(?:세|기|네|아|동|연|신|유|주|체|존|취|랑|정|택|극|격|료|리|막|각|백|살|녀|식|매|원|본|금|문)/.test(w);
          const isAuxJu =
            verbStem === '주' &&
            /^주(?:세요|시기|시면|시|신|셨|실|십|셔)/.test(w) &&
            /(?:해|아|어|여|게)$/.test(prevWord);
          const isMagazineJapji =
            verbStem === '잡' &&
            (/^잡지(?:가|에|에서|의|로|랑|와|처럼|보다|까지|부터|들|책|사)/.test(w) ||
              (/^잡지(?:는|도|를)?$/.test(w) && !/^(?:마|말|못|않)/.test(nextValue)));
          const pool = ONE_SYLLABLE_VERBS[verbStem];
          const hasValidTail = VALID_ONE_SYL_VERB_TAIL_RE.test(w.slice(verbStem.length));
          if (
            pool &&
            hasValidTail &&
            !isBlockedJa &&
            !isAuxJu &&
            !isMagazineJapji &&
            !isNegatedPositive(verbStem)
          ) {
            const pickedVerb =
              verbStem === '웃' && ['detective', 'villain', 'vampire', 'obsession'].includes(theme.id)
                ? '😏'
                : pickOne(pool, rand);
            const verbScore =
              verbStem === '잡' && w === '잡지' && (nextValue === '못' || nextValue === '않')
                ? 80
                : 68;
            pushCandidate(verbStem.length, 0, verbStem.length, pickedVerb, verbScore, 'word', {
              emojiPool: pickedVerb === '😏' ? ['😏'] : pool,
              noClimaxStack: true,
            });
          }
        }
      }

      const hasTrailingSentencePunct =
        tokens[ti + 1]?.type === 'punct' && /[.!?]/.test(tokens[ti + 1].value);
      if (isMad && !hasTrailingSentencePunct && !(CONNECTOR_WORDS.has(w) && hasFollowingStopPunct)) {
        const endingRule = ENDING_REACTIONS.find((rule) =>
          rule.endings.some((ending) => w.length > ending.length && w.endsWith(ending))
        );
        if (endingRule) {
          const matchedEnding = endingRule.endings.find(
            (ending) => w.length > ending.length && w.endsWith(ending)
          );
          if (matchedEnding) {
            pushCandidate(
              n,
              n - matchedEnding.length,
              n,
              pickOne(endingRule.emojis, rand),
              42,
              'grammar',
              { isOrnament: true, ornamentKey: 'ending' }
            );
          }
        }
      }
    }

    // 8. Rebuilt offline koEmojiIndex fallback (exact/stem incl. 1-syl; inner >= 2 only)
    if (!firstHit && !blockWordFallback) {
      const hasExactIndexKey = Object.hasOwn(KO_EMOJI_INDEX, w);
      const hasStemIndexKey = stem.length >= 1 && Object.hasOwn(KO_EMOJI_INDEX, stem);
      const exactIndexEmojis = hasExactIndexKey ? getKoIndexEmojis(w) : [];
      const stemIndexEmojis = hasStemIndexKey ? getKoIndexEmojis(stem) : [];
      if (exactIndexEmojis.length > 0) {
        if (
          !isKoHomographBlocked(
            w,
            w,
            prevWord,
            nextValue,
            opts.rhetoric,
            nextNextValue,
            getSentenceCue
          ) &&
          !isNegatedPositive(w)
        ) {
          const picked = pickOne(exactIndexEmojis.slice(0, 2), rand);
          pushCandidate(n, 0, n, picked, 64, 'word', {
            coreKey: w,
            emojiPool: exactIndexEmojis.slice(0, 2),
            noClimaxStack: isNegatedPredicate,
          });
        }
      } else if (stemIndexEmojis.length > 0) {
        if (
          !isKoHomographBlocked(
            stem,
            w,
            prevWord,
            nextValue,
            opts.rhetoric,
            nextNextValue,
            getSentenceCue
          ) &&
          !isNegatedPositive(stem)
        ) {
          const picked = pickOne(stemIndexEmojis.slice(0, 2), rand);
          pushCandidate(stem.length, 0, stem.length, picked, 64, 'word', {
            coreKey: stem,
            emojiPool: stemIndexEmojis.slice(0, 2),
            noClimaxStack: isNegatedPredicate,
          });
        }
      } else if (!hasExactIndexKey && !hasStemIndexKey && !isMild && !isHype && stem.length >= 2) {
        const innerIdxMatches = findInnerMatches(
          stem,
          (sub, s, e) =>
            getKoIndexEmojis(sub).length > 0 &&
            !isBlockedInnerMatch(w, s, e) &&
            !isBlockedByKoreanNegation(negProtection, s, e, sub, EXPLICIT_NEGATIVE_COMPOUND_KEYS),
          0,
          5
        );
        if (innerIdxMatches.length > 0) {
          const match = innerIdxMatches[0];
          pushCandidate(
            match.end,
            match.start,
            match.end,
            getKoIndexEmojis(match.key)[0],
            48,
            'word',
            {
              noClimaxStack: match.start > 0 || match.end < stem.length || isNegatedPredicate,
            }
          );
        }
      }
    }

    // 9. Low-priority grammatical ornaments (past-tense ⏳ only when token has no meaning match; dash ➖)
    if (isMad) {
      const hasTokenMeaning = candidates.some(
        (c) =>
          c.tokenIndex === ti &&
          (c.kind === 'word' || c.kind === 'pun' || c.kind === 'custom')
      );
      if (n >= 2 && !hasTokenMeaning && !negProtection.hasAttachedNegation) {
        const chars = Array.from(w);
        const pastIdx = chars.findIndex((ch, idx) => idx < chars.length - 1 && hasPastTenseBatchim(ch));
        if (pastIdx >= 0) {
          pushCandidate(pastIdx + 1, pastIdx, pastIdx + 1, '⏳', 44, 'grammar', {
            isOrnament: true,
            ornamentKey: 'past_hourglass',
          });
        }
      }

      const dashMatch = w.match(/^정도로(?=는)|^뺏(?=어)/);
      if (dashMatch && dashMatch.index !== undefined && n > 1) {
        const pos = dashMatch.index + dashMatch[0].length;
        pushCandidate(pos, pos, pos, '➖', 28, 'grammar', {
          isOrnament: true,
          ornamentKey: 'dash',
        });
      } else if (isSafeFinalGeon(w)) {
        pushCandidate(n, n, n, '➖', 28, 'grammar', {
          isOrnament: true,
          ornamentKey: 'dash',
        });
      }
    }

    syl += hangulCount || 1;
  });

  const filteredCandidates =
    existingEmojiPositions.length === 0
      ? candidates
      : candidates.filter(
          (c) =>
            c.kind === 'custom' ||
            !existingEmojiPositions.some(
              (existing) =>
                Math.abs(c.syllablePos - existing.pos) < 9 &&
                (c.repeatCheckEmojis.includes(existing.emoji) ||
                  (c.kind === 'word' &&
                    (c.emojiPool?.some((em) =>
                      extractCheckEmojis(em, persona).includes(existing.emoji)
                    ) ??
                      false)))
            )
        );
  return {
    candidates: filteredCandidates,
    totalSyllables: syl,
    hasAlert,
    existingSlots,
    existingEmojiCount,
    existingAnchors,
  };
}

function withEmoji(
  c: SlotCandidate,
  emoji: string,
  persona: string,
  extra: Partial<SlotCandidate> = {}
): SlotCandidate {
  return {
    ...c,
    emoji,
    emojiCount: countTextStats(emoji).emojiCount,
    repeatCheckEmojis: emoji === persona ? [] : extractCheckEmojis(emoji, persona),
    ...extra,
  };
}

/**
 * Gives a keyword that recurs in the document the emoji it first received, about 70% of the time.
 */
function applyCallbacks(
  lines: readonly LineCandidates[],
  persona: string,
  rand: () => number
): LineCandidates[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const key of lines.flatMap(({ candidates }) => candidates.flatMap((c) => c.coreKey ?? []))) {
    (seen.has(key) ? repeated : seen).add(key);
  }
  const anchors = new Map<string, string>();
  return lines.map((line) => ({
    ...line,
    candidates: line.candidates.map((c) => {
      if (c.coreKey === undefined || !repeated.has(c.coreKey)) {
        return c;
      }
      const anchor = anchors.get(c.coreKey);
      if (anchor === undefined) {
        anchors.set(c.coreKey, c.emoji);
        return { ...c, score: c.score + 4, recurring: true, isFirstUse: true };
      }
      if (c.emojiPool !== undefined && !c.emojiPool.includes(anchor)) {
        return c;
      }
      const others = (c.emojiPool ?? []).filter((emoji) => emoji !== anchor);
      const emoji = others.length === 0 || rand() < CALLBACK_RATE ? anchor : pickOne(others, rand);
      return emoji === c.emoji
        ? { ...c, score: c.score + 4, recurring: true }
        : withEmoji(c, emoji, persona, { score: c.score + 4, recurring: true });
    }),
  }));
}

/**
 * Aligns parallel phrases (`나의 X, 나의 Y`): every head gets the same emoji in the same slot,
 * and every target word gets one of its own.
 */
function applyParallels(
  lines: readonly LineCandidates[],
  lineTokens: readonly (readonly TextToken[])[],
  opts: Pick<LineOptions, 'plan' | 'persona' | 'dict' | 'signature' | 'pack'>
): LineCandidates[] {
  const result = lines.map((line) => ({ ...line, candidates: [...line.candidates] }));
  const at = ({ line, token }: TokenRef): SlotCandidate[] =>
    result[line].candidates.filter((c) => c.tokenIndex === token);
  const best = (ref: TokenRef): SlotCandidate | undefined =>
    at(ref)
      .filter((c) => !c.isOrnament)
      .sort((a, b) => b.score - a.score)[0];
  const replaceAt = (ref: TokenRef, next: readonly SlotCandidate[]): void => {
    result[ref.line].candidates = result[ref.line].candidates
      .filter((c) => c.tokenIndex !== ref.token)
      .concat(next);
  };

  for (const { heads, targets } of opts.plan.parallels) {
    if (
      [...heads, ...targets].some(
        (ref) =>
          at(ref).some((c) => c.kind === 'custom') ||
          hasEmojiToken(lineTokens[ref.line][ref.token - 1]) ||
          hasEmojiToken(lineTokens[ref.line][ref.token + 1])
      )
    ) {
      continue;
    }
    const lead = best(heads[0]);
    const aligned = heads.map((ref) =>
      at(ref).find((c) => lead && c.kind === lead.kind && c.offset === lead.offset)
    );
    const hasWordHead = heads.some((ref) => at(ref).some((c) => c.kind === 'word'));
    if (!opts.pack.insertOnly && hasWordHead) {
      if (
        !lead ||
        !aligned.every(Boolean) ||
        aligned.some(
          (c) => c !== undefined && c.emojiPool !== undefined && !c.emojiPool.includes(lead.emoji)
        )
      ) {
        continue;
      }
    }
    heads.forEach((ref, i) => {
      const c = aligned[i];
      replaceAt(
        ref,
        lead && c && aligned.every(Boolean)
          ? [{
              ...c,
              emoji: lead.emoji,
              emojiCount: lead.emojiCount,
              replacement: lead.replacement,
              insertions: lead.insertions,
              repeatCheckEmojis: lead.repeatCheckEmojis,
              priority: 'pinned',
            }]
          : []
      );
    });

    const hits = targets.map(best);
    if (!hits.some(Boolean)) {
      continue;
    }
    targets.forEach((ref, i) => {
      const hit = hits[i];
      const tokens = lineTokens[ref.line];
      const word = tokens[ref.token].value;
      const end = opts.pack.targetEnd(word, opts.dict);
      const start = tokens.slice(0, ref.token).reduce((sum, t) => sum + tokenSyllables(t), 0);
      const motif = opts.signature[0] ?? '✨';
      replaceAt(ref, [
        hit
          ? { ...hit, priority: hit.priority ?? 'pinned' }
          : {
              tokenIndex: ref.token,
              syllablePos: start + end,
              offset: end,
              spanStart: 0,
              spanEnd: end,
              emoji: motif,
              emojiCount: 1,
              score: 70,
              jitteredScore: 0,
              kind: 'grammar',
              priority: 'pinned',
              repeatCheckEmojis: [],
            },
      ]);
    });
  }
  return result;
}

/**
 * In about 5% of apologies and workplace rants, gives one whitelisted word an ironically mismatched emoji.
 */
function applyContrast(
  lines: readonly LineCandidates[],
  lineTokens: readonly (readonly TextToken[])[],
  slots: (typeof CONTRAST_SLOTS)[keyof typeof CONTRAST_SLOTS],
  persona: string,
  rand: () => number
): LineCandidates[] {
  const eligible = lines.flatMap(({ candidates }, line) =>
    candidates.filter(
      (c) =>
        c.coreKey !== undefined &&
        c.spanStart === 0 &&
        slots.keys.has(c.coreKey) &&
        isContrastWord(lineTokens[line], c.tokenIndex, slots.forms)
    )
  );
  if (eligible.length === 0 || rand() >= CONTRAST_RATE) {
    return [...lines];
  }
  const target = pickOne(eligible, rand);
  const swapped = withEmoji(target, pickOne(slots.emojis, rand), persona, { priority: 'pinned' });
  return lines.map((line) => ({
    ...line,
    candidates: line.candidates.map((c) => (c === target ? swapped : c)),
  }));
}

function transformLine(
  src: string,
  tokens: readonly TextToken[],
  collected: LineCandidates,
  opts: LineOptions,
  rand: () => number
): string {
  if (!src.trim()) {
    return src;
  }

  const d = Math.max(0, Math.min(100, opts.density)) / 100;
  if (d <= 0) {
    return src;
  }

  const { style, persona, theme, plan, rhythm, isFirstLiveLine, isLastLiveLine } = opts;
  const { densityAt100, maxGapAt100, insertOnly } = opts.pack;
  const isMad = style === 'madness';
  const isPromo = style === 'promo';
  const isMild = style === 'mild';

  const { candidates, totalSyllables, hasAlert } = collected;
  const existingEmojiCount = collected.existingEmojiCount ?? 0;
  const existingAnchors = collected.existingAnchors ?? [];

  // Custom user rules are always applied unconditionally
  const customCandidates = candidates.filter((c) => c.kind === 'custom');
  const pool = candidates
    .filter((c) => c.kind !== 'custom')
    .map((c) => ({ ...c, jitteredScore: c.score + rand() * 10 }))
    .sort((a, b) => b.jitteredScore - a.jitteredScore);
  const priorityPool =
    isMild || opts.density < PRIORITY_MIN_DENSITY
      ? []
      : pool.filter((c) => c.priority).sort((a, b) => a.syllablePos - b.syllablePos);
  const costOf = (c: SlotCandidate): number => (c.priority === 'bypass' ? 0 : c.emojiCount);

  const ceilingTarget = Math.max(1, Math.round((densityAt100[style] * d * totalSyllables) / 10));
  const ceilingAt100 = Math.max(1, Math.round((densityAt100[style] * totalSyllables) / 10));
  const maxGap = Math.round(maxGapAt100[style] / d ** 1.3);
  const ellipsisCap = Math.min(2, Math.max(1, Math.ceil(totalSyllables / 150)));

  const isHourglassCandidate = (c: SlotCandidate): boolean =>
    c.ornamentKey === 'past_hourglass' ||
    c.repeatCheckEmojis.some((e) => e === '⏳' || e === '⏳\uFE0F') ||
    splitGraphemes(c.emoji).some((g) => g === '⏳' || g === '⏳\uFE0F');

  const canSelect = (
    chosenList: readonly SlotCandidate[],
    c: SlotCandidate,
    dist: number,
    repeatWindow: number
  ): boolean => {
    if (!insertOnly && isHourglassCandidate(c)) {
      if (
        rhythm.pastHourglassesUsed >= 1 ||
        chosenList.some((u) => isHourglassCandidate(u))
      ) {
        return false;
      }
    } else if (c.ornamentKey === 'past_hourglass') {
      if (
        chosenList.some(
          (u) =>
            u.ornamentKey === 'past_hourglass' ||
            (!u.isOrnament && u.repeatCheckEmojis.includes('⏳'))
        )
      ) {
        return false;
      }
    } else if (c.ornamentKey === 'dash') {
      if (chosenList.some((u) => u.ornamentKey === 'dash')) {
        return false;
      }
    } else if (c.ornamentKey === 'ellipsis') {
      if (chosenList.filter((u) => u.ornamentKey === 'ellipsis').length >= ellipsisCap) {
        return false;
      }
      if (
        c.repeatCheckEmojis.includes('😶') &&
        chosenList.some((u) => u.repeatCheckEmojis.includes('😶'))
      ) {
        return false;
      }
    } else if (c.ornamentKey === 'ending') {
      const endings = chosenList.filter((u) => u.ornamentKey === 'ending');
      if (endings.length >= 2 || endings.some((u) => u.emoji === c.emoji)) {
        return false;
      }
    }

    if (
      existingAnchors.length > 0 &&
      !c.isPunct &&
      existingAnchors.some(
        (anchor) =>
          anchor.syllablePos === c.syllablePos || Math.abs(anchor.syllablePos - c.syllablePos) < dist
      )
    ) {
      return false;
    }

    const collidesBeforePeriod = (a: SlotCandidate, b: SlotCandidate): boolean => {
      const [period, other] = a.beforePeriod ? [a, b] : b.beforePeriod ? [b, a] : [null, null];
      if (!period || !other) {
        return false;
      }
      return (
        other.tokenIndex === period.tokenIndex - 1 &&
        other.offset === Array.from(tokens[other.tokenIndex].value).length
      );
    };

    return !chosenList.some((u) => {
      if (collidesBeforePeriod(u, c)) {
        return true;
      }
      if (u.kind === 'custom' && u.tokenIndex === c.tokenIndex && c.kind !== 'custom') {
        return true;
      }
      if ((u.replacement !== undefined || c.replacement !== undefined) && u.tokenIndex === c.tokenIndex) {
        return true;
      }
      if (u.syllablePos === c.syllablePos && !(u.isPunct || c.isPunct)) {
        return true;
      }
      if (Math.abs(u.syllablePos - c.syllablePos) < dist && !(u.isPunct || c.isPunct)) {
        return true;
      }
      if (u.tokenIndex === c.tokenIndex) {
        if (hasSpanOverlap(u, c)) {
          return true;
        }
        const allowTwoHits =
          isMad &&
          d >= 0.8 &&
          u.kind !== 'pun' &&
          c.kind !== 'pun' &&
          !u.isOrnament &&
          !c.isOrnament;
        if (!allowTwoHits) {
          return true;
        }
        const hitsOnToken = chosenList.filter((item) => item.tokenIndex === c.tokenIndex).length;
        if (hitsOnToken >= 2) {
          return true;
        }
      }
      if (hasRepeatConflict(u, c, repeatWindow, opts.signature)) {
        return true;
      }
      return false;
    });
  };

  const selectForBudget = (
    budget: number,
    sigLimit: number,
    minDist: number,
    allowGapRepair: boolean,
    gapLimit: number
  ): { chosen: SlotCandidate[]; usedCount: number } => {
    const chosen: SlotCandidate[] = [...customCandidates];
    let usedCount = existingEmojiCount + chosen.reduce((sum, item) => sum + costOf(item), 0);
    for (const c of priorityPool) {
      if (
        existingEmojiCount > 0 &&
        (usedCount >= budget || (costOf(c) > 0 && usedCount + costOf(c) > sigLimit))
      ) {
        continue;
      }
      if (canSelect(chosen, c, 1, 0)) {
        chosen.push(c);
        if (existingEmojiCount > 0) {
          usedCount += costOf(c);
        }
      }
    }
    if (existingEmojiCount === 0) {
      usedCount = chosen.reduce((sum, item) => sum + costOf(item), 0);
    }

    // Pass 2: Budgeted spend (no filler candidates exist)
    for (const c of pool) {
      if (
        usedCount >= budget &&
        !(
          c.score >= 80 &&
          (existingEmojiCount > 0 ? usedCount + costOf(c) <= sigLimit : usedCount < sigLimit)
        )
      ) {
        continue;
      }
      // A keyword whose emoji was just used nearby takes another reading instead of going silent.
      const readings =
        c.emojiPool &&
        c.score >= 86 &&
        (!c.recurring || (!insertOnly && splitGraphemes(c.emoji).includes('⏳'))) &&
        !c.priority
          ? [c, ...c.emojiPool.filter((e) => e !== c.emoji).map((e) => withEmoji(c, e, persona))]
          : [c];
      const pick = readings.find((reading) => canSelect(chosen, reading, minDist, 9));
      if (pick) {
        chosen.push(pick);
        usedCount += pick.emojiCount;
      }
    }

    // Pass 3: Meaningful-only gap repair (relax gap rather than padding with filler or ornaments)
    if (allowGapRepair && !isMild) {
      for (let iter = 0; iter < 200; iter += 1) {
        const positions = [
          0,
          ...chosen.map((u) => u.syllablePos),
          ...existingAnchors.map((a) => a.syllablePos),
          totalSyllables,
        ].sort((a, b) => a - b);
        let bestGap = 0;
        let gapMid = 0;
        for (let i = 1; i < positions.length; i += 1) {
          const gap = positions[i] - positions[i - 1];
          if (gap > bestGap) {
            bestGap = gap;
            gapMid = (positions[i] + positions[i - 1]) / 2;
          }
        }
        if (bestGap <= gapLimit) {
          break;
        }

        const repairCandidate = pool
          .filter(
            (c) =>
              !chosen.includes(c) &&
              c.kind !== 'filler' &&
              !c.isOrnament &&
              (usedCount < budget || (bestGap > 7 && c.score >= 48 && usedCount + c.emojiCount <= sigLimit)) &&
              Math.abs(c.syllablePos - gapMid) < bestGap / 2 - 0.5 &&
              canSelect(chosen, c, 1, 6)
          )
          .sort(
            (a, b) =>
              b.jitteredScore -
              Math.abs(b.syllablePos - gapMid) * 3 -
              (a.jitteredScore - Math.abs(a.syllablePos - gapMid) * 3)
          )[0];

        if (!repairCandidate) {
          break;
        }
        chosen.push(repairCandidate);
        usedCount += repairCandidate.emojiCount;
      }
    }

    return { chosen, usedCount };
  };

  let selected: SlotCandidate[];
  if (d >= 0.99) {
    selected = selectForBudget(
      ceilingTarget,
      ceilingTarget * 1.5,
      isMad ? 1 : 2,
      !isMild,
      maxGap
    ).chosen;
  } else {
    const naturalCount = selectForBudget(
      ceilingAt100,
      ceilingAt100 * 1.5,
      isMad ? 1 : 2,
      !isMild,
      maxGapAt100[style]
    ).usedCount;
    const scaledBudget = Math.min(ceilingTarget, Math.max(1, Math.round(naturalCount * d)));
    selected = selectForBudget(
      scaledBudget,
      scaledBudget,
      isMad && d >= 0.85 ? 1 : 2,
      false,
      maxGap
    ).chosen;
  }

  // Pass 4: Shape the document-wide pacing curve around the unpaced selection
  if (
    plan.paced &&
    !isMild &&
    !(existingEmojiCount > 0 && selected.every((c) => c.kind === 'custom'))
  ) {
    const lineStart = plan.lineStarts[opts.line];
    const inZone = (zone: PacingZone) => (c: SlotCandidate): boolean =>
      zoneAt(plan, lineStart + c.syllablePos) === zone;
    const spent = (zone: PacingZone): number =>
      selected.filter(inZone(zone)).reduce((sum, c) => sum + costOf(c), 0);

    const openingSpent = spent('opening');
    let surplus = openingSpent * (1 - PACING_ZONES.opening) + rhythm.carry.opening;
    // Connectors, endings, and periods go first, then repeats, so one-off meaningful words survive.
    const keepRank = (c: SlotCandidate): number => {
      if (c.kind !== 'word' && c.kind !== 'pun' && c.score < 80) {
        return 0;
      }
      return c.recurring && !c.isFirstUse ? 1 : 2;
    };
    const removable = selected
      .filter((c) => inZone('opening')(c) && c.kind !== 'custom' && !c.priority)
      .sort(
        (a, b) => keepRank(a) - keepRank(b) || a.jitteredScore - b.jitteredScore
      );
    for (const c of removable) {
      if (surplus - c.emojiCount >= -0.5) {
        selected = selected.filter((u) => u !== c);
        surplus -= c.emojiCount;
      }
    }
    rhythm.carry.opening = Math.min(1, surplus);

    let headroom = spent('climax') * (PACING_ZONES.climax - 1) + rhythm.carry.climax;
    // Only an emphatic final sentence may stack one emoji, so calm prose ends calmly.
    if (plan.finalEmphatic) {
      const stackable = selected
        .filter(
          (c) =>
            c.kind === 'word' &&
            !c.noClimaxStack &&
            inZone('climax')(c) &&
            isAtOrAfter({ line: opts.line, token: c.tokenIndex }, plan.finalStart) &&
            splitGraphemes(c.emoji).length === 1 &&
            (insertOnly || !isHourglassCandidate(c))
        )
        .sort((a, b) => b.syllablePos - a.syllablePos)
        .slice(0, 2);
      for (const c of stackable) {
        const extra = Math.min(2, Math.round(headroom));
        if (extra >= 1) {
          selected = selected.map((u) =>
            u === c ? { ...c, stackTimes: 1 + extra, emojiCount: 1 + extra } : u
          );
          headroom -= extra;
        }
      }
    }
    for (const c of pool.filter(inZone('climax'))) {
      if (
        headroom - c.emojiCount >= -0.5 &&
        !selected.some((u) => u.tokenIndex === c.tokenIndex && u.offset === c.offset) &&
        canSelect(selected, c, 1, 6)
      ) {
        selected = [...selected, c];
        headroom -= c.emojiCount;
      }
    }
    rhythm.carry.climax = Math.min(2, headroom);
  }

  // Pass 5: Render tokens
  if (!insertOnly && selected.some((c) => isHourglassCandidate(c))) {
    rhythm.pastHourglassesUsed += 1;
  }
  let out = tokens
    .map((token, ti) =>
      renderToken(
        token,
        selected.filter((c) => c.tokenIndex === ti),
        style,
        opts.splitWords,
        opts.stackEmojis,
        opts.pack.insertOnly,
        rand
      )
    )
    .join('');

  if (isPromo && !insertOnly && d >= 0.4) {
    if (isFirstLiveLine) {
      const opener = theme.openerEmoji ?? (hasAlert ? '🚨' : theme.beats[0]);
      const head = out.trimStart();
      const leadingTag = head.match(/^[[(【「『][^\])】」』]{0,16}[\])】」』]/)?.[0] ?? '';
      const headAlreadyMarked =
        isEmojiGrapheme(splitGraphemes(head)[0] ?? '') ||
        (leadingTag.length > 0 && splitGraphemes(leadingTag).some(isEmojiGrapheme));
      if (!headAlreadyMarked) {
        out = `${opener} ${out}`;
      }
    }
    if (isLastLiveLine && persona) {
      const last = splitGraphemes(out.trimEnd()).at(-1) ?? '';
      if (!isEmojiGrapheme(last)) {
        out = `${out} ${persona}`;
      }
    }
  }

  return out;
}

/**
 * Emoji meme converter for Korean and Japanese.
 * Defaults to zero-config auto-mode (auto-detects language, style, theme, and speaker persona).
 */
export function transformText(
  input: string,
  options: TransformOptions = {}
): TransformResult {
  const analysis = analyzeInput(input, options.language);
  const { detectedLanguage } = analysis;
  const style: StyleId =
    options.style && options.style !== 'auto' ? options.style : analysis.style;
  const density = options.density ?? (style === 'mild' ? 45 : 100);
  const persona =
    options.persona === null
      ? ''
      : options.persona !== undefined
        ? options.persona
        : style === 'mild'
          ? ''
          : analysis.persona;
  const enablePuns = options.enablePuns ?? style !== 'mild';
  const splitWords = options.splitWords ?? style === 'madness';
  const fullwidthNumbers = options.fullwidthNumbers ?? style === 'promo';
  const stackEmojis = options.stackEmojis ?? style === 'hype';
  const seed = options.seed ?? 42026;
  const customRules = [...(options.customRules ?? [])]
    .filter((r) => r.keyword.trim().length > 0 && r.emoji.trim().length > 0)
    .sort((a, b) => b.keyword.length - a.keyword.length);

  if (input.length === 0 || density <= 0) {
    return {
      text: input,
      stats: {
        ...countTextStats(input),
        appliedPersona: persona,
        detectedTheme: analysis.theme.id,
        detectedStyle: style,
        detectedLanguage,
      },
    };
  }

  const rand = createPrng(seed);
  const lines = input.split('\n');
  const liveIndices = lines
    .map((line, i) => (line.trim().length > 0 ? i : -1))
    .filter((i) => i >= 0);
  const firstLive = liveIndices[0] ?? 0;
  const lastLive = liveIndices[liveIndices.length - 1] ?? lines.length - 1;

  const { theme, rhetoric } = analysis;
  const cueText = detectedLanguage === 'ja' ? input : toKoreanCueText(input);
  const hasTheaterContext =
    detectedLanguage === 'ko' &&
    (theme.id === 'theater' || hasTheaterContextCue(cueText));
  const baseLexicon =
    theme.id === 'gamer'
      ? GAME_LEXICON
      : hasTheaterContext
        ? THEATER_LEXICON
        : theme.id === 'fan'
          ? FAN_LEXICON
          : {};
  const lexicon = rhetoric
    ? { ...baseLexicon, ...RHETORIC_PROFILES[rhetoric].lexicon }
    : baseLexicon;
  const mergedDict: Record<string, readonly string[]> = { ...SEMANTIC_MEME_DICT, ...lexicon };
  if (detectedLanguage === 'ko' && isFruitGrapeContext(cueText)) {
    mergedDict['포도알'] = ['🍇'];
  }
  if (detectedLanguage === 'ko' && isChildcareContext(cueText)) {
    delete mergedDict['종일반'];
  }
  const rhythm: RhythmState = {
    rand: createPrng((seed ^ RHYTHM_SEED_SALT) >>> 0),
    motifsUsed: 0,
    interjections: 0,
    pastHourglassesUsed: splitGraphemes(input).filter((g) => g === '⏳' || g === '⏳\uFE0F').length,
    carry: { opening: 0, middle: 0, climax: 0 },
  };
  rhythm.interjections = Math.floor(rhythm.rand() * 4);

  const pack =
    detectedLanguage === 'ja' ? createJapanesePack(lines, analysis, customRules) : KOREAN_PACK;
  const analyzed = lines.map(pack.analyzeLine);
  const lineTokens = analyzed.map(({ tokens }) => tokens);
  const plan = planDocument(input, lineTokens, rhetoric, pack.rules);
  const shared = {
    style,
    density,
    enablePuns,
    splitWords,
    fullwidthNumbers,
    stackEmojis,
    persona,
    theme,
    rhetoric,
    dict: mergedDict,
    cueText,
    signature: theme.id === 'fallback' ? [] : theme.beats.slice(0, 3),
    customRules,
    pack,
    plan,
    questionSizes: scaleQuestionRuns(
      plan.questionRuns,
      density < PRIORITY_MIN_DENSITY
        ? 0
        : (pack.densityAt100[style] * Math.min(100, density)) / 1000
    ),
    rhythm,
  };
  const lineOptions = lines.map((_, i) => ({
    ...shared,
    line: i,
    isFirstLiveLine: i === firstLive,
    isLastLiveLine: i === lastLive,
  }));

  const contrastSlots =
    rhetoric === 'apology'
      ? CONTRAST_SLOTS.apology
      : rhetoric === null &&
          (theme.id === 'worker' || theme.id === 'rant') &&
          WORKPLACE_CUE_RE.test(cueText) &&
          COMPLAINT_CUE_RE.test(cueText)
        ? CONTRAST_SLOTS.workplace
        : null;
  const rawCollected = analyzed.map(({ collect }, i) => collect(lineOptions[i], rand));
  const docExistingSlots = rawCollected.reduce((sum, l) => sum + (l.existingSlots ?? 0), 0);
  const docExistingEmojis = rawCollected.reduce(
    (sum, l) => sum + (l.existingEmojiCount ?? l.existingSlots ?? 0),
    0
  );
  const docFreshTokens = rawCollected.reduce(
    (sum, l) =>
      sum +
      new Set(
        l.candidates
          .filter((c) => c.kind !== 'custom' && !c.isOrnament)
          .map((c) => c.tokenIndex)
      ).size,
    0
  );
  const convertedRatio = Math.min(0.65, Math.max(0.32, (Math.min(100, density) / 100) * 0.72));
  const isAlreadyConverted =
    docExistingSlots > 0 &&
    (docFreshTokens === 0 ||
      (docExistingSlots >= 3 &&
        docExistingEmojis / (docExistingEmojis + docFreshTokens) >= convertedRatio));
  const baseCollected = isAlreadyConverted
    ? rawCollected.map((l) => ({
        ...l,
        candidates: l.candidates.filter((c) => c.kind === 'custom'),
      }))
    : rawCollected;
  const collected = applyCallbacks(baseCollected, persona, rhythm.rand);
  const contrasted =
    contrastSlots && plan.paced && style === 'madness'
      ? applyContrast(collected, lineTokens, contrastSlots, persona, rhythm.rand)
      : collected;
  const aligned =
    style === 'mild' ? contrasted : applyParallels(contrasted, lineTokens, shared);

  const transformed = lines
    .map((line, i) => transformLine(line, lineTokens[i], aligned[i], lineOptions[i], rand))
    .join('\n');

  const stats = countTextStats(transformed);
  return {
    text: transformed,
    stats: {
      ...stats,
      appliedPersona: persona,
      detectedTheme: analysis.theme.id,
      detectedStyle: style,
      detectedLanguage,
    },
  };
}
