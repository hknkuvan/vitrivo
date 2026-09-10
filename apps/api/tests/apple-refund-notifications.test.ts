import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { AppleIapError } from "../src/services/apple-iap-service.js";
import { MemoryStore } from "../src/store.js";

function baseConfig(overrides: Partial<Parameters<typeof readConfig>[0]> = {}) {
  return readConfig({
    NODE_ENV: "test", JWT_SECRET: "test-secret-at-least-sixteen", DATABASE_URL: undefined,
    STORAGE_MODE: "local", GLOBAL_RATE_LIMIT_PER_MINUTE: 1000, AUTH_RATE_LIMIT_PER_MINUTE: 1000,
    ...overrides
  });
}

/** Sahte doğrulayıcı — imzayı JSON payload olarak taşır, gerçek Apple JWS gerektirmez. */
function fakeApple(next: () => { notificationType: string; subtype?: string; transactionId?: string; productId?: string; credits?: number; appAccountToken?: string; revoked?: boolean }) {
  return {
    isConfigured: () => true,
    products: () => [],
    verify: async () => { throw new AppleIapError("n/a", "N/A", 400); },
    verifyNotification: async (signedPayload: string) => {
      if (signedPayload.startsWith("invalid")) throw new AppleIapError("İmza doğrulanamadı.", "INVALID_APPLE_NOTIFICATION", 422);
      const n = next();
      return { environment: "Sandbox", revoked: false, ...n };
    }
  };
}

async function seedPurchase(store: MemoryStore) {
  const userId = randomUUID();
  await store.createUser({ id: userId, email: `${userId}@x.co`, createdAt: new Date().toISOString() });
  const transactionId = `txn-${randomUUID()}`;
  await store.grantPurchasedCredits({ id: randomUUID(), userId, productId: "com.hakankuvan.vitrivo.credits.10", transactionId, creditsAdded: 10, createdAt: new Date().toISOString() });
  return { userId, transactionId };
}

describe("V09 — App Store Server Notifications V2 iade işleme", () => {
  it("REFUND: satın alınan kredi hesaptan düşülür ve deftere apple_refund yazılır", async () => {
    const store = new MemoryStore();
    const { userId, transactionId } = await seedPurchase(store);
    const { app } = createApp({
      config: baseConfig(), store, startWorker: false,
      appleIapService: fakeApple(() => ({ notificationType: "REFUND", transactionId, productId: "com.hakankuvan.vitrivo.credits.10", credits: 10 }))
    });
    await request(app).post("/api/iap/apple-notifications").send({ signedPayload: "ok-signed-payload-1234567890" }).expect(200);
    expect(await store.creditBalance(userId)).toBe(0);
    const ledger = await store.listCreditLedger(userId, 50);
    expect(ledger.find((e) => e.entryType === "apple_refund")?.amount).toBe(-10);
  });

  it("REFUND idempotent: aynı işlem iki kez gelirse kredi bir kez düşer", async () => {
    const store = new MemoryStore();
    const { userId, transactionId } = await seedPurchase(store);
    await store.addCredits(userId, 5); // toplam 15
    const { app } = createApp({
      config: baseConfig(), store, startWorker: false,
      appleIapService: fakeApple(() => ({ notificationType: "REFUND", transactionId, credits: 10 }))
    });
    await request(app).post("/api/iap/apple-notifications").send({ signedPayload: "ok-signed-payload-1234567890" }).expect(200);
    await request(app).post("/api/iap/apple-notifications").send({ signedPayload: "ok-signed-payload-1234567890" }).expect(200);
    expect(await store.creditBalance(userId)).toBe(5);
    expect((await store.listCreditLedger(userId, 50)).filter((e) => e.entryType === "apple_refund")).toHaveLength(1);
  });

  it("bilinmeyen işlem: 200 döner, hiçbir bakiye değişmez", async () => {
    const store = new MemoryStore();
    const { userId } = await seedPurchase(store);
    const { app } = createApp({
      config: baseConfig(), store, startWorker: false,
      appleIapService: fakeApple(() => ({ notificationType: "REFUND", transactionId: "txn-yok", credits: 10 }))
    });
    await request(app).post("/api/iap/apple-notifications").send({ signedPayload: "ok-signed-payload-1234567890" }).expect(200);
    expect(await store.creditBalance(userId)).toBe(10);
  });

  it("REFUND_REVERSED: iade geri alınınca kredi geri verilir (idempotent)", async () => {
    const store = new MemoryStore();
    const { userId, transactionId } = await seedPurchase(store);
    const refund = createApp({ config: baseConfig(), store, startWorker: false, appleIapService: fakeApple(() => ({ notificationType: "REFUND", transactionId, credits: 10 })) });
    await request(refund.app).post("/api/iap/apple-notifications").send({ signedPayload: "ok-signed-payload-1234567890" }).expect(200);
    expect(await store.creditBalance(userId)).toBe(0);
    const reversed = createApp({ config: baseConfig(), store, startWorker: false, appleIapService: fakeApple(() => ({ notificationType: "REFUND_REVERSED", transactionId, credits: 10 })) });
    await request(reversed.app).post("/api/iap/apple-notifications").send({ signedPayload: "ok-signed-payload-1234567890" }).expect(200);
    await request(reversed.app).post("/api/iap/apple-notifications").send({ signedPayload: "ok-signed-payload-1234567890" }).expect(200);
    expect(await store.creditBalance(userId)).toBe(10);
  });

  it("geçersiz imza: 422", async () => {
    const { app } = createApp({ config: baseConfig(), store: new MemoryStore(), startWorker: false, appleIapService: fakeApple(() => ({ notificationType: "REFUND" })) });
    await request(app).post("/api/iap/apple-notifications").send({ signedPayload: "invalid-signature-000000000" }).expect(422);
  });
});
