// MFH-QT-SOURCE-V1
// 성서유니온 매일성경(QT1) 본문 메타(책·장절·제목) + 개역개정 절 배열 조회. 공용: scripts/qt-pull.ts · app/api/qt/source.
//   · ⚠ 성서유니온의 요약·해설(Qt_Brf/Qt_a2)은 저작권 → 응답에서 꺼내지 않는다.
const SUM_BASE = 'https://sum.su.or.kr:8888/Ajax/Bible'
const QT_TY = 'QT1' // 매일성경
const KRV_VER_CD = 1001 // 개역개정

export type QtSourceVerse = { chapter: number; verse: number; text: string }
export type QtSource = {
  date: string
  book: string
  bookEn: string
  chapter: string // 원문 그대로, 예: '49:1 - 49:13'
  title: string
  verses: QtSourceVerse[]
}

type MatterDetail = { Bible_name?: string | null; Bible_chapter?: string | null; Qt_sj?: string | null }
type BibleVerse = { Chapter?: number; Verse?: number; Bible_Cn?: string | null; Ver_Cd?: number | null }

async function sumPost<T>(path: string, date: string, timeoutMs: number): Promise<T> {
  const res = await fetch(`${SUM_BASE}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({ qt_ty: QT_TY, Base_de: date }),
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`)
  return (await res.json()) as T
}

// 접속 실패는 throw, 그날 본문이 없으면(휴간) null.
export async function fetchQtSource(date: string, timeoutMs = 20000): Promise<QtSource | null> {
  const [md, raw] = await Promise.all([
    sumPost<MatterDetail | null>('BodyMatterDetail', date, timeoutMs),
    sumPost<BibleVerse[] | null>('BodyBible', date, timeoutMs),
  ])
  const name = (md?.Bible_name ?? '').trim()
  const m = name.match(/^(.+?)\s*\((.+?)\)\s*$/)
  const book = m ? m[1].trim() : name
  const chapter = (md?.Bible_chapter ?? '').replace(/\s+/g, ' ').trim()
  const verses = (Array.isArray(raw) ? raw : [])
    .filter((v) => !v.Ver_Cd || v.Ver_Cd === KRV_VER_CD)
    .map((v) => ({ chapter: v.Chapter ?? 0, verse: v.Verse ?? 0, text: (v.Bible_Cn ?? '').trim() }))
    .filter((v) => v.text)
  if (!book || !chapter || verses.length === 0) return null
  return { date, book, bookEn: m ? m[2].trim() : '', chapter, title: (md?.Qt_sj ?? '').trim(), verses }
}
