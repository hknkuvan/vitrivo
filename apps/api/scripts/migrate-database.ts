import path from "node:path";
import postgres from "postgres";
import { readConfig } from "../src/config.js";

const config = readConfig();
if (!config.DATABASE_URL) throw new Error("DATABASE_URL ayarlanmamış. Supabase Session pooler adresini apps/api/.env dosyasına ekleyin.");

const sql = postgres(config.DATABASE_URL, { ssl: "require", prepare: false, max: 1 });
try {
  const migrations = [
    "202608310001_initial_schema.sql",
    "202608310002_auth_sessions.sql",
    "202608310003_r2_storage.sql",
    "202609010004_durable_image_jobs.sql",
    "202609010005_social_and_verified_auth.sql",
    "202609010006_allow_angle_variant_jobs.sql",
    "202609040007_multi_reference_jobs.sql",
    "202609060008_ai_budget_ledger.sql"
  ];
  for (const migration of migrations) {
    await sql.file(path.resolve(process.cwd(), `../../supabase/migrations/${migration}`));
  }
  console.log("Supabase şeması başarıyla oluşturuldu.");
} finally {
  await sql.end();
}
