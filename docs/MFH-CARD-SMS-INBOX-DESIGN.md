# MFH 회계 — Supabase 장부 이전 + Ficohsa 카드 문자 자동 수집·승인 설계

> 작성 2026-10-14. 결정: **회계 SoT 를 노션 → Supabase 로 이전(a)** 한 뒤, **Mac 메시지(chat.db)의 Ficohsa 카드 거래 문자를 매일 22:00 수집 → 앱 승인대기 → 승인 시 장부 저장(b)**.
> 관련: `docs/MFH-ACCOUNTING-DESIGN.md`(노션 A안, 2026-06 — 본 문서로 대체) · `docs/MFH-ACCOUNTING-REDESIGN.md`(4탭 구조, 유지) · `lib/notion.ts`(이전 후 마이그레이션 전용).

---

## 0. 왜 바꾸나

- 2026-06 노션 A안의 이유(노션=SoT·앱 미완 대비·노션 네이티브 CSV/영수증·후원자 연계)는 앱이 요약·기록·내역·분석·CSV·수정삭제·계좌를 모두 갖추면서 대부분 해소.
- 노션 장부 현황: 수입 387 · 지출 12 · 영수증 첨부 0. 남은 노션 고유 가치 = 직접 셀 편집 정도. 비용 = API 지연·컬럼명 결합·두 시스템 유지.
- 후원자는 이미 Supabase → 장부도 Supabase 면 후원자 연결이 FK 로 단순화되고, 승인대기 인박스(b)와 같은 DB.

## 1. 조사 결과 (Ficohsa 문자)

- `~/Library/Messages/chat.db` sqlite3 직접 읽기 가능. 발신 handle `FICOHSA`, 총 1,113건 중 **카드 거래 1,013건**(2023-12 ~).
- 형식 고정: `FICO: Transaccion TC xxxx*****4956 por HNL 3,400.00 en HDF CATERING, si no la reconoce ...`
  → 정규식 `^FICO: Transaccion TC xxxx\*+(\d{4}) por (HNL|USD) ([\d,]+\.\d{2}) en (.+?), si no la reconoce`
- 카드 끝자리 3종: 1568 · 4956 · 7697. 통화 HNL 대부분, USD 29건.
- 거래 외 문자(프로모션)는 패턴 불일치로 자동 제외.
- ⚠ 2026-02~08 거래 문자 공백(1월 3건 → 9월 95건). 문자 전달 동기화 누락 추정 — 시작 기준일 2026-09-01 이면 영향 없음.

## 2. 단계 a — Supabase 장부 이전

> ✅ **2026-10-14 완료.** patch102 적용 → 이관(항목 27 · 계좌 4 · 거래 399, 후원자 연결 373, 빈 거래 1 제외) → USD 합계(수입 126,097.90 / 지출 12,716.21)·계좌 잔액 4건 노션과 일치. `lib/notion.ts`·`supporters/actions.ts` 삭제.
> 메모: `notion_id` 부분 unique 인덱스(where not null)는 PostgREST `upsert(onConflict)` 와 맞지 않아 스크립트가 "기존 조회 → insert/update" 로 처리한다.

### a-1. 스키마 `supabase/patch102-accounting.sql` (멱등)

| 테이블 | 핵심 컬럼 | 메모 |
|---|---|---|
| `acct_items` | id · user_id · gubun(수입/지출) · name · category(대분류) · description · sort_order · is_active · notion_id | 항목 DB 27행 이관. (gubun,name) unique |
| `acct_accounts` | id · user_id · name · currency(KRW/USD/HNL) · info(계좌정보) · kind(유형) · initial_usd · adjust_usd · is_favorite · is_active · notion_id | 자산 DB 4행 이관 |
| `acct_inout` | id · user_id · gubun · date · item_id→acct_items · name · currency · principal · rate · amount_usd · account_id→acct_accounts(null) · supporter_id→supporters(null) · receipt_path(null) · source(manual/csv/sms) · notion_id(unique, null) · created_at · updated_at | 입출금기록 399행 이관(빈 거래 2 · 구분 기타 1 제외) |

- RLS: patch101 패턴 — SELECT/INSERT/UPDATE/DELETE 모두 `public.is_member(auth.uid())`(부부 2인). INSERT 는 `user_id = auth.uid()` 추가.
- 인덱스: inout(date desc) · inout(item_id) · inout(account_id) · inout(supporter_id) · inout(notion_id) unique.
- 계좌 잔액 = `initial_usd + adjust_usd + Σ수입 amount_usd − Σ지출 amount_usd`(앱에서 계산, 노션 formula 대체).

### a-2. 데이터 계층 `lib/accounting-db.ts` (노션 함수와 **동일 시그니처**)

| 함수 | 기존(notion.ts) | 비고 |
|---|---|---|
| `getAcctOptions` / `getAccountBalances` / `getRecentInout` | 동일 | supabase-server 클라이언트(RLS) |
| `createInoutRecord` / `updateInoutRecord` / `deleteInoutRecord` / `patchInoutFields` / `createAccount` | 동일 | 노션 rate limit 순차 호출 → 배열 insert 가능 |
| `getDonationsByAppId` / `getSupporterDonationTotals` | 동일 | `supporter_id` FK 집계(앱ID 매핑 불필요) |
| 타입 `AcctOption·AcctOptions·InoutInput·InoutRow·InoutPatch·AccountInput·AccountBalance·DonationYearly` | notion.ts | `lib/accounting-types.ts` 로 이동 |

- 16개 파일의 `from '@/lib/notion'` → `from '@/lib/accounting-db'`/`accounting-types` 치환. 화면 로직 변경 없음.
- `accounting/actions.ts`·`supporters/actions.ts`: 노션 호출 교체. `syncSupporter`/`unsyncSupporter`(후원자 노션 미러) 제거 — `SupporterForm.tsx`·`DeleteButton.tsx` 호출부 정리.
- "노션 회계 연동이 필요합니다(NOTION_TOKEN)" 폴백 문구 제거.

### a-3. 마이그레이션 `scripts/accounting-migrate-notion.ts`

- 노션 read(항목·자산·입출금·후원자 앱ID 맵) → service role 로 Supabase upsert(`notion_id` 기준, 재실행 안전).
- 후원자: 노션 후원자 page id → `앱ID` → `supporters.id`. 매핑 실패 건은 리포트에 나열.
- 종료 시 건수 리포트(항목/계좌/수입/지출/후원자연결/제외). 노션은 **삭제하지 않고 읽기전용 백업**으로 보존. `NOTION_TOKEN` 은 이 스크립트에서만 사용.

### a-4. 검증

- `npx tsc --noEmit` → `npm run build` → 배포 → 요약 잔액·내역 건수·후원자 헌금 합계가 노션과 일치하는지 우진 실기 확인.

## 3. 단계 b — 카드 문자 수집 + 승인대기

> ✅ **2026-10-14 구현.** patch103 적용 → 상점 사전 시드 56건(`scripts/ficohsa-seed-rules.ts`) → 첫 수집 125건(2026-09-01~, 추천 104 · 새 상점 21) → `/accounting/inbox` + 기록 탭 배너 + `/api/accounting/inbox-notify`(웹푸시).
> **(2026-10-15 갱신) 수집 = launchd `com.mfh.ficohsa-collect`, 07:00~22:50 10분마다** — `/usr/local/bin/node` 에 전체 디스크 접근 권한을 주니 TCC 통과(Claude 세션 사용 0). 예약 작업 `ficohsa-collect-2200` 은 중지. 아래는 당시 기록:
> ~~**수집 스케줄은 launchd 가 아니라 Claude 데스크탑 예약 작업 `ficohsa-collect-2200`(매일 22:00)**~~ — launchd 가 띄운 프로세스는 `~/Library/CloudStorage`(Dropbox)·`chat.db` 접근이 TCC 로 거부됨(`Operation not permitted`, 실측). 기존 insight/news/qt 루틴과 같은 방식. Mac 이 꺼져 있으면 Claude 앱 다음 실행 시 수행.
> `sms_key` = `카드끝4-YYYYMMDDHHMMSS-원금` (같은 초에 같은 카드 2건 — 학비 분할 등 — 실측 2쌍 있어 금액 포함). KRW 결제(해외 원화 청구)도 수집, 계좌는 미지정·환율은 앱에서 입력.

### b-1. 스키마 `supabase/patch103-card-inbox.sql`

| 테이블 | 핵심 컬럼 |
|---|---|
| `card_tx_inbox` | id · user_id · sms_key(unique, `카드끝자리-YYYYMMDDHHMMSS`) · sms_at · card_last4 · currency · principal · merchant · raw_text · status(pending/approved/ignored) · suggested_item_id · suggested_name · suggested_account_id · inout_id(승인 후) · created_at |
| `merchant_rules` | id · user_id · merchant(unique) · item_id · name(적요) · account_id · hit_count · last_used_at |

### b-2. 수집 `scripts/ficohsa-collect.ts` + 예약 작업

- chat.db 조회(마지막 수집 `sms_at` 이후) → 정규식 파싱 → `merchant_rules` 조회로 추천 채움 → `card_tx_inbox` upsert(sms_key).
- 계좌 기본값: HNL→`Ficohsa(렘피라)`, USD→`Ficohsa(달러)`(카드별 분리는 규칙으로 덮어쓰기 가능).
- ~~launchd~~ → Claude 데스크탑 예약 작업(22:00). 스크립트 자체는 규칙 기반(AI 분류 없음).
- 시작 기준일 2026-09-01. 그 이전 문자는 옵션 플래그로만 적재.

### b-3. 앱 `/accounting/inbox` (승인대기)

- 네비: 기록 탭 상단에 "승인대기 N" 배너 + 전용 화면. (5번째 탭 추가 여부는 b 단계 결정)
- 행: 일시 · 상점 · 금액(통화) · [항목 콤보(추천 선채움)] · [적요(추천)] · [계좌] · 환율(기본 26.5, 마지막 승인값 기억) · 환산 USD.
- 액션: **승인**(acct_inout insert, source=sms + merchant_rules upsert) · **무시**(status=ignored) · 다중 선택 일괄 승인(추천이 채워진 행만).
- 학습: 승인 시 입력값으로 상점 규칙 갱신 → 같은 상점 다음 거래는 그 값으로 대기.

## 4. 단계 d — 운용 전환(선택)

| 방식 | 조건 |
|---|---|
| 매일 수집 + 앱 승인(기본) | 현재 결정 |
| 완전 자동 저장 | 규칙 적중 + 일정 hit_count 이상인 상점만 자동 승인 — 사전이 쌓인 뒤 검토 |
| iOS 단축어 → 앱 API | Mac 없이 실시간 수집이 필요해질 때 |

## 5. 신용카드 계좌 + 이체 (단계 c · 2026-10-14)

- 카드 현황: **4956·7697 = 신용카드**(한 달 뒤 `Ficohsa(달러)` 계좌에서 상환) · **3070 = `Ficohsa(달러)` 직불카드**(결제 즉시 출금, 문자 알림 없음). 1568 은 2024-02~2025-04 사용 후 7697 로 교체된 옛 카드.
- 원칙: 카드 결제 시점 = 지출(지불계좌 = **카드 계좌**, 잔액 마이너스 = 미상환액). 상환 = **이체**(`Ficohsa(달러)` → 카드 계좌), 지출 아님(이중 계산 방지). 집계(요약·분석·후원자)는 수입·지출만.
- 스키마(`patch104-credit-cards.sql`): `acct_accounts.card_last4`(수집기 자동 연결) · 계좌 `Ficohsa 신용카드 4956`/`7697`(HNL, 유형 신용카드) · `acct_inout.gubun` 에 `이체` · `item_id` null 허용 · `to_account_id` · 정합성 check(이체 = 항목 없음 + 출금≠입금). 기존 승인분·대기 추천계좌를 카드 끝자리로 보정.
- 앱: 기록 폼 구분 `수입·지출·이체`(이체 = 출금계좌 → 입금계좌, 항목 숨김) · 내역 필터·표시 · 잔액 = 수입 + / 지출 − / 이체 출금 − 입금 +.
- 수집기: `card_last4` 1순위 → 상점 사전 계좌 → 통화 기본계좌.
- 환차: 렘피라 결제(26.5 환산) 합계와 실제 달러 출금액 차이는 카드 계좌 잔액에 남음 → 월 1회 `환차익`(수입)/`수수료`(지출) 1건으로 0 맞춤.

## 5-1. 항목(분류) 즉석 추가 (2026-10-14)

- 노션 이전으로 "노션에서 항목 추가" 경로가 사라져, 기록 폼(항목 라벨 옆 `+`)과 승인대기 상단(`+ 항목 추가`)에 모달을 둠(`ItemAddButton`).
- 입력: 이름 · 대분류(해당 구분의 기존 값 선택 또는 직접 입력). `acct_items` insert, (구분,이름) 중복은 안내. 저장 즉시 콤보 갱신 + 폼은 새 항목 자동 선택.
- 수정·비활성(숨김)은 미구현 — 필요 시 Supabase 콘솔 또는 후속 화면.

## 5-2. 구매처(vendor)·적요 분리 + 적요 학습 (2026-10-14)

- `acct_inout.vendor`(구매처, patch105) 추가. 카드 승인 = 구매처 ← 문자 상점명, 적요 ← 입력값(빈칸 허용).
- 상점 사전 `merchant_rules.name` = 그 상점에서 통상 사는 것(적요 추천). 승인 때 적요를 쓰면 다음 같은 상점은 그 적요가 선채움("추천" 표시). 항목·계좌 학습과 동일.
- 기록 폼에 구매처 입력(선택) · 내역 탭 구매처 열 + 검색(적요·구매처) · CSV 헤더 `구매처` 인식.
- 보정: 기존 SMS 승인분 vendor ← 상점명, 적요가 상점명과 같으면 비움.

## 5-3. 구매처 수정·학습 + 추천 실시간 (2026-10-14)

- 문자 상점명은 16자 절단("SUPERMERCADOS LA") → 승인대기에서 구매처를 바로잡을 수 있고(`InboxApproveInput.vendor`), 바로잡은 이름은 `merchant_rules.vendor`(patch106)에 학습 → 같은 상점은 그 이름으로 추천("추천" 표시). 원문 상점명은 행 머리에 "문자 …" 로 유지.
- 추천 계산을 **읽기 시점에 사전 우선**으로 변경(`getInboxPending`): 한 건 승인하면 같은 상점의 다른 대기 행에도 항목·적요·구매처가 즉시 반영(이전엔 수집 시 저장값만 사용). 계좌는 카드 끝자리(수집 시) 우선.
- 기록 탭 최근 입력 목록: 말줄임 제거(항목 · 적요 · 구매처 전부 줄바꿈 표시).

## 5-4. 승인대기 필터·정렬 + 일괄 입력 (2026-10-14)

- 상단: 구매처(문자 상점명) 드롭다운 필터(건수 표시) · 구매처 검색(표시명 포함) · 정렬(최신순·구매처순·금액순).
- 다중선택(행 체크 · 전체 선택) → **일괄 입력 패널**: 항목·구매처·적요·계좌를 선택 행에 한 번에 적용(빈 칸은 각 행 값 유지) → "선택 N건 승인" / "선택 무시". 필터가 바뀌면 보이지 않는 선택은 자동 해제.
- 권장 흐름: 구매처 필터 → 전체 선택 → 일괄 입력 → 선택 승인(학습은 승인 건마다 적용).

## 5-5. 내역 탭 통합 수정 확장 (2026-10-14)

- 기존 항목·계좌 외에 **날짜 · 적요 · 구매처 · 환율(USD 행 제외, 금액 USD 재계산) · 후원자 연결/해제(수입만)** 를 선택 행에 일괄 적용(`InoutPatch` 확장, `patchInoutFieldsBulk`).
- 빈 칸은 변경 안 함. 수입·지출이 섞이면 항목·후원자는 비활성, 이체는 통합 수정 제외(기존 규칙 유지).

## 5-6. 선지급(공적 비용 대납) · 미수금 계좌 (2026-11-06)

- 공적 업무로 먼저 지불하고 뒤에 상환받는 돈은 **수입·지출이 아니라 받을 돈(자산)** 이다. 신용카드(부채 계좌)와 대칭으로 **`미수금(선지급)` 계좌(통화 HNL · 유형 `미수금`, patch120)** 를 두고 **이체 2건**으로 기록한다. 지출·수입 항목 방식은 월별 집계가 양쪽으로 부풀어 배제.
- 앱은 계좌 유형 `kind = '미수금'` 으로 이 계좌를 알아본다(`receivableAccount`). 수입·지출·조정·일반 이체·모바일 빠른 기록·승인대기·반복 규칙·내역 일괄 수정의 계좌 콤보에서는 **숨긴다**(`entryAccounts`). 검색 필터·자산 탭에는 그대로 보인다(잔액 = 아직 못 받은 돈).
- **기록 폼 구분 「선지급」·「회수」**(이체의 두 모드, `AccountingForm` V13): 선지급 = 지불계좌(카드·달러·렘피라·현금 어디든) 선택 → 입금계좌 **미수금 고정** · 회수 = 출금계좌 **미수금 고정** → 입금계좌 선택. 저장은 `gubun='이체'`. 수정 진입 시 미수금이 입금/출금인지로 모드 자동 판별. 모바일 빠른 기록 「선지급 · 회수」 링크 = `?gubun=선지급|회수`. **용어**: 선지급한 돈을 돌려받는 것은 「회수」(미수금 회수) — 「상환」은 카드대금(빌린 돈 갚기)에만 쓴다(2026-11-06 우진 지적).
- **승인대기(카드 문자) 행 「선지급」 버튼**: 항목 없이 `이체(카드 → 미수금)` 로 저장(`approveInboxItem` prepay). 상점 학습 없음. USD 카드 결제는 입금 금액을 비워 USD 금액으로 미수금 잔액에 반영 — 필요하면 기록 폼 수정에서 입금 금액(HNL) 입력.
- 내역·최근 입력: 미수금이 입금이면 칩 `선지급 · 미회수/일부 회수/회수 완료`, 출금이면 `회수` 로 표시(DB 는 이체).
- **선지급 ↔ 회수 연결(patch121, `settles_inout_id`)**: 회수 모드에 「회수할 선지급」 **체크 목록**(미회수·일부 회수 선지급, 오래된 순 · 남은 금액). 체크하면 금액 = 선택한 남은 금액 **합계** · 내용 = `○○ 회수`/`선지급 N건 회수` 자동. **여러 건 체크 → 저장 시 선지급마다 회수 행 자동 분할**(오래된 순으로 남은 금액을 채우고 마지막 건이 나머지 — FIFO, `bulkCreateInout`). 입금 1건 = 회수 행 N건(합계 = 입금액). 부분 회수 허용(한 선지급에 회수 여러 건). 수정은 단일 연결만. 연결 없이 저장도 가능(예전 방식). 상태 판정은 USD 기준, 환차 허용 = max($0.5, 2%). 선지급 삭제 시 연결만 끊김. 자산 탭 미수금 계좌 행 아래에 미회수 목록(날짜 · 내용 · 경과일 · 남은 금액). 계산은 `summarizePrepayments`(accounting-types, 순수).
- 적요에 **용도 · 상대 기관 · 회수 예정일**, 영수증 첨부. 일부만 회수·환차·못 받게 된 건: 그 시점에 차액을 `지출`(사역비/행정·기타) 또는 `수입`(기타수입)으로 정리해 미수금 잔액을 0 으로 맞춘다.

## 5-7. Gmail 구매 알림 메일 백업 수집 (2026-12-12)

- 명세서 대조에서 문자에 빠진 거래 6건을 확인 → Ficohsa 신용카드 구매 알림 메일을 백업 수집원으로 추가(`source='gmail'`, patch125). 설정·규칙 = `docs/MFH-GMAIL-INGEST.md`.
- Google Apps Script(10분, 최근 3일) → `/api/accounting/mail-ingest`. 받은 지 1시간 지난 메일만, 문자 수집분과 ±60분 1:1 대응 후 남은 건만 **승인대기**(자동 승인 없음). 상환 알림 제외.
- **직불 3070** 은 문자가 없고 메일만 온다 → 같은 경로로 수집(2026-12-13 부터). 메일 2통(±2분) 합치기 · 손으로 적은 기록(같은 계좌·금액, 메일 당일/전날)과 1:1 로 맞으면 제외.

## 6. 결정 기록

| 날짜 | 결정 |
|---|---|
| 2026-10-14 | 신용카드(4956·7697)는 별도 부채 계좌 + 상환은 이체(c). 직불 3070 = Ficohsa(달러)(1568 은 옛 카드). |
| 2026-10-14 | 장부 저장소 Supabase 이전(a) → 인박스(b) 순. 수집 매일 22:00(Claude 예약 작업, launchd 는 TCC 로 불가). 환율 기본 26.5(마지막 승인값). HNL→Ficohsa(렘피라)/USD→Ficohsa(달러), KRW 는 미지정. 시작 2026-09-01. 노션 장부는 읽기전용 백업 보존. 인박스 진입 = 기록 탭 배너. |
| 2026-11-06 | 공적 비용 선지급은 `미수금(선지급)` 계좌(HNL, 유형 미수금 · patch120) + 이체 2건으로 기록(5-6). 기록 폼 구분 「선지급」·「회수」 + 승인대기 「선지급」 버튼으로 계좌 자동 고정. 미수금 계좌는 입력 콤보에서 숨김. 용어: 돌려받기 = 회수(상환은 카드대금만). 회수는 선지급에 연결(patch121)해 건별 미회수 상태·남은 금액 추적, 부분 회수 허용. |
| 2026-12-12 | 카드 알림 메일(Gmail)을 문자 수집의 백업으로 추가(5-7). 문자 우선 1시간 지연 · 중복 창 ±60분 · 항상 승인대기 · 2026-11-25 이후 메일부터. 직불 3070 은 메일이 유일한 알림이라 함께 수집(2026-12-13 부터). |
