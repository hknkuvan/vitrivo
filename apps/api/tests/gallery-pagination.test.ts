import { describe, expect, it } from "vitest";
import { MemoryStore } from "../src/store.js";
import type { ImageJob } from "../src/domain.js";

function makeJob(id: string, createdAt: string, userId = "user-1"): ImageJob {
  return {
    id, userId, objectKey: `k-${id}`, kind: "compose", status: "completed",
    attempts: 1, maxAttempts: 3, cancellationRequested: false, creditCost: 1, creditRefunded: false,
    createdAt, updatedAt: createdAt
  } as ImageJob;
}

describe("Madde 6 — galeri cursor sayfalaması", () => {
  it("created_at desc sıralı, limit kadar döner ve cursor ile devam eder", async () => {
    const store = new MemoryStore();
    for (let i = 1; i <= 5; i += 1) {
      await store.saveJob(makeJob(`j${i}`, `2026-09-0${i}T00:00:00.000Z`));
    }
    const page1 = await store.listJobsPage("user-1", 2);
    expect(page1.map((j) => j.id)).toEqual(["j5", "j4"]);

    const page2 = await store.listJobsPage("user-1", 2, page1[page1.length - 1]!.createdAt);
    expect(page2.map((j) => j.id)).toEqual(["j3", "j2"]);

    const page3 = await store.listJobsPage("user-1", 2, page2[page2.length - 1]!.createdAt);
    expect(page3.map((j) => j.id)).toEqual(["j1"]);
  });

  it("kullanıcıları ayırır", async () => {
    const store = new MemoryStore();
    await store.saveJob(makeJob("a", "2026-09-01T00:00:00.000Z", "user-1"));
    await store.saveJob(makeJob("b", "2026-09-02T00:00:00.000Z", "user-2"));
    expect((await store.listJobsPage("user-1", 10)).map((j) => j.id)).toEqual(["a"]);
    expect((await store.listJobsPage("user-2", 10)).map((j) => j.id)).toEqual(["b"]);
  });
});
