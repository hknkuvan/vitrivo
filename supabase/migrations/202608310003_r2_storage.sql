alter table public.image_jobs add column if not exists result_object_key text;
alter table public.image_objects add column if not exists expires_at timestamptz default (now() + interval '30 days');
create index if not exists image_objects_expires_at_idx on public.image_objects(expires_at);
