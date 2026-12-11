-- MFH patch123: 거래 사업 구분(biz) — 쿠키 · 한글강좌 · 문화수업
--
-- 배경: 대분류 「사업」 항목(patch 없음, scripts/accounting-items-business.ts)은 지출이 용도별(재료구매 · 포장/소모품 …)이라
--       어느 사업의 돈인지 알 수 없다. 거래에 사업 칸(biz)을 따로 두어 「사업 × 항목」으로 집계한다(2026-12-11).
--       목록은 코드 상수(lib/accounting-types.ts BIZ_LIST) — DB 는 값 제한을 두지 않는다(사업이 늘어도 patch 불필요).
--       항목의 대분류가 「사업」일 때만 앱이 값을 넣는다. 그 외 거래는 null.
--       후속: Manna Cookie 작업 노트(수금 · 구매) 연동이 이 칸에 '쿠키' 를 넣는다.
--
-- 함께: 수입 항목 「한글 클래스」 → 「한글강좌」 이름 변경, 수입 「문화수업」 추가,
--       기존 거래 보정(쿠키 판매 → 쿠키 · 한글강좌 → 한글강좌). 사업 지출의 biz 는 앱에서 지정한다.
-- 멱등. 선행: patch102 · patch107. 실행: Supabase 콘솔 SQL Editor.

begin;

alter table public.acct_inout add column if not exists biz text;
create index if not exists acct_inout_biz_idx on public.acct_inout (biz) where biz is not null;

-- 수입 항목 이름 통일: 한글 클래스 → 한글강좌 (이미 한글강좌가 있으면 건드리지 않는다)
update public.acct_items
set name = '한글강좌'
where gubun = '수입' and category = '사업' and name = '한글 클래스'
  and not exists (
    select 1 from public.acct_items x where x.gubun = '수입' and x.category = '사업' and x.name = '한글강좌'
  );

-- 수입 항목 추가: 문화수업 (사업 항목을 이미 가진 사용자 기준, 없을 때만)
insert into public.acct_items (user_id, gubun, category, name, sort_order)
select s.user_id, '수입', '사업', '문화수업', 42
from (select user_id from public.acct_items where category = '사업' order by created_at limit 1) s
where not exists (
  select 1 from public.acct_items x where x.gubun = '수입' and x.category = '사업' and x.name = '문화수업'
);

-- 기존 거래 보정: 수입 항목 이름으로 사업을 알 수 있는 것만
update public.acct_inout t
set biz = case i.name when '쿠키 판매' then '쿠키' when '한글강좌' then '한글강좌' when '문화수업' then '문화수업' end
from public.acct_items i
where i.id = t.item_id and i.gubun = '수입' and i.category = '사업'
  and i.name in ('쿠키 판매', '한글강좌', '문화수업')
  and t.biz is null;

commit;

-- 확인용(실행 후): 사업 거래 중 biz 가 비어 있는 것 — 앱에서 지정할 대상
-- select t.date, t.gubun, i.name as item, t.name, t.vendor, t.currency, t.principal
-- from public.acct_inout t join public.acct_items i on i.id = t.item_id
-- where i.category = '사업' and t.biz is null order by t.date;
