# MFH 핸드오프 v2ek (세션 종료)

> 이전: `v2ej`(온두라스 동향 음성 브리핑 a단계, `docs/archive/`). 이번 세션(2026-11-29~30): **주간 FB 루틴(11/23~30) → UNAH 수료식·Zapotal 주일학교 릴스를 Canva 와 협업해 새 디자인으로 제작 → 릴스 디자인 지침 확립**.

---

## 현재 위치 (한 줄)
**릴스 디자인 협업 체계 확립** — 릴스마다 사진·영상 분위기에 맞춰 Canva 시안 2~3안 → 우진 선택 → `reel.theme` 반영(`docs/MFH-REEL-GUIDE.md` §7). UNAH 수료식 릴스는 **우진 게시 완료**, 주일학교 릴스는 최종본·캡션 전달(게시는 우진). 다음 호 #2612 준비는 그대로 대기.

## 이번 세션 커밋 (push 됨)
| 커밋 | 내용 |
|---|---|
| `d79ad50` | 릴스 템플릿 `light`(흰·남색)·`cream`(크림·마룬) 테마 · 마무리 MFH QR(`reel.end_qr`) · 무음(`reel.volume: 0`) · 고정 문구 "FESTIVAL COREANO · UNAH" 삭제 · REEL-GUIDE §7 · `/fb-update` 4-1 단계 · LETTER-AGENTS 8단계 · CLAUDE.md §7 |
| `74a50fa` | `media/index.md` — 11/28 Zapotal 주일학교 클립 6개 인덱싱 |
| (이번 커밋) | 핸드오프 v2ek |

v2ej 이후 핸드오프 없이 들어간 커밋: `ce40dc3` 한글수업 일지·사진 Clase Coreano 폴더 일일 내보내기 · `a06bc22` UNAH 수료식 클립 인덱스 · `dd17a21` `/fb-update` 에 Social Media Skills 점검·Canva 협업 단계(2026-11-29 지시).

## 요약 (코드를 안 읽어도 되게)
- **주간 FB(11/23~30)**: 게시안 3건(①11/28 주일학교 「폭풍아 잠잠하라」+Juan 복귀 ②11/24 UNAH Level 3 수료 9명 ③시 23·사 40 묵상) + 릴스 1건, `weekly_fb` 저장. 앱 `/facebook` 에서 보임. 이후 우진 지시로 ①②의 문구를 여러 번 고쳐 다시 저장함(날짜 명기·Juan 실명·신문지 등).
- **Canva 커넥터**: claude.ai 연결 Canva(MCP `644e1734…`)가 작동한다(플러그인 `plugin:canva` 는 미인증 — 안 써도 됨). `journal-photos` 는 비공개 버킷 → `createSignedUrl(30분)` 로 `upload-asset-from-url`. 생성물은 한글 괄호 누락·대문자 변환·줄 붙음이 잦아 **export PNG 로 원고 대조 필수**. 브랜드 키트(`kAE1lHYb-7M`)를 줘도 로고는 대개 빠진다.
- **릴스 템플릿**(`letter-templates/remotion/src`): `reel.theme` 이 `light`/`cream` 이면 밝은 레이아웃 — 사진·영상은 화면 위쪽 1360px 에만 두고 아래 끝을 바탕색으로 페이드, 자막은 그 아래 바탕(아래에서 250px)에 굵은 고딕 가운데 정렬, 장식은 마룬 선+점. 색은 `Reel.tsx` 의 CSS 변수(`--mfh-bg`·`--mfh-ink`)로만 다르다 → **새 팔레트는 Reel.tsx 에 한 줄 추가**. 표지: `cover_fit: "contain"`=가로 사진 4:3 칸(안 자름) · 미지정=세로 사진 위쪽 1080px. 테마 미지정이면 기존 어두운 디자인 그대로.
- **make-reel V9**: `theme` · `end_qr`(로컬 경로) · `volume: 0`(무음, 이전엔 0 이 무시됐음) · 장면 `photo` 에 로컬 파일 경로 사용 가능.
- **산출물**(모두 gitignore·Dropbox 동기화): `media/out/reel-2026-11-23-unah.mp4`(UNAH · light · 무음 · 대본 `insights-archive/_fb/reel-unah.json`) · `media/out/reel-2026-11-23.mp4`(주일학교 · cream · 현장음 유지 · 대본은 `result.json` 의 `reel`) · UNAH 단체 사진 원본 `media/raw/2026/11/2026-11-24-unah-group-certificates.jpg`.
- **Canva 디자인**(우진 계정): 주일학교 피드 카드 · UNAH 시안 A/B · 자막 4안 · 주일학교 시안 1/2. 링크는 각 게시안 rationale·대화 기록에 있음.

## 우진이 확정한 것 (지침 반영됨)
- 릴스는 **매번 Canva 협업으로 디자인을 새로 고른다** · 사진 최대한 크게 · **둥근 모서리·둥근 글상자 금지** · 페이드가 인물을 덮지 않게 · 마무리 MFH QR · 표지 제목은 **후보 3~4개 먼저** · 날짜는 요일만 쓰지 말고 `11월 24일`.
- 제목: UNAH = 「UNAH 한국어 수업 / 3학기 수료식」, 주일학교 = 「잠잠하라 / 고요하라」. 어색하다고 반려된 것: "끝까지 함께한 한 학기", "폭풍 속에서도 같은 배에 계신 예수님".
- 표기: "우리 반(Level 3)", 주일학교 게임은 "신문지", 성탄 장식·"기타 찬양" 표현 삭제, **Juan 실명 표기는 우진 요청**(기본 가드레일은 아동 실명 금지 — 이번 건만 예외).
- 음향: UNAH 무음, 주일학교 현장음 유지 → 릴스마다 묻는다.
- 주일학교 마지막 장면 사진(칠판에 출석 명단 보임)은 "그대로 둠".

## 미확인
- MFH QR(`letter-templates/assets/mfh-qr.png`, 편지 마감 카드와 같은 파일)을 Claude 가 디코드해 보지 못함(도구 없음) — 실기 스캔 미확인.
- 주일학교 릴스·게시안의 실제 게시 여부.

## 미커밋 잔여물 (이번 세션과 무관 · 그대로 둠)
`flyers/dongsan-2026-07/` · `applications/` · `docs/bible-qt-kit/` · `reports/2026-H1/06-sermon-manuscript.md` · `reports/2026-SEED/` · `scripts/measure-usage.ts` · `letter-templates/assets/2026추석.heic` · `letter-templates/redesign-2027/`.

## 알려진 문제 (이월 + 이번 세션)
- 작업 중 세션이 끊기면 `media/out/reel-*/clips/` 에 반쯤 변환된 클립이 남아 렌더가 "moov atom not found" 로 실패한다 → `ffprobe` 로 깨진 파일을 지우고 다시 빌드.
- 이 세션(Claude)은 앱에 로그인할 수 없어 화면 검증 불가 — 영상은 프레임 추출로 검수.
- `/usr/bin/git` 대신 `/Library/Developer/CommandLineTools/usr/bin/git`(Xcode 라이선스) — 이번엔 `/usr/bin/git` 도 동작했음.
- `npx next lint` 금지(타입체크 + 빌드로 검증) · 개발 서버 직후 빌드가 멈추면 `.next` 삭제.
- 이월: 시리 음성 호출 보류 · 동향 음성 b단계(AI mp3) 미착수 · v2ei 장부 확인 항목(`docs/archive/MFH-HANDOFF-v2ei.md`).

## 다음 과제
1. 다음 주간 루틴(12/6 주일) — 새 4-1 단계(릴스 디자인 Canva 시안)가 자동 실행에서 잘 도는지 확인.
2. #2612(격월 첫 호 · 2027-01-01 발행 · 영상편지) 준비. 하이라이트 릴스도 §7 디자인 협업 적용.
3. 이월: Ficohsa 명세서 대조 · 삼성카드 달러 잔차 · "버전" 요청 시 누적 변경 검토(현재 `package.json` 3.8.0 — MINOR 후보: 동향 음성 브리핑, 릴스 테마·Canva 협업).

## 다음 세션 시작 프롬프트(복사용)
```
docs/MFH-HANDOFF-v2ek.md 와 docs/MFH-CONTEXT.md 를 읽고 시작. 현재 위치와 다음 작업을 한 줄로 요약하고 결정 테이블로 방향을 확인해 줘.
```
