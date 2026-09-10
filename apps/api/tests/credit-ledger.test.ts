import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import type { ImageJob } from "../src/domain.js";
import { MemoryStore } from "../src/store.js";

function baseConfig(overrides: Partial<Parameters<typeof readConfig>[0]> = {}) {
  return readConfig({
    NODE_ENV: "test", JWT_SECRET: "test-secret-at-least-sixteen", DATABASE_URL: undefined,
    STORAGE_MODE: "local", GLOBAL_RATE_LIMIT_PER_MINUTE: 1000, AUTH_RATE_LIMIT_PER_MINUTE: 1000,
    ...overrides
  });
}

function job(overrides: Partial<ImageJob>): ImageJob {
  const now = new Date().toISOString();
  return {
    id: randomUUID(), userId: "u1", objectKey: "users/u1/src.png", kind: "compose", status: "pending",
    attempts: 0, maxAttempts: 3, cancellationRequested: false, creditCost: 3, creditRefunded: false,
    createdAt: now, updatedAt: now, ...overrides
  };
}

describe("V10 — kredi defteri (MemoryStore)", () => {
  it("satın alma ve hoş geldin aynı referansla iki kez yazılmaz", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "a@b.c", createdAt: new Date().toISOString() });
    await store.grantPurchasedCredits({ id: randomUUID(), userId: "u1", productId: "welcome", transactionId: "welcome:u1", creditsAdded: 2, createdAt: new Date().toISOString() });
    await store.grantPurchasedCredits({ id: randomUUID(), userId: "u1", productId: "welcome", transactionId: "welcome:u1", creditsAdded: 2, createdAt: new Date().toISOString() });
    const ledger = await store.listCreditLedger("u1", 50);
    expect(ledger.filter((e) => e.entryType === "welcome")).toHaveLength(1);
    expect(await store.creditBalance("u1")).toBe(2);
  });

  it("harcama ve iade işaretli tutarla ve job referansıyla kaydedilir", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "a@b.c", createdAt: new Date().toISOString() });
    await store.addCredits("u1", 10);
    const j = job({ id: "job-1", creditCost: 3 });
    expect(await store.consumeCreditsAndSaveJob("u1", 3, j)).toBe(true);
    expect(await store.refundJobCredit("job-1")).toBe(true);
    const ledger = await store.listCreditLedger("u1", 50);
    expect(ledger).toEqual(expect.arrayContaining([
      expect.objectContaining({ entryType: "admin_grant", amount: 10 }),
      expect.objectContaining({ entryType: "spend", amount: -3, reference: "job-1" }),
      expect.objectContaining({ entryType: "refund", amount: 3, reference: "job-1" })
    ]));
    expect(await store.creditBalance("u1")).toBe(10);
  });

  it("Apple iadesi krediyi düşer, 0'ın altına inmez ve idempotenttir", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "a@b.c", createdAt: new Date().toISOString() });
    await store.addCredits("u1", 5);
    const first = await store.applyAppleRefund("u1", "txn-9", 10, "Apple refund");
    expect(first).toEqual({ applied: true, balance: 0 });
    const second = await store.applyAppleRefund("u1", "txn-9", 10, "Apple refund");
    expect(second.applied).toBe(false);
    const ledger = await store.listCreditLedger("u1", 50);
    expect(ledger.filter((e) => e.entryType === "apple_refund")).toHaveLength(1);
    expect(ledger.find((e) => e.entryType === "apple_refund")?.amount).toBe(-5);
  });

  it("cursor tabanlı sayfalama eskiye doğru ilerler", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "a@b.c", createdAt: new Date().toISOString() });
    for (let i = 0; i < 5; i += 1) {
      await store.addCredits("u1", 1, { note: `grant-${i}` });
      await new Promise((r) => setTimeout(r, 2));
    }
    const firstPage = await store.listCreditLedger("u1", 3);
    expect(firstPage).toHaveLength(3);
    const nextPage = await store.listCreditLedger("u1", 3, firstPage[firstPage.length - 1]!.createdAt);
    expect(nextPage.length).toBeGreaterThanOrEqual(2);
    expect(nextPage.every((e) => e.createdAt < firstPage[firstPage.length - 1]!.createdAt)).toBe(true);
  });
});

describe("V10 — /api/credits/history bağımsız defterden okur", () => {
  it("hoş geldin kredisi 'welcome' kaydı olarak görünür ve bakiye döner", async () => {
    const { app } = createApp({ config: baseConfig(), startWorker: false });
    const signup = await request(app).post("/api/auth/signup")
      .send({ email: "ledger@example.com", password: "guclu-sifre-123", accepted_terms: true }).expect(201);
    const history = await request(app).get("/api/credits/history")
      .set("Authorization", `Bearer ${signup.body.access_token}`).expect(200);
    expect(history.body.balance).toBe(2);
    expect(history.body.transactions).toEqual([
      expect.objectContaining({ type: "welcome", amount: 2 })
    ]);
    expect(history.body).toHaveProperty("next_cursor");
  });
});
