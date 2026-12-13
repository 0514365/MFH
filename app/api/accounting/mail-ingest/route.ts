// MFH-MAIL-INGEST-V1
// Gmail 수집 — Ficohsa 신용카드(문자 백업)·직불카드 3070(메일만 옴) 구매 알림 메일에서 뽑은 거래 여러 건을 받아 card_tx_inbox 에 넣는다(source='gmail', patch125).
// 호출자 = scripts/gmail/ficohsa-mail.gs (Google Apps Script, 10분마다 최근 3일 재확인). 설정 = docs/MFH-GMAIL-INGEST.md.
// 보호: MAIL_INGEST_TOKEN(Authorization: Bearer).
// 입력: JSON {items:[{id, at(ISO), card, currency, amount, merchant}]} — 메일 본문은 받지 않는다.
// 동작: 받은 지 1시간 지난 메일만(문자 우선) → 문자 수집분과 ±60분 1:1 중복 판정 → 직불은 2통 합치기·손기록 겹침 제외 → 남은 건만 승인대기(자동 승인 없음) → 푸시 1회.
// ?dry=1 이면 저장·푸시 없이 판정 결과만.
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { PORTFOLIO_OWNER_ID } from '@/lib/members'
import { ingestSms } from '@/lib/ficohsa-sms'
import { toMailInputs } from '@/lib/ficohsa-mail'
import { sendFinancePush } from '@/lib/finance-push'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SYM: Record<string, string> = { KRW: '₩', USD: '$', HNL: 'L ' }

function authorized(req: Request): boolean {
  const token = process.env.MAIL_INGEST_TOKEN
  return !!token && req.headers.get('authorization') === `Bearer ${token}`
}

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { items?: unknown } | null
  if (!Array.isArray(body?.items) || body.items.length > 300)
    return NextResponse.json({ error: 'items must be an array (max 300)' }, { status: 400 })
  try {
    const dryRun = new URL(req.url).searchParams.get('dry') === '1'
    const { inputs, waiting, skipped } = toMailInputs(body.items, Date.now())
    const admin = createAdminClient()
    const res = await ingestSms(admin, PORTFOLIO_OWNER_ID, inputs, { source: 'gmail', dryRun })
    const base = { ok: true, received: body.items.length, waiting, skipped, duplicates: res.duplicates }
    if (dryRun) {
      const fresh = (res.preview ?? []).filter((p) => !p.dupe)
      return NextResponse.json({
        ...base,
        dry: true,
        wouldAdd: fresh.map(({ draft: d }) => ({ at: d.sms_at, card: d.card_last4, currency: d.currency, amount: d.principal, merchant: d.merchant })),
      })
    }

    let push: unknown = null
    if (res.added.length) {
      const a = res.added[0]
      const first = `${SYM[a.currency] ?? ''}${a.principal.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${a.vendor}`
      try {
        push = await sendFinancePush(admin, {
          title: '카드 승인대기 (메일)',
          body: res.added.length > 1 ? `${first} 외 ${res.added.length - 1}건` : first,
          url: '/accounting/inbox',
        })
      } catch (e) {
        push = { error: (e as Error).message }
      }
    }
    return NextResponse.json({ ...base, added: res.added.length, push })
  } catch (err) {
    return NextResponse.json({ error: 'ingest failed', detail: String((err as Error)?.message ?? err) }, { status: 500 })
  }
}
