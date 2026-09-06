import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ImageJob } from "../src/domain.js";
import { MemoryStore } from "../src/store.js";

function job(overrides: Partial<ImageJob> = {}): ImageJob {
  const now = new Date().toISOString();
  return {
    id: randomUUID(), userId: "u1", objectKey: "x.png", kind: "compose", status: "pending",
    attempts: 0, maxAttempts: 3, cancellationRequested: false, creditCost: 1, creditRefunded: false,
    createdAt: now, updatedAt: now, ...overrides
  };
}

describe("V04 — consumeCreditsAndSaveJob(s) atomik sözleşmesi", () => {
  it("yetersiz bakiyede kredi düşmez ve iş kaydedilmez", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "atomic@example.com", createdAt: new Date().toISOString() });
    // bakiye 0

    const theJob = job();
    const result = await store.consumeCreditsAndSaveJob("u1", 1, theJob);

    expect(result).toBe(false);
    expect(await store.creditBalance("u1")).toBe(0);
    expect(await store.getJob(theJob.id)).toBeUndefined();
  });

  it("yeterli bakiyede kredi düşer ve iş kaydedilir — ikisi birlikte gerçekleşir", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "atomic2@example.com", createdAt: new Date().toISOString() });
    await store.addCredits("u1", 3);

    const theJob = job({ creditCost: 2 });
    const result = await store.consumeCreditsAndSaveJob("u1", 2, theJob);

    expect(result).toBe(true);
    expect(await store.creditBalance("u1")).toBe(1);
    expect(await store.getJob(theJob.id)).toMatchObject({ id: theJob.id, status: "pending" });
  });

  it("batch: yetersiz bakiyede hiçbir iş kaydedilmez (tümü ya da hiçbiri)", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "atomic3@example.com", createdAt: new Date().toISOString() });
    await store.addCredits("u1", 1); // 3 iş için yetersiz

    const jobs = [job(), job(), job()];
    const result = await store.consumeCreditsAndSaveJobs("u1", 3, jobs);

    expect(result).toBe(false);
    expect(await store.creditBalance("u1")).toBe(1); // düşmedi
    for (const j of jobs) expect(await store.getJob(j.id)).toBeUndefined();
  });

  it("batch: yeterli bakiyede tüm işler tek seferde kaydedilir", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "atomic4@example.com", createdAt: new Date().toISOString() });
    await store.addCredits("u1", 5);

    const jobs = [job(), job(), job()];
    const result = await store.consumeCreditsAndSaveJobs("u1", 3, jobs);

    expect(result).toBe(true);
    expect(await store.creditBalance("u1")).toBe(2);
    for (const j of jobs) expect(await store.getJob(j.id)).toBeDefined();
  });
});
