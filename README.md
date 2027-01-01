# 그 긴거 제네레이터

한국어 문장을 입력하면 어조와 주제를 자동 판별해 이모지 도배 밈(그 긴거) 문체로 변환하는 100% 오프라인 클라이언트 전용 정적 웹 앱임 ([라이브 데모](https://forultraplayer.github.io/that-long-one-generator/) · [English](./README.en.md))

## 자동 스타일 판별

| 스타일 | 목표 밀도(한글 10음절당) | 판별 기준 | 배치 특징 |
|---|---|---|---|
| 광기 · 독백 | 4.6개 | 기본값(극적 독백 · 일상 푸념) | 단어 내부 삽입 · 말장난 · 화자 고정 · 접속어 폭발 · 무음 구간 보정 |
| 홈쇼핑 · 광고 | 3.0개 | 광고 어휘와 가격/할인율 합계 4점 이상<br>전용 어휘(특전 · 한정 · 키트 등) 2점, 보조 어휘(판매 · 이벤트 등) 1점<br>가격/할인율 1건당 2.5점(최대 5점)<br>광고 어휘 0개 시 제외 | 공백 리듬 배치 · `⚠️ ３９８００원 ⚠️` 전각 경고 · `🚨 긴급 🚨` · 시작/끝 이모지 |
| 주접 · 호들갑 | 3.6개 | 최애/무대/레전드/언니/오빠/심장 등 팬 반응 어휘 | 단어 끝 배치 · 감정어 `2~3개` 연속 겹침 · `‼️‼️` 강조 |

## 주요 기능

| 영역 | 기능 |
|---|---|
| 무설정 변환 | 프리셋 · 슬라이더 · 토글 제거, 원문 붙여넣기 즉시 결과 생성 및 `다시 섞기`/`복사` 제공 |
| 내부 장르 감지 | 스펙 나열 · 패치노트 · 선언문 · 사과문 · 속보 5종(화면 선택지 없음)<br>스펙 나열: 능력치 용어 2종 · 능력치 수치 3개 · 구분 기호 2개 이상<br>나머지 4종: 서로 다른 단서 2개 이상 + 장르별 가중치 기준 충족, 속보는 속보 · 단독 · 보도 표현 중 하나 필수 |
| 문서 단위 리듬 | 공백 제외 60자 이상 시(3회 이상 연속 글자는 2자로 계산) 도입 80% → 중반 100% → 절정 130% 밀도 예산<br>연속 질문 `❓` → `❓❓` → `❓❓❓`(짧은 글은 질문 전체의 단계 축소)<br>반복 핵심어 약 70% 동일 이모지 |
| 3단계 배치 엔진 | 후보 수집 → 밀도 예산 배분 → 최대 무음 구간(7음절 이하 목표) 보정 |
| 오프라인 사전 | `emojibase-data` 한국어 인덱스(3,314개 키워드, 88.7 KB, Emoji 16 이상 제외) · 780개 확장 의미 사전 · 장르 사전 4종 67개 항목(게임 사전은 스펙 · 패치 · 게이머 공용) · 107개 말장난 · 44개 1음절 동사 어간 |
| 형태소 · 내부 매칭 | `es-hangul` 기반 조사/어미 제거(명사 과절단 방지) · 단어 내부 복합어 매칭(`회사원`, `건강진단`) · `있`/`겠` 과거 오탐 차단 |
| 테마 자동 판별 | 16개 가중치 테마(추리 · 흡혈귀 · 악당 · 건달 · 직장인 · 연애 · 집착 · 팬 · 게이머 · 판타지 · 왕실 · 광대 · 고양이 · 강아지 · 음식 · 분노) 및 기본 화자 `🗿` |
| 결정적 섞기 | Mulberry32 시드 PRNG 기반 동일 시드 동일 출력, `다시 섞기` 실행 시 시드 변경 |
| 내 사전 | 사용자 지정 `단어 → 이모지` 규칙 최우선 적용, `localStorage` 저장 |
| 완전 오프라인 | 브라우저 내 클라이언트 전용 처리, 외부 서버 · 네트워크 요청 0건 |
| 테마 · 접근성 | 시스템 테마 자동 추종 및 수동 전환, 외부 폰트 · CDN 미사용, 모바일 390px 대응 |

## 실행 방법

1. 저장소를 내려받고 의존성을 설치함
2. 아래 명령으로 오프라인 인덱스 생성 · 개발 서버 · 테스트 · 빌드를 실행함

```bash
git clone https://github.com/ForUltraplayer/that-long-one-generator.git
cd that-long-one-generator
npm install
npm run prep:index
npm run dev
npm test
npm run build
npm run preview
```

## 스크립트

| 명령 | 동작 |
|---|---|
| `npm run prep:index` | `node_modules/emojibase-data/ko/data.json`에서 `src/data/koEmojiIndex.json` 재생성 |
| `npm run dev` | Vite 개발 서버 실행 |
| `npm test` | Vitest 단위 테스트 실행(`--maxWorkers=4`) |
| `npm run build` | 인덱스 재생성 후 TypeScript 검사 및 `dist/` 정적 빌드(`base: './'`) |
| `npm run preview` | 빌드된 `dist/` 로컬 미리보기 |

## 배포

- 라이브 데모: `https://forultraplayer.github.io/that-long-one-generator/`
- `main` 브랜치에 push하거나 수동 실행(`workflow_dispatch`)하면 `.github/workflows/deploy-pages.yml`이 GitHub Pages에 자동 배포함
- `vite.config.ts`에 `base: './'`가 설정되어 있어 정적 호스팅이나 하위 경로에 `dist/` 폴더를 그대로 배포할 수 있음

## 라이선스 및 출처

- 본 프로젝트는 [MIT License](LICENSE)를 따르며, 서드파티 오픈소스 및 Unicode 데이터 전문은 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)에 기재함

| 항목 | 라이선스 | 용도 |
|---|---|---|
| `emojibase-data` | MIT (Unicode 데이터 기반) | 오프라인 한국어 이모지 키워드 인덱스 생성 원본 |
| `es-hangul` | MIT | 한글 자소 분해 및 받침 판별 |
| Unicode Emoji · CLDR | Unicode License v3 | `emojibase-data` 한국어 이모지 라벨 · 태그 원본 |
