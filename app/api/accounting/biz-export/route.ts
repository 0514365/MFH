// MFH-BIZ-EXPORT-V1
// 사업 지출 읽기 — Manna Cookie 작업 노트(별도 앱)가 MFH 에 입력된 쿠키 재료 · 포장재 지출을 읽어 가 구매일지 승인대기로 띄운다.
// 예: MFH 지출 「재료구매 · 사업 쿠키 · 내용 "깨 150, 아몬드 200"」 → Manna 가 깨 150g · 아몬드 200g 구매로 해석해 확인받는다.
// 보호: BIZ_INGEST_TOKEN(Authorization: Bearer) — biz-ingest 와 같은 토큰. 읽기 전용(장부를 바꾸지 않는다).
// GET ?biz=쿠키&since=YYYY-MM-DD(기본 60일 전)
// 응답: { ok, rows: [{ id, date, item, name, vendor, currency, principal, card, updated_at }] }
//   · 대분류 「사업」 지출 중 biz 가 일치하는 것. source 'manna'(Manna 가 보낸 것)는 제외 — 되돌아가지 않게.
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { BIZ_CATEGORY } from '@/lib/accounting-types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function authorized(req: Request): boolean {
  const token = process.env.BIZ_INGEST_TOKEN
  return !!token && req.headers.get('authorization') === `Bearer ${token}`
}

type Row = {
  id: string
  date: string
  name: string | null
  vendor: string | null
  currency: string
  principal: unknown
  source: string | null
  updated_at: string | null
  acct_items: { name: string; category: string | null } | { name: string; category: string | null }[] | null
  acct_accounts: { kind: string | null } | { kind: string | null }[] | null
}
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const q = new URL(req.url).searchParams
  const biz = q.get('biz')?.trim() || '쿠키'
  const sinceQ = q.get('since') ?? ''
  const since = /^\d{4}-\d{2}-\d{2}$/.test(sinceQ) ? sinceQ : new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10)
  try {
    const { data, error } = await createAdminClient()
      .from('acct_inout')
      .select('id, date, name, vendor, currency, principal, source, updated_at, acct_items (name, category), acct_accounts!acct_inout_account_id_fkey (kind)')
      .eq('gubun', '지출')
      .eq('biz', biz)
      .gte('date', since)
      .neq('source', 'manna')
      .order('date', { ascending: false })
      .limit(300)
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    const rows = ((data ?? []) as unknown as Row[])
      .filter((r) => one(r.acct_items)?.category === BIZ_CATEGORY)
      .map((r) => ({
        id: r.id,
        date: r.date,
        item: one(r.acct_items)?.name ?? '',
        name: r.name ?? '',
        vendor: r.vendor ?? null,
        currency: r.currency,
        principal: Number(r.principal) || 0,
        card: one(r.acct_accounts)?.kind === '신용카드',
        updated_at: r.updated_at,
      }))
    return NextResponse.json({ ok: true, rows })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : '읽기 실패' }, { status: 500 })
  }
}
