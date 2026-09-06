import { readConfig } from "./config.js";
import { migrateDatabase } from "./database-migrations.js";

const config = readConfig();
if (!config.DATABASE_URL) {
  throw new Error("DATABASE_URL ayarlanmamış; veritabanı migration'ları çalıştırılamadı.");
}

await migrateDatabase(config.DATABASE_URL);
console.log("Veritabanı şeması güncel.");
