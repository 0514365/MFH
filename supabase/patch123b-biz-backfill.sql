-- MFH patch123b: 사업 구분(biz) 기존 거래 보정 — 2026-12-11 실행 완료(기록용)
--
-- patch123 실행 뒤 사업 칸이 비어 있던 사업 지출 24건(2026-11-26 ~ 12-10)을 우진 확인 후 채웠다.
-- 결과: 쿠키 19건 · 문화수업 3건(달고나) · 한글강좌 2건(전단지코팅 · 수업마커).
-- 이미 값이 있는 거래는 건드리지 않으므로 다시 실행해도 안전하다.

begin;

update public.acct_inout t set biz = '한글강좌'
from public.acct_items i
where i.id = t.item_id and i.category = '사업' and t.biz is null
  and t.date = '2026-11-26' and t.name in ('전단지코팅', '수업마커');

update public.acct_inout t set biz = '문화수업'
from public.acct_items i
where i.id = t.item_id and i.category = '사업' and t.biz is null
  and t.date = '2026-11-27' and t.name like '달고나%';

update public.acct_inout t set biz = '쿠키'
from public.acct_items i
where i.id = t.item_id and i.category = '사업' and i.gubun = '지출' and t.biz is null
  and t.date between '2026-11-27' and '2026-12-10';

commit;
