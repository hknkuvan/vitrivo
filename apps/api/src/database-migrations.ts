import { existsSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

export const DATABASE_MIGRATIONS = [
  "202608310001_initial_schema.sql",
  "202608310002_auth_sessions.sql",
  "202608310003_r2_storage.sql",
  "202609010004_durable_image_jobs.sql",
  "202609010005_social_and_verified_auth.sql",
  "202609010006_allow_angle_variant_jobs.sql",
  "202609040007_multi_reference_jobs.sql",
  "202609060008_ai_budget_ledger.sql",
  "202609080009_push_notifications.sql",
  "202609080010_placement_and_route_metadata.sql",
  "202609080011_sales_pack_jobs.sql",
  "202609100012_credit_ledger.sql",
  "202609110013_idempotency_keys.sql",
  "202609110014_welcome_grants.sql",
  "202609110015_pending_deletions.sql",
  "202609110016_job_error_codes_and_thumbnails.sql"
] as const;

function resolveMigrationsDirectory() {
  const candidates = [
    path.resolve(process.cwd(), "supabase/migrations"),
    path.resolve(process.cwd(), "../../supabase/migrations")
  ];
  const directory = candidates.find((candidate) => existsSync(candidate));
  if (!directory) {
    throw new Error(`Migration klasörü bulunamadı. Denenen yollar: ${candidates.join(", ")}`);
  }
  return directory;
}

export async function migrateDatabase(databaseUrl: string) {
  const sql = postgres(databaseUrl, { ssl: "require", prepare: false, max: 1 });
  const migrationsDirectory = resolveMigrationsDirectory();

  try {
    // Aynı anda iki Render instance açılırsa migration'ların çakışmasını önler.
    await sql.unsafe("select pg_advisory_lock(860906001)");
    await sql.unsafe(`
      create table if not exists public.app_schema_migrations (
        migration_name text primary key,
        applied_at timestamptz not null default now()
      )
    `);
    await sql.unsafe("alter table public.app_schema_migrations enable row level security");
    await sql.unsafe("revoke all on public.app_schema_migrations from anon, authenticated");

    for (const migration of DATABASE_MIGRATIONS) {
      const applied = await sql<{ migration_name: string }[]>`
        select migration_name
        from public.app_schema_migrations
        where migration_name = ${migration}
        limit 1
      `;
      if (applied.length > 0) continue;

      await sql.file(path.join(migrationsDirectory, migration));
      await sql`
        insert into public.app_schema_migrations (migration_name)
        values (${migration})
        on conflict (migration_name) do nothing
      `;
      console.log(`Migration uygulandı: ${migration}`);
    }
  } finally {
    try {
      await sql.unsafe("select pg_advisory_unlock(860906001)");
    } finally {
      await sql.end();
    }
  }
}
