create table if not exists public.ai_budget_reservations (
  id uuid primary key,
  provider text not null,
  operation text not null,
  estimated_usd numeric(10,5) not null check (estimated_usd >= 0),
  actual_usd numeric(10,5),
  status text not null check (status in ('reserved', 'settled', 'released')),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

create index if not exists ai_budget_reservations_created_idx on public.ai_budget_reservations(created_at);

alter table public.ai_budget_reservations enable row level security;
revoke all on public.ai_budget_reservations from anon, authenticated;
