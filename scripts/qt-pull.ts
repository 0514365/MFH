// MFH-QT-PULL-V3 — Vercel 경유도 실패하면 7분 간격으로 최대 5번 재시도(최장 약 37분)
// MFH-QT-PULL-V2 — 성서유니온 직접 접속 실패 시 Vercel(/api/qt/source) 경유
// MFH-QT-PULL-V1
// 일일 QT "작업지시서"(Markdown)를 stdout 출력.
//   · 성서유니온 매일성경 Ajax 에서 그날(localToday) 본문 메타(책·장절·찬송)와 개역개정 본문을 직접 가져온다.
//     - BodyMatterDetail → Bible_name·Bible_chapter·New_song(찬송).  BodyBible(Ver_cd 생략=개역개정 1001) → 절 배열.
//     - ⚠ 성서유니온의 QT 제목·해설(Qt_sj/Qt_Brf/Qt_a2)은 저작권 → 가져오지 않는다(자체 묵상 작성).
//   · Supabase 에서 최근 일지·프로젝트·할일을 읽어 "사역 접목"용 재료로 함께 넘긴다.
//   · 흐름: qt-pull → Claude Code(묵상·적용·기도 작성, 가드레일 내장) → qt-push(daily_qt 저장)
// 사용:  npx tsx scripts/qt-pull.ts                 (오늘 = 로컬 타임존)
//        npx tsx scripts/qt-pull.ts --date 2026-06-13
//        npx tsx scripts/qt-pull.ts --days 30       (접목용 일지·사역 회수 기간, 기본 21)
//        npx tsx scripts/qt-pull.ts --retries 0      (재시도 없이 한 번만, 기본 5) · --retry-wait 420 (간격 초, 기본 420)
// ⚠ repo 루트에서 실행(.env.local 경로가 process.cwd() 기준).
import { loadEnv, createServiceClient } from './_shared'
import { MISSION_BACKGROUND, PRAYER_GUARDRAILS, TONE_GUIDE } from '@/lib/insightPrompt'
import { fetchQtSource, type QtSource } from '@/lib/qtSource'

const SOURCE_URL = 'https://sum.su.or.kr:8888/bible/today'

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function localToday(): string {
  return ymd(new Date())
}
function daysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return ymd(d)
}
function clip(s: string | null | undefined, n: number): string {
  const t = (s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}

// 재시도해도 결과가 같은 실패(설정 누락·인증·경로 오류).
class FatalError extends Error {}

// Vercel 경유 1회(.env.local 의 MFH_APP_URL + CRON_SECRET). null = 그날 본문 없음(휴간).
async function fetchViaVercel(env: Record<string, string>, date: string): Promise<QtSource | null> {
  if (!env.MFH_APP_URL || !env.CRON_SECRET) throw new FatalError('.env.local 에 MFH_APP_URL / CRON_SECRET 이 없어 Vercel 경유 불가')
  const res = await fetch(`${env.MFH_APP_URL.replace(/\/$/, '')}/api/qt/source?date=${date}`, {
    headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
    signal: AbortSignal.timeout(40000),
  })
  const body = (await res.json().catch(() => null)) as (QtSource & { error?: string }) | null
  if (res.status === 404 && body?.error === 'no passage') return null
  if (res.ok && body?.verses) return body
  const msg = `Vercel 경유 HTTP ${res.status}${body?.error ? ` (${body.error})` : ''}`
  throw res.status >= 400 && res.status < 500 ? new FatalError(msg) : new Error(msg)
}

// 본문 조회 — 성서유니온 직접 → 실패 시 Vercel 경유 → 실패 시 간격을 두고 Vercel 재시도.
async function loadSource(
  env: Record<string, string>,
  date: string,
  retries: number,
  waitSec: number,
): Promise<{ source: QtSource | null; via: string }> {
  try {
    return { source: await fetchQtSource(date), via: '직접' }
  } catch (e) {
    console.error(`[qt-pull] 성서유니온 직접 접속 실패(${date}): ${(e as Error).message} → Vercel 경유 시도`)
  }
  for (let i = 0; ; i++) {
    try {
      return { source: await fetchViaVercel(env, date), via: i === 0 ? 'Vercel' : `Vercel(재시도 ${i})` }
    } catch (e) {
      if (e instanceof FatalError || i >= retries) throw e
      console.error(`[qt-pull] ${(e as Error).message} → ${waitSec}초 뒤 재시도 ${i + 1}/${retries}`)
      await new Promise((r) => setTimeout(r, waitSec * 1000))
    }
  }
}

// 0 이상 정수 인자(없거나 잘못되면 기본값).
function intArg(name: string, fallback: number): number {
  const i = process.argv.indexOf(name)
  const v = i >= 0 ? process.argv[i + 1] : undefined
  return v !== undefined && /^\d+$/.test(v) ? Number(v) : fallback
}

type JournalRow = {
  entry_date: string
  category: string | null
  headline: string | null
  today: string | null
  thanks: string | null
  meditation: string | null
  prayer: string | null
  prayer_candidate: boolean | null
  place_name: string | null
}
type ProjRow = { title: string; category: string | null; status: string | null; due_date: string | null }
type TaskRow = { title: string; category: string | null; due_date: string | null }

async function main() {
  // 인자
  const dateIdx = process.argv.indexOf('--date')
  const qtDate =
    dateIdx >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(process.argv[dateIdx + 1] ?? '')
      ? process.argv[dateIdx + 1]
      : localToday()
  const daysIdx = process.argv.indexOf('--days')
  const days = daysIdx >= 0 && Number(process.argv[daysIdx + 1]) > 0 ? Math.floor(Number(process.argv[daysIdx + 1])) : 21

  const env = loadEnv()
  const sb = createServiceClient(env)

  // 1) 본문 메타(책·장절·매일성경 제목) + 개역개정 절 배열(핵심절 인용·묵상용, 저장은 핵심절 1개만).
  let loaded: Awaited<ReturnType<typeof loadSource>>
  try {
    loaded = await loadSource(env, qtDate, intArg('--retries', 5), intArg('--retry-wait', 420))
  } catch (e) {
    console.error(`[qt-pull] 본문 조회 실패(${qtDate}): ${(e as Error).message}`)
    process.exit(1)
  }
  const { source, via } = loaded
  if (!source) {
    console.error(`[qt-pull] 본문이 비었습니다(${qtDate}). 성서유니온에 해당 날짜 매일성경이 없을 수 있습니다.`)
    process.exit(1)
  }
  const { book, bookEn, chapter, title } = source
  const passageText = source.verses.map((v) => `${v.chapter}:${v.verse} ${v.text}`).join('\n')

  // 2) 접목 재료 — 최근 일지·프로젝트·할일(부부 공동, RLS 우회 service role).
  const since = daysAgo(days)
  const { data: journals } = await sb
    .from('journal_entries')
    .select('entry_date,category,headline,today,thanks,meditation,prayer,prayer_candidate,place_name')
    // 비밀글은 공유 산출물(QT)에서 제외 — 타계정 유출 방지(patch102).
    .eq('is_secret', false)
    .gte('entry_date', since)
    .order('entry_date', { ascending: false })
  const { data: projects } = await sb
    .from('projects')
    .select('title,category,status,due_date')
    .order('due_date', { ascending: true })
  const { data: tasks } = await sb
    .from('tasks')
    .select('title,category,due_date')
    .eq('done', false)
    .order('due_date', { ascending: true })
    .limit(10)

  const jBlock = ((journals ?? []) as JournalRow[]).slice(0, 30).map((j) => {
    const head = `(${j.entry_date}${j.category ? ' · ' + j.category : ''}) ${clip(j.headline, 40) || '(제목 없음)'}`
    const lines = [head]
    if (j.today) lines.push(`  오늘: ${clip(j.today, 100)}`)
    const tp: string[] = []
    if (j.thanks) tp.push(`감사: ${clip(j.thanks, 60)}`)
    if (j.prayer) tp.push(`기도: ${clip(j.prayer, 60)}${j.prayer_candidate ? ' [기도후보]' : ''}`)
    if (tp.length) lines.push('  ' + tp.join('  '))
    return lines.join('\n')
  }).join('\n')
  const pBlock = ((projects ?? []) as ProjRow[]).slice(0, 8)
    .map((p) => `- ${clip(p.title, 40)}${p.category ? ` (${p.category})` : ''}${p.status ? ` · ${p.status}` : ''}${p.due_date ? ` · 마감 ${p.due_date}` : ''}`)
    .join('\n')
  const tBlock = ((tasks ?? []) as TaskRow[])
    .map((t) => `- ${clip(t.title, 40)}${t.category ? ` (${t.category})` : ''}${t.due_date ? ` · 마감 ${t.due_date}` : ''}`)
    .join('\n')

  const guide = [
    `[MFH 일일 QT — 작업지시서]  날짜 ${qtDate}`,
    '',
    MISSION_BACKGROUND,
    '',
    '오늘 성서유니온 매일성경 본문을 묵상하고, 아래 [최근 일지·사역]과 접목해 우리 선교사 부부의 사역에 적용하는 개인화 QT 를 작성한다.',
    '',
    '═══════════════════════ 오늘의 본문 (성서유니온 매일성경) ═══════════════════════',
    title ? `매일성경 제목: ${title}` : '매일성경 제목: (없음)',
    `책: ${book}${bookEn ? ` (${bookEn})` : ''}`,
    `범위: ${chapter}`,
    '',
    '[개역개정 본문]',
    passageText,
    '',
    '═══════════════════════ 작성 지시 ═══════════════════════',
    '1) key_verse — 본문 중 가장 핵심이 되는 한 절을 고른다.',
    '   · ref: "책 장:절"(개역개정 기준, 예 "고린도전서 8:1").',
    '   · text: 그 절을 개역개정으로 정확히(위 [개역개정 본문]에서 그대로). 짧은 한 절만.',
    '   · summary: 그 절의 메시지를 한 줄로.',
    '2) commentary — 본문 설명(묵상 앞에 둘 간략 해설). 각 항목 {heading, body}. 2~3항목, 간략히.',
    '   · 본문 내용: 오늘 본문이 말하는 바를 요약.',
    '   · 맥락·배경: 성경 맥락(전후 문맥·책에서의 위치)과 역사적 배경.',
    '   · 문화 메모: 주목할 문화적 측면이 있을 때만(없으면 이 항목 생략).',
    '   · ★해설·해석은 반드시 아래 [신학 가드레일] 안에서 한다. 성서유니온 해설을 베끼지 말고 본문에서 자체 작성.',
    '3) meditation — 본문이 주는 메시지 2~3문장. ★반드시 하나님의 구속(救贖) 사역과 연결한다.',
    '4) application — 아래 [최근 일지·사역]에서 실제 연결고리를 찾아 1~2개.',
    '   · point: 우리 부부의 사역·삶에 적용할 한 줄.',
    '   · basis: 어떤 일지/프로젝트/할일과 연결되는지(근거). 억지로 만들지 말고 실제 기록에서.',
    '5) prayer_points — 오늘의 기도 1~2개(아래 기도 3원칙 준수).',
    '',
    '[신학 가드레일 — 반드시 준수]',
    '- 교리: 대한예수교장로회의 개혁주의 복음주의 신학을 따른다.',
    '- 항상 하나님의 구속(救贖) 사역과 연결하려 노력한다.',
    '- 성경 인용은 개역개정판을 정확히 사용하고 책·장·절을 함께 표기한다.',
    '- ⚠ 성서유니온의 묵상 해설(절별 풀이·적용)을 베끼지 않는다. 매일성경 제목은 본문 식별용으로 passage.title 에 그대로 두되, meditation·application 은 성경 본문에서 자체적으로 쓴다.',
    '',
    PRAYER_GUARDRAILS,
    '',
    TONE_GUIDE,
    '',
    '[result.json 형식]',
    '{',
    `  "qt_date": "${qtDate}",`,
    `  "passage": { "book": "${book}", "book_en": "${bookEn}", "range": "${chapter}", "title": "${title}", "source_url": "${SOURCE_URL}" },`,
    '  "key_verse": { "ref": "책 장:절", "text": "개역개정 한 절 그대로", "summary": "한 줄 요약" },',
    '  "commentary": [{ "heading": "본문 내용", "body": "…" }, { "heading": "맥락·배경", "body": "…" }],',
    '  "meditation": "본문 묵상 2~3문장(구속 사역과 연결).",',
    '  "application": [{ "point": "사역 적용 한 줄", "basis": "연결된 일지/사역 근거" }],',
    '  "prayer_points": ["기도 1", "기도 2"]',
    '}',
    '',
    '[작성 후] insights-archive/_qt/result.json 에 Write → `npx tsx scripts/qt-push.ts` 실행으로 DB 저장.',
    '',
    `═══════════════════════ 최근 일지·사역 (접목 재료, 최근 ${days}일) ═══════════════════════`,
    '[일지]',
    jBlock || '(최근 일지 없음)',
    '',
    '[프로젝트]',
    pBlock || '(프로젝트 없음)',
    '',
    '[할 일(미완료·임박)]',
    tBlock || '(할 일 없음)',
  ].join('\n')

  process.stdout.write(guide + '\n')
  console.error(
    `[qt-pull] ${qtDate} · ${book} ${chapter} · ${title || '제목 없음'} · 일지 ${journals?.length ?? 0} · 프로젝트 ${projects?.length ?? 0} · 할일 ${tasks?.length ?? 0} · 본문 ${via} → stdout`,
  )
}

main().catch((e) => {
  console.error('[qt-pull] 실패:', e instanceof Error ? e.message : e)
  process.exit(1)
})
