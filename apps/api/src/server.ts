import { createApp } from "./app.js";
import { readConfig } from "./config.js";
import postgres from "postgres";

const config = readConfig();
if (config.DATABASE_URL) {
  const sql = postgres(config.DATABASE_URL, { ssl: "require", prepare: false, max: 1 });
  try {
    await sql`alter table public.image_jobs add column if not exists reference_object_keys jsonb not null default '[]'::jsonb`;
  } finally {
    await sql.end();
  }
}
const { app } = createApp({ config });

app.listen(config.PORT, () => {
  console.log(`Vitrivo API ${config.PUBLIC_BASE_URL} adresinde hazır.`);
});
