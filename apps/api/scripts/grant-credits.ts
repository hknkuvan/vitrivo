/**
 * App Store review demo hesabına (veya herhangi bir kullanıcıya) manuel kredi yükler.
 * Runtime'da kredi yalnızca doğrulanmış Apple IAP ile eklenir; bu script sadece
 * operatörün elindeki bir DATABASE_URL ile çalışan tek seferlik bir araçtır.
 *
 * Kullanım:
 *   cd apps/api
 *   DATABASE_URL="postgres://..." npx tsx scripts/grant-credits.ts review@vitrivo.app 50
 */
import { readConfig } from "../src/config.js";
import { createStore } from "../src/store.js";

const [emailArg, amountArg] = process.argv.slice(2);
const email = emailArg?.trim().toLowerCase();
const amount = Number(amountArg);

if (!email || !Number.isInteger(amount) || amount <= 0) {
  console.error("Kullanım: npx tsx scripts/grant-credits.ts <email> <pozitif tam sayı>");
  process.exit(1);
}

const config = readConfig();
if (!config.DATABASE_URL) {
  console.error("DATABASE_URL ayarlanmamış. Render/Supabase bağlantı adresini ortam değişkeni olarak verin.");
  process.exit(1);
}

const store = createStore(config);
const user = await store.findUserByEmail(email);
if (!user) {
  console.error(`Kullanıcı bulunamadı: ${email}. Önce uygulamadan bu e-posta ile kayıt olun.`);
  process.exit(1);
}

const balance = await store.addCredits(user.id, amount);
console.log(`${email} hesabına ${amount} kredi eklendi. Yeni bakiye: ${balance}`);
process.exit(0);
