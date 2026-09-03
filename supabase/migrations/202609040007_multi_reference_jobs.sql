alter table public.image_jobs
  add column if not exists reference_object_keys jsonb not null default '[]'::jsonb;

alter table public.image_jobs
  drop constraint if exists image_jobs_reference_object_keys_check;

alter table public.image_jobs
  add constraint image_jobs_reference_object_keys_check
  check (jsonb_typeof(reference_object_keys) = 'array' and jsonb_array_length(reference_object_keys) <= 3);
