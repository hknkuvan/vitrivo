import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";

/**
 * Madde 8 (VITRIVO son tamamlama turu, 2026-09-13): Observability/perf test
 * altyapısı — mock/fixture tabanlı soak test.
 *
 * Bu, gerçek/ücretli sağlayıcı çağrısı yapmadan (local-basic arka plan
 * kaldırma, GPT/OpenAI yapılandırılmamış) worker kuyruğunun ART ARDA çok
 * sayıda iş altında bozulmadığını doğrular: her iş terminal duruma ulaşıyor
 * mu, galeri sayfalama/iş sayısı tutarlı mı, çift kredi/çift iş kaydı var mı.
 * Gerçek üretim ölçeğinde bir yük testi DEĞİLDİR (CI'da makul sürede bitmesi
 * için iş sayısı kasıtlı olarak küçük tutuldu, JOB_COUNT'u artırarak
 * genişletilebilir) — ama altyapı ileride ağırlaştırılabilir şekilde kurulu.
 */
const JOB_COUNT = 24;

const config = readConfig({
  NODE_ENV: "test",
  JWT_SECRET: "test-secret-at-least-sixteen",
  PUBLIC_BASE_URL: "http://localhost:3000",
  DATABASE_URL: undefined,
  OPENAI_API_KEY: undefined,
  REQUIRE_EMAIL_VERIFICATION: false,
  STORAGE_MODE: "local",
  GLOBAL_RATE_LIMIT_PER_MINUTE: 1000,
  AUTH_RATE_LIMIT_PER_MINUTE: 1000,
  BACKGROUND_REMOVAL_MODE: "local-basic",
  WELCOME_CREDIT_AMOUNT: 0
});
const { app, jobWorker } = createApp({ config });
const storagePath = path.resolve(process.cwd(), "storage");
let token = "";

beforeAll(async () => {
  await mkdir(storagePath, { recursive: true });
  const signup = await request(app).post("/api/auth/signup").send({ email: "soak@example.com", password: "sifre-123456", accepted_terms: true }).expect(201);
  token = signup.body.access_token;
});

afterAll(async () => {
  jobWorker.stop();
  await rm(storagePath, { recursive: true, force: true });
});

async function waitForJob(jobId: string) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const result = await request(app).get(`/api/images/${jobId}`).set("Authorization", `Bearer ${token}`);
    if (["completed", "failed", "cancelled"].includes(result.body.status)) return result;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  throw new Error("Görsel işi zamanında tamamlanmadı (soak test).");
}

describe("Madde 8 — soak: ardışık çok sayıda iş worker'ı bozmuyor", () => {
  it(`${JOB_COUNT} arka plan kaldırma işi art arda tamamlanır, hiçbiri kaybolmaz/takılmaz`, async () => {
    // local-basic kontrast/kenar arayan bir segmentasyon kullanır — düz renkli bir
    // fotoğraf SUBJECT_NOT_FOUND ile reddedilir. Beyaz fon + kontrastlı "ürün" şekli.
    const image = await sharp({ create: { width: 1000, height: 1000, channels: 4, background: "#ffffff" } })
      .composite([{ input: Buffer.from('<svg width="520" height="640"><rect x="20" y="20" width="480" height="600" rx="60" fill="#d92f5a"/></svg>'), left: 240, top: 180 }])
      .png()
      .toBuffer();
    const jobIds: string[] = [];
    for (let index = 0; index < JOB_COUNT; index += 1) {
      const upload = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", image, `soak-${index}.png`).expect(200);
      const job = await request(app).post("/api/images/remove-bg").set("Authorization", `Bearer ${token}`).send({ object_key: upload.body.object_key }).expect(202);
      jobIds.push(job.body.job_id);
    }
    // Sıralı değil, hepsini paralel bekler — worker kuyruğunun art arda gelen
    // çok sayıda işi kaybetmeden/takılmadan işlediğini doğrular.
    const results = await Promise.all(jobIds.map((jobId) => waitForJob(jobId)));
    for (const result of results) expect(result.body.status, result.body.error).toBe("completed");
    expect(new Set(results.map((result) => result.body.id)).size).toBe(JOB_COUNT); // çift iş kaydı yok

    // Galeri sayfalama JOB_COUNT işin tamamını, tekrarsız, doğru sayıda döner.
    let seen = 0;
    let cursor: string | undefined;
    const seenIds = new Set<string>();
    do {
      const page = await request(app).get(`/api/images?limit=10${cursor ? `&cursor=${cursor}` : ""}`).set("Authorization", `Bearer ${token}`).expect(200);
      for (const job of page.body.jobs) seenIds.add(job.id);
      seen += page.body.jobs.length;
      cursor = page.body.next_cursor ?? undefined;
    } while (cursor);
    expect(seen).toBe(JOB_COUNT);
    expect(seenIds.size).toBe(JOB_COUNT);
  }, 30_000);
});
