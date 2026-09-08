-- Madde 7 (Hakan, 2026-09-08): Expo push bildirimi altyapısı.
-- push_tokens: cihaz başına Expo push token'ı, kullanıcıya bağlı, dil bilgisiyle.
-- job_notifications: iş başına tek bildirim garantisi (idempotent).

create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  platform text not null default 'ios',
  language text not null default 'tr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on public.push_tokens(user_id);

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

create table if not exists public.job_notifications (
  job_id uuid primary key references public.image_jobs(id) on delete cascade,
  status text not null,
  sent_at timestamptz not null default now()
);

alter table public.job_notifications enable row level security;
revoke all on public.job_notifications from anon, authenticated;
