'use server'
// MFH-BIZ-INBOX-ACTIONS-V1
// 사업 기록 승인대기(biz_inbox, patch124) server action — 재정 관리자(부부) 확인 후 승인 · 무시 · 변경 유지 · 장부 삭제. 처리 후 회계 경로 revalidate.
import { createClient } from '@/lib/supabase-server'
import { canManageFinance } from '@/lib/members'
import { approveBizInbox, ignoreBizInbox, keepBizInbox, removeBizInboxLedger, type BizApproveInput } from '@/lib/biz-inbox-db'
import { revalidatePath } from 'next/cache'

type Res = { ok: boolean; error?: string }

async function financeUserId(): Promise<string | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user && canManageFinance(user.id) ? user.id : null
}
function revalidateAll() {
  for (const p of ['/accounting', '/accounting/entry', '/accounting/ledger', '/accounting/report', '/accounting/inbox'])
    revalidatePath(p)
}
async function run(fn: (uid: string) => Promise<Res>): Promise<Res> {
  const uid = await financeUserId()
  if (!uid) return { ok: false, error: '권한이 없습니다' }
  const res = await fn(uid)
  if (res.ok) revalidateAll()
  return res
}

export const approveBiz = async (p: BizApproveInput): Promise<Res> => run((uid) => approveBizInbox(uid, p))
export const ignoreBiz = async (id: string): Promise<Res> => run(() => ignoreBizInbox(id))
export const keepBiz = async (id: string): Promise<Res> => run(() => keepBizInbox(id))
export const removeBizLedger = async (id: string): Promise<Res> => run(() => removeBizInboxLedger(id))
