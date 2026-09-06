import { readConfig } from "../src/config.js";
import { migrateDatabase } from "../src/database-migrations.js";

const config = readConfig();
if (!config.DATABASE_URL) throw new Error("DATABASE_URL ayarlanmamış. Supabase Session pooler adresini apps/api/.env dosyasına ekleyin.");

await migrateDatabase(config.DATABASE_URL);
console.log("Supabase şeması başarıyla oluşturuldu.");
