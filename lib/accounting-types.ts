// MFH-ACCOUNTING-TYPES-V8 — 사업 구분 biz(patch123): BIZ_LIST · BIZ_CATEGORY · bizOfItem(수입 항목 이름 → 사업 추천)
// MFH-ACCOUNTING-TYPES-V7 — 선지급 ↔ 회수 연결(settlesInoutId, patch121) · summarizePrepayments(건별 회수 상태·남은 금액)
// MFH-ACCOUNTING-TYPES-V6 — AcctOption.kind(계좌 유형) · 미수금 계좌 헬퍼(isReceivable·entryAccounts·receivableAccount, patch120)
// MFH-ACCOUNTING-TYPES-V5 — AccountBalance.upcoming(미래 날짜 거래 예정액, 잔액 미포함)
// MFH-ACCOUNTING-TYPES-V4 — 통화가 다른 이체의 입금 금액(toPrincipal, patch116). 수입·지출 환율은 DB 트리거가 결정
// MFH-ACCOUNTING-TYPES-V3 — 계좌 실보유(holdings)·공시 환율 평가액(valueUsd, patch114)
// MFH-ACCOUNTING-TYPES-V2 — AcctOption.active(숨긴 항목 포함, 콤보에서만 제외)
// MFH-ACCOUNTING-TYPES-V1
// 회계 공용 타입 — 서버(accounting-db.ts)·클라이언트 컴포넌트가 함께 import(타입 + 순수 헬퍼, 런타임 의존 없음).
// 2026-10 노션 → Supabase 이전 시 lib/notion.ts 의 타입을 그대로 옮김(이름·필드 호환).

export type Currency = 'KRW' | 'USD' | 'HNL'
export type Gubun = '수입' | '지출' | '이체' | '조정'
// 이체 = 출금계좌(accountId) → 입금계좌(toAccountId), 항목 없음, 집계 제외.
// 조정 = 잔액 조정(patch108): 계좌 1개, 항목 없음, 금액 부호 있음(+ 늘림/− 줄임), 집계 제외·잔액만 반영.
export type InoutSource = 'manual' | 'csv' | 'sms' | 'notion'

// 사업 구분(patch123) — 항목의 대분류가 「사업」인 거래에만 붙는다. 그 외 거래는 null.
// 목록을 늘릴 때는 여기만 고친다(DB 는 값 제한 없음). 지출 항목은 용도별(재료구매 등)이라 사업을 따로 고른다.
export const BIZ_CATEGORY = '사업'
export const BIZ_LIST = ['쿠키', '한글강좌', '문화수업'] as const
export type Biz = (typeof BIZ_LIST)[number]
export const isBizItem = (it: { category?: string | null } | null | undefined): boolean => it?.category === BIZ_CATEGORY
// 수입 항목 이름만으로 사업이 정해지는 경우의 추천값(쿠키 판매 → 쿠키). 없으면 ''.
export const bizOfItemName = (name: string | null | undefined): string =>
  !name ? '' : name.includes('쿠키') ? '쿠키' : name.includes('한글') ? '한글강좌' : name.includes('문화') ? '문화수업' : ''

// active=false = 숨긴 항목(acct_items.is_active=false) — 이름 매핑엔 쓰고 입력 콤보에선 제외(activeOnly).
// kind = 계좌 유형(acct_accounts.kind: 현금 · 신용카드 · 미수금). 항목 옵션에는 없음.
export type AcctOption = { id: string; name: string; currency?: string | null; category?: string | null; active?: boolean; kind?: string | null }
export const activeOnly = (list: AcctOption[], keepId?: string): AcctOption[] =>
  list.filter((o) => o.active !== false || (!!keepId && o.id === keepId))
// 미수금(선지급) 계좌(patch120) — 받을 돈 지갑. 선지급 = 지불계좌 → 미수금 이체, 회수 = 미수금 → 입금계좌 이체(카드대금 「상환」과 구별).
// 수입·지출·조정·일반 이체의 계좌 콤보에서는 숨긴다(entryAccounts). keepId = 수정 중인 거래의 현재 계좌는 유지.
export const isReceivable = (a: AcctOption): boolean => a.kind === '미수금'
export const entryAccounts = (list: AcctOption[], keepId?: string | null): AcctOption[] =>
  list.filter((a) => !isReceivable(a) || (!!keepId && a.id === keepId))
export const receivableAccount = (list: AcctOption[]): AcctOption | null => list.find(isReceivable) ?? null
export type AcctOptions = {
  items: { 수입: AcctOption[]; 지출: AcctOption[] }
  supporters: AcctOption[]
  accounts: AcctOption[]
}

export type AccountBalance = {
  id: string
  name: string
  balanceUsd: number
  currency: string | null
  kind: string | null // 현금 · 신용카드
  cardLast4: string | null
  info: string | null // 계좌정보(카드는 사용자 표기: 우진 · 진아)
  dueDay: number | null // 신용카드 매월 상환일(1~31, patch117). 미지정 null
  // 신용카드 청구 주기(cycle_end_day + due_day, patch118). 마감일 미지정이면 null(전체 미상환만 표시).
  cycle: CardCycle | null
  rate: number | null // 현지통화 환산율(그 통화의 최근 거래 환율, USD=1)
  balanceLocal: number | null // 계좌 통화 실보유액(holdings 의 계좌 통화분). USD 계좌는 null
  // 실보유(계좌 통화 기준, 통화별) — 계좌 통화와 같은 거래는 원금, 다른 통화 거래·USD 계좌는 금액(USD)로 USD 버킷.
  holdings: { currency: string; amount: number }[]
  // 공시 환율 평가액(USD) = Σ 보유 ÷ 공시 환율. 필요한 공시 환율이 없으면 null(→ 장부가로 표시).
  valueUsd: number | null
  // 오늘 이후 날짜 거래(예약·반복 입력) — 잔액에 넣지 않은 예정액(계좌 통화 기준, USD 계좌는 USD)·건수·가장 이른 날짜.
  upcoming: { amount: number; count: number; first: string } | null
}

// 카드 청구 주기 — 확정 청구(직전 마감일까지 이용분 − 마감 후 상환) · 이용 중(마감 다음날 ~ 오늘). 금액은 양수 = 갚을 돈.
// own = 카드 통화(KRW 등) 원금 · usd = 달러 결제분 · valueUsd = 공시 환율 평가액.
export type CardCycleAmount = { own: number; usd: number; valueUsd: number }
export type CardCycle = {
  closeDate: string // 직전 마감일(YYYY-MM-DD)
  dueDate: string // 확정 청구 상환일
  nextDueDate: string // 이용 중 금액의 상환일
  billed: CardCycleAmount
  unbilled: CardCycleAmount
  overdue: boolean // 상환일이 지났는데 확정 청구가 남음
}

// 통화별 최신 공시 환율(fx_rates) — 평가 표시용.
export type FxInfo = { currency: string; rate: number; date: string; source: string }

export type AccountInput = {
  name: string
  currency: Currency
  info?: string | null // 계좌정보(계좌번호·용도 등, 선택)
}

export type InoutInput = {
  gubun: Gubun
  date: string // YYYY-MM-DD
  itemId: string // 항목 id(이체는 '')
  name: string // 적요(무엇을)
  vendor?: string | null // 구매처(어디서) — 카드 승인은 문자 상점명
  biz?: string | null // 사업 구분(patch123) — 대분류 「사업」 항목만. undefined = 건드리지 않음 · null = 비움
  currency: Currency
  principal: number // 원금(현지통화)
  rate: number // 환율(1 USD당 현지통화)
  amountUsd: number // 금액(USD) = 원금 ÷ 환율
  accountId?: string | null // 수입=입금계좌 · 지출=지불계좌 · 이체=출금계좌
  toAccountId?: string | null // 이체 입금계좌
  supporterId?: string | null
  source?: InoutSource // 미지정 = manual
  receiptPath?: string | null // 영수증 Storage 경로(receipts 버킷, patch111). undefined = 건드리지 않음 · null = 제거
  toPrincipal?: number | null // 통화가 다른 이체의 입금 계좌 통화 금액(patch116). 그 외 null
  settlesInoutId?: string | null // 회수가 가리키는 선지급 거래(patch121). 회수 외 null
}

export type InoutRow = {
  id: string
  gubun: string | null
  date: string | null
  name: string | null
  vendor: string | null
  biz: string | null // 사업 구분(patch123)
  currency: string | null
  principal: number | null
  rate: number | null
  amountUsd: number | null
  itemId: string | null
  accountId: string | null
  toAccountId: string | null // 이체 입금계좌
  supporterId: string | null
  createdTime: string | null // 입력 시각 — '최근 입력' 정렬용
  receiptPath: string | null // 영수증(receipts 버킷)
  toPrincipal: number | null // 통화가 다른 이체의 입금 금액(patch116)
  settlesInoutId: string | null // 회수 → 선지급 연결(patch121)
}

// ===== 카드 미상환 결제 — 순수 계산, 달력·내역 공용 =====
// 건별 상환 표시가 없으므로 상환은 오래된 결제부터 갚은 것으로 보고, 최근 결제(지출·카드 출금 이체)부터
// 카드 장부 잔액(USD, 음수 = 부채)을 채울 때까지를 미상환으로 본다. rows 는 날짜 내림차순(getRecentInout 순서), 미래 날짜 제외.
export function unpaidCardRows(rows: InoutRow[], cardId: string, balanceUsd: number, today: string): InoutRow[] {
  const out: InoutRow[] = []
  let left = -balanceUsd
  for (const r of rows) {
    if (left <= 0.005) break
    if (r.accountId !== cardId || (r.gubun !== '지출' && r.gubun !== '이체')) continue
    if (!r.date || r.date > today) continue
    out.push(r)
    left -= r.amountUsd ?? 0
  }
  return out
}

// ===== 선지급 회수 상태(patch121) — 순수 계산, 서버·클라이언트 공용 =====
// 선지급 = 이체(입금 = 미수금) · 회수 = 이체(출금 = 미수금, settlesInoutId 로 선지급 연결).
// 금액 비교는 USD(amount_usd). 미수금 통화 금액(local)은 양쪽 모두 알 수 있을 때만(선지급: 같은 통화면 원금, 다른 통화면 입금 금액 · 회수: 원금).
export type PrepayStatus = 'open' | 'partial' | 'done'
export type PrepaySummary = {
  row: InoutRow
  creditUsd: number
  collectedUsd: number
  remainingUsd: number
  status: PrepayStatus
  localCur: string | null // 미수금 계좌 통화(금액을 그 통화로 알 때만)
  creditLocal: number | null
  collectedLocal: number | null
  remainingLocal: number | null
  collects: InoutRow[]
}
export const PREPAY_STATUS_LABEL: Record<PrepayStatus, string> = { open: '미회수', partial: '일부 회수', done: '회수 완료' }
export function summarizePrepayments(rows: InoutRow[], receivable: AcctOption | null): Map<string, PrepaySummary> {
  const out = new Map<string, PrepaySummary>()
  if (!receivable) return out
  const rid = receivable.id
  const rcur = receivable.currency ?? null
  const prepays = rows.filter((r) => r.gubun === '이체' && r.toAccountId === rid)
  const collects = rows.filter((r) => r.gubun === '이체' && r.accountId === rid && !!r.settlesInoutId)
  for (const p of prepays) {
    const creditUsd = p.amountUsd ?? 0
    const creditLocal = rcur && p.currency === rcur ? p.principal : rcur && p.toPrincipal != null ? p.toPrincipal : null
    const mine = collects.filter((c) => c.settlesInoutId === p.id)
    const collectedUsd = mine.reduce((a, c) => a + (c.amountUsd ?? 0), 0)
    const localOk = creditLocal != null && mine.every((c) => c.currency === rcur && c.principal != null)
    const collectedLocal = localOk ? mine.reduce((a, c) => a + (c.principal ?? 0), 0) : null
    const remainingUsd = creditUsd - collectedUsd
    const tol = Math.max(0.5, creditUsd * 0.02) // 환차 허용
    const status: PrepayStatus = collectedUsd <= 0.005 ? 'open' : remainingUsd <= tol ? 'done' : 'partial'
    out.set(p.id, {
      row: p,
      creditUsd,
      collectedUsd,
      remainingUsd: Math.max(0, remainingUsd),
      status,
      localCur: localOk ? rcur : null,
      creditLocal: localOk ? creditLocal : null,
      collectedLocal,
      remainingLocal: localOk && creditLocal != null && collectedLocal != null ? Math.max(0, creditLocal - collectedLocal) : null,
      collects: mine,
    })
  }
  return out
}
// 미회수·일부 회수 선지급 — 오래된 순.
export const openPrepayments = (m: Map<string, PrepaySummary>): PrepaySummary[] =>
  [...m.values()].filter((s) => s.status !== 'done').sort((a, b) => (a.row.date ?? '').localeCompare(b.row.date ?? ''))


// 통합 수정(부분 변경) — 지정된 필드만 바꾼다. supporterId '' = 연결 해제. rate 는 USD 외 행만 환율·금액(USD) 재계산.
export type InoutPatch = {
  itemId?: string
  accountId?: string
  date?: string // YYYY-MM-DD
  name?: string // 적요
  vendor?: string // 구매처
  biz?: string | '' // 사업 구분 — '' = 해제
  rate?: number // 환율(1 USD 당 현지통화) → amount_usd = principal ÷ rate
  supporterId?: string | '' // '' = 해제
  principal?: number // 원금(그 거래 통화) — 수입·지출·같은 통화 이체만. 금액(USD)은 저장된 환율로 재계산(2026-09 이후는 DB 트리거)
}

export type DonationYearly = {
  total: number
  years: { year: number; sum: number }[]
  byCurrency: { currency: string; sum: number }[] // 실제 입금 통화별 원금 합(KRW·HNL·USD 순)
}

export type ActionResult = { ok: boolean; error?: string }

// 항목(분류) 추가 입력 — 입력 폼·승인대기에서 즉석 생성.
export type ItemInput = {
  gubun: '수입' | '지출'
  name: string
  category: string // 대분류(기존 값 선택 또는 직접 입력)
}

// 항목 관리 모달용 — 숨긴 항목 포함 전체.
export type ItemPatch = { name: string; category: string }

// ===== 카드 문자 승인대기 인박스(card_tx_inbox) =====
export type InboxRow = {
  id: string
  smsKey: string
  smsAt: string // ISO
  cardLast4: string
  currency: string
  principal: number
  merchant: string // 문자 상점명(원문, 16자 절단)
  source: string // 수집 출처 mac · shortcut · gmail(patch125, 문자에 없던 거래)
  suggestedItemId: string | null
  suggestedName: string | null // 적요 추천
  suggestedVendor: string | null // 구매처 표시명 추천(학습) — 없으면 merchant
  suggestedAccountId: string | null
}

// 승인 입력 — 행 id + 사용자가 확정한 값. amount_usd 는 서버에서 principal ÷ rate 로 계산. 구매처는 문자 상점명(서버가 채움).
export type InboxApproveInput = {
  id: string
  itemId: string
  name: string // 적요(빈칸 허용 — 구매처만 기록)
  vendor: string // 구매처 표시명(수정 가능, 빈칸이면 상점명)
  accountId: string | null
  rate: number
  prepay?: boolean // 선지급(patch120): 지출 대신 이체(지불계좌 → 미수금 계좌)로 저장, 항목·상점 학습 없음
  biz?: string | null // 사업 구분(patch123) — 대분류 「사업」 항목만
}

// 카드 자동 승인(patch110) — 승인대기 화면 "자동 승인(최근 N일)" 목록 행.
export type AutoApprovedRow = {
  id: string // card_tx_inbox.id
  smsAt: string
  currency: string
  principal: number
  merchant: string
  itemId: string | null
  vendor: string | null
  amountUsd: number | null
}

// 상점 사전(merchant_rules) — 자동 승인 토글 모달용.
export type MerchantRuleRow = {
  id: string
  merchant: string
  itemId: string
  vendor: string | null
  hitCount: number
  autoApprove: boolean
  lastUsedAt: string
}
