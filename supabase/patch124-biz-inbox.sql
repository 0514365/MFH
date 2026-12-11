-- MFH patch124: 사업 기록 승인대기(biz_inbox) — Manna Cookie 작업 노트의 수금 · 현금 구매를 받아 승인 후 장부에 저장
--
-- 흐름: Manna 앱(별도 Supabase 프로젝트)에서 수금 · 구매를 저장 → Manna 서버가 /api/accounting/biz-ingest 로 보냄(BIZ_INGEST_TOKEN)
--       → 바로 장부(acct_inout, source 'manna', biz)에 저장하고 이 표에 연결(approved + inout_id)을 남긴다.
--       항목 · 계좌를 자동으로 정하지 못한 건만 pending 으로 남아 /accounting/inbox 「사업 기록」에서 고른다.
--       방향은 Manna → MFH 한쪽. 원본을 고치면 장부 행도 고치고, 지우면 장부 행도 지운다. 카드 구매는 보내지 않는다(카드 문자로 이미 들어옴).
-- 원본 번호: (ext_source, ext_id) 유일 — 같은 기록을 다시 보내면 갱신한다.
-- changed / removed: 자동으로 처리하지 못해 다시 확인이 필요한 건의 표시.
-- item_name: 보낸 쪽이 추천한 사업 항목 이름(쿠키 판매 · 재료구매 · 포장/소모품 · 사업기타). 승인 화면에서 바꿀 수 있다.
-- RLS: patch103 · 109 패턴(멤버 부부). 수신 API 는 service role 로 쓴다.
-- 멱등. 선행: patch102 · patch123. 실행: Supabase 콘솔 SQL Editor (MFH 프로젝트 ocygdrwdpoytwwbsrdmp).

begin;

create table if not exists public.biz_inbox (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  ext_source  text not null default 'manna',
  ext_id      text not null,                                  -- 보낸 쪽 기록 번호(예: payments/<id>, purchases/<id>)
  gubun       text not null check (gubun in ('수입', '지출')),
  date        date not null,
  biz         text not null,                                  -- 사업 구분(쿠키 …)
  item_name   text not null,                                  -- 추천 항목 이름(대분류 사업)
  name        text not null default '',                       -- 적요
  vendor      text,                                           -- 구매처 · 납품처
  currency    text not null check (currency in ('KRW', 'USD', 'HNL')),
  principal   numeric not null,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'ignored')),
  changed     boolean not null default false,                 -- 승인 뒤 원본이 바뀜(다시 확인)
  removed     boolean not null default false,                 -- 승인 뒤 원본이 지워짐(다시 확인)
  inout_id    uuid references public.acct_inout (id) on delete set null,
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (ext_source, ext_id)
);
create index if not exists biz_inbox_status_idx on public.biz_inbox (status, date);

-- 장부 출처에 manna 추가
alter table public.acct_inout drop constraint if exists acct_inout_source_check;
alter table public.acct_inout add constraint acct_inout_source_check
  check (source in ('manual', 'csv', 'sms', 'notion', 'manna'));

-- RLS — 멤버(부부) 읽기·수정·삭제 / 본인+멤버 작성
alter table public.biz_inbox enable row level security;
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'biz_inbox' loop
    execute format('drop policy if exists %I on public.biz_inbox', r.policyname);
  end loop;
end $$;
create policy "biz_inbox member read"   on public.biz_inbox for select using (public.is_member(auth.uid()));
create policy "biz_inbox owner insert"  on public.biz_inbox for insert with check (auth.uid() = user_id and public.is_member(auth.uid()));
create policy "biz_inbox member update" on public.biz_inbox for update using (public.is_member(auth.uid())) with check (public.is_member(auth.uid()));
create policy "biz_inbox member delete" on public.biz_inbox for delete using (public.is_member(auth.uid()));

commit;
