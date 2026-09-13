import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";

/**
 * Madde 6 (VITRIVO son tamamlama turu, 2026-09-13): Maliyet koruması denetimi.
 *
 * Bulunan boşluk: `/api/copy/generate` (CopyService, metin üretimi) kredi
 * düşmüyordu VE hiçbir günlük AI bütçe kapağına tabi değildi — diğer tüm
 * ücretli (görsel) uçların aksine. app.ts artık burada da image-service.ts'teki
 * ile aynı atomik reserve/settle/release desenini kullanıyor
 * (`COPY_GENERATION_ESTIMATED_USD`, pricing.ts).
 *
 * Bu test GERÇEK bir OpenAI çağrısı yapmaz: AI_DAILY_BUDGET_USD kasıtlı olarak
 * rezervasyon tahmininden düşük tutulur, böylece reserve() adımı OpenAI
 * çağrılmadan ÖNCE başarısız olur (kodun kendi akışı bunu garanti eder — bkz.
 * app.ts: reserve → başarısızsa throw, generate() hiç çağrılmaz).
 */
describe("Madde 6 — /api/copy/generate atomik bütçe rezervasyonuna tabi", () => {
  it("günlük bütçe kapağı dolmuşsa 503 AI_BUDGET_EXCEEDED döner ve OpenAI'ye hiç istek atmaz", async () => {
    const config = readConfig({
      NODE_ENV: "test",
      JWT_SECRET: "test-secret-at-least-sixteen",
      PUBLIC_BASE_URL: "http://localhost:3000",
      DATABASE_URL: undefined,
      OPENAI_API_KEY: "sk-test-dummy-key-never-used",
      REQUIRE_EMAIL_VERIFICATION: false,
      STORAGE_MODE: "local",
      GLOBAL_RATE_LIMIT_PER_MINUTE: 1000,
      AUTH_RATE_LIMIT_PER_MINUTE: 1000,
      BACKGROUND_REMOVAL_MODE: "local-basic",
      WELCOME_CREDIT_AMOUNT: 0,
      AI_DAILY_BUDGET_USD: 0.00001 // kasıtlı olarak COPY_GENERATION_ESTIMATED_USD'den küçük
    });
    const { app, jobWorker } = createApp({ config });
    try {
      const signup = await request(app).post("/api/auth/signup").send({ email: "budget-guard@example.com", password: "sifre-123456", accepted_terms: true }).expect(201);
      const response = await request(app)
        .post("/api/copy/generate")
        .set("Authorization", `Bearer ${signup.body.access_token}`)
        .send({ product_name: "Test Ürün", features: ["ozellik"] });
      expect(response.status).toBe(503);
      expect(response.body.error_code).toBe("AI_BUDGET_EXCEEDED");
    } finally {
      jobWorker.stop();
    }
  });

  it("OPENAI_API_KEY yoksa bütçe rezervasyonu hiç denenmez, yerel şablon her zaman çalışır", async () => {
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
      WELCOME_CREDIT_AMOUNT: 0,
      AI_DAILY_BUDGET_USD: 0.00001
    });
    const { app, jobWorker } = createApp({ config });
    try {
      const signup = await request(app).post("/api/auth/signup").send({ email: "no-openai@example.com", password: "sifre-123456", accepted_terms: true }).expect(201);
      const response = await request(app)
        .post("/api/copy/generate")
        .set("Authorization", `Bearer ${signup.body.access_token}`)
        .send({ product_name: "Test Ürün", features: ["ozellik"] })
        .expect(200);
      expect(response.body.text).toContain("Test Ürün");
    } finally {
      jobWorker.stop();
    }
  });
});
