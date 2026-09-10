-- V10: iş geçmişinden bağımsız, kalıcı kredi defteri.
-- /credits/history eskiden son 100 image_jobs satırından türetiliyordu; 30 günlük
-- saklama temizliği eski harcama/iade kayıtlarını görünmez yapıyordu. Bu tablo
-- her kredi hareketini (satın alma, hoş geldin, harcama, iade, Apple iadesi,
-- yönetici düzeltmesi) bağımsız ve append-only tutar.
--
-- user_id bilerek FK DEĞİL: hesap silindiğinde finansal/denetim kaydı kalır
-- (kişisel veri değil — yalnız opak UUID + kredi miktarı + zaman).

create table if not exists public.credit_ledger (
  id uuid primary key,
  user_id uuid not null,
  entry_type text not null check (entry_type in ('purchase', 'welcome', 'admin_grant', 'spend', 'refund', 'apple_refund')),
  -- İşaretli: kredi eklenince +, harcanınca -.
  amount integer not null check (amount <> 0),
  balance_after integer,
  -- job_id / Apple transaction_id / product_id — türü entry_type belirler.
  reference text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists credit_ledger_user_created_idx on public.credit_ledger(user_id, created_at desc, id);

-- İdempotency: satın alma / hoş geldin / Apple iadesi aynı referansla iki kez yazılamaz.
create unique index if not exists credit_ledger_grant_dedup_idx
  on public.credit_ledger(entry_type, reference)
  where reference is not null and entry_type in ('purchase', 'welcome', 'apple_refund');

alter table public.credit_ledger enable row level security;
revoke all on public.credit_ledger from anon, authenticated;
