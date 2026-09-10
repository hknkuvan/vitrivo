/**
 * Salt-okunur: canlı veritabanındaki kayıtlı kullanıcıları, kredi bakiyesini,
 * sosyal giriş sağlayıcısını ve iş (job) sayısını listeler. Hiçbir şey yazmaz.
 *
 * Kullanım:
 *   cd apps/api
 *   railway run --service vitrivo-api -- npx tsx scripts/list-users.ts
 */
import { readConfig } from "../src/config.js";
import postgres from "postgres";

const config = readConfig();
if (!config.DATABASE_URL) {
  console.error("DATABASE_URL yok.");
  process.exit(1);
}

const sql = postgres(config.DATABASE_URL, { ssl: "require", prepare: false, max: 2 });

const rows = await sql<Array<{
  email: string;
  created_at: string;
  credit_balance: string;
  email_verified_at: string | null;
  providers: string | null;
  jobs: string;
}>>`
  select u.email,
         u.created_at,
         u.credit_balance::text as credit_balance,
         u.email_verified_at,
         (select string_agg(a.provider, ',') from auth_identities a where a.user_id = u.id) as providers,
         (select count(*)::text from image_jobs j where j.user_id = u.id) as jobs
  from app_users u
  order by u.created_at desc
  limit 50
`;

console.log(`Toplam (son 50): ${rows.length}\n`);
for (const r of rows) {
  console.log(
    `${r.created_at}  ${r.email}  bakiye=${r.credit_balance}  ` +
    `giris=${r.providers ?? "email/sifre"}  ${r.email_verified_at ? "dogrulanmis" : "DOGRULANMAMIS"}  jobs=${r.jobs}`
  );
}

await sql.end();
process.exit(0);
