-- User-safe job error localization and lightweight gallery delivery.
alter table public.image_jobs add column if not exists error_code text;
alter table public.image_jobs add column if not exists thumbnail_object_key text;
