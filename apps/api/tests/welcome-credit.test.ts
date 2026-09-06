import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";

const storagePath = path.resolve(process.cwd(), "storage");

beforeAll(async () => {
  await mkdir(storagePath, { recursive: true });
});

afterAll(async () => {
  await rm(storagePath, { recursive: true, force: true });
});

function baseConfig(overrides: Partial<Parameters<typeof readConfig>[0]> = {}) {
  return readConfig({
    NODE_ENV: "test", JWT_SECRET: "test-secret-at-least-sixteen", DATABASE_URL: undefined,
    REQUIRE_EMAIL_VERIFICATION: true, STORAGE_MODE: "local", GLOBAL_RATE_LIMIT_PER_MINUTE: 1000, AUTH_RATE_LIMIT_PER_MINUTE: 1000,
    ...overrides
  });
}

describe("Hoş geldin kredisi", () => {
  it("varsayılan miktarı e-posta doğrulanınca hesaba ekler", async () => {
    const { app } = createApp({ config: baseConfig(), startWorker: false });
    const signup = await request(app).post("/api/auth/signup").send({ email: "hosgeldin@example.com", password: "guclu-sifre-123", accepted_terms: true });
    expect(signup.status).toBe(201);
    const verified = await request(app).post("/api/auth/verify-email").send({ token: signup.body.verification_token }).expect(200);
    const credits = await request(app).get("/api/credits").set("Authorization", `Bearer ${verified.body.access_token}`);
    expect(credits.body.balance).toBe(2);
  });

  it("WELCOME_CREDIT_AMOUNT=0 iken kredi eklemez", async () => {
    const { app } = createApp({ config: baseConfig({ WELCOME_CREDIT_AMOUNT: 0 }), startWorker: false });
    const signup = await request(app).post("/api/auth/signup").send({ email: "kapali@example.com", password: "guclu-sifre-123", accepted_terms: true });
    const verified = await request(app).post("/api/auth/verify-email").send({ token: signup.body.verification_token }).expect(200);
    const credits = await request(app).get("/api/credits").set("Authorization", `Bearer ${verified.body.access_token}`);
    expect(credits.body.balance).toBe(0);
  });

  it("aynı kullanıcıya ikinci kez uygulanırsa bakiyeyi tekrar artırmaz (idempotent transaction_id)", async () => {
    const { app, store } = createApp({ config: baseConfig(), startWorker: false });
    const signup = await request(app).post("/api/auth/signup").send({ email: "tekrar@example.com", password: "guclu-sifre-123", accepted_terms: true });
    const verified = await request(app).post("/api/auth/verify-email").send({ token: signup.body.verification_token }).expect(200);
    const userId = signup.body.user.id as string;

    const secondAttempt = await store.grantPurchasedCredits({
      id: "duplicate-attempt", userId, productId: "welcome", transactionId: `welcome:${userId}`,
      creditsAdded: 2, createdAt: new Date().toISOString()
    });
    expect(secondAttempt.credited).toBe(false);

    const credits = await request(app).get("/api/credits").set("Authorization", `Bearer ${verified.body.access_token}`);
    expect(credits.body.balance).toBe(2);
  });
});
