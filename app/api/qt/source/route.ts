// MFH-QT-SOURCE-ROUTE-V1 — GET /api/qt/source?date=YYYY-MM-DD
// 로컬 Mac 에서 성서유니온 접속이 막힐 때 scripts/qt-pull.ts 가 Vercel 을 거쳐 본문을 받는 경로.
// 보호: CRON_SECRET(Authorization: Bearer). 본문은 저장하지 않고 그대로 돌려준다.
import { NextResponse } from 'next/server'
import { fetchQtSource } from '@/lib/qtSource'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  return !!secret && req.headers.get('authorization') === `Bearer ${secret}`
}

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const date = new URL(req.url).searchParams.get('date') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: 'invalid date' }, { status: 400 })
  try {
    const source = await fetchQtSource(date)
    if (!source) return NextResponse.json({ error: 'no passage' }, { status: 404 })
    return NextResponse.json(source)
  } catch (e) {
    return NextResponse.json({ error: `upstream: ${(e as Error).message}` }, { status: 502 })
  }
}
