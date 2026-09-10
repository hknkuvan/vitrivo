-- V04: istemci-tekrarı idempotency anahtarları.
-- Aynı iş oluşturma isteği (ağ kopması sonrası retry, çift dokunma) Idempotency-Key
-- başlığıyla gelir; sunucu ilk yanıtı saklar ve tekrarlarında aynı yanıtı döner —
-- ikinci kez kredi düşmez, ikinci iş oluşmaz.

create table if not exists public.idempotency_keys (
  user_id uuid not null,
  idempotency_key text not null,
  request_path text not null,
  -- null = işlem hâlâ sürüyor (rezerve edildi, henüz tamamlanmadı).
  response_status integer,
  response_body jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create index if not exists idempotency_keys_created_idx on public.idempotency_keys(created_at);

alter table public.idempotency_keys enable row level security;
revoke all on public.idempotency_keys from anon, authenticated;
