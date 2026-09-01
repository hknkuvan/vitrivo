alter table public.image_jobs
  drop constraint if exists image_jobs_kind_check;

alter table public.image_jobs
  add constraint image_jobs_kind_check
  check (kind in ('remove_background', 'compose', 'angle_variant'));
