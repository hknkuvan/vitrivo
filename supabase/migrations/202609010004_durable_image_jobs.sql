alter table public.image_jobs drop constraint if exists image_jobs_status_check;
alter table public.image_jobs drop constraint if exists image_jobs_kind_check;
alter table public.image_jobs drop constraint if exists image_jobs_attempts_check;
alter table public.image_jobs drop constraint if exists image_jobs_credit_check;

alter table public.image_jobs
  add column if not exists kind text,
  add column if not exists attempts integer not null default 0,
  add column if not exists max_attempts integer not null default 3,
  add column if not exists next_attempt_at timestamptz,
  add column if not exists cancellation_requested boolean not null default false,
  add column if not exists credit_cost integer not null default 0,
  add column if not exists credit_refunded boolean not null default false,
  add column if not exists processing_mode text,
  add column if not exists quality_notice text,
  add column if not exists worker_id text,
  add column if not exists started_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

update public.image_jobs
set kind = case when scene_id is null then 'remove_background' else 'compose' end
where kind is null;

alter table public.image_jobs alter column kind set not null;
alter table public.image_jobs add constraint image_jobs_kind_check check (kind in ('remove_background', 'compose'));
alter table public.image_jobs add constraint image_jobs_status_check check (status in ('pending', 'processing', 'completed', 'failed', 'cancelled'));
alter table public.image_jobs add constraint image_jobs_attempts_check check (attempts >= 0 and max_attempts between 1 and 10);
alter table public.image_jobs add constraint image_jobs_credit_check check (credit_cost >= 0);

create index if not exists image_jobs_runnable_idx
  on public.image_jobs(status, next_attempt_at, created_at);
