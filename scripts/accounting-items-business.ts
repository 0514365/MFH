// MFH-ACCOUNTING-ITEMS-BUSINESS-V1
// 대분류 「사업」 항목 추가(2026-12-03): 수입 = 한글 클래스 · 쿠키 판매 / 지출 = 재료구매 등 용도별 8개. 계좌 분리 없음(항목만).
// + 수입 · 사역 · 사역사례비(설교·강의 등 사역으로 받은 사례비).
// 재실행 안전((구분, 대분류, 이름) 조회 후 없는 것만 insert). 기존 항목·거래는 건드리지 않는다.
// 사용: npx tsx scripts/accounting-items-business.ts --dry-run | (적용)
import { loadEnv, createServiceClient, requireUserId } from './_shared'

const DRY = process.argv.includes('--dry-run')
const env = loadEnv()
const sb = createServiceClient(env)
const uid = requireUserId(env)

const PLAN: { gubun: '수입' | '지출'; category?: string; name: string; sort: number }[] = [
  { gubun: '수입', category: '사역', name: '사역사례비', sort: 30 },
  { gubun: '수입', name: '한글 클래스', sort: 40 },
  { gubun: '수입', name: '쿠키 판매', sort: 41 },
  { gubun: '지출', name: '재료구매', sort: 40 },
  { gubun: '지출', name: '포장/소모품', sort: 41 },
  { gubun: '지출', name: '교재/교구', sort: 42 },
  { gubun: '지출', name: '기자재', sort: 43 },
  { gubun: '지출', name: '구독료', sort: 44 },
  { gubun: '지출', name: '홍보/인쇄', sort: 45 },
  { gubun: '지출', name: '수수료', sort: 46 },
  { gubun: '지출', name: '사업기타', sort: 47 },
]

async function main() {
  console.log(DRY ? '— DRY RUN (저장 없음) —' : '— 적용 —')
  const { data: existing, error } = await sb.from('acct_items').select('gubun,category,name')
  if (error) throw error
  const has = new Set((existing ?? []).map((r) => `${r.gubun}/${r.category}/${r.name}`))
  for (const p of PLAN) {
    const CATEGORY = p.category ?? '사업'
    if (has.has(`${p.gubun}/${CATEGORY}/${p.name}`)) {
      console.log(`있음   ${p.gubun} · ${CATEGORY} · ${p.name}`)
      continue
    }
    console.log(`추가   ${p.gubun} · ${CATEGORY} · ${p.name} (sort ${p.sort})`)
    if (DRY) continue
    const { error: e } = await sb
      .from('acct_items')
      .insert({ user_id: uid, gubun: p.gubun, category: CATEGORY, name: p.name, sort_order: p.sort })
    if (e) throw e
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
