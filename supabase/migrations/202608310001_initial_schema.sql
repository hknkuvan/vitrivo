create extension if not exists citext;

create table if not exists public.app_users (
  id uuid primary key,
  email citext not null unique,
  password_hash text not null,
  credit_balance integer not null default 0 check (credit_balance >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.image_objects (
  object_key text primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.image_jobs (
  id uuid primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  object_key text not null,
  bg_removed_object_key text,
  final_url text,
  scene_id text check (scene_id is null or scene_id in ('white_studio', 'wood_table', 'lifestyle_indoor', 'outdoor')),
  status text not null check (status in ('pending', 'processing', 'completed', 'failed')),
  error text,
  created_at timestamptz not null default now()
);

create table if not exists public.credit_transactions (
  id uuid primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  product_id text not null,
  transaction_id text not null unique,
  credits_added integer not null check (credits_added > 0),
  created_at timestamptz not null default now()
);

create index if not exists image_objects_user_id_idx on public.image_objects(user_id);
create index if not exists image_jobs_user_created_idx on public.image_jobs(user_id, created_at desc);
create index if not exists credit_transactions_user_created_idx on public.credit_transactions(user_id, created_at desc);

alter table public.app_users enable row level security;
alter table public.image_objects enable row level security;
alter table public.image_jobs enable row level security;
alter table public.credit_transactions enable row level security;

revoke all on public.app_users from anon, authenticated;
revoke all on public.image_objects from anon, authenticated;
revoke all on public.image_jobs from anon, authenticated;
revoke all on public.credit_transactions from anon, authenticated;
