'use client'
// MFH-BIZ-INBOX-SECTION-V2 — 기록은 받는 즉시 장부에 저장된다. 이 구역은 항목·계좌를 자동으로 정하지 못한 예외 건만 보여 준다
// MFH-BIZ-INBOX-SECTION-V1
// 승인대기 화면 「사업 기록」 — Manna Cookie 작업 노트가 보낸 수금 · 현금 구매(biz_inbox, patch124).
// 항목(추천 = 보낸 쪽 항목 이름) · 계좌(기본 = 마지막에 승인한 계좌)를 확인하고 승인하면 장부에 사업 구분과 함께 저장된다.
// 승인 뒤 원본이 바뀐 건은 「변경됨」(다시 승인 = 장부 수정 / 유지), 지워진 건은 「삭제됨」(장부에서 삭제 / 유지)으로 다시 뜬다.
// 건이 없으면 구역 전체를 그리지 않는다.
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { requestBadgeRefresh } from '@/lib/badge'
import { activeOnly, entryAccounts, isBizItem, type AcctOptions } from '@/lib/accounting-types'
import type { BizInboxData, BizInboxRow } from '@/lib/biz-inbox-db'
import { approveBiz, ignoreBiz, keepBiz, removeBizLedger } from './biz-actions'

const inp = 'h-9 w-full rounded-xl bg-b27-card px-2 text-sm text-b27-ink outline-none transition focus:ring-2 focus:ring-b27-ink/15'
const lbl = 'mb-1 block text-[11px] font-medium text-b27-muted'
const SYM: Record<string, string> = { KRW: '₩', USD: '$', HNL: 'L ' }
const fmtLocal = (cur: string, n: number) => `${SYM[cur] ?? ''}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`

export default function BizInboxSection({
  data,
  options,
  rateHnl,
  rateKrw,
}: {
  data: BizInboxData
  options: AcctOptions
  rateHnl: number
  rateKrw: number
}) {
  const router = useRouter()
  const { rows, lastAccount } = data
  const accounts = useMemo(() => entryAccounts(options.accounts), [options])
  // 사업 항목만(구분별). 추천 = 보낸 쪽 항목 이름과 같은 이름.
  const bizItems = useMemo(
    () => ({
      수입: activeOnly(options.items['수입']).filter(isBizItem),
      지출: activeOnly(options.items['지출']).filter(isBizItem),
    }),
    [options],
  )
  const [edit, setEdit] = useState<Record<string, { itemId: string; accountId: string }>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const init = (r: BizInboxRow) => ({
    itemId: bizItems[r.gubun].find((i) => i.name === r.itemName)?.id ?? '',
    accountId:
      (lastAccount[r.gubun] && accounts.some((a) => a.id === lastAccount[r.gubun]) ? lastAccount[r.gubun] : null) ??
      accounts.find((a) => a.currency === r.currency && a.kind !== '신용카드')?.id ??
      '',
  })
  const val = (r: BizInboxRow) => edit[r.id] ?? init(r)
  const set = (r: BizInboxRow, patch: Partial<{ itemId: string; accountId: string }>) =>
    setEdit((e) => ({ ...e, [r.id]: { ...val(r), ...patch } }))

  async function act(r: BizInboxRow, fn: () => Promise<{ ok: boolean; error?: string }>) {
    if (busy) return
    setBusy(r.id)
    setErr('')
    const res = await fn()
    setBusy(null)
    if (!res.ok) return setErr(res.error ?? '실패')
    router.refresh()
    requestBadgeRefresh()
  }
  const onApprove = (r: BizInboxRow) => {
    const v = val(r)
    if (!v.itemId) return setErr('항목을 선택하세요')
    if (!v.accountId) return setErr('계좌를 선택하세요')
    const rate = r.currency === 'USD' ? 1 : r.currency === 'KRW' ? rateKrw : rateHnl
    return act(r, () => approveBiz({ id: r.id, itemId: v.itemId, accountId: v.accountId, rate }))
  }

  if (rows.length === 0) return null

  return (
    <section className="mb-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="inline-flex items-center gap-1.5 rounded-full bg-b27-card px-3 py-1 text-[13px] font-medium text-b27-ink">
          <i className="inline-block h-2 w-2 rounded-[2px] bg-b27-block-5" aria-hidden="true" />
          사업 기록 <span className="font-num text-b27-wait">{rows.length}</span>
          <span className="ml-1.5 text-[11px] font-normal text-b27-muted">· Manna 에서 온 기록 중 확인이 필요한 것</span>
        </h2>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const v = val(r)
          const rowBusy = busy === r.id
          const tag = r.removed ? '원본 삭제됨' : r.changed ? '원본 변경됨' : null
          return (
            <li key={r.id} className="flex flex-col gap-2 py-2.5 @xl:flex-row @xl:items-end">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-b27-ink">
                  <span className={r.gubun === '수입' ? 'text-b27-income' : 'text-b27-expense'}>{r.gubun}</span>{' '}
                  <span className="font-num">{fmtLocal(r.currency, r.principal)}</span>
                  <span className="ml-1.5 text-[11px] font-normal text-b27-muted">
                    {r.date} · {r.biz}
                  </span>
                  {tag && <span className="ml-1.5 rounded-full bg-b27-wait-soft px-2 py-0.5 text-[11px] font-medium text-b27-ink">{tag}</span>}
                </div>
                <div className="truncate text-[11px] text-b27-muted">{[r.name, r.vendor].filter(Boolean).join(' · ') || r.itemName}</div>
              </div>
              {!r.removed && (
                <div className="grid grid-cols-2 gap-1.5 @xl:w-[330px]">
                  <div>
                    <label className={lbl}>항목</label>
                    <select value={v.itemId} onChange={(e) => set(r, { itemId: e.target.value })} className={inp} aria-label="항목">
                      <option value="">선택</option>
                      {bizItems[r.gubun].map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={lbl}>{r.gubun === '수입' ? '입금계좌' : '지불계좌'}</label>
                    <select value={v.accountId} onChange={(e) => set(r, { accountId: e.target.value })} className={inp} aria-label="계좌">
                      <option value="">선택</option>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              <div className="flex shrink-0 gap-1.5">
                {r.removed ? (
                  <>
                    <button
                      type="button"
                      disabled={rowBusy}
                      onClick={() => {
                        if (window.confirm('이 거래를 장부에서도 삭제할까요?')) void act(r, () => removeBizLedger(r.id))
                      }}
                      className="h-9 rounded-full bg-b27-ink px-3.5 text-xs font-medium text-white disabled:opacity-50"
                    >
                      {rowBusy ? '…' : '장부에서 삭제'}
                    </button>
                    <button type="button" disabled={rowBusy} onClick={() => act(r, () => keepBiz(r.id))} className="h-9 rounded-full bg-b27-card px-3 text-xs text-b27-muted disabled:opacity-50">
                      장부 유지
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" disabled={rowBusy} onClick={() => onApprove(r)} className="h-9 rounded-full bg-b27-plus px-3.5 text-xs font-medium text-white disabled:opacity-50">
                      {rowBusy ? '…' : r.changed ? '장부 수정' : '승인'}
                    </button>
                    <button
                      type="button"
                      disabled={rowBusy}
                      onClick={() => act(r, () => (r.changed ? keepBiz(r.id) : ignoreBiz(r.id)))}
                      className="h-9 rounded-full bg-b27-card px-3 text-xs text-b27-muted disabled:opacity-50"
                    >
                      {r.changed ? '그대로 둠' : '무시'}
                    </button>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {err && <p className="mt-2 text-xs text-b27-expense">{err}</p>}
    </section>
  )
}
