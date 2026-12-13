# MFH Gmail 카드 알림 수집 — 설정 절차

> Mac 문자 수집이 빠뜨린 Ficohsa **신용카드** 거래를 Gmail 구매 알림 메일로 채운다(2026-12-12). 신용카드는 문자가 주 수집, 메일은 백업. **직불 3070** 은 문자가 없어 메일로만 수집한다.
> 코드: `scripts/gmail/ficohsa-mail.gs` · `scripts/gmail/appsscript.json` · `app/api/accounting/mail-ingest/route.ts` · `lib/ficohsa-mail.ts` · `lib/ficohsa-sms.ts` · `supabase/patch125-inbox-source-gmail.sql`

## 동작

| 항목 | 규칙 |
|---|---|
| 실행 | Google Apps Script 가 10분마다 최근 3일 메일을 다시 확인(Mac 이 꺼져 있어도 동작) |
| 문자 우선 | 받은 지 1시간 지난 메일만 처리 |
| 중복 | 카드 · 금액 · 상점이 같고 ±60분이면 같은 거래. 1:1 로 짝지으므로 같은 금액 2건도 구분 |
| 저장 | 메일에만 있는 거래 → **승인대기**(자동 승인 없음) + 푸시. 화면에 「메일」 표시 |
| 직불 3070 | 같은 결제 메일 2통(±2분)은 1건으로 합침 · 같은 계좌에 손으로 적은 같은 금액 기록이 메일 당일/전날에 있으면 제외 · 2026-12-13 부터 |
| 직불 한계 | 메일이 결제 몇 시간 뒤(다음 날)에 오기도 해 날짜가 하루 늦을 수 있음 · 메일이 오지 않는 결제가 있을 수 있음 |
| 제외 | 상환 알림 · 2026-11-24 이전 메일(명세서 대조로 장부에 직접 기록함) |
| 권한 | Gmail **읽기 전용**. 앱으로 보내는 값은 메일 id · 시각 · 카드 끝 4자리 · 통화 · 금액 · 상점뿐 |

## 설치 (1회, 앱 배포 후)

1. **토큰** — Mac 터미널에서 만든다. 채팅 · 문서 · git 에 남기지 않는다.
   ```bash
   openssl rand -hex 24
   ```
2. **Vercel** → 프로젝트 → Settings → Environment Variables → `MAIL_INGEST_TOKEN` = 위 값(Production) → Save → 최신 배포 **Redeploy**.
3. **Apps Script** — 카드 메일이 오는 Google 계정으로 `script.google.com` → 새 프로젝트(이름 `MFH Ficohsa Mail`).
   1. 프로젝트 설정(톱니) → 「편집기에 "appsscript.json" 매니페스트 파일 표시」 켬.
   2. `appsscript.json` 내용을 `scripts/gmail/appsscript.json` 으로, `Code.gs` 내용을 `scripts/gmail/ficohsa-mail.gs` 로 바꾸고 저장.
   3. 프로젝트 설정 → 스크립트 속성: `APP_URL` = 배포 주소(`https://…`), `MAIL_INGEST_TOKEN` = 1번 값.
4. **시험(저장 없음)** — 함수 `testDry` 실행 → 권한 승인(직접 만든 스크립트라 「확인되지 않은 앱」 경고가 나온다) → 실행 로그 확인.
   - 정상: `응답 200 {"ok":true,…,"wouldAdd":[…]}` — `wouldAdd` 는 문자에 없는 거래만.
   - 401 = 토큰 불일치 또는 Redeploy 안 함.
5. **가동** — 함수 `install` 실행(10분 트리거). 중지는 `uninstall`.

## 문제 해결

- 「해석하지 못한 메일」 실패 알림 → 은행이 메일 형식을 바꾼 것. `parseMail_` 정규식 수정.
- 토큰 교체 → Vercel 값 변경 · Redeploy · 스크립트 속성 변경.
- 최근 3일만 보므로 스크립트가 3일 넘게 멈췄다면 `QUERY` 의 `newer_than:3d` 를 잠시 늘려 `collect` 를 한 번 실행한다.
