-- V11: dayanıklı silme kuyruğu.
-- Hesap/görsel silmede R2 (veya yerel) nesne silme çağrısı geçici olarak
-- başarısız olursa (ağ, 5xx, kota) eskiden yalnız loglanıp unutuluyordu —
-- yetim nesne kalıyordu. Bu kuyruk başarısız silmeleri kalıcı tutar ve
-- periyodik sweeper geri-çekilmeli (backoff) yeniden dener.

create table if not exists public.pending_deletions (
  object_key text primary key,
  reason text not null,
  attempts integer not null default 0,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists pending_deletions_due_idx on public.pending_deletions(next_attempt_at);

alter table public.pending_deletions enable row level security;
revoke all on public.pending_deletions from anon, authenticated;
