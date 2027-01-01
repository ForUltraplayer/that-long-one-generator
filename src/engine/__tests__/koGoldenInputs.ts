// @file src/engine/__tests__/koGoldenInputs.ts
// @brief Korean golden inputs: the 20 corpus texts copied verbatim from corpus.test.ts plus mixed-Hanja and mixed-kana Korean cases.
const SPEC =
  '신규 영웅 스펙 정리: 체력 5,200, 방어력 120, 공격력 +15%, 쿨타임 10초→8초, 치명타 확률 35%, 계수 1.5배 / 2.3배. 이 정도면 사기 아니냐?';
const BALANCE_RANT =
  '이번 시즌 밸런스 진짜 어이없다. 내 캐릭은 너프만 세 번 먹고 체급부터 밀리는데, 저 캐릭은 수저부터 사기라서 대충 눌러도 이긴다. 진짜 미치겠다!';
const PATCH_NOTES =
  '2.4 패치노트\n- 화염구: 피해량 120 → 150 상향\n- 얼음벽: 지속 시간 6초 → 4초 하향\n- 전사 체력 +200, 마나 -50 조정\n- 로그인 오류 수정\n- 상점 보상 20% 증가';
const MANIFESTO =
  '오늘부로 나는 이 팀에 대한 지지를 전부 철회한다. 나의 사랑, 나의 빛, 나의 어둠, 나의 모든 주말을 바쳤지만 돌아온 것은 패배뿐이었다. 오늘부로 지지철회를 선언하며, 이후의 응원 요청은 일체 나에 대한 공격으로 간주한다.';
const SNACK_FAREWELL =
  '사랑해 마지않던 떡볶이집에 고한다. 오늘부로 우리는 결별이다! 떡은 줄고 가격은 올랐다. 최애 메뉴도 사라졌다. 나는 영원히 이 배신을 기억할 것을 선언한다!';
const PROMO =
  '단 하루 특가! 온열 담요 19900원, 선착순 100명 사은품 증정! 지금 주문하면 배송 무료, 놓치면 품절입니다.';
const NEWS =
  '[속보] 사내 커피머신 결국 고장. 단독 취재 결과 충격적인 사실이 밝혀졌다. 관계자는 어제 오후 누군가 물 대신 식혜를 부었다고 전했다. 직원들은 큰 충격에 빠졌다.';
const STAN =
  '언니 오늘 무대 진짜 레전드예요! 비주얼 미쳤고 목소리는 천사고, 진짜 너무 예뻐서 심장이 멈추는 줄 알았어요! 최애 평생 사랑해!';
const DAILY =
  '버스를 세 번 연속으로 놓쳤더니 진짜 환장하겠다. 내 인생은 왜 이러냐. 우산도 없는데 비까지 온다. 실화냐 이거, 어이없어서 웃음만 나온다ㅋㅋㅋㅋ';
const WORKPLACE =
  '칼퇴하려고 했는데 상사가 또 회의를 잡았다. 보고서 마감은 내일인데 회의만 세 번이다. 월급은 그대로고 야근만 늘어난다. 이 회사 진짜 답답하다!';
const APOLOGY =
  '고객 여러분께 불편을 드려 죄송합니다. 어제 저녁 서버 점검이 예정보다 길어졌습니다. 이용에 차질을 겪으신 분들께 보상을 지급하고, 재발 방지 대책을 마련하겠습니다. 다시 한번 죄송합니다.';
const SHORT_ONE = '오늘 점심 진짜 맛있었다!';
const SHORT_TWO = '비가 온다. 우산이 없다!';
const SHORT_LAUGH = '커피 쏟았다ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ';
const QUESTIONS =
  '왜 나한테만 이러는 건데? 내가 뭘 잘못했는데? 이게 말이 돼? 누가 설명 좀 해 줄래?';
const ABSOLUTES =
  '70억 인구 전부가 반대해도 나는 절대 민트초코를 포기하지 않는다. 이 맛은 100% 완벽하고 내 사랑은 영원하다. 무조건 두 통 산다. 평생 먹는다.';
const CALLBACK =
  '친구는 아침마다 강변을 뛴다. 비가 쏟아져도 친구는 운동화를 신는다. 나는 창문으로 구경만 하다가 국을 끓인다. 땀에 젖은 친구는 국을 두 그릇 비운다. 내일도 친구는 강변을 뛴다.';
const PARALLEL = '너는 비를 좋아하고, 너는 눈을 좋아하고, 너는 바람을 좋아한다.';
const RHYTHM =
  '시험 범위를 잘못 알았다ㅠㅠ 어제 밤새 외운 게 전부 아니래... 으악 이제 어떡해;; 친구는 옆에서 웃고 있다ㅋㅋㅋ 그래서 나도 바닥에 누워서 그냥 웃기로 했다ㅋㅋㅋㅋ';
const SYMBOLS =
  '"진짜?" (정말!) 그는 말했다… "왜...?" ★별 ※ 참고 ~ <b> A&B 3.14 2024.1.5. ㄹㅇ ㅋ ㅠ;; — 끝.\n\n  들여쓰기 😂이미 있음';

const KO_CORPUS = [
  SPEC, BALANCE_RANT, PATCH_NOTES, MANIFESTO, SNACK_FAREWELL, PROMO, NEWS, STAN, DAILY, WORKPLACE,
  APOLOGY, SHORT_ONE, SHORT_TWO, SHORT_LAUGH, QUESTIONS, ABSOLUTES, CALLBACK, PARALLEL, RHYTHM, SYMBOLS,
];

/** Korean sentences that contain Hanja, kanji, or kana and must stay on the Korean path. */
const KO_MIXED = [
  '美 대통령, 中 반도체',
  '회의ㅋㅋ 会議です',
  '패치노트 오류 수정\n1초 → 500ms',
  '오늘 ラーメン 먹고 推しが最高라고 외쳤다',
];

export const KO_GOLDEN_INPUTS: readonly string[] = [...KO_CORPUS, ...KO_MIXED];
