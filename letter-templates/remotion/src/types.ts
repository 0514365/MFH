// MFH-REMOTION-TYPES-V6 · V6: 테마 색표 THEMES(wine·navy 추가) · V5: theme 'light'(밝은 미니멀) · V4: fit 'letterbox'(가로 사진·영상 원본 비율 + 위 제목·아래 자막) · make-reel.ts 가 넘기는 장면 JSON 계약. 자산 경로는 --public-dir 기준 상대경로(staticFile).
export const FPS = 30
export const W = 1080
export const H = 1920
export const XFADE_FRAMES = 18 // 0.6초 — build-video.py 의 XFADE 와 같아야 오디오 타임라인이 맞는다

export type Motion = 'in' | 'out' | 'left' | 'right'

// 'letter' = 선교편지 숏츠: 페이드 전환만 · 표지 배지 없음 · 구분 라벨 칩 · 자막 오른쪽 여백 확대 · 마무리 로고 확대
export type Variant = 'letter'

export type Scene =
  | { kind: 'cover'; dur: number; photo: string; date_label: string; label: string; title: string; fit?: 'contain' }
  // position: 꽉 채운 사진의 크롭 위치(CSS object-position)
  | { kind: 'photo'; dur: number; photo: string; label?: string; caption: string; motion?: Motion; fit?: 'contain' | 'letterbox'; position?: string; zoom?: number; focus?: string }
  // audio / audio_src / audio_start: 현장음 볼륨·원본 파일·시작점 — build-video.py --mux 가 읽는다(Remotion 은 무시)
  // motion·zoom·focus: 클립 줌/좌우 이동 — zoom=최대 배율(예 1.4), focus=확대 중심(CSS transform-origin, 얼굴 위치 예 '45% 35%')
  | { kind: 'clip'; dur: number; clip: string; start?: number; motion?: Motion; zoom?: number; focus?: string; audio?: number; audio_src?: string; audio_start?: number; label?: string; caption: string; fit?: 'letterbox' }
  | { kind: 'end'; dur: number; end_line: string; logo: string; title?: string; hide_url?: boolean; qr?: string }

export type Theme = 'light' | 'cream' | 'wine' | 'navy'

// 테마 색표: bg 바탕 · ink 글자 · line 선과 점·강조. 레이아웃은 모두 같다(사진 위, 자막은 바탕색 위).
export const THEMES: Record<Theme, { bg: string; ink: string; line: string }> = {
  light: { bg: '#fff', ink: '#1F2A44', line: '#661F20' },
  cream: { bg: '#F7F1E8', ink: '#661F20', line: '#661F20' },
  wine: { bg: '#661F20', ink: '#F7F1E8', line: '#D9B25F' }, // 성탄·연말
  navy: { bg: '#1F2A44', ink: '#F7F1E8', line: '#D9B99B' }, // 기도·저녁 예배
}

export type ReelProps = { scenes: Scene[]; variant?: Variant; theme?: Theme }

export const frames = (sec: number) => Math.round(sec * FPS)

export const totalFrames = (scenes: Scene[]) =>
  scenes.reduce((n, s) => n + frames(s.dur), 0) - XFADE_FRAMES * Math.max(scenes.length - 1, 0)

export const colors = {
  maroon: '#6A2323', red: '#D34D4D', sand: '#F7F5F0', charcoal: '#2D2A26', blush: '#F2B8B8',
  navy: '#1F2A44', brand: '#661F20',
}
