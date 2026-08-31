alter table public.app_users add column if not exists email_verified_at timestamptz;

-- Mevcut kullanıcıları kilitlememek için migration öncesi hesapları doğrulanmış kabul ederiz.
update public.app_users set email_verified_at = created_at where email_verified_at is null;
alter table public.app_users alter column password_hash drop not null;

create table if not exists public.auth_identities (
  provider text not null check (provider in ('apple', 'google')),
  provider_subject text not null,
  user_id uuid not null references public.app_users(id) on delete cascade,
  provider_email citext,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now(),
  primary key (provider, provider_subject),
  unique (provider, user_id)
);

create table if not exists public.email_verification_tokens (
  id uuid primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists auth_identities_user_id_idx on public.auth_identities(user_id);
create index if not exists email_verification_tokens_user_id_idx on public.email_verification_tokens(user_id);
create index if not exists email_verification_tokens_hash_idx on public.email_verification_tokens(token_hash);

alter table public.auth_identities enable row level security;
alter table public.email_verification_tokens enable row level security;
revoke all on public.auth_identities from anon, authenticated;
revoke all on public.email_verification_tokens from anon, authenticated;
