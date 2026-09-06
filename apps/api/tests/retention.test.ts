import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ImageJob } from "../src/domain.js";
import { MemoryStore } from "../src/store.js";

function job(overrides: Partial<ImageJob>): ImageJob {
  return {
    id: randomUUID(),
    userId: "user-1",
    objectKey: "users/user-1/source.png",
    kind: "compose",
    status: "completed",
    attempts: 1,
    maxAttempts: 3,
    cancellationRequested: false,
    creditCost: 1,
    creditRefunded: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

describe("Saklama temizliği (purgeExpired)", () => {
  it("süresi dolan nesne sahipliğini siler ve ownsObject/listObjectsForUser bunu artık görmez", async () => {
    const store = new MemoryStore(-1); // retentionDays negatif → kayıt anında süresi dolmuş sayılır
    await store.registerObject("users/user-1/expired.png", "user-1");

    expect(await store.ownsObject("users/user-1/expired.png", "user-1")).toBe(false);
    expect(await store.listObjectsForUser("user-1")).not.toContain("users/user-1/expired.png");

    const result = await store.purgeExpired();
    expect(result.objectsDeleted).toBe(1);
  });

  it("aktif retention penceresindeki nesneyi silmez", async () => {
    const store = new MemoryStore(30);
    await store.registerObject("users/user-1/fresh.png", "user-1");

    expect(await store.ownsObject("users/user-1/fresh.png", "user-1")).toBe(true);
    const result = await store.purgeExpired();
    expect(result.objectsDeleted).toBe(0);
    expect(await store.ownsObject("users/user-1/fresh.png", "user-1")).toBe(true);
  });

  it("retention penceresinden eski tamamlanmış/başarısız/iptal işleri siler, aktif işi silmez", async () => {
    const store = new MemoryStore(-1);
    const oldCompleted = job({ status: "completed" });
    const oldFailed = job({ status: "failed" });
    const stillPending = job({ status: "pending" });
    await store.saveJob(oldCompleted);
    await store.saveJob(oldFailed);
    await store.saveJob(stillPending);

    const result = await store.purgeExpired();
    expect(result.jobsDeleted).toBe(2);
    expect(await store.getJob(oldCompleted.id)).toBeUndefined();
    expect(await store.getJob(oldFailed.id)).toBeUndefined();
    expect(await store.getJob(stillPending.id)).toBeDefined();
  });
});
