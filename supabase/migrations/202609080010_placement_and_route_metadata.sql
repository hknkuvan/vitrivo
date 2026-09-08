-- Q06 (Claude, 2026-09-08): yerleştirme modları için ankraj/ölçek/zemin metadata'sı +
-- V26'dan beri var olan ama Postgres'e yazılmayan route/route_version alanlarını kalıcı yap.
--
-- placement_target: {"region":{"x","y","width","height"},"surface","anchor":{"x","y"},"bodyPart","realMeasureMm"}
-- Ücretli üretimden önce doğrulanmış (Q02 giriş kapısı) hedef; worker prompt'u buna göre şekillendirir.

alter table public.image_jobs add column if not exists route text;
alter table public.image_jobs add column if not exists route_version text;
alter table public.image_jobs add column if not exists placement_target jsonb;
