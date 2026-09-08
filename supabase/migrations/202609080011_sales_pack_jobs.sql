-- Q07 (Claude, 2026-09-08): Üçlü satış paketi artık sunucu-yönetimli, dayanıklı, devam
-- edebilir tek iş. Her alt aşama (hero / isolate / scene_lifestyle / scene_warm) kalıcı
-- state + attempt + provider task/result + object key ile `stages` jsonb'de tutulur.
-- Uygulama kapanması / restart / timeout sonrası tamamlanmış aşama yeniden üretilmez.
--
-- stages: [{"key","status":"pending|in_progress|completed|failed","attempts","resultObjectKey?","providerTaskId?","error?"}]

alter table public.image_jobs add column if not exists stages jsonb;

alter table public.image_jobs drop constraint if exists image_jobs_kind_check;
alter table public.image_jobs
  add constraint image_jobs_kind_check
  check (kind in ('remove_background', 'compose', 'angle_variant', 'sales_pack'));
