// MFH-BIZ-INGEST-V2 — 받으면 바로 장부에 저장(승인 없음). 항목·계좌를 정하지 못한 건만 승인대기로 남는다
// MFH-BIZ-INGEST-V1
// 사업 기록 수신 — Manna Cookie 작업 노트(별도 앱)의 수금 · 현금 구매 1건을 받아 biz_inbox(patch124)에 넣는다.
// 보호: BIZ_INGEST_TOKEN(Authorization: Bearer). 보내는 쪽도 서버에서만 호출한다(브라우저에 토큰을 두지 않는다).
// 입력(JSON): { op: 'upsert' | 'delete', source: 'manna', ext_id, gubun, date, biz, item, name?, vendor?, currency?, principal }
//   item = 추천 항목 이름(쿠키 판매 · 재료구매 · 포장/소모품 · 사업기타). 승인 화면에서 바꿀 수 있다.
// 동작: lib/biz-inbox-db.ts ingestBizRecord — 받으면 바로 장부(acct_inout, source 'manna', biz)에 저장한다. 같은 ext_id 를 다시 보내면 장부 행을 고치고, delete 는 장부 행도 지운다.
// 응답 status: saved(장부 반영) · pending(항목·계좌를 못 정해 /accounting/inbox 「사업 기록」에서 확인 필요) · deleted.
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { PORTFOLIO_OWNER_ID } from '@/lib/members'
import { ingestBizRecord } from '@/lib/biz-inbox-db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function authorized(req: Request): boolean {
  const token = process.env.BIZ_INGEST_TOKEN
  return !!token && req.headers.get('authorization') === `Bearer ${token}`
}
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  let j: Record<string, unknown>
  try {
    j = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON 본문이 필요합니다' }, { status: 400 })
  }
  const op = j.op === 'delete' ? 'delete' : 'upsert'
  const source = str(j.source)?.trim() || 'manna'
  const extId = str(j.ext_id)?.trim()
  if (!extId) return NextResponse.json({ ok: false, error: 'ext_id 가 필요합니다' }, { status: 400 })
  const gubun = j.gubun === '수입' || j.gubun === '지출' ? j.gubun : undefined
  try {
    const res = await ingestBizRecord(createAdminClient(), PORTFOLIO_OWNER_ID, {
      op,
      source,
      extId,
      gubun,
      date: str(j.date),
      biz: str(j.biz),
      itemName: str(j.item),
      name: str(j.name),
      vendor: str(j.vendor) ?? null,
      currency: str(j.currency),
      principal: typeof j.principal === 'number' ? j.principal : Number(j.principal),
    })
    return NextResponse.json(res, { status: res.ok ? 200 : 400 })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : '수신 실패' }, { status: 500 })
  }
}
