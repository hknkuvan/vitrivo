-- V24: hoş geldin kredisi kötüye kullanım sınırı.
-- `welcome:<userId>` dedup'ı yalnız aynı hesapta çift krediyi önlüyordu; hesabı
-- silip aynı e-posta / Apple kimliğiyle yeniden açan biri tekrar 2 kredi alıyordu.
-- Bu tablo, hesap silinse bile kalıcı bir parmak izi (normalize edilmiş e-posta /
-- sosyal subject'in SHA-256 özeti — ham PII değil) tutar; parmak izi başına
-- ömür boyu tek hoş geldin kredisi.

create table if not exists public.welcome_grants (
  fingerprint text primary key,
  granted_at timestamptz not null default now()
);

alter table public.welcome_grants enable row level security;
revoke all on public.welcome_grants from anon, authenticated;
