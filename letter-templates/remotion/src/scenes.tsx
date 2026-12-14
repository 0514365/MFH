// MFH-REMOTION-SCENES-V6 · V6: 테마 wine·navy(선·점 색 --mfh-line) · V5: theme 'cream'(크림·마룬, 주일학교 Canva 시안1 2026-11-30) · 밝은 테마 사진은 페이드 위쪽 영역에만 · 마무리 QR · V4: theme 'light'(밝은 미니멀 — 흰 페이드·남색 굵은 고딕 자막·컬러 로고, Canva 시안 확정 2026-11-30) · 표지·사진·클립·마무리 장면 + 어절 단위 자막. 안전영역: 위 200px · 아래 360px.
// V3: fit 'letterbox' — 가로 사진·영상을 원본 비율로 가운데 두고, 위 레터박스에 프로그램 제목(label)·아래 레터박스에 자막
import React from 'react'
import { AbsoluteFill, Img, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { getInfo as infoMyeongjo, loadFont as loadMyeongjo } from '@remotion/google-fonts/NanumMyeongjo'
import { loadFont as loadMontserrat } from '@remotion/google-fonts/Montserrat'
import { getInfo as infoNoto, loadFont as loadNoto } from '@remotion/google-fonts/NotoSansKR'
import { subsetsForText } from './fonts'
import { colors, frames, type Motion, type Theme, type Variant } from './types'

export const ThemeCtx = React.createContext<Theme | undefined>(undefined)
// 테마가 있으면 모두 같은 레이아웃 — 색은 types.ts THEMES → Reel 이 정한 CSS 변수(--mfh-bg · --mfh-ink · --mfh-line)
const useLight = () => React.useContext(ThemeCtx) !== undefined

// 한글 폰트는 유니코드 범위별 번호 서브셋이다 — 이번 렌더에 쓰인 글자의 구간만 받는다(fonts.ts).
const myeongjo = loadMyeongjo('normal', { weights: ['800'], subsets: subsetsForText(infoMyeongjo().unicodeRanges) }).fontFamily
const montserrat = loadMontserrat('normal', { weights: ['600', '700'], subsets: ['latin'] }).fontFamily
const body = loadNoto('normal', { weights: ['600', '800'], subsets: subsetsForText(infoNoto().unicodeRanges) }).fontFamily

const ZOOM = 0.07
const CAP_DELAY = frames(0.35)
const WORD_STAGGER = 2 // 어절 간격(프레임) ≈ 0.07초

// ── 사진 켄번즈 ───────────────────────────────────────────────
const KenBurns: React.FC<{ src: string; motion: Motion; dur: number; grade?: boolean; position?: string; zoom?: number; focus?: string }> = ({ src, motion, dur, grade = true, position, zoom, focus }) => {
  const f = useCurrentFrame()
  const p = interpolate(f, [0, frames(dur)], [0, 1], { extrapolateRight: 'clamp' })
  // zoom 지정 + 좌우 motion = 넓은 훑기: 크롭 위치(object-position)까지 함께 움직여 사진 왼쪽 끝↔오른쪽 끝을 다 보여 준다(양옆 인물 얼굴용)
  if (zoom && (motion === 'left' || motion === 'right')) {
    const e = p * p * (3 - 2 * p)
    const t = motion === 'right' ? e : 1 - e // right = 왼쪽→오른쪽
    const shift = ((zoom - 1) / (2 * zoom)) * 100
    const y = (focus ?? '50% 40%').trim().split(/\s+/)[1] ?? '40%'
    return (
      <Img
        src={staticFile(src)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${t * 100}% ${y}`,
          transform: `scale(${zoom}) translateX(${shift - shift * 2 * t}%)`, transformOrigin: `50% ${y}`,
          filter: grade ? 'contrast(1.05) saturate(1.1) brightness(1.01)' : undefined }}
      />
    )
  }
  const z = 1 + ZOOM
  let transform: string
  if (motion === 'in') transform = `scale(${1 + ZOOM * p})`
  else if (motion === 'out') transform = `scale(${z - ZOOM * p})`
  else {
    const shift = (ZOOM / z) * 100 * 0.5 // 확대분의 절반을 좌우로 이동(%)
    const x = motion === 'right' ? -shift + shift * 2 * (1 - p) : -shift + shift * 2 * p
    transform = `scale(${z}) translateX(${x}%)`
  }
  return (
    <Img
      src={staticFile(src)}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: position, transform,
        filter: grade ? 'contrast(1.05) saturate(1.1) brightness(1.01)' : undefined }}
    />
  )
}

// 가로 사진을 자르지 않고 싣는다: 흐린 배경 + 원본 비율 사진(위 안전영역·아래 자막 사이)
const ContainPhoto: React.FC<{ src: string; motion: Motion; dur: number }> = ({ src, motion, dur }) => {
  const f = useCurrentFrame()
  const p = interpolate(f, [0, frames(dur)], [0, 1], { extrapolateRight: 'clamp' })
  const scale = motion === 'out' ? 1.05 - 0.05 * p : 1 + 0.05 * p
  return (
    <>
      <Img src={staticFile(src)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover',
        filter: 'blur(36px) brightness(.5)', transform: 'scale(1.12)' }} />
      <Img src={staticFile(src)} style={{ position: 'absolute', left: 0, top: 300, width: 1080, height: 810, objectFit: 'cover',
        transform: `scale(${scale})`, filter: 'contrast(1.05) saturate(1.1) brightness(1.01)' }} />
    </>
  )
}

const Shade: React.FC = () => {
  const light = useLight()
  return light ? (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1100,
      background: 'linear-gradient(to top, var(--mfh-bg) 0%, var(--mfh-bg) 50%, color-mix(in srgb, var(--mfh-bg) 85%, transparent) 64%, transparent 100%)' }} />
  ) : (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 900,
      background: `linear-gradient(to top, rgba(45,42,38,.75), rgba(45,42,38,0))` }} />
  )
}
const Bar: React.FC = () => (useLight() ? null : <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 14, background: colors.red }} />)
// 밝은 테마 전면 장면: 사진·영상을 위쪽 영역(높이 LIGHT_H)에만 채우고 그 아래 끝을 흰색으로 페이드 → 인물이 페이드에 덮이지 않는다
const LIGHT_H = 1360
const LightFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <>
    <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: LIGHT_H, overflow: 'hidden' }}>{children}</div>
    <div style={{ position: 'absolute', left: 0, right: 0, top: LIGHT_H - 260, height: 262,
      background: 'linear-gradient(to bottom, transparent, var(--mfh-bg))' }} />
  </>
)
// 밝은 테마의 마룬 짧은 선 + 점(표지·자막 공통 장식)
const LineDot: React.FC<{ width?: number; center?: boolean }> = ({ width = 96, center }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: center ? 'center' : 'flex-start' }}>
    <div style={{ width, height: 3, background: 'var(--mfh-line)' }} />
    <div style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--mfh-line)', marginLeft: -2 }} />
  </div>
)

// ── 자막: 박스가 먼저 떠오르고 어절이 차례로 켜진다. *어절* 은 강조색 ─────────
// 자막의 줄바꿈(\n)은 그대로 줄을 나눈다. variant 'letter' 는 라벨이 칩이고 오른쪽 버튼 영역을 비운다.
const Caption: React.FC<{ label?: string; text: string; bottom?: number; variant?: Variant; inline?: boolean }> = ({ label, text, bottom = 400, variant, inline }) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const rise = spring({ frame: f - CAP_DELAY, fps, config: { damping: 200, stiffness: 120 } })
  const lines = text.split('\n').map((l) => l.split(/\s+/).filter(Boolean))
  const letter = variant === 'letter'
  let wordIndex = 0
  const place: React.CSSProperties = inline ? { position: 'relative' } : { position: 'absolute', left: 64, right: letter ? 140 : 64, bottom }
  if (useLight()) {
    // 밝은 테마: 자막을 페이드의 가장 밝은(불투명 흰) 구간까지 내린다
    const lightPlace: React.CSSProperties = inline ? place : { ...place, bottom: 250 }
    return (
      <div style={{ ...lightPlace, textAlign: 'center', opacity: rise, transform: `translateY(${(1 - rise) * 40}px)` }}>
        {label && !inline ? (
          <>
            <LineDot width={64} center />
            <div style={{ fontFamily: body, fontWeight: 600, fontSize: 34, color: 'var(--mfh-ink)', margin: '18px 0 20px' }}>{label}</div>
          </>
        ) : null}
        <div style={{ fontFamily: body, fontWeight: 800, fontSize: 62, lineHeight: 1.42, color: 'var(--mfh-ink)', wordBreak: 'keep-all' }}>
          {lines.map((words, li) => (
            <div key={li}>
              {words.map((w, wi) => {
                const em = /^\*.+\*$/.test(w)
                const t = em ? w.slice(1, -1) : w
                const a = spring({ frame: f - CAP_DELAY - 4 - wordIndex++ * WORD_STAGGER, fps, config: { damping: 200, stiffness: 160 } })
                return (
                  <span key={wi} style={{ display: 'inline-block', marginRight: '0.28em', opacity: a, transform: `translateY(${(1 - a) * 14}px)`,
                    color: em ? 'var(--mfh-line)' : 'var(--mfh-ink)' }}>{t}</span>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div style={{ ...place, opacity: rise, transform: `translateY(${(1 - rise) * 48}px)` }}>
      {label && letter ? (
        <div style={{ display: 'inline-block', fontFamily: `${montserrat}, ${body}`, fontWeight: 700, fontSize: 36, color: '#fff',
          background: colors.maroon, padding: '8px 22px', marginBottom: 20 }}>{label}</div>
      ) : label ? (
        <div style={{ fontFamily: montserrat, fontWeight: 700, fontSize: 26, letterSpacing: '.2em', color: colors.blush,
          textTransform: 'uppercase', marginBottom: 18 }}>{label}</div>
      ) : null}
      <div style={{ fontFamily: body, fontWeight: 600, fontSize: 56, lineHeight: 1.5, color: '#fff', wordBreak: 'keep-all' }}>
        {lines.map((words, li) => (
          <div key={li}>
            {words.map((w, wi) => {
              const em = /^\*.+\*$/.test(w)
              const t = em ? w.slice(1, -1) : w
              const a = spring({ frame: f - CAP_DELAY - 4 - wordIndex++ * WORD_STAGGER, fps, config: { damping: 200, stiffness: 160 } })
              return (
                <span key={wi} style={{ display: 'inline-block', background: 'rgba(45,42,38,.82)', padding: '0 14px',
                  marginRight: -0.5, opacity: a, transform: `translateY(${(1 - a) * 18}px)`, color: em ? colors.blush : '#fff' }}>
                  {t}
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── 레터박스: 위 = 프로그램 제목 · 가운데 = 원본 비율 사진/영상(천천히 확대) · 아래 = 자막 ─────────
const Letterbox: React.FC<{ label?: string; caption: string; dur: number; motion?: Motion; children: (style: React.CSSProperties) => React.ReactNode }> = (p) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = interpolate(f, [0, frames(p.dur)], [0, 1], { extrapolateRight: 'clamp' })
  const scale = p.motion === 'out' ? 1.06 - 0.06 * t : 1 + 0.06 * t
  const a = spring({ frame: f - 3, fps, config: { damping: 200 } })
  if (useLight()) {
    return (
      <AbsoluteFill style={{ background: 'var(--mfh-bg)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', padding: '0 64px 48px',
          opacity: a, transform: `translateY(${(1 - a) * 24}px)` }}>
          {p.label ? (
            <>
              <LineDot width={64} center />
              <div style={{ fontFamily: body, fontWeight: 800, fontSize: 60, lineHeight: 1.25, color: 'var(--mfh-ink)', marginTop: 22, wordBreak: 'keep-all', textAlign: 'center' }}>{p.label}</div>
            </>
          ) : null}
        </div>
        <div style={{ width: 1080, overflow: 'hidden', lineHeight: 0 }}>
          {p.children({ display: 'block', width: 1080, height: 'auto', transform: `scale(${scale})`,
            filter: 'contrast(1.04) saturate(1.06) brightness(1.03)' })}
        </div>
        <div style={{ flex: 1, padding: '56px 64px 0' }}>
          <Caption text={p.caption} inline />
        </div>
      </AbsoluteFill>
    )
  }
  return (
    <AbsoluteFill style={{ background: colors.charcoal, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: '0 64px 48px',
        opacity: a, transform: `translateY(${(1 - a) * 24}px)` }}>
        {p.label ? (
          <>
            <div style={{ fontFamily: myeongjo, fontWeight: 800, fontSize: 76, lineHeight: 1.2, color: '#fff', wordBreak: 'keep-all' }}>{p.label}</div>
            <div style={{ width: 96, height: 8, background: colors.red, marginTop: 26 }} />
          </>
        ) : null}
      </div>
      <div style={{ width: 1080, overflow: 'hidden', lineHeight: 0 }}>
        {p.children({ display: 'block', width: 1080, height: 'auto', transform: `scale(${scale})`,
          filter: 'contrast(1.05) saturate(1.1) brightness(1.01)' })}
      </div>
      <div style={{ flex: 1, padding: '52px 64px 0' }}>
        <Caption text={p.caption} inline />
      </div>
      <Bar />
    </AbsoluteFill>
  )
}

// ── 장면 ───────────────────────────────────────────────────────
export const Cover: React.FC<{ photo: string; date_label: string; label: string; title: string; dur: number; fit?: 'contain'; variant?: Variant }> = (p) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const a = spring({ frame: f - 6, fps, config: { damping: 200 } })
  if (useLight()) {
    const t = interpolate(f, [0, frames(p.dur)], [0, 1], { extrapolateRight: 'clamp' })
    const wide = p.fit === 'contain' // 가로 사진 표지 = 4:3 칸(자르지 않음) · 세로 사진 = 위쪽 1080px
    return (
      <AbsoluteFill style={{ background: 'var(--mfh-bg)' }}>
        <div style={{ position: 'absolute', left: 0, top: wide ? 120 : 0, width: 1080, height: wide ? 810 : 1080, overflow: 'hidden' }}>
          <Img src={staticFile(p.photo)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${1 + 0.03 * t})`,
            filter: 'contrast(1.04) saturate(1.06) brightness(1.03)' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 160, background: 'linear-gradient(to top, var(--mfh-bg), transparent)' }} />
        </div>
        <div style={{ position: 'absolute', left: 96, right: 96, top: wide ? 1060 : 1130, opacity: a, transform: `translateY(${(1 - a) * 40}px)` }}>
          <div style={{ fontFamily: `${montserrat}, ${body}`, fontWeight: 600, fontSize: 34, color: 'var(--mfh-ink)', marginBottom: 18 }}>{p.date_label}</div>
          <LineDot width={110} />
          <div style={{ fontFamily: body, fontWeight: 800, fontSize: 92, lineHeight: 1.3, color: 'var(--mfh-ink)', marginTop: 44, wordBreak: 'keep-all' }}>
            {p.title.split(/<br\s*\/?>/i).map((line, i) => <div key={i}>{line}</div>)}
          </div>
        </div>
        <div style={{ position: 'absolute', left: 96, right: 96, bottom: wide ? 380 : 290, opacity: a }}>
          <LineDot width={150} />
          <div style={{ marginTop: 26, textAlign: 'center', fontFamily: montserrat, fontWeight: 600, fontSize: 28, color: 'var(--mfh-ink)' }}>Mission for Honduras</div>
        </div>
      </AbsoluteFill>
    )
  }
  return (
    <AbsoluteFill>
      {p.fit === 'contain' ? <ContainPhoto src={p.photo} motion="in" dur={p.dur} /> : <KenBurns src={p.photo} motion="in" dur={p.dur} />}
      <Shade />
      {p.variant === 'letter' ? null : (
        <div style={{ position: 'absolute', top: 200, left: 64, fontFamily: montserrat, fontWeight: 700, fontSize: 26,
          letterSpacing: '.16em', color: '#fff', background: colors.maroon, padding: '12px 22px' }}>MFH · {p.date_label}</div>
      )}
      <div style={{ position: 'absolute', left: 64, right: 64, bottom: 440, opacity: a, transform: `translateY(${(1 - a) * 40}px)` }}>
        {p.variant === 'letter' ? (
          <div style={{ display: 'inline-block', fontFamily: `${montserrat}, ${body}`, fontWeight: 700, fontSize: 36, color: '#fff',
            background: colors.maroon, padding: '8px 22px', marginBottom: 20 }}>{p.label}</div>
        ) : (
          <div style={{ fontFamily: montserrat, fontWeight: 700, fontSize: 26, letterSpacing: '.2em', color: colors.blush,
            textTransform: 'uppercase', marginBottom: 18 }}>{p.label}</div>
        )}
        <div style={{ fontFamily: myeongjo, fontWeight: 800, fontSize: 84, lineHeight: 1.25, color: '#fff', wordBreak: 'keep-all' }}>
          {p.title.split(/<br\s*\/?>/i).map((line, i) => <div key={i}>{line}</div>)}
        </div>
        <div style={{ marginTop: 24, fontFamily: body, fontSize: 34, color: '#D9D4CE' }}>온두라스 · 김우진 · 서진아 선교사</div>
      </div>
      <Bar />
    </AbsoluteFill>
  )
}

export const Photo: React.FC<{ photo: string; label?: string; caption: string; motion: Motion; dur: number; fit?: 'contain' | 'letterbox'; position?: string; zoom?: number; focus?: string; variant?: Variant }> = (p) => p.fit === 'letterbox' ? (
  <Letterbox label={p.label} caption={p.caption} dur={p.dur} motion={p.motion}>
    {(style) => <Img src={staticFile(p.photo)} style={style} />}
  </Letterbox>
) : (
  <PhotoFull {...p} />
)

const PhotoFull: React.FC<{ photo: string; label?: string; caption: string; motion: Motion; dur: number; fit?: 'contain' | 'letterbox'; position?: string; zoom?: number; focus?: string; variant?: Variant }> = (p) => {
  const light = useLight()
  const media = p.fit === 'contain' ? <ContainPhoto src={p.photo} motion={p.motion} dur={p.dur} />
    : <KenBurns src={p.photo} motion={p.motion} dur={p.dur} position={p.position ?? (light ? '50% 55%' : undefined)} zoom={p.zoom} focus={p.focus} />
  return (
    <AbsoluteFill style={light ? { background: 'var(--mfh-bg)' } : undefined}>
      {light ? <LightFrame>{media}</LightFrame> : <>{media}<Shade /></>}
      <Caption label={p.label} text={p.caption} variant={p.variant} />
      <Bar />
    </AbsoluteFill>
  )
}

// 클립 줌·좌우 이동: motion 없으면 정지 화면 그대로. focus(transform-origin)로 얼굴 쪽을 확대 중심에 둔다.
export const Clip: React.FC<{ clip: string; start?: number; label?: string; caption: string; dur: number; variant?: Variant; motion?: Motion; zoom?: number; focus?: string; fit?: 'letterbox' }> = (p) => {
  const f = useCurrentFrame()
  if (p.fit === 'letterbox') {
    return (
      <Letterbox label={p.label} caption={p.caption} dur={p.dur} motion={p.motion === 'out' ? 'out' : 'in'}>
        {(style) => <OffthreadVideo src={staticFile(p.clip)} startFrom={frames(p.start ?? 0)} muted style={style} />}
      </Letterbox>
    )
  }
  const t = interpolate(f, [0, frames(p.dur)], [0, 1], { extrapolateRight: 'clamp' })
  const e = t * t * (3 - 2 * t) // 부드러운 출발·도착
  const z = p.zoom ?? 1.2
  let transform: string | undefined
  let origin = p.focus ?? '50% 40%'
  if (p.motion === 'in') transform = `scale(${1 + (z - 1) * e})`
  else if (p.motion === 'out') transform = `scale(${z - (z - 1) * e})`
  else if (p.motion === 'left' || p.motion === 'right') {
    const shift = ((z - 1) / (2 * z)) * 100 // 확대 상태에서 좌우 끝까지(%)
    const x = p.motion === 'right' ? shift - shift * 2 * e : -shift + shift * 2 * e // right = 화면이 왼쪽→오른쪽을 훑는다
    transform = `scale(${z}) translateX(${x}%)`
    origin = `50% ${origin.trim().split(/\s+/)[1] ?? '40%'}`
  }
  const light = useLight()
  const video = (
    <OffthreadVideo
      src={staticFile(p.clip)}
      startFrom={frames(p.start ?? 0)}
      muted
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: light ? '50% 55%' : undefined, transform, transformOrigin: origin }}
    />
  )
  return (
    <AbsoluteFill style={light ? { background: 'var(--mfh-bg)' } : undefined}>
      {light ? <LightFrame>{video}</LightFrame> : <>{video}<Shade /></>}
      <Caption label={p.label} text={p.caption} variant={p.variant} />
      <Bar />
    </AbsoluteFill>
  )
}

export const End: React.FC<{ end_line: string; logo: string; dur: number; title?: string; hide_url?: boolean; qr?: string; variant?: Variant }> = (p) => {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const a = spring({ frame: f - 4, fps, config: { damping: 200 } })
  if (useLight()) {
    return (
      <AbsoluteFill style={{ background: 'var(--mfh-bg)' }}>
        <div style={{ position: 'absolute', left: 64, right: 64, top: p.qr ? 300 : 560, textAlign: 'center', opacity: a, transform: `translateY(${(1 - a) * 30}px)` }}>
          <Img src={staticFile(p.logo)} style={{ width: 420, margin: '0 auto 64px', display: 'block' }} />
          <div style={{ fontFamily: body, fontWeight: 800, fontSize: 72, lineHeight: 1.3, color: 'var(--mfh-ink)' }}>{p.title ?? <>기도로<br />함께해 주세요</>}</div>
          <div style={{ margin: '36px 0' }}><LineDot width={64} center /></div>
          <div style={{ fontFamily: body, fontWeight: 600, fontSize: 36, lineHeight: 1.7, color: 'var(--mfh-ink)', whiteSpace: 'pre-line' }}>{p.end_line}</div>
          {p.qr ? <Img src={staticFile(p.qr)} style={{ width: 300, height: 300, margin: '56px auto 0', display: 'block' }} /> : null}
          {p.hide_url ? null : <div style={{ marginTop: p.qr ? 20 : 60, fontFamily: montserrat, fontWeight: 600, fontSize: 30, color: 'var(--mfh-ink)' }}>mfh-snowy.vercel.app/p/mfh</div>}
        </div>
      </AbsoluteFill>
    )
  }
  return (
    <AbsoluteFill style={{ background: colors.maroon }}>
      <div style={{ position: 'absolute', left: 64, right: 64, top: 560, textAlign: 'center', opacity: a,
        transform: `translateY(${(1 - a) * 30}px)` }}>
        <Img src={staticFile(p.logo)} style={{ width: p.variant === 'letter' ? 360 : 220, margin: '0 auto 60px', display: 'block' }} />
        <div style={{ fontFamily: myeongjo, fontWeight: 800, fontSize: 72, lineHeight: 1.3, color: '#fff' }}>{p.title ?? <>기도로<br />함께해 주세요</>}</div>
        <div style={{ marginTop: 36, fontFamily: body, fontSize: p.variant === 'letter' ? 46 : 36, lineHeight: 1.7, color: '#EBD9D9', whiteSpace: 'pre-line' }}>{p.end_line}</div>
        {p.hide_url ? null : <div style={{ marginTop: 70, fontFamily: montserrat, fontWeight: 600, fontSize: 34, color: '#fff' }}>mfh-snowy.vercel.app/p/mfh</div>}
      </div>
      <Bar />
    </AbsoluteFill>
  )
}
