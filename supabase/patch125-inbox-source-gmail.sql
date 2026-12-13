-- MFH patch125: 카드 거래 수집 출처에 'gmail' 추가 — card_tx_inbox.source ('mac' | 'shortcut' | 'gmail')
--
-- 배경(2026-12-12): Mac 문자 수집이 빠뜨린 거래를 Ficohsa 구매 알림 메일(Gmail Apps Script → /api/accounting/mail-ingest)로 채운다.
--       데이터 변경 없음 — 허용값만 넓힌다. 선행: patch112.
-- 멱등. 실행: Supabase 콘솔 SQL Editor.

begin;

alter table public.card_tx_inbox drop constraint if exists card_tx_inbox_source_check;
alter table public.card_tx_inbox add constraint card_tx_inbox_source_check check (source in ('mac', 'shortcut', 'gmail'));

commit;
