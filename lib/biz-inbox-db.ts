// MFH-BIZ-INBOX-DB-V2 — 바로 반영: 받은 기록을 승인 없이 장부에 저장(autoSave). 항목·계좌를 정하지 못한 건만 승인대기로 남는다. 원본 수정·삭제도 장부에 바로 반영
// MFH-BIZ-INBOX-DB-V1
// 사업 기록 승인대기(biz_inbox, patch124) 데이터 계층 — Manna Cookie 작업 노트가 보낸 수금 · 현금 구매.
// 수신(ingestBizRecord)은 API 라우트에서 service role 로, 조회·승인·무시는 쿠키 세션(RLS 멤버)으로 한다.
// 승인 = 장부(acct_inout)에 biz 와 함께 저장(source 'manna'). 환율·금액(USD)은 DB 트리거(patch116)가 최종 결정.
// V2(2026-12-11 우진 결정): 받으면 바로 장부에 저장한다. 항목 = 보낸 쪽 항목 이름과 같은 사업 항목, 계좌 = 마지막 Manna 거래의 계좌(없으면 그 통화의 첫 현금 계좌).
//   정하지 못하면 pending 으로 남아 승인대기함 「사업 기록」에서 고른다. 원본이 바뀌면 장부 행도 고치고, 지워지면 장부 행도 지운다.
//   changed / removed 는 V1 의 「다시 확인」 흐름용 — V2 에서는 장부 행이 사라진 경우 등 예외에만 쓰인다.
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from './supabase-server'
import { BIZ_CATEGORY, type ActionResult } from './accounting-types'

const r2 = (n: number) => Math.round(n * 100) / 100

export type BizInboxRow = {
  id: string
  extSource: string
  extId: string
  gubun: '수입' | '지출'
  date: string
  biz: string
  itemName: string
  name: string
  vendor: string | null
  currency: string
  principal: number
  status: 'pending' | 'approved' | 'ignored'
  changed: boolean
  removed: boolean
  inoutId: string | null
}
export type BizInboxData = {
  rows: BizInboxRow[]
  // 마지막으로 승인한 계좌(구분별) — 다음 승인의 기본값
  lastAccount: { 수입: string | null; 지출: string | null }
}

const COLS = 'id, ext_source, ext_id, gubun, date, biz, item_name, name, vendor, currency, principal, status, changed, removed, inout_id'
type DbRow = {
  id: string
  ext_source: string
  ext_id: string
  gubun: string
  date: string
  biz: string
  item_name: string
  name: string | null
  vendor: string | null
  currency: string
  principal: unknown
  status: string
  changed: boolean | null
  removed: boolean | null
  inout_id: string | null
}
const mapRow = (r: DbRow): BizInboxRow => ({
  id: r.id,
  extSource: r.ext_source,
  extId: r.ext_id,
  gubun: r.gubun === '수입' ? '수입' : '지출',
  date: r.date,
  biz: r.biz,
  itemName: r.item_name,
  name: r.name ?? '',
  vendor: r.vendor ?? null,
  currency: r.currency,
  principal: Number(r.principal) || 0,
  status: r.status === 'approved' ? 'approved' : r.status === 'ignored' ? 'ignored' : 'pending',
  changed: !!r.changed,
  removed: !!r.removed,
  inoutId: r.inout_id,
})

// ===== 수신 (API 라우트 · service role) =====

export type BizIngestInput = {
  op: 'upsert' | 'delete'
  source: string
  extId: string
  gubun?: '수입' | '지출'
  date?: string
  biz?: string
  itemName?: string
  name?: string
  vendor?: string | null
  currency?: string
  principal?: number
}
export type BizIngestResult = { ok: boolean; status?: string; error?: string }

// 항목 · 계좌 · 잠정 환율을 정한다(service role). 못 정하면 null → 승인대기로 남긴다.
async function resolveAuto(
  admin: SupabaseClient,
  f: { gubun: string; item_name: string; currency: string },
  keepAccountId?: string | null,
): Promise<{ itemId: string; accountId: string; rate: number } | null> {
  const { data: it } = await admin
    .from('acct_items')
    .select('id')
    .eq('gubun', f.gubun)
    .eq('category', BIZ_CATEGORY)
    .eq('name', f.item_name)
    .limit(1)
    .maybeSingle()
  if (!it) return null
  let accountId = keepAccountId ?? null
  if (!accountId) {
    // 마지막 Manna 거래의 계좌(같은 구분 → 아무 구분) → 그 통화의 첫 현금 계좌
    for (const g of [f.gubun, null]) {
      let q = admin.from('acct_inout').select('account_id').eq('source', 'manna').not('account_id', 'is', null)
      if (g) q = q.eq('gubun', g)
      const { data } = await q.order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (data?.account_id) {
        accountId = data.account_id as string
        break
      }
    }
  }
  if (!accountId) {
    const { data } = await admin
      .from('acct_accounts')
      .select('id')
      .eq('currency', f.currency)
      .eq('kind', '현금')
      .eq('is_active', true)
      .order('sort_order')
      .limit(1)
      .maybeSingle()
    accountId = (data?.id as string | undefined) ?? null
  }
  if (!accountId) return null
  // 잠정 환율 — 그 통화의 최근 거래 환율. 2026-09 이후 거래는 DB 트리거(patch116)가 최종 결정한다.
  let rate = 1
  if (f.currency !== 'USD') {
    const { data } = await admin
      .from('acct_inout')
      .select('rate')
      .eq('currency', f.currency)
      .gt('rate', 0)
      .order('date', { ascending: false })
      .limit(1)
      .maybeSingle()
    rate = Number(data?.rate) || 0
    if (!(rate > 0)) return null
  }
  return { itemId: it.id as string, accountId, rate }
}

export async function ingestBizRecord(admin: SupabaseClient, uid: string, p: BizIngestInput): Promise<BizIngestResult> {
  const { data: ex, error: e0 } = await admin
    .from('biz_inbox')
    .select(COLS)
    .eq('ext_source', p.source)
    .eq('ext_id', p.extId)
    .maybeSingle()
  if (e0) return { ok: false, error: `조회 실패: ${e0.message}` }
  const now = new Date().toISOString()

  // 삭제 — 장부 행도 함께 지운다.
  if (p.op === 'delete') {
    if (!ex) return { ok: true, status: 'none' }
    if (ex.inout_id) {
      const { error: e1 } = await admin.from('acct_inout').delete().eq('id', ex.inout_id)
      if (e1) return { ok: false, error: `장부 삭제 실패: ${e1.message}` }
    }
    const { error } = await admin.from('biz_inbox').delete().eq('id', ex.id)
    return error ? { ok: false, error: error.message } : { ok: true, status: 'deleted' }
  }

  if (p.gubun !== '수입' && p.gubun !== '지출') return { ok: false, error: 'gubun 은 수입 또는 지출' }
  if (!p.date || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return { ok: false, error: 'date 는 YYYY-MM-DD' }
  if (!p.biz?.trim() || !p.itemName?.trim()) return { ok: false, error: 'biz · itemName 이 필요합니다' }
  const currency = p.currency ?? 'HNL'
  if (!['KRW', 'USD', 'HNL'].includes(currency)) return { ok: false, error: 'currency 는 KRW · USD · HNL' }
  const principal = r2(Number(p.principal))
  if (!(principal > 0)) return { ok: false, error: 'principal 은 0 보다 커야 합니다' }
  const fields = {
    gubun: p.gubun,
    date: p.date,
    biz: p.biz.trim(),
    item_name: p.itemName.trim(),
    name: (p.name ?? '').trim(),
    vendor: p.vendor?.trim() || null,
    currency,
    principal,
  }
  const ledger = (a: { itemId: string; accountId: string; rate: number }) => ({
    gubun: fields.gubun,
    date: fields.date,
    item_id: a.itemId,
    name: fields.name,
    vendor: fields.vendor,
    biz: fields.biz,
    currency: fields.currency,
    principal: fields.principal,
    rate: a.rate,
    amount_usd: r2(fields.principal / a.rate),
    account_id: a.accountId,
  })

  // 이미 장부에 있는 건 — 내용이 바뀌었으면 장부 행을 고친다(계좌는 그대로).
  if (ex && ex.status === 'approved' && ex.inout_id) {
    const same =
      ex.gubun === fields.gubun &&
      ex.date === fields.date &&
      ex.biz === fields.biz &&
      ex.item_name === fields.item_name &&
      (ex.name ?? '') === fields.name &&
      (ex.vendor ?? null) === fields.vendor &&
      ex.currency === fields.currency &&
      Number(ex.principal) === fields.principal
    if (same) return { ok: true, status: 'saved' }
    const { data: cur } = await admin.from('acct_inout').select('account_id').eq('id', ex.inout_id).maybeSingle()
    const auto = await resolveAuto(admin, fields, (cur?.account_id as string | null) ?? null)
    if (!auto) {
      // 항목을 정하지 못함 — 장부는 두고 다시 확인받는다.
      await admin.from('biz_inbox').update({ ...fields, changed: true, removed: false, updated_at: now }).eq('id', ex.id)
      return { ok: true, status: 'pending' }
    }
    const { error: e1 } = await admin.from('acct_inout').update(ledger(auto)).eq('id', ex.inout_id)
    if (e1) return { ok: false, error: `장부 수정 실패: ${e1.message}` }
    await admin.from('biz_inbox').update({ ...fields, changed: false, removed: false, updated_at: now }).eq('id', ex.id)
    return { ok: true, status: 'saved' }
  }
  // 장부 행을 MFH 에서 지운 건(approved 인데 inout_id 없음) — 다시 만들지 않고 내용만 맞춘다.
  if (ex && ex.status === 'approved') {
    await admin.from('biz_inbox').update({ ...fields, updated_at: now }).eq('id', ex.id)
    return { ok: true, status: 'removed-in-mfh' }
  }

  // 새 건 · 대기 건 · 무시했던 건 — 대기열에 적고 바로 장부에 저장한다.
  let inboxId = ex?.id as string | undefined
  if (ex) {
    const { error } = await admin.from('biz_inbox').update({ ...fields, status: 'pending', removed: false, updated_at: now }).eq('id', ex.id)
    if (error) return { ok: false, error: `갱신 실패: ${error.message}` }
  } else {
    const { data: ins, error } = await admin
      .from('biz_inbox')
      .insert({ user_id: uid, ext_source: p.source, ext_id: p.extId, ...fields })
      .select('id')
      .single()
    if (error || !ins) return { ok: false, error: `저장 실패: ${error?.message ?? ''}` }
    inboxId = ins.id as string
  }
  const auto = await resolveAuto(admin, fields)
  if (!auto) return { ok: true, status: 'pending' }
  const { data: io, error: e1 } = await admin
    .from('acct_inout')
    .insert({ user_id: uid, ...ledger(auto), supporter_id: null, source: 'manna' })
    .select('id')
    .single()
  if (e1 || !io) return { ok: true, status: 'pending' } // 장부 저장 실패 — 대기열에 남아 화면에서 승인할 수 있다
  await admin
    .from('biz_inbox')
    .update({ status: 'approved', changed: false, inout_id: io.id, decided_at: now, updated_at: now })
    .eq('id', inboxId!)
  return { ok: true, status: 'saved' }
}

// ===== 조회 (쿠키 세션) =====

// 확인이 필요한 건: 대기 + 승인 뒤 원본이 바뀌었거나 지워진 건. patch124 전이면 null.
export async function getBizInbox(): Promise<BizInboxData | null> {
  const sb = await createClient()
  const { data, error } = await sb
    .from('biz_inbox')
    .select(COLS)
    .or('status.eq.pending,and(status.eq.approved,changed.eq.true),and(status.eq.approved,removed.eq.true)')
    .order('date')
    .order('created_at')
  if (error) return null
  const last = async (gubun: '수입' | '지출') => {
    const { data: d } = await sb
      .from('acct_inout')
      .select('account_id')
      .eq('source', 'manna')
      .eq('gubun', gubun)
      .not('account_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    return (d?.account_id as string | null) ?? null
  }
  const [inc, exp] = await Promise.all([last('수입'), last('지출')])
  return { rows: ((data ?? []) as DbRow[]).map(mapRow), lastAccount: { 수입: inc, 지출: exp } }
}

export async function getBizInboxCount(): Promise<number> {
  const sb = await createClient()
  const { count, error } = await sb
    .from('biz_inbox')
    .select('id', { count: 'exact', head: true })
    .or('status.eq.pending,and(status.eq.approved,changed.eq.true),and(status.eq.approved,removed.eq.true)')
  return error ? 0 : (count ?? 0)
}

// ===== 승인 · 무시 (쿠키 세션) =====

export type BizApproveInput = { id: string; itemId: string; accountId: string; rate: number }

// 승인 — 대기 건은 장부에 새로 저장, 승인 뒤 바뀐 건(changed)은 연결된 장부 행을 고친다.
export async function approveBizInbox(uid: string, p: BizApproveInput): Promise<ActionResult> {
  const sb = await createClient()
  const { data: raw, error: e0 } = await sb.from('biz_inbox').select(COLS).eq('id', p.id).maybeSingle()
  if (e0 || !raw) return { ok: false, error: '승인대기 건을 찾지 못했습니다' }
  const row = mapRow(raw as DbRow)
  if (row.removed) return { ok: false, error: '원본이 지워진 건입니다 — 장부에서 삭제 또는 유지를 고르세요' }
  if (row.status === 'ignored') return { ok: false, error: '무시한 건입니다' }
  if (!p.itemId) return { ok: false, error: '항목을 선택하세요' }
  if (!p.accountId) return { ok: false, error: '계좌를 선택하세요' }
  const { data: it } = await sb.from('acct_items').select('id, gubun, category').eq('id', p.itemId).maybeSingle()
  if (!it || it.gubun !== row.gubun) return { ok: false, error: '항목의 구분(수입 · 지출)이 맞지 않습니다' }
  const usd = row.currency === 'USD'
  const rate = usd ? 1 : p.rate
  if (!(rate > 0)) return { ok: false, error: '환율을 확인하세요' }
  const fields = {
    gubun: row.gubun,
    date: row.date,
    item_id: p.itemId,
    name: row.name,
    vendor: row.vendor,
    biz: it.category === BIZ_CATEGORY ? row.biz : null,
    currency: row.currency,
    principal: row.principal,
    rate,
    amount_usd: r2(row.principal / rate),
    account_id: p.accountId,
  }
  const now = new Date().toISOString()

  if (row.status === 'approved' && row.inoutId) {
    const { error: e1 } = await sb.from('acct_inout').update(fields).eq('id', row.inoutId)
    if (e1) return { ok: false, error: `장부 수정 실패: ${e1.message}` }
    const { error: e2 } = await sb.from('biz_inbox').update({ changed: false, decided_at: now, updated_at: now }).eq('id', row.id)
    return e2 ? { ok: false, error: `대기열 갱신 실패: ${e2.message}` } : { ok: true }
  }

  const { data: ins, error: e1 } = await sb
    .from('acct_inout')
    .insert({ user_id: uid, ...fields, supporter_id: null, source: 'manna' })
    .select('id')
    .single()
  if (e1 || !ins) return { ok: false, error: `장부 저장 실패: ${e1?.message ?? ''}` }
  const { error: e2 } = await sb
    .from('biz_inbox')
    .update({ status: 'approved', changed: false, inout_id: ins.id, decided_at: now, updated_at: now })
    .eq('id', row.id)
  return e2 ? { ok: false, error: `대기열 갱신 실패: ${e2.message}` } : { ok: true }
}

// 무시 — 대기 건을 장부에 넣지 않는다. 원본이 다시 바뀌면 대기로 돌아온다.
export async function ignoreBizInbox(id: string): Promise<ActionResult> {
  const sb = await createClient()
  const now = new Date().toISOString()
  const { error } = await sb.from('biz_inbox').update({ status: 'ignored', decided_at: now, updated_at: now }).eq('id', id).eq('status', 'pending')
  return error ? { ok: false, error: `무시 실패: ${error.message}` } : { ok: true }
}

// 승인 뒤 바뀐 건을 그대로 둔다 — 장부는 예전 값 유지.
export async function keepBizInbox(id: string): Promise<ActionResult> {
  const sb = await createClient()
  const { data: raw } = await sb.from('biz_inbox').select('id, removed').eq('id', id).maybeSingle()
  if (!raw) return { ok: false, error: '건을 찾지 못했습니다' }
  // 원본이 지워진 건은 대기열에서 치운다(장부 행은 남는다).
  const { error } = raw.removed
    ? await sb.from('biz_inbox').delete().eq('id', id)
    : await sb.from('biz_inbox').update({ changed: false, updated_at: new Date().toISOString() }).eq('id', id)
  return error ? { ok: false, error: `처리 실패: ${error.message}` } : { ok: true }
}

// 원본이 지워진 승인 건 — 장부에서도 지운다.
export async function removeBizInboxLedger(id: string): Promise<ActionResult> {
  const sb = await createClient()
  const { data: raw } = await sb.from('biz_inbox').select('id, removed, inout_id').eq('id', id).maybeSingle()
  if (!raw) return { ok: false, error: '건을 찾지 못했습니다' }
  if (!raw.removed) return { ok: false, error: '원본이 지워진 건만 장부에서 지울 수 있습니다' }
  if (raw.inout_id) {
    const { error: e1 } = await sb.from('acct_inout').delete().eq('id', raw.inout_id)
    if (e1) return { ok: false, error: `장부 삭제 실패: ${e1.message}` }
  }
  const { error } = await sb.from('biz_inbox').delete().eq('id', id)
  return error ? { ok: false, error: `대기열 정리 실패: ${error.message}` } : { ok: true }
}
