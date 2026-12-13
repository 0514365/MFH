// MFH-FICOHSA-MAIL-V1
// Gmail Apps Script 가 보낸 거래 항목 검증 → ingestSms 입력. 순수 모듈(next/server 의존 없음).
// 메일은 문자 수집의 백업이므로 받은 지 1시간이 지난 것만 처리한다(문자가 먼저 들어올 시간).
import { DEBIT_CARD, DEBIT_PAIR_MS, hnLocalDt, normMerchant, type ParsedSms, type SmsInput } from './ficohsa-sms'

// 2026-11-24 까지의 누락분은 명세서 대조로 장부에 직접 기록했다(2026-12-12) → 이중 입력 방지 시작점(온두라스 0시).
export const MAIL_START_MS = Date.parse('2026-11-25T06:00:00Z')
export const MAIL_DELAY_MS = 60 * 60 * 1000
// 직불 3070 은 문자가 없어 손으로 적어 왔다 — 추가한 다음 날부터(그 전 거래는 건드리지 않는다).
export const DEBIT_START_MS = Date.parse('2026-12-13T06:00:00Z')
const CARDS = ['4956', '7697', DEBIT_CARD]

export function toMailInputs(items: unknown[], now: number, debitStart = DEBIT_START_MS): { inputs: SmsInput[]; waiting: number; skipped: number } {
  const inputs: SmsInput[] = []
  const seen = new Set<string>()
  let waiting = 0
  let skipped = 0
  for (const raw of items) {
    const i = (raw ?? {}) as Record<string, unknown>
    const t = typeof i.at === 'string' ? Date.parse(i.at) : NaN
    const amount = typeof i.amount === 'number' ? i.amount : NaN
    const id = typeof i.id === 'string' && /^[0-9a-f]{8,32}$/i.test(i.id) ? i.id : ''
    const merchant = typeof i.merchant === 'string' ? normMerchant(i.merchant).slice(0, 60) : ''
    const currency = i.currency === 'HNL' || i.currency === 'USD' || i.currency === 'KRW' ? i.currency : null
    const card = typeof i.card === 'string' && CARDS.includes(i.card) ? i.card : ''
    if (!id || seen.has(id) || !merchant || !currency || !card || !(amount > 0) || !Number.isFinite(t) || t < (card === DEBIT_CARD ? debitStart : MAIL_START_MS)) {
      skipped++
      continue
    }
    if (now - t < MAIL_DELAY_MS) {
      waiting++
      continue
    }
    seen.add(id)
    const smsAt = new Date(t).toISOString()
    const parsed: ParsedSms = { card, currency, principal: Math.round(amount * 100) / 100, merchant }
    inputs.push({
      text: `GMAIL: TC ${card} ${currency} ${parsed.principal.toFixed(2)} ${merchant}`,
      smsAt,
      localDt: hnLocalDt(smsAt),
      parsed,
      key: `gmail-${id}`,
    })
  }
  inputs.sort((a, b) => (a.smsAt < b.smsAt ? -1 : 1))
  // 직불은 같은 결제에 메일이 2통 온다 → 이른 것 1건만 남긴다
  const kept: SmsInput[] = []
  for (const x of inputs) {
    const p = x.parsed!
    const twin =
      p.card === DEBIT_CARD &&
      kept.some((k) => {
        const q = k.parsed!
        return (
          q.card === p.card &&
          q.currency === p.currency &&
          q.principal === p.principal &&
          q.merchant === p.merchant &&
          Date.parse(x.smsAt) - Date.parse(k.smsAt) <= DEBIT_PAIR_MS
        )
      })
    if (twin) skipped++
    else kept.push(x)
  }
  return { inputs: kept, waiting, skipped }
}
